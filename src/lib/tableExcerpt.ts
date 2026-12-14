import { comparisonAnchorKey } from "./comparisonJudgments.ts";
import { tableRoleLabels, type TableExcerptRole } from "./comparisonCells.ts";
import { addReadingExcerpt, type ComparisonEvidence, type EvidenceGroup, type LiteratureComparison } from "./projectLiterature.ts";

export { tableRoleLabels, type TableExcerptRole } from "./comparisonCells.ts";
export type TableExcerptParts<T> = Partial<Record<TableExcerptRole, T>>;
export type TableExcerptGroup = EvidenceGroup & { tableParts: TableExcerptParts<string> };
export const tableRoles = Object.keys(tableRoleLabels) as TableExcerptRole[];

export function makeTableExcerpt(id: string, parts: TableExcerptParts<ComparisonEvidence>): TableExcerptGroup | undefined {
  if (!parts.value) return;
  const keys: TableExcerptParts<string> = {};
  const byKey = new Map<string, ComparisonEvidence>();
  for (const role of tableRoles) {
    const ref = parts[role];
    if (!ref) continue;
    const key = comparisonAnchorKey(ref);
    keys[role] = key;
    byKey.set(key, ref);
  }
  const title = [parts.row, parts.column, parts.value].filter((ref) => !!ref)
    .map((ref) => ref.anchor.quote.trim().replace(/\s+/gu, " ")).join(" · ").slice(0, 200);
  return { id, title, note: "", evidence: [...byKey.values()], tableParts: keys };
}

export function sameTableParts(a?: TableExcerptParts<string>, b?: TableExcerptParts<string>) {
  return !!a?.value && !!b?.value && tableRoles.every((role) => a[role] === b[role]);
}

export function rolesForTableRef(parts: TableExcerptParts<string>, ref: ComparisonEvidence) {
  const key = comparisonAnchorKey(ref);
  return tableRoles.filter((role) => parts[role] === key);
}

export function removeGroupRef(group: EvidenceGroup, ref: ComparisonEvidence): EvidenceGroup {
  const key = comparisonAnchorKey(ref);
  const evidence = group.evidence.filter((entry) => comparisonAnchorKey(entry) !== key);
  if (!group.tableParts) return { ...group, evidence };
  const parts = { ...group.tableParts };
  for (const role of rolesForTableRef(parts, ref)) delete parts[role];
  return { ...group, evidence, tableParts: parts.value ? parts : undefined };
}

export function fillFromTableExcerpt(table: LiteratureComparison, field: string, keys: TableExcerptParts<string>, refs: ComparisonEvidence[]) {
  const byKey = new Map(refs.map((ref) => [comparisonAnchorKey(ref), ref]));
  const value = keys.value && byKey.get(keys.value);
  if (!value) throw Error("找不到指定的表值，请重新选择原文。");
  const parts: TableExcerptParts<ComparisonEvidence> = {};
  let next = table;
  for (const role of tableRoles) {
    const key = keys[role];
    if (!key) continue;
    const ref = byKey.get(key);
    if (!ref || ref.paperId !== value.paperId || ref.anchor.documentVersionId !== value.anchor.documentVersionId
      || ref.anchor.documentSha256 !== value.anchor.documentSha256) throw Error("表值和上下文需要来自同一篇论文的同一版本。");
    parts[role] = ref;
    next = addReadingExcerpt(next, field, ref, "citation-only");
  }
  const paperId = value.paperId;
  const row = next.rows[paperId];
  const cell = row[field]!;
  const evidence = cell.evidence.map((ref) => {
    const roles = rolesForTableRef(keys, ref);
    if (roles.every((role) => ref.tableRoles?.includes(role))) return ref;
    return { ...ref, tableRoles: [...new Set([...(ref.tableRoles ?? []), ...roles])] };
  });
  const canFill = !cell.value.trim() && ["", "missing", "full-text"].includes(cell.material);
  const conditions = (["row", "column", "note"] as const).filter((role) => parts[role])
    .map((role) => `${tableRoleLabels[role]}「${parts[role]!.anchor.quote.trim()}」`).join(" · ");
  const filled = canFill ? {
    value: value.anchor.quote, material: "full-text" as const,
    ...(!cell.unit?.trim() && parts.unit && { unit: parts.unit.anchor.quote.trim() }),
    ...(!cell.conditions?.trim() && conditions && { conditions }),
  } : {};
  if (!canFill && evidence.every((ref, i) => ref === cell.evidence[i])) return next;
  return { ...next, rows: { ...next.rows, [paperId]: { ...row, [field]: { ...cell, ...filled, evidence } } } };
}
