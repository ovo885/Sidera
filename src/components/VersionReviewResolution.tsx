import { useLayoutEffect, useRef, useState } from "react";
import { reportsForVersionReview } from "../lib/literatureFollowUp";
import { resolveVersionEvidenceReview, versionEvidenceReviewKey, type ProjectLiterature, type VersionEvidenceReview } from "../lib/projectLiterature";
import type { ResearchReport } from "../types";
import type { OpenLiteratureReport } from "./LiteratureOverview";

export type VersionReviewVisit = { key: string; updatedAt: number; result: string; reportId: string };

export function VersionReviewResolution({ review, reports, update, onReport, resume, onRestored, onCompareEditions }: { review: VersionEvidenceReview; reports: ResearchReport[];
  update: (change: (current: ProjectLiterature) => ProjectLiterature) => Promise<ProjectLiterature>; onReport?: OpenLiteratureReport;
  resume?: VersionReviewVisit; onRestored?: () => void;
  onCompareEditions?: (visit: VersionReviewVisit) => void;
}) {
  const key = versionEvidenceReviewKey(review, review.ref, review.revisedVersionId);
  const updatedAt = review.updatedAt ?? review.reviewedAt;
  const initial = resume?.key === key && resume.updatedAt === updatedAt ? resume : undefined;
  const heading = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(initial?.result ?? ""), [reportId, setReportId] = useState(initial?.reportId ?? "");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const previous = review.resolution;
  const completed = previous && !previous.reopenedAt;
  const related = open && !completed ? reportsForVersionReview(review, reports) : [];
  const visit = { key, updatedAt, result, reportId };
  useLayoutEffect(() => {
    if (resume?.key !== key || !heading.current) return;
    for (let parent = heading.current.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    setOpen(true);
    heading.current.focus({ preventScroll: true });
    heading.current.scrollIntoView({ block: "nearest" });
    onRestored?.();
  }, [resume, key, onRestored]);
  function openChanges(id: string) {
    onReport?.(id, "revision-review", undefined, visit);
  }
  async function save(reopen: boolean) {
    const report = related.find((item) => item.id === reportId);
    if (busy || (!reopen && !result.trim() && !report)) return;
    setBusy(true); setError("");
    try {
      await update((current) => resolveVersionEvidenceReview(current, key, review.updatedAt ?? review.reviewedAt,
        reopen ? "reopen" : { result, report: report && { id: report.id, topic: report.topic } }, Date.now()));
      setResult(""); setReportId("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setBusy(false); }
  }
  return <details className="space-y-2 text-sm" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary ref={heading}>{completed ? "查看修订结果" : "完成这次修订"}</summary>
    {open && <>
      {onCompareEditions && <button type="button" className="secondary-action" onClick={() => onCompareEditions(visit)}>并排核对新旧全文</button>}
      {previous && <div>
        <p>{previous.reopenedAt ? "上次处理" : "已完成修订"} · {new Date(previous.at).toLocaleString()}{previous.result && ` · ${previous.result}`}</p>
        {previous.report && (reports.some((r) => r.id === previous.report!.id) && onReport
          ? <button type="button" className="secondary-action" onClick={() => openChanges(previous.report!.id)}>查看关联报告差异 · {previous.report.topic}</button>
          : <p>关联报告 · {previous.report.topic}</p>)}
      </div>}
      {completed ? <button type="button" className="secondary-action" disabled={busy} onClick={() => void save(true)}>重新列为待修订</button> :
        <fieldset disabled={busy} className="space-y-1">
          <label className="field-label">修订结果<textarea className="field-control w-full" rows={2} maxLength={2000} value={result} onChange={(e) => setResult(e.target.value)} /></label>
          {related.length > 0 && <label className="field-label">关联修订版报告<select className="field-control" value={reportId} onChange={(e) => setReportId(e.target.value)}>
            <option value="">选择对应修订版（可选）</option>
            {related.map((r) => <option key={r.id} value={r.id}>{r.topic} · {new Date(r.createdAt).toLocaleString()}</option>)}
          </select></label>}
          {onReport && related.some((item) => item.id === reportId) &&
            <button type="button" className="secondary-action" onClick={() => openChanges(reportId)}>查看所选修订版差异</button>}
          <button type="button" className="secondary-action" disabled={!result.trim() && !related.some((r) => r.id === reportId)} onClick={() => void save(false)}>保存修订结果</button>
        </fieldset>}
      {error && <p role="alert">{error}</p>}
    </>}
  </details>;
}
