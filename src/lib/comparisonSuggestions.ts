import type { ComparisonCell, ComparisonEvidence } from "./projectLiterature";

export type ComparisonSuggestion = { value: string; unit?: string; conditions: string; evidence: ComparisonEvidence };

const patients = /patients?\b|[名位例](?:患者|病人)/u;
const participants = /participants?\b|attendees?\b|[名位](?:参与者|参会者|与会者)/u;
const subjects = /subjects?\b|[名位]受试者/u;
const datasets = /datasets?\b|个数据集/u;
const samples = /samples?\b|observations?\b|cases?\b|(?:个|份)?样本|例病例/u;
const checklistItems = /items?\b|(?:个|项)?条目|(?:个)?清单项/u;
export const comparisonCountUnits = { patients, participants, subjects, datasets, samples, checklistItems };
const sampleUnits = [samples, patients, participants, subjects];
const countFields: [RegExp, RegExp[]][] = [
  [/患者|病人|\bpatients?\b/iu, [patients]],
  [/参与|参会|与会|\b(?:participants?|attendees?)\b/iu, [participants]],
  [/受试者|\bsubjects?\b/iu, [subjects]],
  [/数据集|\bdatasets?\b/iu, [datasets]],
  [/样本|\bsamples?\b/iu, sampleUnits],
  [/条目|清单项|\b(?:items?|checklist)\b/iu, [checklistItems]],
];

function countPattern(field: string) {
  if (!/样本|数量|人数|例数|规模|数据集数|条目数|清单项数|\b(?:samples?|population|count|number|size)\b/iu.test(field)) return;
  const specific = countFields.filter(([name]) => name.test(field)).flatMap(([, units]) => units);
  const defaultUnits = /人数/u.test(field) ? [patients, participants, subjects] : [...sampleUnits, datasets];
  const units = specific.length ? specific : defaultUnits;
  const number = String.raw`\d+(?:,\d{3})*(?:\s*(?:[-–—~～]|至|到|\bto\b)\s*\d+(?:,\d{3})*)?`;
  const unitPattern = [...new Set(units.map((unit) => unit.source))].join("|");
  return new RegExp(String.raw`(?<![\d.,A-Za-z_第])(?<![A-Za-z][-‐‑])(${number})\s*[-‐‑]?\s*(${unitPattern})`, "giu");
}

export function comparisonSuggestions(field: string, paperId: string, references: ComparisonEvidence[]) {
  const counts = countPattern(field);
  const phrases: Record<string, RegExp> = {
    方法: /方法|模型|算法|采用|\b(method|model|algorithm|approach|using)\b/iu,
    实验条件: /条件|协议|划分|测试集|训练集|\b(protocol|split|condition|trained|evaluated|evaluates|dataset)\b/iu,
    指标: /指标|准确率|召回率|\b(accuracy|precision|recall|F1|AUROC|RMSE)\b/iu,
    结果: /结果|提升|下降|\b(result|achieved|improved|decreased|outperformed)\b/iu,
    局限: /局限|限制|尚未|\b(limitations?|limited|unclear)\b/iu,
  };
  const seen = new Set<string>(), proposals: ComparisonSuggestion[] = [];
  for (const evidence of references) {
    if (evidence.paperId !== paperId || !evidence.anchor?.documentVersionId || !evidence.anchor.quote?.trim()) continue;
    const quote = evidence.anchor.quote.trim();
    const add = (value: string, unit?: string) => {
      const key = JSON.stringify([evidence.id, evidence.anchor.documentVersionId, value, unit]);
      if (seen.has(key)) return;
      seen.add(key); proposals.push({ evidence, value, unit, conditions: quote });
    };
    if (counts) {
      for (const match of quote.matchAll(counts)) {
        const prefix = quote.slice(0, match.index);
        const suffix = quote.slice(match.index + match[0].length);
        if (/(?:at least|at most|more than|less than|over|under|approximately|about|至少|至多|最多|超过|少于|约|[<>≥≤~～])\s*$/iu.test(prefix)
            || /^\s*(?:以上|以下|左右)/u.test(suffix)) add(quote);
        else add(match[1], match[2]);
      }
    }
    if ((!counts && (phrases[field]?.test(quote) || quote.toLowerCase().includes(field.toLowerCase()))) ||
        (field === "数据集或样本" && /数据集|\bdatasets?\b/iu.test(quote))) add(quote);
  }
  return proposals;
}

export function applyComparisonSuggestion(cell: ComparisonCell, proposal: ComparisonSuggestion): ComparisonCell {
  if (cell.value.trim() || !["", "missing", "full-text"].includes(cell.material)) return cell;
  return { ...cell, value: proposal.value, unit: cell.unit || proposal.unit,
    conditions: cell.conditions || (proposal.conditions !== proposal.value ? proposal.conditions : undefined),
    material: "full-text", evidence: cell.evidence.some((e) => e.id === proposal.evidence.id) ? cell.evidence : [...cell.evidence, proposal.evidence] };
}
