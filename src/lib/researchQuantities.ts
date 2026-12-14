import { comparisonCountUnits } from "./comparisonSuggestions.ts";

const units = {
  ...comparisonCountUnits,
  points: /percentage\s+points?\b|(?:个)?百分点/u,
  percent: /%|percent(?:age)?\b/u,
  milliseconds: /ms\b|milliseconds?\b|毫秒/u,
  seconds: /s\b|sec(?:onds?)?\b|秒/u,
  minutes: /min(?:utes?)?\b|分钟/u,
  hours: /h(?:ours?|rs?)?\b|小时/u,
  days: /days?\b|天/u,
  weeks: /weeks?\b|周/u,
  months: /months?\b|个月/u,
  milligrams: /mg\b|毫克/u,
  grams: /g\b|grams?\b|克/u,
  kilograms: /kg\b|kilograms?\b|千克|公斤/u,
  milliliters: /ml\b|millilit(?:er|re)s?\b|毫升/u,
  millimetersHg: /mm\s*hg\b|毫米汞柱/u,
  millimeters: /mm\b|millimet(?:er|re)s?\b|毫米/u,
  centimeters: /cm\b|centimet(?:er|re)s?\b|厘米/u,
  studies: /studies\b|study\b|项研究/u,
  papers: /papers?\b|articles?\b|篇(?:文献|论文|文章)/u,
};
const limits = {
  atLeast: /≥|>=|至少|不少于|不低于|at least|no fewer than|not less than/u,
  atMost: /≤|<=|至多|最多|不超过|不高于|at most|no more than|up to/u,
  above: />|超过|高于|多于|more than|greater than|over/u,
  below: /<|小于|不足|低于|少于|less than|fewer than|under/u,
  approximate: /约为?|大约|接近|近似|大概|≈|~|about|around|approximately|roughly/u,
};
function alternatives(patterns: Record<string, RegExp>) {
  return Object.values(patterns).map(pattern => pattern.source).join("|");
}
function classifier(patterns: Record<string, RegExp>) {
  const entries = Object.entries(patterns).map(([id, pattern]) => ({ id, match: new RegExp(`^(?:${pattern.source})$`, "iu") }));
  return (value?: string) => value && entries.find(option => option.match.test(value))?.id;
}
const unitName = classifier(units), limitName = classifier(limits);
const number = String.raw`[+\-−]?(?:\d+(?:,\d{3})*(?:\.\d+)?|\.\d+)`;
const unit = alternatives(units);
const quantity = new RegExp(String.raw`(?<![A-Za-z0-9_.第])(?:(${alternatives(limits)})\s*)?` +
  String.raw`(?:(${number})\s*(${unit})?\s*([-–—~至到±]|to\b)\s*)?(${number})\s*[-‐‑]?\s*(${unit})(以上|以下|左右)?`, "giu");
const statistic = new RegExp(String.raw`(?<![A-Za-z0-9_])(p(?:[- ]?value|值)?|n|rr|or|hr|auc|r|f1)\s*(<=|>=|[=<>≤≥])\s*(${number})(?![A-Za-z0-9_]|\.\d|\s*%)`, "giu");
const intervalName = String.raw`(?:置信区间|可信区间|\b(?:CI|CrI|confidence\s+interval|credible\s+interval)\b)`;
const interval = new RegExp(String.raw`(?:(\d+(?:\.\d+)?)\s*%\s*)?(${intervalName})\s*(?:为|是|:|,|=|of)?\s*[\[(]?\s*` +
  String.raw`(${number})\s*(${unit})?\s*(?:至|到|to\b|[-−–—~,])\s*(${number})(?!\d|\.\d)(?:\s*(${unit}))?[\])]?`, "giu");
const intervalLabel = new RegExp(String.raw`^\s*${intervalName}`, "iu");
const uncertainty = new RegExp(String.raw`(?<![\w.])(${number})\s*±\s*(${number})(?!\d|\.\d|\s*(?:${unit}))`, "giu");

function normalizeNumber(value: string) {
  return value.replaceAll(",", "").replace("−", "-").replace(/^\+/u, "").replace(/^(?=-?\.)-?/u, sign => `${sign}0`)
    .replace(/(\.\d*?)0+$/u, "$1").replace(/\.$/u, "");
}

/** Match literal quantities, keeping ranges, uncertainty and inequalities distinct from standalone values. */
export function researchQuantities(input: string) {
  const result = new Map<string, string>();
  // Keep the level and both bounds together. A level alone cannot verify a claimed interval.
  const text = input.normalize("NFKC").replace(/百分之\s*(\d+(?:\.\d+)?)/gu, "$1%")
    .replace(/&lt;/gu, "<").replace(/&gt;/gu, ">")
    .replace(interval, (raw, level, label, low, lowUnit, high, highUnit) => {
      const kind = /可信|cri\b|credible/iu.test(label) ? "credible" : "confidence";
      const key = [kind, level && normalizeNumber(level), normalizeNumber(low), unitName(lowUnit || highUnit),
        normalizeNumber(high), unitName(highUnit || lowUnit)];
      result.set(JSON.stringify(key), raw.trim());
      return " ";
    });
  for (const match of text.matchAll(quantity)) {
    const [raw, prefix, first, firstUnit, separator, last, lastUnit, suffix] = match;
    const relation = limitName(prefix) || (suffix === "以上" ? "atLeast" : suffix === "以下" ? "atMost" : suffix ? "approximate" : "");
    const values = first ? [normalizeNumber(first), unitName(firstUnit || lastUnit), separator === "±" ? "±" : "range"] : [];
    const ending = text.slice(match.index! + raw.length);
    const levelOnly = unitName(lastUnit) === "percent" && intervalLabel.test(ending);
    const key = JSON.stringify([relation, ...values, normalizeNumber(last), levelOnly ? "confidence" : unitName(lastUnit)]);
    result.set(key, raw.trim());
  }
  for (const [raw, name, relation, value] of text.matchAll(statistic)) {
    const statisticName = /^p/iu.test(name) ? "p" : name.toLowerCase();
    result.set(JSON.stringify([statisticName, relation.replace("<=", "≤").replace(">=", "≥"), normalizeNumber(value)]), raw);
  }
  for (const [raw, mean, spread] of text.matchAll(uncertainty)) {
    result.set(JSON.stringify(["±", normalizeNumber(mean), normalizeNumber(spread)]), raw);
  }
  return result;
}

export function compareQuantities(quantities: Map<string, string>, sources: { label: string; values: Map<string, string> }[]) {
  return [...quantities].map(([key, value]) => ({
    value, matches: sources.filter(source => source.values.has(key)).map(source => source.label),
  }));
}
