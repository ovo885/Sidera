import { useEffect, useMemo, useRef, useState } from "react";
import type { AiSettings, Paper, ResearchReport } from "../types";
import { getResearchRestoreRevision, saveProjectLiteratureReport } from "../data/researchStore";
import { suggestReportPassage } from "../ai/deepseek";
import { cancelAiTask, getPapersByIds } from "../lib/desktop";
import { numberedReportSections, passageAdditions, passageCitationChanges, reviseNumberedPassage } from "../lib/numberedReportRevision";
import { ProjectPaperSearch } from "./ProjectEvidenceFilters";

type Props = {
  report: ResearchReport; papers: Paper[]; loading: boolean; libraryKey: string; projectId: string;
  settings: AiSettings | null; request?: { offset?: number };
  refresh: () => Promise<void>; onSaved: (id: string) => void;
};

export function NumberedReportEditor({ report, papers, loading, libraryKey, projectId, settings, request, refresh, onSaved }: Props) {
  const sections = useMemo(() => numberedReportSections(report), [report]);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [paragraphIndex, setParagraphIndex] = useState(-1);
  const section = sections[sectionIndex];
  const range = section?.paragraphs[paragraphIndex] ?? section;
  const [draft, setDraft] = useState<string>();
  const text = draft ?? range?.text ?? "";
  const changed = text.replace(/\r\n/g, "\n") !== range?.text.replace(/\r\n/g, "\n");
  const changes = useMemo(() => passageCitationChanges(range?.text ?? "", text), [range, text]);
  const [paperNumber, setPaperNumber] = useState(0);
  const [candidates, setCandidates] = useState<Paper[]>([]);
  const [picked, setPicked] = useState<Paper>();
  const [restoreRevision] = useState(getResearchRestoreRevision);
  const [feedback, setFeedback] = useState("");
  const [suggestion, setSuggestion] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"saving" | "suggesting">();
  const panel = useRef<HTMLDetailsElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<AbortController | null>(null);
  const aiTask = useRef("");
  const bodyIds = report.questionAppendix?.bodyPaperIds ?? report.paperIds ?? [];
  const ids = [...bodyIds, ...candidates.map(p => p.id)];
  const byId = useMemo(() => new Map([...papers, ...candidates].map(p => [p.id, p])), [papers, candidates]);
  const citations = changes.after.flatMap(index => {
    const paper = byId.get(ids[index - 1]);
    return paper ? [{ index, paper }] : [];
  });
  const missing = changes.after.filter(index => !byId.has(ids[index - 1]));
  const source = byId.get(ids[paperNumber - 1]);

  function cancel() {
    pending.current?.abort();
    pending.current = null;
    if (aiTask.current) void cancelAiTask(aiTask.current).catch(() => undefined);
    aiTask.current = "";
  }
  useEffect(() => cancel, []);
  useEffect(() => {
    if (!request || !panel.current) return;
    panel.current.open = true;
    panel.current.scrollIntoView({ block: "start" });
    input.current?.focus({ preventScroll: true });
    const offset = request.offset;
    if (offset === undefined) return;
    if (changed || pending.current || suggestion) {
      setError("这里还有未保存的修改或建议，请先处理当前内容。");
      return;
    }
    const at = sections.findIndex(entry => entry.start <= offset && offset < entry.end);
    if (at < 0) return;
    const selected = sections[at];
    setSectionIndex(at);
    setParagraphIndex(selected.paragraphs.length > 1 ? selected.paragraphs.findIndex(p => p.start <= offset && offset < p.end) : -1);
    reset();
  }, [request]);
  if (!range) return null;

  function reset() {
    setDraft(undefined); setError(""); setSuggestion(""); setFeedback(""); setPaperNumber(0);
    setCandidates([]); setPicked(undefined);
  }
  function insertCitation(paper: Paper) {
    if (!input.current) return;
    const field = input.current;
    const existing = ids.indexOf(paper.id);
    const number = existing >= 0 ? existing + 1 : ids.length + 1;
    if (existing < 0) setCandidates([...candidates, paper]);
    else if (existing >= bodyIds.length) setCandidates(candidates.map(item => item.id === paper.id ? paper : item));
    setPaperNumber(number); setPicked(undefined); setSuggestion("");
    const marker = `[${number}]`;
    const at = field.selectionEnd;
    setDraft(field.value.slice(0, at) + marker + field.value.slice(at));
    setError("");
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(at + marker.length, at + marker.length);
    });
  }
  async function run(action: "saving" | "suggesting") {
    if (pending.current || !range) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(action); setError("");
    try {
      if (action === "suggesting") {
        if (!settings || (settings.projectId && settings.projectId !== projectId)) throw Error("请在当前课题设置模型。");
        const value = await suggestReportPassage({ settings, heading: section.heading, text, feedback, citations,
          onTaskStarted: key => { aiTask.current = key; } });
        if (!controller.signal.aborted) setSuggestion(value);
        return;
      }
      const additions = passageAdditions(report, text, candidates);
      if (additions.added.length) {
        const rows = await getPapersByIds(settings?.databaseDir, projectId, additions.added.map(p => p.id));
        controller.signal.throwIfAborted();
        for (const paper of additions.added) {
          const latest = rows.find(p => p.id === paper.id && p.projectId === projectId);
          if (!latest || latest.title !== paper.title || latest.doi !== paper.doi || latest.abstract !== paper.abstract) {
            throw Error(`《${paper.title}》的题录或摘要已变化，请重新查找并核对。`);
          }
        }
      }
      const revision = reviseNumberedPassage(report, range, additions.text, papers, additions.added);
      const saved = await saveProjectLiteratureReport(projectId, {
        ...revision, topic: report.topic, discipline: report.discipline, mode: "revised", parentReportId: report.id,
        snapshotId: report.snapshotId, snapshotComparison: report.snapshotComparison,
        evidenceProfile: report.evidenceProfile, reviewStatus: "needs-review",
      }, { parent: report, libraryKey, revision: restoreRevision, signal: controller.signal,
        addedBodyPaperIds: additions.added.map(p => p.id) });
      if (controller.signal.aborted) return;
      await refresh();
      if (!controller.signal.aborted) onSaved(saved.id);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        aiTask.current = "";
        setBusy(undefined);
      }
    }
  }
  const provider = settings?.provider === "deepseek" ? "DeepSeek" : settings?.customProviderName || "兼容接口";
  const hasModel = settings && (settings.apiCredentialConfigured || settings.useEnvKey || settings.manualApiKey.trim());
  const numbers = (list: number[]) => list.map(n => `[${n}]`).join(" ");
  return <details ref={panel} className="mt-4 space-y-3 border-t border-line/40 py-2">
    <summary className="cursor-pointer font-semibold">修订章节或段落{changed ? " · 有未保存的修改" : ""}</summary>
    <fieldset className="grid gap-3 sm:grid-cols-2" disabled={!!busy || changed || !!suggestion}>
      <label className="field-label min-w-0">选择章节
        <select className="field-control w-full" value={sectionIndex} onChange={event => {
          setSectionIndex(Number(event.target.value)); setParagraphIndex(-1); reset();
        }}>{sections.map((s, i) => <option key={s.start} value={i}>{i + 1} · {s.heading}</option>)}</select>
      </label>
      <label className="field-label min-w-0">修改范围
        <select className="field-control w-full" value={paragraphIndex} onChange={event => {
          setParagraphIndex(Number(event.target.value)); reset();
        }}>
          <option value={-1}>本节正文（{section.paragraphs.length} 段）</option>
          {section.paragraphs.length > 1 && section.paragraphs.map((p, i) =>
            <option key={p.start} value={i}>第 {i + 1} 段 · {p.text.slice(0, 38)}</option>)}
        </select>
      </label>
    </fieldset>
    <label className="field-label">修订文字
      <textarea className="field-control w-full leading-6" rows={6} ref={input} value={text} disabled={!!busy}
        onChange={event => { setDraft(event.target.value); setError(""); setSuggestion(""); }} />
    </label>
    {ids.length > 0 && <div className="flex flex-wrap items-end gap-2">
      <label className="field-label min-w-0 flex-1">正文可引用的论文
        <select className="field-control w-full" disabled={loading || !!busy} value={paperNumber}
          onChange={event => setPaperNumber(Number(event.target.value))}>
          <option value={0}>选择题录查看摘要</option>
          {ids.map((id, i) => <option key={i} value={i + 1} disabled={!byId.has(id)}>[{i + 1}] {byId.get(id)?.title || "缺少题录"}</option>)}
        </select>
      </label>
      <button type="button" className="secondary-action" disabled={!source || !!busy} onClick={() => source && insertCitation(source)}>插入引文</button>
    </div>}
    {source && <blockquote className="max-h-44 overflow-y-auto break-words text-sm leading-6">{source.abstract || "暂无摘要"}</blockquote>}
    {settings && <details className="space-y-2">
      <summary>从课题库补引其他论文</summary>
      <fieldset disabled={!!busy || loading} className="space-y-2">
        <ProjectPaperSearch library={{ databaseDir: settings.databaseDir, projectId }} onSelect={paper => setPicked(paper)} />
        {picked && <>
          <p className="break-words font-medium">{picked.title} {picked.doi && ` · DOI ${picked.doi}`}</p>
          <blockquote className="max-h-44 overflow-y-auto break-words text-sm leading-6">{picked.abstract || "暂无摘要"}</blockquote>
          <button type="button" className="secondary-action" onClick={() => insertCitation(picked)}>
            {ids.includes(picked.id) ? `插入已有编号 [${ids.indexOf(picked.id) + 1}]` : `补引为 [${ids.length + 1}]`}
          </button>
        </>}
      </fieldset>
    </details>}
    {candidates.length > 0 && <p className="text-sm">保存时按本段实际引用为新增论文连续编号，原稿的编号沿用原顺序。</p>}
    {changed && <details><summary>对照原稿{changes.added.length > 0 && ` · 新引 ${numbers(changes.added)}`}
      {changes.removed.length > 0 && ` · 移除 ${numbers(changes.removed)}`}</summary>
      <p className="whitespace-pre-wrap break-words text-sm leading-6">{range.text}</p></details>}
    {!loading && !!missing.length && <p className="text-sm text-amber">{numbers(missing)} 缺少对应的正文题录。</p>}
    <details className="space-y-2">
      <summary>让模型建议改法</summary>
      <label className="field-label">修改要求<input className="field-control w-full" value={feedback} disabled={!!busy}
        placeholder="例如，突出评价协议的区别" onChange={e => setFeedback(e.target.value)} /></label>
      {hasModel ? <p className="text-sm">将章节名、修订文字、修改要求和所引 {citations.length} 篇的题名及摘要发送给 {provider} · {settings.model}。</p>
        : <p className="text-sm">在课题设置中配置模型后可获取建议。</p>}
      {busy === "suggesting" ? <button className="secondary-action" type="button" onClick={() => { cancel(); setBusy(undefined); }}>取消生成</button>
        : <button className="secondary-action" type="button" disabled={!hasModel || !!busy || !text.trim() || loading || !!missing.length}
            onClick={() => void run("suggesting")}>发送所选内容并预览建议</button>}
      {suggestion && <div className="space-y-2"><p className="whitespace-pre-wrap break-words">{suggestion}</p>
        <button type="button" className="secondary-action" disabled={!!busy} onClick={() => { setDraft(suggestion); setSuggestion(""); }}>采用到编辑框</button>
        <button type="button" className="secondary-action" disabled={!!busy} onClick={() => setSuggestion("")}>忽略建议</button></div>}
    </details>
    {error && <p role="alert" className="text-amber">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <button className="primary-action" type="button" onClick={() => void run("saving")}
        disabled={!!busy || loading || !changed || !text.trim()}>{busy === "saving" ? "正在保存…" : "另存修订版"}</button>
      <button className="secondary-action" type="button" onClick={reset} disabled={!!busy}>还原所选正文</button>
    </div>
  </details>;
}
