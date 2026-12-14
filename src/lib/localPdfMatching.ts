import type { PdfMatchingCatalog, PdfMatchingPaper } from "./desktop";
import type { StagedPdfValidation } from "./documentPdfJsAdapter";
import { normalizeLiteratureDoi } from "./projectLiterature";

const unique = <T,>(items: Iterable<T>) => [...new Set(items)];
const normalized = (value?: string | null) => (value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export const pdfFileName = (path: string) => path.split(/[\\/]/).pop() || path;

function append(index: Map<string, string[]>, key: string | undefined, id: string) {
  if (key) index.set(key, [...(index.get(key) ?? []), id]);
}

export function indexPdfCatalog(catalog: PdfMatchingCatalog) {
  const papers = new Map<string, PdfMatchingPaper>();
  const titles = new Map<string, string[]>(), dois = new Map<string, string[]>(), hashes = new Map<string, string[]>();
  for (const paper of catalog.papers) {
    papers.set(paper.id, paper);
    append(titles, normalized(paper.title), paper.id);
    append(dois, normalizeLiteratureDoi(paper.doi), paper.id);
  }
  for (const [sha, id] of catalog.fingerprints) if (papers.has(id)) append(hashes, sha, id);
  return { papers, titles, dois, hashes };
}

export type PdfCatalogIndex = ReturnType<typeof indexPdfCatalog>;
export function withPdfAttachment(index: PdfCatalogIndex, paper: PdfMatchingPaper, sha256: string): PdfCatalogIndex {
  const hashes = new Map(index.hashes);
  hashes.set(sha256, unique([...(hashes.get(sha256) ?? []), paper.id]));
  if (index.papers.has(paper.id)) return { ...index, hashes };
  const papers = new Map(index.papers).set(paper.id, paper), titles = new Map(index.titles), dois = new Map(index.dois);
  append(titles, normalized(paper.title), paper.id);
  append(dois, normalizeLiteratureDoi(paper.doi), paper.id);
  return { papers, titles, dois, hashes };
}

export type PdfFileMatch = ReturnType<typeof matchLocalPdf>;
export const pdfMatchLabels = {
  exact: "匹配一致", ambiguous: "待辨认", conflict: "信息冲突", unmatched: "未找到题录", duplicate: "已有相同文件",
} as const;

function authorTokens(value: string) {
  return new Set(value.toLowerCase().match(/[\p{L}]{2,}/gu)?.filter((w) => !["and", "et", "al"].includes(w)));
}

function joinPrintedDoiLines(text: string, metadataDoi?: string) {
  // A journal can wrap its self-citation and also print the complete DOI in the page footer.
  const printed = text.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/gi) ?? [];
  const complete = new Set([metadataDoi, ...printed].map(normalizeLiteratureDoi).filter(Boolean));
  return text.replace(/(10\.\d{4,9}\/[-._;()/:A-Z0-9]*)[ \t]*\r?\n[ \t]*([-._;()/:A-Z0-9]+)/giu,
    (original, prefix: string, suffix: string) => {
      const joined = prefix + suffix;
      const doi = normalizeLiteratureDoi(joined);
      return doi && complete.has(doi) && !/^10\.\d{4,9}\//u.test(suffix) ? joined : original;
    });
}

