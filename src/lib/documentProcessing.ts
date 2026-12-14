import { documentRoleLabels, documentVersionKindLabels, getPaperDocumentSnapshot, paperReadingVersions } from "./desktop";
import { matchingSections, sectionLabels, type ReadingSection, type ResearchSection } from "./documentSections";
import type { DocumentPdfAdapter, DocumentPdfSession } from "./documentPdfJsAdapter";
import type { DocumentReaderService } from "./documentReaderContract";
import { translationJobStatus, translationLogFields, translationSession } from "./documentTranslationJobs";
import { prepareTranslationPage } from "./documentTranslationSource";
import { translateDocumentPage, type TranslationRun } from "./translateDocumentPage";
import type { TranslationJob } from "./projectLiterature";
import type { AiSettings, Paper } from "../types";
import type { DocumentTranslationConfig } from "../components/DocumentTranslationPanel";
import { saveProjectTaskLog } from "../data/researchStore";
import type { ProjectLiteratureState } from "../components/ProjectLiteraturePanels";

export type DocumentTools = { service: DocumentReaderService; pdfAdapter: DocumentPdfAdapter };
type ProcessingVersion = { id: string; sha256: string; label: string };
export type ProcessingFile = { paperId: string; title: string; versionId: string; label: string; sha256: string; pageCount: number;
  versions: ProcessingVersion[]; sections: ReadingSection[] };
export type ProcessingRange = { first: number; last: number; label?: string };
export type ProcessingChoice = { mode: "custom"; first: string; last: string } | { mode: "section"; id: string } | { mode: "all" };
export type ProcessingPreview = { files: ProcessingFile[]; missing: { title: string; reason: string }[] };

export function documentTranslationConfig(literature: ProjectLiteratureState, projectId: string, settings: AiSettings): DocumentTranslationConfig | undefined {
  if (!literature.data) return;
  return {
    projectId, settings, saved: literature.data.translations ?? {}, glossary: literature.data.glossary, jobs: literature.data.translationJobs,
    saveJob: async job => {
      await literature.update(current => {
        const prior = current.translationJobs?.find(row => row.id === job.id);
        if (job.batchId && (job.batchId !== prior?.batchId || job.versionId !== prior.versionId || job.paperId !== prior.paperId ||
          job.documentSha256 !== prior.documentSha256 || prior.updatedAt > job.updatedAt)) {
          throw Error("这项任务的原始文献已变化。");
        }
        if (job.status === "running" && current.translationJobs?.some(item => item.id !== job.id &&
          item.versionId === job.versionId && translationJobStatus(item) === "running")) throw Error("此 PDF 已在处理，请稍后继续。");
        return { ...current, translationJobs: [job, ...(current.translationJobs ?? []).filter(row => row.id !== job.id)] };
      });
      if (job.status !== "running") await saveProjectTaskLog(projectId, { id: job.id, ...translationLogFields(job) });
    },
    changeGlossary: async change => { await literature.update(current => ({ ...current, glossary: change(current.glossary ?? []) })); },
    save: async translation => {
      await literature.update(current => ({
        ...current, translations: { ...current.translations, [translation.versionId]:
          [...(current.translations?.[translation.versionId] ?? []).filter(item =>
            item.page !== translation.page || item.selectionId !== translation.selectionId), translation] },
      }));
    },
  };
}

