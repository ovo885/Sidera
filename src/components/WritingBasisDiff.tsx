import { describeWritingCell, type writingBasisChanges, type WritingExcerpt } from "../lib/relatedWriting";
import { comparisonAnchorKey } from "../lib/comparisonJudgments";

export function WritingBasisDiff({ changes, references, labels }: {
  changes: ReturnType<typeof writingBasisChanges>; references: WritingExcerpt[]; labels: [string, string];
}) {
  if (!changes.cells.length && !changes.judgment) return null;
  const titles = new Map(references.map(ref => [comparisonAnchorKey(ref), ref.title]));
  const judgment = changes.judgment;
  return <div className="space-y-2 text-sm">
    {changes.cells.map(({ key, before, after }) => <div key={key}>
      <strong>{titles.get(key) ?? "比较项"}</strong>
      <p>{labels[0]} · {describeWritingCell(before)}</p>
      <p>{labels[1]} · {describeWritingCell(after)}</p>
    </div>)}
    {judgment && (judgment.before?.text === judgment.after?.text
      ? <p>跨论文判断采用的原文有变化。</p>
      : <div>
        <p>{labels[0]}判断 · {judgment.before?.text || "未记录"}</p>
        <p>{labels[1]}判断 · {judgment.after?.text || "未关联"}</p>
      </div>)}
  </div>;
}
