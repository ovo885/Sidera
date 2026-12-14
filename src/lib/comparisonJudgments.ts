import type { ComparisonCell, ComparisonEvidence, LiteratureComparison } from "./projectLiterature";

export const comparabilityLabels = {
  "": "待判断",
  comparable: "可直接比较",
  conditional: "仅在指定条件下可比",
  separate: "应分别报告",
  insufficient: "材料不足",
} as const;

export type ComparisonJudgment = {
  assessment: keyof typeof comparabilityLabels;
  text: string;
  evidence: ComparisonEvidence[];
  contextFields?: string[];
  /** The judged field is the source for references without an override. */
  evidenceFields?: Record<string, string>;
};

export const emptyJudgment: ComparisonJudgment = { assessment: "", text: "", evidence: [] };

export function comparisonConditionRows(table: LiteratureComparison, fields: string[]) {
  return fields.flatMap(field => {
    const cells = table.papers.map(paper => table.rows[paper.id]?.[field]);
    return (["value", "unit", "conditions"] as const).flatMap(part => {
      const groups = new Map<string, number[]>();
      const missing: number[] = [];
      cells.forEach((cell, index) => {
        const value = cell?.material === "missing" || cell?.material === "experiment"
          ? "" : cell?.[part]?.trim().replace(/\s+/gu, " ") ?? "";
        if (!value) { missing.push(index); return; }
        const members = groups.get(value) ?? [];
        members.push(index);
        groups.set(value, members);
      });
      if (part !== "value" && !groups.size) return [];
      const label = part === "value" ? field : `${field} · ${part === "unit" ? "原始单位" : "适用条件"}`;
      const coverage = [
        groups.size > 1 ? `${groups.size} 种写法` : cells.length - missing.length > 1 ? "已填文字相同" : "",
        missing.length ? `${missing.length} 篇待核对` : "",
      ].filter(Boolean).join(" · ");
      return [{ field, part, label, cells, groups, missing, coverage }];
    });
  });
}

export function judgmentDraftText(table: LiteratureComparison, field: string) {
  const sources = judgmentEvidence(table, field);
  const selectedByField = new Map<string, Set<string>>();
  for (const ref of sources.selected) {
    const from = sources.evidenceFields[comparisonAnchorKey(ref)] ?? field;
    const papers = selectedByField.get(from) ?? new Set<string>();
    papers.add(ref.paperId);
    selectedByField.set(from, papers);
  }
  const sentences: string[] = [];
  for (const [name, ids] of selectedByField) {
    const entries: string[] = [];
    for (const paper of table.papers) {
      if (!ids.has(paper.id)) continue;
      const cell = table.rows[paper.id]?.[name];
      if (!cell || cell.material !== "full-text") continue;
      const value = cell.value.trim() ? [cell.value.trim(), cell.unit?.trim()].filter(Boolean).join(" ") : "";
      const conditions = cell.conditions?.trim();
      if (!value && !conditions) continue;
      const wording = [value, conditions].filter(Boolean).join("，");
      entries.push(`《${paper.title}》记录了${wording}`);
    }
    if (entries.length >= 2) sentences.push(`就${name}而言，${entries.join("，")}。`);
  }
  return sentences.join("\n");
}

export function comparisonAnchorKey(ref: ComparisonEvidence) {
  return JSON.stringify([ref.paperId, ref.anchor.documentVersionId, ref.anchor.documentSha256, ref.anchor.id, ref.anchor.quoteSha256]);
}

export function revisedCellExcerpts(cell: ComparisonCell | undefined, original: ComparisonEvidence) {
  if (!cell?.editionLinks?.length) return [];
  const key = comparisonAnchorKey(original);
  const targets = new Set(cell.editionLinks.filter(link => link.original === key).map(link => link.revised));
  return cell.evidence.filter(ref => ref.paperId === original.paperId && ref.anchor.documentVersionId !== original.anchor.documentVersionId
    && ref.anchor.documentSha256 !== original.anchor.documentSha256 && targets.has(comparisonAnchorKey(ref)));
}

function availableFieldEvidence(table: LiteratureComparison, field: string) {
  const available = new Map<string, ComparisonEvidence>();
  for (const paper of table.papers) {
    for (const ref of table.rows[paper.id]?.[field]?.evidence ?? []) {
      if (ref.paperId !== paper.id || !ref.anchor.quote.trim()) continue;
      const key = comparisonAnchorKey(ref);
      if (!available.has(key)) available.set(key, ref);
    }
  }
  return available;
}

