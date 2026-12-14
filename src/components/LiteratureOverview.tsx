import { useMemo, useState, type ReactNode } from "react";
import type { ResearchReport } from "../types";
import { reportAbstractLinks } from "../lib/comparisonAbstracts";
import { pendingEditionReportUpdates } from "../lib/comparisonReportText";
import { availableReportAdditions } from "../lib/reportComparisonAdditions";
import { pendingWritingReviews } from "../lib/relatedWriting";
import { pendingWritingReportUpdates } from "../lib/writingReportRevision";
import { comparisonGaps, pendingVersionReviews, reportClaimLinks, weeklyCandidates } from "../lib/literatureFollowUp";
import { candidateLocalIds, hotspotAdditionLabel, type ComparisonEvidence, type EvidenceContainer, type HotspotRunLocation, type LiteratureCandidate, type LiteratureComparison, type OpenQuestionSearch, type ProjectLiterature } from "../lib/projectLiterature";
import { isReadingInProgress, type ReadingProgress } from "../lib/literatureReading";
import { VersionReviewResolution, type VersionReviewVisit } from "./VersionReviewResolution";

function OverviewList<T>({ title, items, render, initiallyOpen, initialIndex = -1 }: { title: string; items: T[]; render: (item: T) => ReactNode; initiallyOpen?: boolean; initialIndex?: number }) {
  const [limit, setLimit] = useState(Math.max(6, initialIndex + 1));
  return <details open={initiallyOpen} className="space-y-2 border-t border-line/30 py-2">
    <summary className="cursor-pointer">{title}（{items.length}）</summary>
    {items.length ? items.slice(0, limit).map(render) : <p className="text-sm text-ink/60">暂无记录</p>}
    {items.length > limit && <button type="button" className="secondary-action" onClick={() => setLimit(limit + 12)}>显示更多</button>}
  </details>;
}

export type OpenLiteratureReport = (id: string, origin?: string, referenceIndex?: number, visit?: VersionReviewVisit) => void;
export type OpenReviewVersion = (reviewVersion: string, ref: ComparisonEvidence, title: string) => void;
export type OpenEditionPair = (target: EvidenceContainer & { ref: ComparisonEvidence; title: string }, versionId: string,
  paperTitle: string, trackingOrigin?: string, visit?: VersionReviewVisit) => void;
