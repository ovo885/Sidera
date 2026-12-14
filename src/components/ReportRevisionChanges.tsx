import { useEffect, useMemo, useState } from "react";
import type { ResearchReport } from "../types";
import { reportRevisionChanges, reviewRevisionTargets, revisionLineRanges, type ReviewedRevision, type RevisionSource } from "../lib/reportRevisionChanges";
import { writingBasisChanges } from "../lib/relatedWriting";
import { WritingBasisDiff } from "./WritingBasisDiff";
import { AbstractExcerptView } from "./ComparisonAbstractSource";
import { abstractExcerptKey } from "../lib/comparisonAbstracts";
import { passageCitationChanges } from "../lib/numberedReportRevision";
import { reportBodyForAudit } from "../lib/references";

function lineRange(first: number, count: number) {
  return count === 1 ? `第 ${first} 行` : `第 ${first}–${first + count - 1} 行`;
}

export function ReportRevisionChanges({ report, previous, onOpenSource, onPrevious, restoreOpen, review, returnOrigin }: {
  report: ResearchReport; previous?: ResearchReport; onPrevious: (id: string) => void; restoreOpen: boolean;
  review?: ReviewedRevision; returnOrigin?: string;
  onOpenSource: (ref: RevisionSource["ref"], origin: string, index: number) => void;
}) {
  const [open, setOpen] = useState(restoreOpen);
  const [showAll, setShowAll] = useState(false);
  const targets = useMemo(() => open && previous && review ? reviewRevisionTargets(review, previous, report) : undefined, [open, previous, report, review]);
  const result = useMemo(() => targets?.result ?? (open && previous ? reportRevisionChanges(previous, report) : undefined), [open, previous, report, targets]);
  const numbers = useMemo(() => {
    if (!open || !previous || report.literatureComparison || previous.literatureComparison) return;
    const ids = (entry: ResearchReport) => entry.questionAppendix?.bodyPaperIds ?? entry.paperIds ?? [];
    const current = ids(report);
    if (ids(previous).some((id, index) => current[index] !== id)) return;
    return passageCitationChanges(reportBodyForAudit(previous.content), reportBodyForAudit(report.content));
  }, [open, previous, report]);
  const returningToOtherSource = Boolean(targets && returnOrigin?.startsWith("revision-source-") && !targets.sources.includes(returnOrigin));
  useEffect(() => { if (returningToOtherSource) setShowAll(true); }, [returningToOtherSource]);
  const filtered = !showAll && !returningToOtherSource ? targets : undefined;
  const writingChanges = useMemo(() => {
    const before = previous?.literatureComparison, after = report.literatureComparison;
    if (!open || !before || !after || before.comparisonId !== after.comparisonId) return [];
    const older = new Map(before.paragraphs?.map(row => [row.line, row]));
    return (after.paragraphs ?? []).flatMap(row => {
      const old = older.get(row.line);
      if (row.kind !== "writing" || old?.kind !== "writing" || old.sectionId !== row.sectionId || old.paragraphId !== row.paragraphId) return [];
      const diff = writingBasisChanges(old, row);
      return diff.cells.length || diff.judgment ? [{ row, diff }] : [];
    });
  }, [open, previous, report]);
  const displayed = (items: RevisionSource[], side: string) => items.map((source, position) => ({ ...source, origin: `revision-source-${side}-${position}` }))
    .filter((item) => !filtered || filtered.sources.includes(item.origin));
  const added = displayed(result?.addedSources ?? [], "new"), removed = displayed(result?.removedSources ?? [], "old");
  const blocks = (result?.changes ?? []).flatMap((change) => {
    const before = revisionLineRanges(change.before, change.oldLine, filtered?.before);
    const after = revisionLineRanges(change.after, change.newLine, filtered?.after);
    if (!before.length && !after.length) return [];
    // A single replaced sentence may lose its citation. Keep its counterpart visible.
    if (change.before.length === 1 && change.after.length === 1) {
      if (!before.length) before.push({ first: change.oldLine, lines: change.before });
      if (!after.length) after.push({ first: change.newLine, lines: change.after });
    }
    return [{ id: `${change.oldLine}-${change.newLine}`, before, after }];
  });
  function sourceRow({ ref, index, origin }: RevisionSource & { origin: string }) {
    return <div key={origin} className="py-1">
      <button type="button" className="secondary-action" data-report-origin={origin} onClick={() => onOpenSource(ref, origin, index)}>
        {ref.title} · 原文第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页</button>
      <p className="text-sm">{ref.anchor.quote}</p>
    </div>;
  }
  return <details className="space-y-3 border-t border-line/40 py-2" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary data-report-origin="revision-review">与上一版的差异</summary>
    {!previous && <p>当前课题中找不到这份报告的上一版。</p>}
    {previous && result && <>
      <div className="flex flex-wrap items-center gap-2">
        {targets && <p>本次复核 · {review?.ref.title || review?.ref.paperId} · 原依据第 {review && (review.ref.anchor.pageLabel || review.ref.anchor.pageIndex + 1)} 页</p>}
        <span>{filtered ? "相关正文与附录改动" : "正文与附录改动"} {blocks.length} 处</span>
        {targets && <button type="button" className="secondary-action" onClick={() => setShowAll(!showAll)}>{showAll ? "只看本次复核" : "查看完整差异"}</button>}
        <button type="button" className="secondary-action" onClick={() => onPrevious(previous.id)}>打开上一版报告</button>
      </div>
      {filtered && !blocks.length && !filtered.sources.length && <p>这次修订未找到与该问题或原文直接对应的改动。</p>}
      {!!numbers?.added.length && <p>本版新增引文编号　{numbers.added.map(n => `[${n}]`).join(" ")}</p>}
      {!!numbers?.removed.length && <p>本版移除引文编号　{numbers.removed.map(n => `[${n}]`).join(" ")}</p>}
      {!filtered && writingChanges.map(({ row, diff }) =>
        <section key={row.line} className="space-y-1 border-t border-line/30 py-2" aria-label="写作依据修订">
          <strong>{row.field} · 第 {row.line + 1} 行的比较依据</strong>
          <WritingBasisDiff changes={diff} labels={["上一版", "本版"]}
            references={[...(previous.literatureComparison?.references ?? []), ...(report.literatureComparison?.references ?? [])]} />
        </section>)}
      {blocks.map((block) => <section key={block.id} className="space-y-1 border-t border-line/30 py-2">
        <strong>{block.before.length && block.after.length ? "修改" : block.before.length ? "删除" : "新增"}</strong>
        {block.before.map(({ first, lines }) => <div key={first}><small>上一版 · {lineRange(first, lines.length)}</small>
          <p className="whitespace-pre-wrap break-words"><del>{lines.join("\n") || "（空行）"}</del></p></div>)}
        {block.after.map(({ first, lines }) => <div key={first}><small>本版 · {lineRange(first, lines.length)}</small>
          <p className="whitespace-pre-wrap break-words"><ins>{lines.join("\n") || "（空行）"}</ins></p></div>)}
      </section>)}
      {added.length > 0 && <section><h3>本版新增引用（{added.length}）</h3>{added.map(sourceRow)}</section>}
      {removed.length > 0 && <section><h3>本版移除引用（{removed.length}）</h3>{removed.map(sourceRow)}</section>}
      {!filtered && result.addedAbstracts.map(ref => <details key={abstractExcerptKey(ref)}>
        <summary>新增摘要依据 · {ref.title}</summary><AbstractExcerptView excerpt={ref} />
      </details>)}
      {!filtered && result.removedAbstracts.map(ref => <details key={abstractExcerptKey(ref)}>
        <summary>移除摘要依据 · {ref.title}</summary><AbstractExcerptView excerpt={ref} />
      </details>)}
    </>}
  </details>;
}
