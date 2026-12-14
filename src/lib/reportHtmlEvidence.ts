import type { ResearchReport } from "../types";
import { comparisonSourceSection, escapeComparisonText } from "./comparisonReportText.ts";
import { abstractSourceText, reportAbstractLinks } from "./comparisonAbstracts.ts";
import type { reportAnswerLayout } from "./reportAnswers.ts";

export type CitationPosition = { offset: number; marker: string };
export type EvidenceLocation = CitationPosition & { claims: CitationPosition[] };
export type LinkedMarker = { marker: string; inline: string; afterLine?: string };
type RenderedAnswerLayout = ReturnType<typeof reportAnswerLayout>;

// Word and HTML must agree on the exact saved marker, including after inserting meeting answers.
export function reportEvidenceLocations(report: ResearchReport, body: string, layout: RenderedAnswerLayout) {
  const usedOffsets = new Set<number>();
  const sources = new Map<string, EvidenceLocation>();
  const addClaim = (key: string, offset: number) => {
    const source = sources.get(key);
    if (!source || usedOffsets.has(offset) || !layout.text.startsWith(source.marker, offset) || !layout.text.startsWith(source.marker, source.offset)) return;
    source.claims.push({ offset, marker: source.marker });
    usedOffsets.add(offset);
  };

  const snapshot = report.literatureComparison;
  const heading = /^## 原文依据[ \t]*\r?$/m.exec(body);
  if (snapshot && heading) {
    const expectedLines = comparisonSourceSection(snapshot.references).split("\n").filter(line => line.startsWith("- "));
    const earlierLines = snapshot.references.some(ref => ref.tableRoles?.length)
      ? comparisonSourceSection(snapshot.references, false).split("\n").filter(line => line.startsWith("- ")) : expectedLines;
    const bodyStart = report.content.indexOf(body);
    const insertionDelta = layout.text.length - body.length;
    const renderedOffset = (offset: number) => offset < layout.insertionOffset ? offset : offset + insertionDelta;
    for (const line of body.slice(heading.index).matchAll(/^- (〔(\d+)〕)[^\r\n]*/gm)) {
      const index = Number(line[2]) - 1, key = `body-${index + 1}`;
      if ((expectedLines[index] !== line[0] && earlierLines[index] !== line[0]) || sources.has(key)) continue;
      sources.set(key, { offset: renderedOffset(heading.index + line.index + 2), marker: line[1], claims: [] });
    }
    for (const line of body.slice(heading.index).matchAll(/^- (〔摘(\d+)〕)[^\r\n]*/gm)) {
      const index = Number(line[2]) - 1, ref = snapshot.abstractReferences?.[index], key = `abstract-${index+1}`;
      if (!ref || sources.has(key) || line[0] !== `- ${line[1]}${abstractSourceText(ref, escapeComparisonText)}`) continue;
      sources.set(key, { offset: renderedOffset(heading.index + line.index + 2), marker: line[1], claims: [] });
    }
    for (const link of reportAbstractLinks(report)) {
      const local = link.offset - bodyStart;
      if (bodyStart >= 0 && local >= 0 && local < heading.index) addClaim(`abstract-${link.referenceIndex+1}`, renderedOffset(local));
    }
    for (const { offset, referenceIndex } of snapshot.citations ?? []) {
      const local = offset - bodyStart;
      if (bodyStart >= 0 && Number.isSafeInteger(offset) && Number.isSafeInteger(referenceIndex) && local >= 0 && local < heading.index) {
        addClaim(`body-${referenceIndex + 1}`, renderedOffset(local));
      }
    }
  }
  for (const { key, marker, source, claim } of layout.evidenceLinks) {
    sources.set(key, { offset: source, marker, claims: [] });
    addClaim(key, claim);
  }
  for (const [key, { claims }] of sources) {
    if (!claims.length) sources.delete(key);
    else claims.sort((a, b) => a.offset - b.offset);
  }
  return sources;
}

export function evidenceReturnLabel(count: number, index: number) {
  return count === 1 ? "返回引用" : `返回第 ${index + 1} 处引用`;
}

export function reportHtmlEvidence(sources: Map<string, EvidenceLocation>) {
  const tokens = new Map<number, LinkedMarker>();
  for (const [key, { offset, marker, claims }] of sources) {
    for (const claim of claims) {
      const text = claim.marker.startsWith("[") ? `<sup>${claim.marker}</sup>` : claim.marker;
      tokens.set(claim.offset, { marker: claim.marker, inline: `<a class="evidence-citation" id="cite-${claim.offset}" href="#evidence-${key}">${text}</a>` });
    }
    const backlinks = claims.map((claim, i) => `<a href="#cite-${claim.offset}">${evidenceReturnLabel(claims.length, i)}</a>`).join(" ");
    tokens.set(offset, { marker, inline: `<span tabindex="-1" id="evidence-${key}">${marker}</span>`,
      afterLine: ` <small class="evidence-returns">${backlinks}</small>` });
  }
  return tokens;
}

export function renderLinkedExcerpt(text: string, start: number, tokens: Map<number, LinkedMarker>, format: (text: string) => string) {
  if (!tokens.size) return format(text);
  let result = "", cursor = 0;
  for (const match of text.matchAll(/〔(?:\d+|摘\d+|补\d+\.\d+)〕|\[\d+\]/g)) {
    const token = tokens.get(start + match.index);
    if (!token || token.marker !== match[0] || match.index < cursor) continue;
    result += format(text.slice(cursor, match.index)) + token.inline;
    cursor = match.index + match[0].length;
    if (token.afterLine) return result + format(text.slice(cursor)) + token.afterLine;
  }
  return result + format(text.slice(cursor));
}