export function LiteratureOverview({ data, tables, reports, update, weekly, onHotspotRun, onWatch, onCandidate, onComparison, onReport, onSearch, onReviewVersion, onReviewQuestion, progressByPaper, onReadVersion, reviewReturn, onReviewRestored, onCompareEditions }: {
  data: ProjectLiterature; tables: LiteratureComparison[]; reports: ResearchReport[];
  weekly: ReturnType<typeof weeklyCandidates>; onHotspotRun: (location: HotspotRunLocation) => void;
  onWatch?: (id: string, runId?: string) => void;
  onCandidate: (item: LiteratureCandidate) => void; onComparison: (id: string, origin?: string) => void;
  onReport: OpenLiteratureReport; onSearch: OpenQuestionSearch;
  onReviewVersion?: OpenReviewVersion; onReviewQuestion?: (id: string) => void;
  reviewReturn?: VersionReviewVisit; onReviewRestored?: () => void;
  onCompareEditions?: OpenEditionPair;
  progressByPaper: Map<string, ReadingProgress[]>;
  onReadVersion?: (candidate: LiteratureCandidate, version: ReadingProgress, startPage: number | undefined, origin: string) => void;
  update: (change: (current: ProjectLiterature) => ProjectLiterature) => Promise<ProjectLiterature>;
}) {
  const gaps = useMemo(() => comparisonGaps(tables), [tables]);
  const writingReviews = useMemo(() => tables.flatMap(pendingWritingReviews), [tables]);
  const recent = useMemo(() => [...reports].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [reports]);
  const writingUpdates = useMemo(() => pendingWritingReportUpdates(recent, tables), [recent, tables]);
  const editionUpdates = useMemo(() => pendingEditionReportUpdates(recent, tables), [recent, tables]);
  const newItems = useMemo(() => availableReportAdditions(recent, tables), [recent, tables]);
  const revisions = useMemo(() => pendingVersionReviews(data), [data]);
  const completed = useMemo(() => pendingVersionReviews(data, true), [data]);
  const ongoing = useMemo(() => data.candidates.filter(isReadingInProgress).map((candidate) => {
    const versions = candidateLocalIds(candidate).flatMap((id) => progressByPaper.get(id) ?? []).filter((version) => !version.completed);
    versions.sort((a, b) => (b.markedAt ?? 0) - (a.markedAt ?? 0) || b.updatedAt - a.updatedAt);
    return { candidate, version: versions[0] };
  }).sort((a, b) => (b.version?.updatedAt ?? 0) - (a.version?.updatedAt ?? 0)), [data.candidates, progressByPaper]);
  const pending = useMemo(() => {
    const superseded = new Set(recent.map((report) => report.parentReportId));
    return recent.filter((report) => !superseded.has(report.id)).flatMap(report => [...reportClaimLinks(report), ...reportAbstractLinks(report)])
      .filter((claim) => !claim.review?.location || claim.review.support !== "supported");
  }, [recent]);
  return <div className="grid gap-x-6 md:grid-cols-2" aria-label="课题进展">
    {ongoing.length > 0 && <OverviewList title="继续精读" items={ongoing} initiallyOpen render={({ candidate, version }) => {
      const origin = JSON.stringify([candidate.id, version?.versionId]);
      const first = version?.coverage?.firstUnmarked;
      return <div key={candidate.id} className="space-y-1 py-1">
        <button type="button" className="secondary-action" data-reading-origin={origin} onClick={() => version && onReadVersion
          ? onReadVersion(candidate, version, undefined, origin) : onCandidate(candidate)}>{candidate.title}</button>
        {version && <p className="text-xs text-ink/60">{version.label || version.versionId}
          {version.page && ` · 停在第 ${version.page} 页`}{version.coverage && ` · 已读 ${version.coverage.count} / ${version.coverage.total} 页`}</p>}
        {onReadVersion && version && first !== undefined && <button type="button" className="secondary-action" data-reading-origin={`${origin}-unmarked`}
          onClick={() => onReadVersion(candidate, version, first, `${origin}-unmarked`)}>打开未标记的第 {first} 页</button>}
      </div>;
    }} />}
    {!!revisions.length && <OverviewList title="新版复核后待修订" items={revisions} initialIndex={revisions.findIndex((item) => item.key === reviewReturn?.key)} render={({ key, review, title, ref, paperTitle }) =>
      <div key={key} className="space-y-1 py-1">
        <p>{review.container === "group" ? "证据组" : "课题问题"} · {title}</p>
        <p className="text-xs text-ink/60">{paperTitle} · 原文第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页
          {review.note && ` · ${review.note}`}</p>
        {onReviewVersion && <button type="button" className="secondary-action" onClick={() => onReviewVersion(ref.anchor.documentVersionId, ref, paperTitle)}>查看原依据</button>}
        {onReviewVersion && <button type="button" className="secondary-action" onClick={() => onReviewVersion(review.revisedVersionId, ref, paperTitle)}>核对新版</button>}
        {review.container === "question" && onReviewQuestion && <button type="button" className="secondary-action" onClick={() => onReviewQuestion(review.id)}>处理课题问题</button>}
        <VersionReviewResolution review={review} reports={reports} update={update} onReport={onReport} resume={reviewReturn?.key === key ? reviewReturn : undefined} onRestored={onReviewRestored}
          onCompareEditions={onCompareEditions && ((visit) => onCompareEditions({ ...review, title, ref }, review.revisedVersionId, paperTitle, undefined, visit))} />
      </div>} />}
    {!!completed.length && <OverviewList title="已完成的新版修订" items={completed} initialIndex={completed.findIndex((item) => item.key === reviewReturn?.key)} render={({ key, review, title, ref, paperTitle }) =>
      <div key={key} className="space-y-1 py-1">
        <p>{review.container === "group" ? "证据组" : "课题问题"} · {title}</p>
        <VersionReviewResolution review={review} reports={reports} update={update} onReport={onReport} resume={reviewReturn?.key === key ? reviewReturn : undefined} onRestored={onReviewRestored}
          onCompareEditions={onCompareEditions && ((visit) => onCompareEditions({ ...review, title, ref }, review.revisedVersionId, paperTitle, undefined, visit))} />
      </div>} />}
    <OverviewList title="本周新发现" items={weekly} render={({ item, at, hits, queries }) => <div key={item.id}>
      <button className="secondary-action" onClick={() => onCandidate(item)}>{item.title}</button>
      <p className="text-xs text-ink/60">{new Date(at).toLocaleDateString()} · {item.sources.join("、")}</p>
      {hits.map((hit) => <button type="button" key={JSON.stringify(hit.location)} className="secondary-action"
        onClick={() => onHotspotRun(hit.location)}>{hit.title ?? "关注热点更新"} · {hotspotAdditionLabel(hit.corpus)}</button>)}
      {onWatch && queries.map((hit) => <button type="button" key={JSON.stringify([hit.watchId, hit.runId])} className="secondary-action"
        onClick={() => onWatch(hit.watchId, hit.runId)}>{hit.label}</button>)}
    </div>} />
    {!!writingReviews.length && <OverviewList title="写作依据有变化" items={writingReviews} initiallyOpen render={item =>
      <div key={item.origin} className="space-y-1">
        <p className="text-sm">{item.question} · {item.section || "未命名章节"} · 第 {item.number} 段{item.editions > 0 && ` · 新版补证 ${item.editions} 条`}</p>
        <button type="button" className="secondary-action text-left" onClick={() => onComparison(item.tableId, item.origin)}>
          核对本段 · {item.text.trim().slice(0, 65) || "待撰写"}
        </button>
      </div>} />}
    {!!newItems.length && <OverviewList title="可补入新材料的报告" items={newItems} initiallyOpen render={({ report, items }) =>
      <div key={report.id} className="space-y-1">
        <p className="text-sm">{report.topic} · {new Set(items.map(item => item.paper.id)).size} 篇文献</p>
        <button type="button" className="secondary-action text-left" onClick={() => onReport(report.id, items[0].origin)}>
          选择补入的比较项（{items.length}）
        </button>
      </div>} />}
    {!!editionUpdates.length && <OverviewList title="报告引用有新版补证" items={editionUpdates} initiallyOpen render={item =>
      <div key={`${item.report.id}:${item.line}`} className="space-y-1">
        <p className="text-sm">{item.report.topic} · {[...new Set(item.choices.map(choice => choice.field))].join("、")}</p>
        <button type="button" className="secondary-action text-left" onClick={() => onReport(item.report.id, `revise-${item.line}`)}>
          核对新旧引用 · {item.text.slice(0, 65)}
        </button>
      </div>} />}
    {!!writingUpdates.length && <OverviewList title="可修订的相关工作报告" items={writingUpdates} initiallyOpen render={item =>
      <div key={`${item.report.id}:${item.line}`} className="space-y-1">
        <p className="text-sm">{item.report.topic} · {item.section || "未命名章节"}</p>
        <button type="button" className="secondary-action text-left" onClick={() => onReport(item.report.id, `revise-${item.line}`)}>
          核对报告段落 · {item.text.slice(0, 65)}
        </button>
      </div>} />}
    <OverviewList title="待补证据" items={gaps} render={({ table, paper, field, reason }) =>
      <div key={JSON.stringify([table.id, paper.id, field])} className="space-y-1">
        <p>{paper.title} · {field} · {reason}</p>
        <button className="secondary-action" onClick={() => onComparison(table.id, JSON.stringify([table.id, paper.id, field]))}>打开比较项 · {table.question}</button>
        <button className="secondary-action" onClick={() => onSearch(`${paper.title} ${field}`, undefined, undefined,
          { comparison: { tableId: table.id, field, origin: JSON.stringify([table.id, paper.id, field]) } })}>按此缺项补查</button>
      </div>} />
    <OverviewList title="待复核判断" items={pending} render={(claim) => <div key={`${claim.report.id}:${claim.origin}`}>
      <button className="secondary-action" onClick={() => onReport(claim.report.id, claim.checkOrigin, claim.referenceIndex)}>{claim.text}</button>
      <p className="text-xs text-ink/60">{claim.report.topic} · {claim.reference.title} · {claim.review?.support === "insufficient" ? "原文支持不足" :
        claim.review?.location ? "待核对原文是否支持判断" : claim.origin.startsWith("abstract-") ? "待核对题录摘要" : "待核对版本与位置"}</p>
    </div>} />
    <OverviewList title="最近报告" items={recent} render={(report) => <div key={report.id}>
      <button className="secondary-action" onClick={() => onReport(report.id)}>{report.topic}</button>
      <p className="text-xs text-ink/60">{new Date(report.updatedAt).toLocaleString()} · {report.reviewStatus === "approved" ? "已批准" : "待复核"}</p>
    </div>} />
  </div>;
}
