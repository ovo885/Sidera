import { useEffect, useRef, useState } from "react";
import { getDocumentPageText, getPapersByIds } from "../lib/desktop";
import { validateDocumentEvidenceText } from "../lib/documentEvidenceNavigation";
import { comparisonAnchorKey } from "../lib/comparisonJudgments";
import { desktopProjectEvidenceService } from "../lib/projectSavedEvidenceDesktop";
import { validateProjectEvidenceDetail, validateProjectEvidencePage, type ProjectEvidenceCursor, type ProjectEvidenceItem,
  type ProjectEvidencePage, type ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import { attachAdoptedQuestionEvidence, type ReportQuestion, type ReportQuestionDocument } from "../lib/projectLiterature";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { EvidenceVersionFilter } from "./ProjectEvidenceFilters";

export function QuestionPaperEvidence({ library, question, candidateId, paperId, state, onDocument }: {
  library: ProjectEvidenceTarget; question: ReportQuestion; candidateId: string; paperId: string; state: ProjectLiteratureState;
  onDocument: (target: ReportQuestionDocument) => void;
}) {
  const [open, setOpen] = useState(false), [query, setQuery] = useState("");
  const [versionId, setVersionId] = useState("");
  const [results, setResults] = useState<ProjectEvidencePage>(), [searched, setSearched] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [message, setMessage] = useState("");
  const [verifiedKeys, setVerifiedKeys] = useState<Record<string, string>>({});
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), [library.databaseDir, library.projectId, question.id, candidateId, paperId]);
  const linked = new Set(question.evidence?.filter(ref => ref.paperId === paperId).map(ref => ref.id));
  const linkedKeys = new Set(question.evidence?.map(comparisonAnchorKey));

  async function run(action: (signal: AbortSignal) => Promise<void>) {
    if (request.current) return;
    const operation = new AbortController();
    request.current = operation; setBusy(true); setError(""); setMessage("");
    try { await action(operation.signal); }
    catch (failure) { if (!operation.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally {
      if (request.current === operation) request.current = null;
      if (!operation.signal.aborted) setBusy(false);
    }
  }
  function find(cursor?: ProjectEvidenceCursor, version = versionId) {
    void run(async signal => {
      if (!cursor) setResults(undefined);
      const input = { ...library, paperId, versionId: version || undefined, query: cursor ? searched : query.trim(), limit: 12, cursor };
      const page = validateProjectEvidencePage(await desktopProjectEvidenceService.query(input, signal), input);
      signal.throwIfAborted();
      setSearched(input.query);
      setResults(previous => cursor && previous ? { ...page, items: [...previous.items,
        ...page.items.filter(item => !previous.items.some(old => old.id === item.id))] } : page);
    });
  }
  function useExcerpt(row: ProjectEvidenceItem, read: boolean) {
    void run(async signal => {
      const [raw, papers] = await Promise.all([desktopProjectEvidenceService.get({ ...library, evidenceId: row.id }, signal),
        getPapersByIds(library.databaseDir, library.projectId, [paperId])]);
      signal.throwIfAborted();
      const detail = validateProjectEvidenceDetail(raw, row, library.projectId);
      const paper = papers.find(item => item.projectId === library.projectId && item.id === paperId);
      if (!paper || detail.paperId !== paperId) throw Error("该摘录与当前论文不符，请重新打开材料。");
      const page = await getDocumentPageText({ ...library, paperId, versionId: detail.documentVersionId, pageIndex: detail.anchor.pageIndex });
      const anchor = await validateDocumentEvidenceText(detail.anchor, page);
      signal.throwIfAborted();
      if (read) {
        onDocument({ questionId: question.id, materialId: candidateId, paperId, title: paper.title, versionId: detail.documentVersionId, anchor });
        return;
      }
      const ref = { id: detail.id, title: paper.title, doi: paper.doi, paperId, anchor };
      let inserted = false;
      await state.update(current => {
        signal.throwIfAborted();
        const next = attachAdoptedQuestionEvidence(current, question.id, candidateId, ref);
        inserted = next !== current;
        return next;
      });
      if (!signal.aborted) {
        setVerifiedKeys(current => ({ ...current, [detail.id]: comparisonAnchorKey(ref) }));
        setMessage(`第 ${anchor.pageLabel || anchor.pageIndex + 1} 页原文${inserted ? "已用于此问题" : "已在此问题的依据中"}。`);
      }
    });
  }
  return <details className="space-y-2 text-sm" onToggle={event => {
    const expanded = event.currentTarget.open;
    setOpen(expanded);
    if (expanded && !results && !busy) find();
  }}>
    <summary>选用已存原文</summary>
    {open && <>
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-2"><EvidenceVersionFilter library={library} paperId={paperId} value={versionId}
        onChange={(version) => { setVersionId(version); find(undefined, version); }} /></fieldset>
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); find(); }}>
        <label className="field-label">查找这篇论文的摘录<input className="field-control" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <button type="submit" className="secondary-action" disabled={busy}>查找原文</button>
      </form>
      {results?.items.map(item => {
        const used = linked.has(item.id) || linkedKeys.has(verifiedKeys[item.id]);
        const available = item.anchorState === "stored" && item.storedStatus === "active";
        return <div key={item.id} className="space-y-1 border-t border-line/30 py-1">
          <blockquote>{item.quotePreview}</blockquote>
          <small className="break-all">{item.pageIndex !== null && `第 ${item.pageLabel || item.pageIndex + 1} 页 · `}版本 {item.documentVersionId}</small>
          {item.label && <p>标签 · {item.label}</p>}{item.noteText && <p>用途备注 · {item.noteText}</p>}
          {available && <button type="button" className="secondary-action" disabled={busy} onClick={() => useExcerpt(item, true)}>核对原页</button>}
          <button type="button" className="secondary-action" disabled={busy || used || !available}
            onClick={() => useExcerpt(item, false)}>{used ? "已用于此问题" : available ? "用作问题依据" : "原文位置待核对"}</button>
        </div>;
      })}
      {results && !results.items.length && <p>{searched ? "没有匹配这次检索的摘录。" : "这篇论文还没有保存的原文，可打开全文选段。"}</p>}
      {results?.nextCursor && <button type="button" className="secondary-action" disabled={busy} onClick={() => find(results.nextCursor!)}>更多摘录</button>}
      {busy && <p role="status">正在读取原文…</p>}{message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
    </>}
  </details>;
}