export async function inspectProcessingFile(paper: Pick<Paper, "id" | "title">, projectId: string, databaseDir: string,
  tools: DocumentTools, signal: AbortSignal, requested?: ProcessingVersion): Promise<ProcessingFile> {
  const target = { projectId, databaseDir, paperId: paper.id };
  const snapshot = await getPaperDocumentSnapshot(target);
  signal.throwIfAborted();
  if (snapshot.projectId !== projectId || snapshot.paperId !== paper.id) throw Error("文献归属已变化");
  const preferred = paperReadingVersions(snapshot)[0];
  const file = requested ? snapshot.versions.find(v => v.id === requested.id && v.sha256 === requested.sha256) : preferred;
  if (!file) throw Error(requested ? "所选版本已变化，请重新核对文件" : "待关联可阅读的 PDF");
  const manifest = await tools.service.loadManifest({ ...target, versionId: file.id }, signal);
  if (manifest.projectId !== projectId || manifest.paperId !== paper.id || manifest.documentVersionId !== file.id ||
    !manifest.versions.some(v => v.id === file.id && v.sha256 === file.sha256)) throw Error("文件版本已变化，请重新选择");
  const versions = snapshot.versions.map(v => {
    const kind = v.role ? documentRoleLabels[v.role] : documentVersionKindLabels[v.versionKind];
    return { id: v.id, sha256: v.sha256, label: [v.id === preferred?.id && "默认", kind, v.originalFileName || v.id, v.sha256.slice(0, 8)].filter(Boolean).join(" · ") };
  });
  // Before the first parse the manifest may only have a provisional page count.
  const session = await tools.pdfAdapter.open(manifest, signal);
  try {
    const sections = await session.sections?.().catch(() => []) ?? [];
    signal.throwIfAborted();
    return { paperId: paper.id, title: paper.title, versionId: file.id, label: file.originalFileName || file.id,
      sha256: file.sha256, pageCount: session.pageCount, versions, sections };
  } finally { await session.destroy(); }
}

export async function previewProcessingFiles(papers: Pick<Paper, "id" | "title">[], projectId: string, databaseDir: string,
  tools: DocumentTools, signal: AbortSignal, progress: (count: number) => void) {
  const result: ProcessingPreview = { files: [], missing: [] };
  for (const paper of papers) {
    signal.throwIfAborted();
    try {
      result.files.push(await inspectProcessingFile(paper, projectId, databaseDir, tools, signal));
    } catch (failure) {
      signal.throwIfAborted();
      result.missing.push({ title: paper.title, reason: failure instanceof Error ? failure.message : String(failure) });
    }
    if (!signal.aborted) progress(result.files.length + result.missing.length);
  }
  return result;
}

export function processingRange(file: ProcessingFile, from: number, to: number | undefined, kind: ResearchSection | "",
  choice?: ProcessingChoice): ProcessingRange | string {
  if (choice?.mode === "section" || (!choice && kind)) {
    const matches = choice?.mode === "section" ? file.sections.filter(section => section.id === choice.id)
      : kind ? matchingSections(file.sections, kind) : [];
    if (!matches.length) return kind ? `未找到「${sectionLabels[kind]}」，请指定章节或页码` : "请重新选择章节";
    const section = matches[0];
    if (matches.some(item => item.first !== section.first || item.last !== section.last)) return "有多个匹配章节，请选择其中一节";
    if (!Number.isInteger(section.first) || !Number.isInteger(section.last) || section.first < 1 ||
      section.last > file.pageCount || section.last < section.first) return "章节页码已变化，请重选";
    return { first: section.first, last: section.last, label: section.title };
  }
  if (choice?.mode === "all") return { first: 1, last: file.pageCount, label: "全文" };
  const first = choice ? Number(choice.first) : from;
  const end = choice ? (choice.last.trim() ? Number(choice.last) : file.pageCount) : to ?? file.pageCount;
  if (first > file.pageCount) return "超出页数，跳过";
  if (!Number.isInteger(first) || !Number.isInteger(end) || first < 1 || end < first) return "请检查起止页码";
  const last = Math.min(file.pageCount, end);
  return { first, last, label: first === 1 && last === file.pageCount ? "全文" : undefined };
}

export function createProcessingJobs(files: (ProcessingFile & { range?: ProcessingRange })[], config: DocumentTranslationConfig, from: number, to: number | undefined,
  prepareOnly: boolean, recognizeScans: boolean): TranslationJob[] {
  const batchId = crypto.randomUUID(), now = Date.now();
  const { settings } = config;
  return files.flatMap(file => {
    const range = file.range ?? processingRange(file, from, to, "");
    if (typeof range === "string") return [];
    return [{ id: crypto.randomUUID(), batchId, prepareOnly, recognizeScans, documentSha256: file.sha256, versionLabel: file.label,
      paperId: file.paperId, title: file.title, versionId: file.versionId,
      provider: prepareOnly ? "本机" : settings.customProviderName || settings.provider, model: prepareOnly ? "文字提取" : settings.model,
      pages: Array.from({ length: range.last - range.first + 1 }, (_, index) => index + range.first), rangeLabel: range.label,
      finished: [], failed: [], startedAt: now, updatedAt: now, status: "paused" as const, session: translationSession }];
  });
}

