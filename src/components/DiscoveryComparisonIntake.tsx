import { useLayoutEffect, useRef, useState } from "react";
import { prepareDiscoveryComparison } from "../lib/discoveryComparison";
import { addDiscoveryComparisonPapers, candidateLocalIds, comparisonFields, fieldsForComparison, pendingComparisonKey, projectCandidateLookup,
  type LiteratureCandidate, type LiteratureComparison, type LiteratureDiscovery } from "../lib/projectLiterature";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import { workspaceComparisonTables, type ProjectLiteratureState } from "./ProjectLiteraturePanels";

export function DiscoveryComparisonIntake({ state, library, run, selection, initialTarget, disabled, onOpen, watchId }: {
  state: ProjectLiteratureState; library: ProjectEvidenceTarget; run: Pick<LiteratureDiscovery, "runId" | "request" | "checkedAt">; watchId?: string;
  selection: { hit: LiteratureCandidate; localIds: string[] }[]; disabled: boolean;
  initialTarget?: { tableId: string; field: string };
  onOpen: (tableId: string, field: string, origin: string) => void;
}) {
  const tables = workspaceComparisonTables(state);
  const [tableId, setTableId] = useState(initialTarget?.tableId ?? ""), [fieldChoice, setField] = useState(initialTarget?.field ?? "");
  const [question, setQuestion] = useState(state.data?.question.trim() || run.request.query);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    if (initialTarget) { setTableId(initialTarget.tableId); setField(initialTarget.field); }
  }, [initialTarget?.tableId, initialTarget?.field]);
  const selectionKey = JSON.stringify(selection.map(({ hit, localIds }) => [hit.id, localIds]));
  useLayoutEffect(() => {
    setBusy(false); setError("");
    return () => { active.current?.abort(); active.current = null; };
  }, [library.projectId, library.databaseDir, run.runId, selectionKey]);
  const table = tables.find(t => t.id === tableId);
  const fields = table ? fieldsForComparison(table) : comparisonFields;
  const field = fields.find(f => f === fieldChoice) ?? (watchId && fieldChoice ? undefined : fields[0]);
  const resolved = selection.map(({ hit, localIds }) => ({ hit,
    paperId: localIds.length === 1 ? localIds[0] : localIds.find(id => id === choices[hit.id]), localIds }));
  const ready = state.drafts.ready && !!field && (tableId ? !!table : !!question.trim()) && !!selection.length
    && resolved.every(row => row.localIds.length < 2 || row.paperId);

  async function submit() {
    if (!ready || !field || active.current) return;
    const request = new AbortController();
    active.current = request; setBusy(true); setError("");
    try {
      const { columns, pending } = await prepareDiscoveryComparison(library, run, field, resolved, request.signal);
      request.signal.throwIfAborted();
      const seed: LiteratureComparison = table ?? { id: crypto.randomUUID(), question: question.trim(), papers: [], rows: {} };
      await state.drafts.editFromSource(seed, latest => {
        if (!fieldsForComparison(latest).includes(field)) throw Error("所选字段已移出比较表，请重新选择。");
        return addDiscoveryComparisonPapers(latest, columns, pending);
      }, (current, exists) => {
        request.signal.throwIfAborted();
        if (exists !== !!table) throw Error("目标比较表已变化，请重新选择。");
        const lookup = projectCandidateLookup(current?.candidates ?? []);
        if (watchId) {
          const receipt = current?.watches?.find(w => w.id === watchId)?.history.find(h => h.runId === run.runId);
          const match = receipt?.comparisonMatches?.find(t => t.tableId === initialTarget?.tableId && t.field === initialTarget.field);
          const members = new Set(match?.ids);
          for (const { hit } of resolved) {
            const saved = lookup(hit);
            if (!members.has(hit.id) || !saved || saved.needsScreeningReview || saved.screening === "excluded" || saved.screening === "deferred" ||
              !receipt?.comparisonHits?.some(row => row.id === hit.id)) throw Error("本轮命中或筛选决定已变化，请重新选择。");
          }
        }
        for (const row of resolved) if (row.paperId && !candidateLocalIds(row.hit).length) {
          const saved = lookup(row.hit);
          if (!saved || !candidateLocalIds(saved).includes(row.paperId)) throw Error("清单中的本地关联已变化，请重新选择。");
        }
      });
      request.signal.throwIfAborted();
      setTableId(seed.id); setField(field);
      const origin = columns.length ? JSON.stringify([seed.id, columns[0].id, field]) : pendingComparisonKey(pending[0]);
      onOpen(seed.id, field, origin);
    } catch (failure) { if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (active.current === request) { active.current = null; setBusy(false); } }
  }

  return <details className="space-y-2 text-sm" open={watchId ? true : undefined}>
    <summary data-discovery-comparison>{watchId ? "将补查命中带回比较表" : "将勾选文献用于比较"}（{selection.length}）</summary>
    <form aria-label="所选检索结果加入比较表" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <fieldset className="flex flex-wrap items-end gap-2" disabled={disabled || busy}>
        <label className="field-label">目标比较表<select className="field-control max-w-64" value={tableId}
          onChange={e => { setTableId(e.target.value); setField(""); }}>
          <option value="">新建比较表</option>
          {tableId && !table && <option value={tableId} disabled>比较表已移出</option>}
          {tables.map(t => <option key={t.id} value={t.id}>{t.question || "未命名比较表"}（{t.papers.length} 篇）</option>)}
        </select></label>
        {!tableId && <label className="field-label">比较问题<input className="field-control" value={question} required onChange={e => setQuestion(e.target.value)} /></label>}
        <label className="field-label">先比较哪一项<select className="field-control" value={field ?? ""} onChange={e => setField(e.target.value)}>
          {!field && <option value="">请重新选择比较字段</option>}
          {fields.map(f => <option key={f}>{f}</option>)}</select></label>
        {selection.filter(row => row.localIds.length > 1).map(({ hit, localIds }) => <label key={hit.id} className="field-label">
          {hit.title} · 本地题录<select className="field-control" value={choices[hit.id] ?? ""} onChange={e => setChoices({ ...choices, [hit.id]: e.target.value })}>
            <option value="">选择本地记录</option>{localIds.map(id => <option key={id}>{id}</option>)}</select></label>)}
        <button type="submit" className="secondary-action" disabled={!ready}>{busy ? "正在核对题录…" : "加入比较表并打开"}</button>
      </fieldset>
    </form>
    {selection.some(row => !row.localIds.length) && <p>将按文献标识查找本地题录，需要入库的结果会保留在表内的「待审文献」。</p>}
    {state.drafts.loadError && <button type="button" className="secondary-action" onClick={state.drafts.retry}>重试读取比较表</button>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
