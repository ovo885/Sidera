import type { ResearchReport } from "../types";
import type { LiteratureComparison } from "./projectLiterature";
import { comparisonAnchorKey } from "./comparisonJudgments.ts";
import { comparisonEvidenceKey, comparisonReportEntries, reviseReportLine } from "./comparisonReportText.ts";
import { writingAttribution, writingGroupTitles, type WritingExcerpt, type WritingParagraph } from "./relatedWriting.ts";

export function pendingWritingReportUpdates(reports: ResearchReport[], tables: LiteratureComparison[]) {
  const parents = new Set(reports.map(report => report.parentReportId));
  const sources = new Map(tables.map(table => [table.id, table]));
  return reports.flatMap(report => {
    const snapshot = report.literatureComparison;
    if (parents.has(report.id) || !snapshot?.paragraphs?.some(row => row.kind === "writing")) return [];
    const table = sources.get(snapshot.comparisonId);
    if (!table) return [];
    return comparisonReportEntries(report, table).flatMap(entry => {
      const update = entry.writingUpdate;
      if (!update || update.pending.changed || update.missingBaseline || !update.sourceText) return [];
      return [{ report, line: entry.line, section: entry.field, text: entry.text }];
    });
  });
}

/** Reconcile by page anchor, since several paragraphs can share the same report reference. */
export function reviseWritingFromDraft(report: ResearchReport, table: LiteratureComparison, line: number, text: string,
  expected: WritingParagraph, verified: WritingExcerpt[]) {
  const snapshot = report.literatureComparison;
  const entry = comparisonReportEntries(report, table).find(item => item.line === line);
  const update = entry?.writingUpdate;
  if (!snapshot || !entry?.writing || !update || !update.sourceText || update.pending.changed || update.missingBaseline ||
    JSON.stringify(update.passage) !== JSON.stringify(expected)) throw Error("段落或比较依据已变化，请重新打开原写作段落核对。");
  const refs = new Map(verified.map(ref => [comparisonAnchorKey(ref), ref]));
  if (refs.size !== expected.evidence.length || expected.evidence.some(ref => {
    const checked = refs.get(comparisonAnchorKey(ref));
    return !checked || comparisonEvidenceKey(checked) !== comparisonEvidenceKey(ref) || checked.anchor.quote !== ref.anchor.quote;
  })) throw Error("本段引用与已核对的原文不一致，请重新选择。");

  const removals = new Set(entry.citations.filter(c => !refs.has(comparisonAnchorKey(snapshot.references[c.referenceIndex])))
    .map(c => c.offset));
  const evidence = update.added.map(ref => refs.get(comparisonAnchorKey(ref))!);
  const revision = reviseReportLine(report, line, text, new Map(), { table, evidence }, removals);
  const next = revision.literatureComparison;
  const attributions = update.passage.evidence.map(writingAttribution);
  next.paragraphs = next.paragraphs?.map(binding => binding.line === line && binding.kind === "writing" ? {
    ...binding, attributions, groupTitles: writingGroupTitles(attributions), judgment: update.passage.judgment, sourceText: update.sourceText,
  } : binding);
  const saved = comparisonReportEntries({ ...report, ...revision }).find(item => item.line === line);
  if (!saved?.writing || saved.citations.length !== refs.size || saved.citations.some(c => !refs.has(comparisonAnchorKey(next.references[c.referenceIndex])))) {
    throw Error("修订后的正文引用未能对应原段落。");
  }
  // A prior approval covered the old scientific claim, even when its wording stayed the same.
  for (const citation of saved.citations) delete next.claimReviews[`claim-${citation.offset}`];
  const bodyPaperIds = [...new Set(next.citations.map(c => next.references[c.referenceIndex].paperId))];
  const appendix = report.questionAppendix;
  return { ...revision, questionAppendix: appendix && { ...appendix, bodyPaperIds },
    paperIds: [...new Set([...bodyPaperIds, ...(appendix?.answers.flatMap(answer => answer.evidence.map(ref => ref.paperId)) ?? [])])] };
}
