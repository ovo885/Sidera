import { comparisonAnchorKey } from "./comparisonJudgments.ts";
import type { ComparisonEvidence, LiteratureComparison } from "./projectLiterature";

export const proposalGapLabels = {
  coverage: "当前资料覆盖不足",
  disagreement: "研究结论存在分歧",
  unanswered: "所列研究尚未回答",
} as const;

export type ProposalGap = {
  id: string; kind: keyof typeof proposalGapLabels; field: string; question: string;
  scope: string; nextStep: string; evidence: ComparisonEvidence[];
};

export function proposalGapOrigin(tableId: string, gapId: string) {
  return JSON.stringify([tableId, "proposal-gap", gapId]);
}

export function addCellGapEvidence(table: LiteratureComparison, paperId: string, field: string, gapId: string,
  excerpts: ComparisonEvidence[], newGap?: Pick<ProposalGap, "kind" | "question">): LiteratureComparison {
  const cell = table.rows[paperId]?.[field];
  if (!cell || !excerpts.length || !table.papers.some((paper) => paper.id === paperId)) return table;
  const bound = new Set(cell.evidence.map(comparisonAnchorKey));
  if (excerpts.some((ref) => ref.paperId !== paperId || !bound.has(comparisonAnchorKey(ref)))) return table;
  const gaps = table.proposalGaps ?? [];
  const existing = gaps.find((item) => item.id === gapId);
  const gap = existing ?? (newGap?.question.trim() ? {
    ...newGap, id: gapId, field, question: newGap.question.trim(), scope: "", nextStep: "", evidence: [],
  } : undefined);
  if (!gap || gap.field !== field) return table;
  const evidence = [...gap.evidence];
  const seen = new Set(evidence.map(comparisonAnchorKey));
  for (const ref of excerpts) {
    const key = comparisonAnchorKey(ref);
    if (!seen.has(key)) {
      evidence.push(ref);
      seen.add(key);
    }
  }
  if (evidence.length === gap.evidence.length) return table;
  const updated = { ...gap, evidence };
  return { ...table, proposalGaps: existing ? gaps.map((item) => item.id === gapId ? updated : item) : [...gaps, updated] };
}

export function proposalGapCoverage(kind: ProposalGap["kind"], paperCount: number) {
  if (kind === "disagreement" && paperCount < 2) return `分歧待核实，已选 ${paperCount} 篇原文`;
  return paperCount ? `已选 ${paperCount} 篇原文` : "待补原文";
}
