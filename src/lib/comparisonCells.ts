import type { ComparisonEvidence } from "./projectLiterature";
import type { AbstractExcerpt } from "./comparisonAbstracts";

export const tableRoleLabels = { value: "表值", row: "行标题", column: "列标题", unit: "单位", note: "表注" } as const;
export type TableExcerptRole = keyof typeof tableRoleLabels;

export function tableEvidencePrefix(ref: ComparisonEvidence) {
  const labels = ref.tableRoles?.map((role) => tableRoleLabels[role]).filter(Boolean).join("、");
  return labels ? `${labels} · ` : "";
}

export const reproductionFields = ["数据集或样本", "数据划分", "基线", "实验条件", "实验参数", "指标", "代码或补充材料"];

export function reproductionEvidenceOrigin(tableId: string, paperId: string, field: string) {
  return JSON.stringify(["reproduction-evidence", tableId, paperId, field]);
}

export const materialLabels = {
  "": "未核对",
  "full-text": "有全文证据",
  abstract: "仅依据摘要",
  missing: "所读材料未提供",
  incomparable: "实验口径不同",
  note: "用户笔记",
  experiment: "本课题实验",
} as const;

export type ProjectMeasurement = { value?: string; unit?: string; conditions?: string; record?: string };

export type ComparisonCell = {
  value: string;
  material: keyof typeof materialLabels;
  evidence: ComparisonEvidence[];
  editionLinks?: { original: string; revised: string }[];
  abstractExcerpts?: AbstractExcerpt[];
  unit?: string;
  conditions?: string;
  experiment?: ProjectMeasurement;
};

export function hasComparisonMaterial(cell?: ComparisonCell) {
  return !!cell && !!(cell.value.trim() || cell.material || cell.evidence.length || cell.abstractExcerpts?.length || cell.conditions?.trim() || cell.unit?.trim());
}

export function comparisonMaterialLabel(cell?: ComparisonCell) {
  if (cell?.abstractExcerpts?.length && cell.evidence.length && (cell.material === "abstract" || cell.material === "full-text")) return "全文与摘要依据";
  return cell?.material === "full-text" && !cell.evidence.length
    ? "全文依据待绑定" : materialLabels[cell?.material ?? ""];
}
