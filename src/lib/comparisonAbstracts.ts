import type { Paper, ResearchReport } from "../types";
import type { ComparisonDiscoverySource, ComparisonPaper, ComparisonReportParagraph, LiteratureComparison, LiteratureOrigin } from "./projectLiterature";

export type AbstractRecord = Pick<LiteratureOrigin, "kind" | "source" | "recordId"> & {
  originKey: string; url?: string; title: string; doi?: string; abstract: string;
};
type AbstractProvenance =
  | { capture?: "discovery"; runId: string; resultId: string; query: string }
  | { capture: "library"; kind: "local"; recordId: string; runId?: never; resultId?: never; query?: never };
export type AbstractSource = AbstractRecord & { paperId: string; checkedAt: number } & AbstractProvenance;
export type AbstractExcerpt = AbstractSource & { start: number; end: number; quote: string };
type LocalRecord = Pick<Paper, "id" | "title" | "doi" | "abstract">;

export const abstractMarker = (number: number) => `〔摘${number}〕`;
export const abstractSourceLabel = (source: AbstractRecord) => source.kind === "local" ? "本地文献库" : source.source;
const sourceKey = (source: AbstractSource) => JSON.stringify([source.paperId, source.runId, source.resultId, source.originKey]);
export function abstractExcerptKey(ref: AbstractExcerpt) {
  if (ref.capture === "library") {
    // Reopening an unchanged local record should select the same piece of evidence.
    return JSON.stringify(["library", ref.paperId, ref.doi, ref.title, ref.abstract, ref.start, ref.end]);
  }
  return JSON.stringify([sourceKey(ref), ref.recordId, ref.checkedAt, ref.start, ref.end, ref.quote]);
}

export function localAbstractSource(paper: LocalRecord, checkedAt: number): AbstractSource | undefined {
  if (!paper.abstract?.trim() || paper.abstract.trim() === "暂无摘要") return undefined;
  return { capture: "library", kind: "local", source: "本地文献库", originKey: `paper:${paper.id}`, recordId: paper.id,
    paperId: paper.id, title: paper.title, doi: paper.doi, abstract: paper.abstract, checkedAt };
}

function abstractRecords(source: ComparisonDiscoverySource): AbstractRecord[] {
  if (source.abstractRecords) return source.abstractRecords;
  // Older selections saved one merged abstract. It has an identifiable provider only for a single-origin hit.
  const record = source.record, origin = source.origins[0];
  if (source.origins.length !== 1 || !record?.abstract?.trim() || !origin) return [];
  return [{ kind: origin.kind, source: origin.source, originKey: origin.key, recordId: origin.recordId, url: origin.url,
    title: record.title, doi: record.doi, abstract: record.abstract }];
}

export function comparisonAbstractSources(paper: ComparisonPaper): AbstractSource[] {
  const unique = new Map<string, AbstractSource>();
  for (const source of paper.discoverySources ?? []) for (const record of abstractRecords(source)) {
    if (!record.abstract?.trim() || record.abstract === "暂无摘要") continue;
    const entry = { ...record, paperId: paper.id, runId: source.runId, resultId: source.resultId,
      checkedAt: source.checkedAt, query: source.request.query };
    unique.set(sourceKey(entry), entry);
  }
  return [...unique.values()];
}

export function validAbstractExcerpt(ref: AbstractExcerpt) {
  const identified = ref.capture === "library" ? ref.kind === "local" && ref.recordId === ref.paperId && ref.originKey === `paper:${ref.paperId}`
    : !!ref.runId && !!ref.resultId;
  return typeof ref.abstract === "string" && typeof ref.quote === "string" && !!ref.quote.trim() &&
    !!ref.paperId && identified && !!ref.originKey && Number.isFinite(new Date(ref.checkedAt).getTime()) &&
    Number.isSafeInteger(ref.start) && Number.isSafeInteger(ref.end) && ref.start >= 0 && ref.end > ref.start &&
    ref.end <= ref.abstract.length && ref.abstract.slice(ref.start, ref.end) === ref.quote;
}