export async function processDocument(job: TranslationJob, config: DocumentTranslationConfig, tools: DocumentTools,
  run: TranslationRun, failuresOnly: boolean, progress: (message: string) => void) {
  const { signal } = run.controller;
  const { paperId, versionId, title } = job;
  const target = { projectId: config.projectId, databaseDir: config.settings.databaseDir, paperId, versionId };
  const finished = new Set(job.finished), failures = new Map(job.failed.map(row => [row.page, row.reason]));
  const pending = job.pages.filter(page => !finished.has(page) && (!failuresOnly || failures.has(page)));
  const ocr = new Set(job.ocrPages);
  const saveJob = config.saveJob;
  if (!pending.length || !job.batchId || job.selection || !saveJob) return;
  async function persist(status: TranslationJob["status"]) {
    await saveJob!({ ...job, status, session: translationSession, updatedAt: Date.now(), finished: [...finished],
      failed: [...failures].map(([page, reason]) => ({ page, reason })), ocrPages: [...ocr].sort((a, b) => a - b) });
  }
  let session: DocumentPdfSession | undefined;
  const { service } = tools;
  let prepared = false;
  try {
    signal.throwIfAborted();
    const manifest = await service.loadManifest(target, signal);
    const version = manifest.versions.find(file => file.id === versionId);
    if (!version || version.sha256 !== job.documentSha256 || manifest.projectId !== target.projectId ||
      manifest.paperId !== paperId || manifest.documentVersionId !== versionId) throw Error("PDF 版本或指纹已变化，请重新选择文献。");
    if (manifest.parseState !== "ready" && manifest.parseState !== "needs-ocr") {
      if (!service.prepareNativeText) throw Error("本机文字提取不可用。");
      progress("正在本机提取 PDF 文字");
      const parsed = await service.prepareNativeText({ ...target, retry: true }, signal);
      if (parsed.documentVersionId !== versionId || !["ready", "needs-ocr"].includes(parsed.state)) {
        throw Error(parsed.message || "PDF 文字提取未完成。");
      }
    }
    const renderPagePng: DocumentPdfSession["renderPagePng"] = async request => {
      session ??= await tools.pdfAdapter.open(manifest, signal);
      signal.throwIfAborted();
      return session.renderPagePng(request);
    };
    prepared = true;
    for (const pageNumber of pending) {
      signal.throwIfAborted();
      progress(`正在核对第 ${pageNumber} 页`);
      try {
        const source = await prepareTranslationPage({ service, session: { renderPagePng }, target: { ...target, pageIndex: pageNumber - 1 },
          sha256: version.sha256, recognizeScans: !!job.recognizeScans, signal, onProgress: progress });
        if (source.sourceKind === "ocr") ocr.add(pageNumber);
        else ocr.delete(pageNumber);
        if (!job.prepareOnly) await translateDocumentPage(config, run, source, { title, paperId, versionId, pageNumber }, progress);
        finished.add(pageNumber);
        failures.delete(pageNumber);
      } catch (error) {
        signal.throwIfAborted();
        failures.set(pageNumber, error instanceof Error ? error.message : String(error));
      }
      await persist("running");
    }
  } catch (error) {
    if (!signal.aborted) {
      if (prepared) throw error;
      for (const page of pending) if (!finished.has(page)) failures.set(page, error instanceof Error ? error.message : String(error));
    }
  } finally {
    try { await session?.destroy(); }
    finally { await persist(finished.size === job.pages.length ? "completed" : run.stopped ?? (failures.size ? "failed" : "paused")); }
  }
}
