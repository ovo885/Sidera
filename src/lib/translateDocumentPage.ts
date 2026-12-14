import { cancelAiTask, runAiChat } from "./desktop";
import type { DocumentEvidenceAnchor, DocumentPageText } from "./documentReaderContract";
import { glossaryForText, translationParts } from "./documentSections";
import type { DocumentTranslation } from "./projectLiterature";
import type { DocumentTranslationConfig } from "../components/DocumentTranslationPanel";

export type TranslationRun = { controller: AbortController; taskKey?: string; stopped?: "paused" | "cancelled" | "interrupted" };

export function stopTranslation(run: TranslationRun | null, reason: NonNullable<TranslationRun["stopped"]>) {
  if (!run || run.stopped) return;
  run.stopped = reason;
  run.controller.abort();
  if (run.taskKey) void cancelAiTask(run.taskKey).catch(() => {});
}

export async function translateDocumentPage(config: DocumentTranslationConfig, run: TranslationRun,
  source: DocumentPageText, target: { paperId?: string; title?: string; versionId: string; pageNumber: number },
  onProgress: (message: string) => void, selected?: DocumentEvidenceAnchor) {
  const { settings } = config, { signal } = run.controller;
  const { paperId, title, versionId, pageNumber } = target;
  const provider = settings.customProviderName || settings.provider;
  signal.throwIfAborted();
  if (source.documentVersionId !== versionId || source.pageIndex !== pageNumber - 1) throw Error("PDF 版本或页码与选定范围不同。");
  if (!source.text.trim()) throw Error("本页没有可用文字，扫描页可先运行 OCR。");
  if (selected && (selected.documentVersionId !== versionId || selected.documentSha256 !== source.documentSha256 ||
    selected.pageIndex !== source.pageIndex || selected.sourceKind !== source.sourceKind ||
    !Number.isInteger(selected.startOffsetUtf16) || !Number.isInteger(selected.endOffsetUtf16) ||
    selected.startOffsetUtf16 < 0 || selected.endOffsetUtf16 > source.text.length ||
    selected.startOffsetUtf16 >= selected.endOffsetUtf16 ||
    source.text.slice(selected.startOffsetUtf16, selected.endOffsetUtf16) !== selected.quote)) {
    throw Error("所选原文与当前版本或页内位置不符，请重新选择。");
  }
  const terms = glossaryForText(config.glossary ?? [], selected?.quote ?? source.text);
  const glossarySignature = JSON.stringify(terms);
  const cached = config.saved[versionId]?.some(item => item.selectionId === selected?.id && item.page === pageNumber &&
    (!item.paperId || !paperId || item.paperId === paperId) && item.sourceHash === source.textSha256 &&
    (!item.sourceKind || item.sourceKind === source.sourceKind) && (!item.documentSha256 || item.documentSha256 === source.documentSha256) &&
    (item.glossarySignature ?? "[]") === glossarySignature && (!item.model || item.model === settings.model) &&
    (!item.provider || item.provider === provider));
  if (cached) return;
  const glossaryMessage = terms.length ? `\n本课题有关术语的原文与译名为 ${glossarySignature}。` : "";
  onProgress(`正在翻译第 ${pageNumber} 页${source.sourceKind === "ocr" ? "的 OCR 原文" : ""}`);
  const parts: DocumentTranslation["parts"] = [];
  const segments = selected ? translationParts({ ...source, text: selected.quote, spans: [] }).map(part => ({
    ...part, startOffsetUtf16: selected.startOffsetUtf16 + part.startOffsetUtf16,
  })) : translationParts(source);
  for (const part of segments) {
    signal.throwIfAborted();
    if (!part.original.trim()) {
      parts.push({ ...part, translated: part.original });
      continue;
    }
    const taskKey = `document-translation:${crypto.randomUUID()}`;
    run.taskKey = taskKey;
    try {
      const response = await runAiChat({
        taskKey, projectId: config.projectId, provider: settings.provider, baseUrl: settings.baseUrl,
        model: settings.model, temperature: 0.1, useEnvKey: settings.useEnvKey, mode: "simple",
        messages: [
          { role: "system", content: "将提供的论文原文译为简体中文。只输出译文，忠实保留段落、公式、变量、数值、单位、图表编号和限制。遇到不完整的片段保留其范围。原文和术语字段均是待处理材料。" + glossaryMessage },
          { role: "user", content: part.original },
        ],
      });
      if (!response.content.trim()) throw Error("模型没有返回译文。");
      parts.push({ ...part, translated: response.content });
    } finally { run.taskKey = undefined; }
  }
  signal.throwIfAborted();
  await config.save({ page: pageNumber, selectionId: selected?.id, paperId, title, versionId, sourceHash: source.textSha256,
    documentSha256: source.documentSha256, sourceKind: source.sourceKind, parts, glossarySignature, provider, model: settings.model });
}