export function judgmentEvidence(table: LiteratureComparison, field: string, selection?: ComparisonEvidence[]) {
  // An explicit selection belongs to one field (for example a proposal gap).
  const entry = selection === undefined ? table.judgments?.[field] : undefined;
  const fields = [...new Set([field, ...(entry?.contextFields ?? [])])];
  const byField = new Map(fields.map((name) => [name, availableFieldEvidence(table, name)]));
  const evidenceFields: Record<string, string> = {};
  const selected: ComparisonEvidence[] = [], detached: ComparisonEvidence[] = [];
  const seen = new Set<string>();
  for (const ref of selection ?? entry?.evidence ?? []) {
    const key = comparisonAnchorKey(ref);
    if (seen.has(key)) continue;
    seen.add(key);
    const sourceField = entry?.evidenceFields?.[key] ?? field;
    const bound = byField.get(sourceField)?.get(key);
    if (bound) {
      selected.push(bound);
      if (sourceField !== field) evidenceFields[key] = sourceField;
    } else detached.push(ref);
  }
  return { available: byField.get(field)!, byField, evidenceFields, selected, detached,
    paperCount: new Set(selected.map((ref) => ref.paperId)).size };
}

export function selectFieldEvidence(table: LiteratureComparison, field: string, selection: ComparisonEvidence[], ref: ComparisonEvidence, checked: boolean) {
  const key = comparisonAnchorKey(ref);
  if (!checked) return selection.filter((item) => comparisonAnchorKey(item) !== key);
  const bound = availableFieldEvidence(table, field).get(key);
  return !bound || selection.some((item) => comparisonAnchorKey(item) === key) ? selection : [...selection, bound];
}

export function selectJudgmentEvidence(table: LiteratureComparison, field: string, sourceField: string,
  previous: ComparisonJudgment, ref: ComparisonEvidence, checked: boolean): ComparisonJudgment {
  const key = comparisonAnchorKey(ref);
  if (checked && field !== sourceField && !previous.contextFields?.includes(sourceField)) return previous;
  if (!checked && (previous.evidenceFields?.[key] ?? field) !== sourceField) return previous;
  const evidence = selectFieldEvidence(table, sourceField, previous.evidence, ref, checked);
  if (evidence === previous.evidence || evidence.length === previous.evidence.length) return previous;
  const evidenceFields = { ...previous.evidenceFields };
  if (checked && sourceField !== field) evidenceFields[key] = sourceField;
  else delete evidenceFields[key];
  return { ...previous, evidence, evidenceFields: Object.keys(evidenceFields).length ? evidenceFields : undefined };
}

export function includeJudgmentSources(table: LiteratureComparison, field: string, sourceField: string, previous: ComparisonJudgment) {
  if (sourceField !== field && !previous.contextFields?.includes(sourceField)) return previous;
  const seen = new Set(previous.evidence.map(comparisonAnchorKey));
  const evidence = [...previous.evidence];
  const evidenceFields = { ...previous.evidenceFields };
  for (const [key, ref] of availableFieldEvidence(table, sourceField)) {
    if (seen.has(key)) continue;
    evidence.push(ref);
    if (sourceField !== field) evidenceFields[key] = sourceField;
  }
  return { ...previous, evidence, evidenceFields: Object.keys(evidenceFields).length ? evidenceFields : undefined };
}

export function judgmentOrigin(tableId: string, field: string) {
  return JSON.stringify([tableId, "cross-paper", field]);
}

export function changeJudgment(table: LiteratureComparison, field: string,
  change: (previous: ComparisonJudgment, latest: LiteratureComparison) => ComparisonJudgment): LiteratureComparison {
  const previous = table.judgments?.[field] ?? emptyJudgment;
  const next = change(previous, table);
  if (next === previous) return table;
  const judgments = { ...table.judgments };
  if (next.assessment || next.text || next.evidence.length || next.contextFields?.length) judgments[field] = next;
  else delete judgments[field];
  return { ...table, judgments };
}

export function judgmentCoverage(paperCount: number, detachedCount: number) {
  const coverage = paperCount < 2 ? `跨论文依据待补，已选 ${paperCount} 篇原文` : `已选 ${paperCount} 篇原文`;
  return detachedCount ? `${coverage}，${detachedCount} 条原选择已移出该字段` : coverage;
}