export function matchLocalPdf(index: PdfCatalogIndex, file: string, sha256: string, metadata: StagedPdfValidation) {
  const beforeReferences = metadata.firstPageText.split(/(?:^|\n)[ \t]*(?:\d+[.)、]?[ \t]+)?(?:references|bibliography|参考文献)[ \t]*[:：]?[ \t]*(?=\r?\n|$)/iu)[0];
  const firstPage = joinPrintedDoiLines(beforeReferences, metadata.doi);
  const head = firstPage.slice(0, 3000).split(/(?:\breferences\b|参考文献)/iu)[0];
  const lines = head.split(/\r?\n/).map(line => line.trim()).filter(Boolean).slice(0, 16);
  const printed = new Map<string, string>();
  for (let start = 0; start < lines.length; start++) {
    for (let end = start + 1; end <= Math.min(start + 4, lines.length); end++) {
      const text = lines.slice(start, end).join(" ").replace(/\s+/gu, " ");
      const key = normalized(text);
      if (key.length >= 6) printed.set(key, text);
    }
  }
  const title = metadata.title && !/^(?:untitled|document\d*|microsoft (?:word|powerpoint)|adobe acrobat)/i.test(metadata.title) ? metadata.title : undefined;
  // A first-page self-citation can follow a long abstract. Accept its DOI only when its title also appears at the top of the page.
  const citation = firstPage.match(/(?:^|\n)\s*(?:citation|cite (?:this|as)|how to cite(?: this (?:article|paper))?|引用(?:本文|格式))\s*[:：]\s*([\s\S]{1,1200})/iu)?.[1]
    .split(/\n\s*(?:published\b|copyright\b|received\b|funding\b|competing interests\b|出版日期|收稿日期)/iu)[0];
  const citationDoi = citation?.match(/(?:\bdoi\s*[:：]\s*|https?:\/\/(?:dx\.)?doi\.org\/)(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/iu);
  const citationText = normalized(citation?.slice(0, citationDoi?.index));
  let citationTitle: string | undefined, longestMatch = 0;
  if (citationDoi) {
    for (const [key, text] of printed) {
      if (key.length >= 24 && key.length > longestMatch && citationText.includes(key)) {
        citationTitle = text;
        longestMatch = key.length;
      }
    }
  }
  const potentialDois = head.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/gi) ?? [];
  const dois = unique([metadata.doi, ...potentialDois, citationTitle && citationDoi?.[1]].map((entry) => {
    let value = entry?.replace(/[.,;]+$/, "");
    if (value?.endsWith(")") && (value.match(/\)/g)?.length ?? 0) > (value.match(/\(/g)?.length ?? 0)) value = value.slice(0, -1);
    return normalizeLiteratureDoi(value);
  }).filter((value): value is string => !!value));
  const titleIds = unique([normalized(title), ...printed.keys()].flatMap(key => index.titles.get(key) ?? []));
  const doiIds = unique(dois.flatMap((d) => index.dois.get(d) ?? []));
  const existing = unique(index.hashes.get(sha256) ?? []);
  const filenameIds = index.titles.get(normalized(pdfFileName(file).replace(/\.pdf$/i, ""))) ?? [];
  const candidates = unique([...existing, ...doiIds, ...titleIds, ...filenameIds]);
  const primary = index.papers.get(candidates[0]);
  const reasons: string[] = [];
  if (existing.length) reasons.push("文件指纹与已关联版本相同");
  if (doiIds.length) reasons.push(dois.length > 1 ? "首页含多个 DOI，请核对本文的 DOI" : "DOI 与课题题录一致");
  if (titleIds.length) reasons.push("PDF 题名或首页文字与题录题名一致");
  if (citationTitle) reasons.push("首页引用格式与页首题名相符");
  if (filenameIds.length && !titleIds.length) reasons.push("文件名与题录题名相似，请核对首页");
  const conflict = dois.length > 1 || (!!doiIds.length && titleIds.some((id) => !doiIds.includes(id)))
    || (!!primary?.doi && !!dois.length && !dois.includes(normalizeLiteratureDoi(primary.doi) ?? ""))
    || (!!primary && !!title && normalized(primary.title) !== normalized(title) && !titleIds.includes(primary.id));
  const pdfAuthors = authorTokens(metadata.authors ?? "");
  const recordAuthors = authorTokens(primary?.authors ?? "");
  const canCompareAuthors = pdfAuthors.size > 0 && recordAuthors.size > 0;
  const authorMismatch = canCompareAuthors && ![...pdfAuthors].some((token) => recordAuthors.has(token));
  if (canCompareAuthors) reasons.push(authorMismatch ? "两边的作者写法不同，请核对署名" : "作者字段有共同姓名");
  if (conflict) reasons.push("识别出的 DOI 或题名存在差异");
  let status: keyof typeof pdfMatchLabels;
  if (existing.length) status = "duplicate";
  else if (conflict || authorMismatch) status = "conflict";
  else if (!candidates.length) status = "unmatched";
  else if (candidates.length === 1 && (doiIds.length || titleIds.length)) status = "exact";
  else status = "ambiguous";
  const printedTitle = primary && printed.get(normalized(primary.title));
  return { status, candidates, existing, reasons, dois, identifiedDoi: normalizeLiteratureDoi(metadata.doi), title: printedTitle ?? citationTitle ?? title, authors: metadata.authors,
    excerpt: head.trim().slice(0, 650), pageCount: metadata.pageCount, sha256 };
}

export function pdfDoiConflict(paper: Pick<PdfMatchingPaper, "doi">, match: PdfFileMatch) {
  const expected = normalizeLiteratureDoi(paper.doi);
  const fileDoi = match.identifiedDoi ?? (match.dois.length === 1 ? match.dois[0] : undefined);
  return Boolean(expected && fileDoi && expected !== fileDoi);
}

export function reviewPdfForPaper(paper: PdfMatchingPaper, path: string, sha256: string, metadata: StagedPdfValidation) {
  const match = matchLocalPdf(indexPdfCatalog({ papers: [paper], fingerprints: [] }), path, sha256, metadata);
  return { match, doiConflict: pdfDoiConflict(paper, match) };
}

export function suggestedPdfTitle(match: PdfFileMatch, path: string) {
  return match.title || match.excerpt.split(/\r?\n/).map(line => line.trim())
    .find(line => line.length >= 6 && !/^(?:https?:|doi\b|10\.\d{4,9}\/|©|copyright\b)/iu.test(line))
    || pdfFileName(path).replace(/\.pdf$/i, "");
}

export function findPdfTargets(index: PdfCatalogIndex, query: string, limit = 25) {
  const text = normalized(query);
  if (!text) return [];
  const found: PdfMatchingPaper[] = [];
  for (const paper of index.papers.values()) {
    if ([paper.title, paper.authors, paper.doi, paper.id].some((v) => normalized(v).includes(text))) found.push(paper);
    if (found.length === limit) break;
  }
  return found;
}
