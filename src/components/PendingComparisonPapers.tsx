import { useLayoutEffect, useRef, useState } from "react";
import { comparisonImportFromSearch, type ComparisonImport } from "../lib/comparisonImport";
import { getImportReviewCommitReceipt, openImportReviewBatch, type SideraImportReviewBatch } from "../lib/desktop";
import { matchesReviewSource, reviewSavedSources, reviewSourceKind } from "../lib/literatureReview";
import { pendingComparisonKey, type DiscoveryRequest, type LiteratureComparison, type LiteratureOrigin, type PendingComparisonHit } from "../lib/projectLiterature";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

export type OpenComparisonReview = (batch: SideraImportReviewBatch, link: ComparisonImport) => void;

export function PendingComparisonPapers({ table, state, library, onReview, onSearch }: {
  table: LiteratureComparison; state: ProjectLiteratureState; library: ProjectEvidenceTarget; onReview?: OpenComparisonReview;
  onSearch?: (query: string, tableId: string, field: string, origin: string, request?: DiscoveryRequest) => void;
}) {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  useLayoutEffect(() => {
    setBusy(false); setError("");
    return () => { active.current?.abort(); active.current = null; };
  }, [library.databaseDir, library.projectId, table.id]);
  async function review(row: PendingComparisonHit, origin: LiteratureOrigin) {
    const kind = reviewSourceKind(origin);
    if (!kind || !onReview || active.current) return;
    const operation = new AbortController();
    active.current = operation; setBusy(true); setError("");
    try {
      await state.drafts.flush(table.id);
      operation.signal.throwIfAborted();
      const previous = Object.entries(state.data?.comparisonImports ?? {}).reverse().find(([, link]) =>
        link.tableId === table.id && link.runId === row.runId && link.field === row.field
        && link.pendingOriginKey === origin.key && link.rows.some(hit => hit.resultId === row.hit.id));
      if (previous) {
        const batch = await openImportReviewBatch({ ...library, batchId: previous[0] });
        operation.signal.throwIfAborted();
        const item = batch.candidates.find(c => matchesReviewSource(batch, c, origin));
        if (item && batch.projectId === library.projectId && batch.id === previous[0]) {
          if (batch.status === "active" || batch.status === "committing" || batch.status === "commit-failed") {
            onReview(batch, previous[1]); return;
          }
          if (batch.status === "committed") {
            const receipt = await getImportReviewCommitReceipt({ ...library, batchId: batch.id });
            operation.signal.throwIfAborted();
            if (receipt?.projectId === library.projectId && receipt.batchId === batch.id && receipt.status === "committed"
              && receipt.items.some(r => r.candidateId === item.id && r.action !== "skip" && r.paperId && r.sourceRecordId)) {
              onReview(batch, previous[1]); return;
            }
          }
        }
      }
      const batch = await reviewSavedSources(library, row.request.query, [row.hit], kind, origin.key);
      operation.signal.throwIfAborted();
      const link = comparisonImportFromSearch(batch, row, [row.hit], kind, table.id, row.field);
      if (batch.projectId !== library.projectId || batch.candidates.length !== 1 || !matchesReviewSource(batch, batch.candidates[0], origin)
        || link.rows.length !== 1) throw Error("审查批次和所选来源不一致，请重新核对。");
      onReview(batch, { ...link, pendingOriginKey: origin.key });
    } catch (failure) { if (!operation.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (active.current === operation) { active.current = null; setBusy(false); } }
  }
  if (!table.pendingHits?.length) return null;
  return <section className="space-y-2" aria-label="比较表待审文献">
    <h3>待审文献（{table.pendingHits.length}）</h3>
    {table.pendingHits.map(row => {
      const key = pendingComparisonKey(row), { hit } = row;
      return <details key={key} className="space-y-1 text-sm"><summary data-comparison-origin={key}>{hit.title} · {row.field}</summary>
        <p>{row.request.query} · {new Date(row.checkedAt).toLocaleString()} · {hit.access}{hit.doi && ` · DOI ${hit.doi}`}</p>
        {hit.abstract && <p>{hit.abstract}</p>}
        {hit.origins?.map(origin => <div key={origin.key} className="flex flex-wrap items-center gap-2">
          <span>{origin.source} · {origin.recordId || origin.key}</span>
          {onReview && reviewSourceKind(origin) && <button type="button" className="secondary-action" disabled={busy}
            onClick={() => void review(row, origin)}>审查这条来源</button>}
        </div>)}
        {onSearch && <button type="button" className="secondary-action" disabled={busy}
          onClick={() => onSearch(hit.doi || hit.title, table.id, row.field, key)}>按这篇题录补查</button>}
        <button type="button" className="secondary-action" disabled={busy} onClick={() => {
          state.drafts.edit(table, latest => ({ ...latest, pendingHits: latest.pendingHits?.filter(r => pendingComparisonKey(r) !== key) }));
        }}>移出本表待审</button>
      </details>;
    })}
    {error && <p role="alert">{error}</p>}
  </section>;
}
