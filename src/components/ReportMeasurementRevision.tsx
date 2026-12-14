import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { getResearchRestoreRevision, saveReportWithMeasurements } from "../data/researchStore";
import type { LiteratureComparison } from "../lib/projectLiterature";
import { reportInlineText } from "../lib/references";
import { measurementChangeKey, measurementOrigin, reportMeasurementChanges, type ReportMeasurementChange } from "../lib/reportMeasurements";
import type { ResearchReport } from "../types";

function MeasurementDifference({ change }: { change: ReportMeasurementChange }) {
  return <div className="text-sm">
    {change.before && <p>原稿　<del>{reportInlineText(change.before)}</del></p>}
    {change.after ? <p>更新　<ins>{reportInlineText(change.after)}</ins></p> : <p>更新　移除这条实测记录</p>}
  </div>;
}

export function ReportMeasurementRevision({ report, table, refresh, onSelect }: {
  report: ResearchReport; table?: LiteratureComparison; refresh: () => Promise<void>; onSelect: (id: string) => void;
}) {
  const changes = useMemo(() => reportMeasurementChanges(report, table), [report, table]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const saving = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => saving.current?.abort(), [report.id]);
  const selected = changes.map(measurementChangeKey).filter((key) => chosen.includes(key));

  async function save() {
    if (!report.projectId || !report.literatureComparison || !selected.length || saving.current) return;
    const controller = new AbortController();
    saving.current = controller;
    setBusy(true); setError("");
    try {
      const revision = await saveReportWithMeasurements(report.projectId, report.literatureComparison.libraryKey, report.id,
        selected, getResearchRestoreRevision(), controller.signal);
      if (controller.signal.aborted) return;
      await refresh();
      if (!controller.signal.aborted) onSelect(revision.id);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      saving.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  return <>
    {!!report.measurementRevision?.length && <details className="space-y-2 border-t border-line/40 py-2">
      <summary>本版实测改动（{report.measurementRevision.length}）</summary>
      {report.measurementRevision.map((change) => <div key={measurementChangeKey(change)}>
        <strong>{change.title} · {change.field}</strong><MeasurementDifference change={change} />
      </div>)}
      {report.parentReportId && <button type="button" className="secondary-action" onClick={() => onSelect(report.parentReportId!)}>查看修订前的报告</button>}
    </details>}
    {!!changes.length && <details className="space-y-2 border-t border-line/40 py-2">
      <summary>从比较表更新实测值（{changes.length}）</summary>
      <fieldset disabled={busy} className="space-y-2">
        {changes.map((change) => {
          const key = measurementChangeKey(change);
          return <div key={key} className="space-y-1"><label>
            <input type="checkbox" data-report-origin={measurementOrigin(change)} checked={chosen.includes(key)}
              onChange={(event) => { const checked = event.target.checked;
                setChosen((current) => checked ? [...current, key] : current.filter((item) => item !== key)); }} />
            {" "}{change.title} · {change.field}
          </label><MeasurementDifference change={change} /></div>;
        })}
        <button type="button" className="primary-action" disabled={!selected.length} onClick={() => void save()}>
          {busy ? "正在保存…" : `将所选 ${selected.length} 项存为修订版`}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </details>}
  </>;
}
