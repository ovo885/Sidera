import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { getResearchRestoreRevision, saveProjectLiteratureReport } from "../data/researchStore";
import { abstractSourceLabel } from "../lib/comparisonAbstracts";
import type { LiteratureComparison } from "../lib/projectLiterature";
import { reportInlineText } from "../lib/references";
import { appendComparisonItems, reportComparisonAdditions } from "../lib/reportComparisonAdditions";
import { verifyProjectExcerpts } from "../lib/verifyWritingExcerpts";
import type { ResearchReport } from "../types";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

export function ReportComparisonAdditions({ report, table, drafts, databaseDir, refresh, onRevision, onComparisonCell }: {
  report: ResearchReport; table?: LiteratureComparison; drafts: ProjectLiteratureState["drafts"]; databaseDir?: string;
  refresh: () => Promise<void>; onRevision: (id: string) => void; onComparisonCell?: (paperId: string, field: string) => void;
}) {
  const rows = useMemo(() => reportComparisonAdditions(report, table), [report, table]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const saving = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => saving.current?.abort(), [report.id, databaseDir]);
  if (!rows.length) return null;
  const selected = rows.filter(row => chosen.includes(row.selection));

  async function save() {
    const projectId = report.projectId;
    if (!projectId || !table || !selected.length || saving.current) return;
    const controller = new AbortController();
    saving.current = controller;
    setBusy(true); setError("");
    try {
      const revision = getResearchRestoreRevision();
      await drafts.flush(table.id);
      const refs = selected.flatMap(row => row.evidence);
      if (refs.length && !databaseDir) throw Error("请打开原论文库核对所选原文。");
      const verified = refs.length ? await verifyProjectExcerpts(databaseDir!, projectId, refs, controller.signal) : [];
      const additions = appendComparisonItems(report, table, new Set(selected.map(row => row.selection)), verified);
      const saved = await saveProjectLiteratureReport(projectId, { ...additions, topic: report.topic, mode: "revised",
        discipline: report.discipline, snapshotId: report.snapshotId, metrics: report.metrics, parentReportId: report.id },
      { parent: report, table, revision, signal: controller.signal });
      if (!controller.signal.aborted) await refresh();
      if (!controller.signal.aborted) onRevision(saved.id);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      saving.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return <details className="space-y-2 border-t border-line/40 py-2">
    <summary>补入新文献与比较项（{rows.length}）</summary>
    <fieldset className="space-y-2" disabled={busy || !drafts.ready}>
      {rows.map(row => <div key={row.key} className="space-y-1 text-sm">
        <label><input type="checkbox" data-report-origin={row.origin} checked={chosen.includes(row.selection)}
          onChange={event => {
            const checked = event.target.checked;
            setChosen(previous => checked ? [...previous, row.selection] : previous.filter(item => item !== row.selection));
          }} /> {row.paper.title} · {reportInlineText(row.text)}</label>
        {row.evidence.map(ref => <p key={ref.id}>第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}</p>)}
        {row.abstracts.map((ref, index) => <p key={index}>{abstractSourceLabel(ref)}摘要 · {ref.quote}</p>)}
        {onComparisonCell && <button type="button" className="secondary-action" onClick={() => onComparisonCell(row.paper.id, row.field)}>核对原比较项</button>}
      </div>)}
      <button type="button" className="primary-action" disabled={!selected.length} onClick={() => void save()}>
        {busy ? "正在核对原文…" : `补入所选 ${selected.length} 项并存为修订版`}</button>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </details>;
}
