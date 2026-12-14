import { diffArrays } from "diff";
import type { ResearchReport } from "../types";
import { comparisonAnchorKey } from "./comparisonJudgments";
import { abstractExcerptKey, reportAbstractLinks } from "./comparisonAbstracts";
import { reportClaimLinks } from "./literatureFollowUp";
import type { ComparisonEvidence, VersionEvidenceReview } from "./projectLiterature";
import { reportAnswerLayout, reportBodyWithAnswers } from "./reportAnswers";

type TextChange = { oldLine: number; newLine: number; before: string[]; after: string[] };
export type RevisionSource = { ref: ComparisonEvidence & { title: string }; index: number };

function citedSources(report: ResearchReport) {
  const sources = new Map<string, RevisionSource>();
  for (const { reference, referenceIndex } of reportClaimLinks(report)) {
    sources.set(comparisonAnchorKey(reference), { ref: reference, index: referenceIndex });
  }
  for (const answer of report.questionAppendix?.answers ?? []) {
    answer.evidence.forEach((ref, index) => sources.set(comparisonAnchorKey(ref), { ref, index }));
  }
  return sources;
}

export function reportRevisionChanges(previous: ResearchReport, current: ResearchReport) {
  const lines = (report: ResearchReport) => {
    const text = reportBodyWithAnswers(report).replace(/\r\n?/g, "\n");
    return text ? text.split("\n") : [];
  };
  const changes: TextChange[] = [];
  let oldLine = 1, newLine = 1, block: TextChange | undefined;
  for (const part of diffArrays(lines(previous), lines(current))) {
    if (part.added || part.removed) {
      if (!block) {
        block = { oldLine, newLine, before: [], after: [] };
        changes.push(block);
      }
      if (part.added) block.after = part.value;
      else block.before = part.value;
    } else block = undefined;
    if (!part.added) oldLine += part.count;
    if (!part.removed) newLine += part.count;
  }
  const oldSources = citedSources(previous), newSources = citedSources(current);
  const oldAbstracts = new Map(reportAbstractLinks(previous).map(link => [abstractExcerptKey(link.reference), link.reference]));
  const newAbstracts = new Map(reportAbstractLinks(current).map(link => [abstractExcerptKey(link.reference), link.reference]));
  return {
    changes,
    addedAbstracts: [...newAbstracts].filter(([key]) => !oldAbstracts.has(key)).map(([, ref]) => ref),
    removedAbstracts: [...oldAbstracts].filter(([key]) => !newAbstracts.has(key)).map(([, ref]) => ref),
    addedSources: [...newSources].filter(([key]) => !oldSources.has(key)).map(([, source]) => source),
    removedSources: [...oldSources].filter(([key]) => !newSources.has(key)).map(([, source]) => source),
  };
}

export type ReviewedRevision = Pick<VersionEvidenceReview, "ref" | "revisedVersionId" | "container" | "id">;

export type RevisionLines = { first: number; lines: string[] };
export function revisionLineRanges(lines: string[], first: number, selected?: ReadonlySet<number>): RevisionLines[] {
  if (!selected) return lines.length ? [{ first, lines }] : [];
  const ranges: RevisionLines[] = [];
  for (const [index, line] of lines.entries()) {
    const number = first + index;
    if (!selected.has(number)) continue;
    const previous = ranges[ranges.length - 1];
    if (previous && previous.first + previous.lines.length === number) previous.lines.push(line);
    else ranges.push({ first: number, lines: [line] });
  }
  return ranges;
}

export function reviewRevisionTargets(review: ReviewedRevision, previous: ResearchReport, current: ResearchReport) {
  const result = reportRevisionChanges(previous, current);
  const original = comparisonAnchorKey(review.ref);
  const matches = (ref: ComparisonEvidence) => ref.paperId === review.ref.paperId
    && (ref.anchor.documentVersionId === review.revisedVersionId || comparisonAnchorKey(ref) === original);
  function relatedLines(report: ResearchReport) {
    const layout = reportAnswerLayout(report);
    const lineStarts = new Map([[0, 1]]);
    for (const newline of layout.text.matchAll(/\r\n?|\n/g)) lineStarts.set(newline.index + newline[0].length, lineStarts.size + 1);
    const selected = new Set<number>();
    for (const claim of reportClaimLinks(report)) {
      if (!matches(claim.reference)) continue;
      const offset = claim.start < layout.insertionOffset ? claim.start : claim.start + layout.text.length - report.content.length;
      const line = lineStarts.get(offset);
      if (line !== undefined) selected.add(line);
    }
    for (const { answer, first, last } of layout.ranges) {
      if (!(review.container === "question" && answer.questionId === review.id) && !answer.evidence.some(matches)) continue;
      for (let line = first; line <= last; line++) selected.add(line);
    }
    return selected;
  }
  const sources = [...result.addedSources.flatMap(({ ref }, i) => matches(ref) ? [`revision-source-new-${i}`] : []),
    ...result.removedSources.flatMap(({ ref }, i) => matches(ref) ? [`revision-source-old-${i}`] : [])];
  return { result, before: relatedLines(previous), after: relatedLines(current), sources };
}