export function addComparisonAbstract(table: LiteratureComparison, field: string, ref: AbstractExcerpt, local?: LocalRecord) {
  const paper = table.papers.find(p => p.id === ref.paperId);
  let source: AbstractSource | undefined;
  if (ref.capture === "library") {
    if (paper && local?.id === paper.id) source = localAbstractSource(local, ref.checkedAt);
    if (!source || source.abstract !== ref.abstract || source.title !== ref.title || source.doi !== ref.doi) {
      throw Error("本地题录已变化，请重新读取摘要后选择原句。");
    }
  } else if (paper) {
    source = comparisonAbstractSources(paper).find(s => sourceKey(s) === sourceKey(ref));
  }
  if (!source || source.abstract !== ref.abstract || source.checkedAt !== ref.checkedAt || source.recordId !== ref.recordId
    || !validAbstractExcerpt(ref)) throw Error("这段文字与所选题录的原摘要不符，请重新选择。");
  const row = table.rows[ref.paperId] ?? {};
  const cell = row[field] ?? { value: "", material: "", evidence: [] };
  if (cell.abstractExcerpts?.some(item => abstractExcerptKey(item) === abstractExcerptKey(ref))) return table;
  const selected = { ...source, start: ref.start, end: ref.end, quote: ref.quote };
  return { ...table, rows: { ...table.rows, [ref.paperId]: { ...row, [field]: { ...cell,
    material: cell.material || (cell.evidence.length ? "full-text" as const : "abstract" as const),
    value: cell.value || (!cell.material && !cell.evidence.length ? selected.quote : ""),
    abstractExcerpts: [...(cell.abstractExcerpts ?? []), selected],
  } } } };
}

export function abstractSourceText(ref: AbstractExcerpt, format: (text: string) => string = s => s) {
  const timeLabel = ref.capture === "library" ? "本地题录读取" : "检索";
  const parts = [ref.title, ref.doi && `DOI ${ref.doi}`, `题录摘要 · ${abstractSourceLabel(ref)}`, ref.recordId || ref.originKey,
    `${timeLabel} ${new Date(ref.checkedAt).toISOString()}`, ref.query && `检索词 ${ref.query}`];
  return `${parts.filter((s): s is string => !!s).map(format).join(" · ")} — ${format(ref.quote)}`;
}

export function reportAbstractLinks(report: ResearchReport) {
  const snapshot = report.literatureComparison;
  if (!snapshot?.abstractReferences?.length) return [];
  const lines = report.content.split("\n"), starts: number[] = [];
  let pos = 0;
  for (const [index, line] of lines.entries()) {
    starts.push(pos);
    pos += line.length + 1;
    lines[index] = line.replace(/\r$/, "");
  }
  return (snapshot.paragraphs ?? []).flatMap((p: ComparisonReportParagraph) => {
    if (!("abstractIndices" in p) || !p.abstractIndices?.length || !lines[p.line]?.startsWith("- ")) return [];
    const markers = p.abstractIndices.map(i => abstractMarker(i + 1)).join("");
    if (!lines[p.line].endsWith(markers)) return [];
    let offset = starts[p.line] + lines[p.line].length - markers.length;
    return p.abstractIndices.flatMap(index => {
      const ref = snapshot.abstractReferences?.[index], at = offset;
      offset += abstractMarker(index + 1).length;
      if (!Number.isSafeInteger(index) || !ref || ref.paperId !== p.paperId || !validAbstractExcerpt(ref)) return [];
      return [{ report, line: p.line, start: starts[p.line], text: lines[p.line].slice(2), offset: at, referenceIndex: index, reference: ref,
        origin: `abstract-claim-${at}`, checkOrigin: `abstract-check-${at}`, review: snapshot.claimReviews?.[`abstract-claim-${at}`] }];
    });
  });
}
