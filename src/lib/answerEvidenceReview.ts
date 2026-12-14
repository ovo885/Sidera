import type { SideraAnswerEntityReference, SideraAssistantMessage } from "./sideraFocus";
import { compareQuantities, researchQuantities } from "./researchQuantities.ts";

const indices = String.raw`\d+(?:\s*[,，、]\s*\d+)*`;
const marker = String.raw`(?:\[\[${indices}\]\]|\[${indices}\](?!\()|【${indices}】)`;
const cluster = new RegExp(String.raw`${marker}(?:[ \t]*[,，、]?[ \t]*${marker})*`, "gu");
const trailingMarkers = new RegExp(String.raw`([。！？；.!?;])([ \t]*)(${cluster.source})`, "gu");
const endsWithCitation = new RegExp(`${marker}\\s*$`, "u");
const reportingVerb = /^(?:报告|发现|指出|认为|显示|表明|给出|采用|纳入|观察到|reports?\b|found\b|shows?\b)/iu;

function attachTrailingCitations(raw: string, stop: string, space: string, refs: string, offset: number, prose: string) {
  const rest = prose.slice(offset + raw.length);
  const following = rest.split(/[。！？；!?;\r\n]|\.\s/u, 1)[0].trim();
  if (following) {
    // A marker between sentences can introduce the next study. An uncited first
    // sentence followed by a separately cited result uses the postposed form.
    if (!endsWithCitation.test(following) || reportingVerb.test(following)) return raw;
    const previous = prose.slice(0, offset).split(/[。！？；!?;\r\n]|\.\s/u).at(-1) ?? "";
    if (previous.match(cluster)) return raw;
  }
  return `${space}${refs}${stop} `;
}

function clauseStarts(sentence: string, markers: RegExpMatchArray[]) {
  const starts = [0];
  let previousIsPrefix = false;
  for (const [index, match] of markers.entries()) {
    const previous = markers[index - 1];
    const start = previous ? previous.index! + previous[0].length : 0;
    const gap = sentence.slice(start, match.index);
    const comma = Math.max(gap.lastIndexOf("，"), gap.lastIndexOf(","), gap.lastIndexOf("、"));
    const introduction = gap.slice(comma + 1).replace(/^[\s>*#-]+/u, "").trim();
    const after = sentence.slice(match.index! + match[0].length).trimStart();
    const prefix = !introduction || /^(?:(?:根据|据|而|另据)?(?:这项|该)?(?:研究|文献|论文|试验|实验|报告)|据|根据|study|reference|in)$/iu.test(introduction)
      || (reportingVerb.test(after) && !/\d/u.test(introduction));
    if (previous) {
      // For “研究[1]报告…，研究[2]报告…” the comma divides the claims.
      // For “…[1]，…[2]” the first citation itself terminates the claim.
      if ((prefix || previousIsPrefix) && comma >= 0) starts.push(start + comma + 1);
      else starts.push(previousIsPrefix ? match.index! : start);
    }
    previousIsPrefix = prefix;
  }
  return starts;
}

function citedClauses(markdown: string) {
  const prose = markdown.replace(/```[\s\S]*?```|`[^`\n]*`|\[[^\]\n]*\]\([^\n)]*\)/gu, " ")
    .replace(/((?:\bCI|\bCrI|置信区间|可信区间|confidence interval|credible interval)\s*[:：,，]?\s*)\[(\d+\s*[,，]\s*\d+)\]/giu, "$1($2)")
    .replace(trailingMarkers, attachTrailingCitations);
  return prose.split(/(?<=[。！？；!?;])\s*|(?<=\.)\s+|\r?\n/gu).flatMap(sentence => {
    const markers = [...sentence.matchAll(cluster)];
    const starts = clauseStarts(sentence, markers);
    return markers.flatMap((match, index) => {
      const clause = sentence.slice(starts[index], starts[index + 1]).replace(/^[\s,，、]+|[\s,，、]+$/gu, "");
      const text = clause.replace(cluster, "").replace(/[*_]/gu, "").trim();
      const ids = [...new Set(match[0].match(/\d+/gu)?.map(Number))];
      return text ? [{ clause, text, ids }] : [];
    });
  });
}

function excerpt(reference: SideraAnswerEntityReference) {
  const { anchor, institutionEvidence } = reference;
  if (reference.kind === "document-anchor" && anchor?.quote?.trim() && reference.paperId &&
    reference.documentVersionId === anchor.documentVersionId && (reference.pageIndex === undefined || reference.pageIndex === anchor.pageIndex)) {
    return { text: anchor.quote, label: `第 ${anchor.pageLabel || anchor.pageIndex + 1} 页 · ${anchor.sourceKind === "ocr" ? "OCR 原文" : "PDF 原文"}` };
  }
  if (reference.kind === "institution-abstract" && institutionEvidence?.candidate?.abstractText?.trim()) {
    const { candidate, capturedAtMs } = institutionEvidence;
    const date = Number.isFinite(capturedAtMs) ? new Date(capturedAtMs).toLocaleString() : undefined;
    const label = ["馆藏摘要", candidate.sourceDatabase, candidate.title, candidate.doi, date && `采集于 ${date}`].filter(Boolean).join(" · ");
    return { text: candidate.abstractText!, label };
  }
}

/** Show literal differences inside cited passages. Values in other sentences or other papers cannot settle this comparison. */
export function answerEvidenceReview(message: SideraAssistantMessage) {
  if (message.status !== "complete" || message.citationStatus === "unverified" || message.evidenceGateStatus === "invalid") return [];
  const sources = new Map<number, { reference: SideraAnswerEntityReference; label: string; text: string; values: Map<string, string> }>();
  const used = new Set<number>();
  for (const reference of message.entityRefs) {
    const index = reference.citationIndex;
    if (!index || !Number.isSafeInteger(index) || index < 1) continue;
    if (used.has(index)) { sources.delete(index); continue; }
    used.add(index);
    const item = excerpt(reference);
    if (item) sources.set(index, { ...item, reference, values: researchQuantities(item.text) });
  }
  if (!sources.size) return [];
  const claims = new Map<number, { text: string; missing: string[]; matched: string[]; partial: boolean }[]>();
  for (const { clause, text, ids } of citedClauses(message.markdown)) {
    const cited = ids.flatMap(index => {
      const source = sources.get(index);
      return source ? [{ label: String(index), values: source.values }] : [];
    });
    const values = compareQuantities(researchQuantities(text), cited);
    const partial = cited.length < ids.length;
    const missing = partial ? [] : values.filter(item => !item.matches.length).map(item => item.value);
    for (const index of ids) {
      if (!sources.has(index)) continue;
      const rows = claims.get(index) ?? [];
      const matched = values.filter(item => item.matches.includes(String(index))).map(item => item.value);
      rows.push({ text: clause, missing, matched, partial });
      claims.set(index, rows);
    }
  }
  return [...sources].map(([index, source]) => ({ index, ...source, claims: claims.get(index) ?? [] }));
}
