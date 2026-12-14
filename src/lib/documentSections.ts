import type { DocumentPageText } from "./documentReaderContract";

export type ReadingSection = { id: string; title: string; first: number; last: number; depth?: number };
export const sectionLabels = { methods: "方法", experiments: "实验", results: "结果", limitations: "局限" };
export type ResearchSection = keyof typeof sectionLabels;
const sectionPatterns = {
  methods: /\b(?:methods?|methodology)\b|方法|材料与方法/iu,
  experiments: /\b(?:experiments?|experimental setup)\b|实验|试验/iu,
  results: /\b(?:results?|findings)\b|结果/iu,
  limitations: /\blimitations?\b|局限|不足/iu,
};

export function matchingSections(sections: ReadingSection[], kind: ResearchSection) {
  return sections.filter(section => sectionPatterns[kind].test(section.title));
}

export type ReadingFile = { paperId: string; versionId: string; sha256: string; label: string; total: number };
export type ReadingMarks = {
  bookmarks: ReadingSection[];
  read: string[];
  completed?: boolean;
  progress?: Omit<ReadingFile, "total"> & { total?: number; page?: number; updatedAt: number; markedAt?: number; sections: ReadingSection[] };
};

export function readSections(marks: ReadingMarks, outline: ReadingSection[]) {
  const known = new Map([...(marks.progress?.sections ?? []), ...outline, ...marks.bookmarks].map((section) => [section.id, section]));
  return marks.read.flatMap((id) => known.get(id) ?? []);
}
export type GlossaryTerm = { original: string; translated: string };
type PdfOutlineItem = { title: string; dest?: string | unknown[] | null; items?: PdfOutlineItem[] };
export type PdfOutlineDocument = {
  numPages: number; getOutline?: () => Promise<PdfOutlineItem[] | null>;
  getDestination?: (name: string) => Promise<unknown[] | null>; getPageIndex?: (ref: object) => Promise<number>;
};

export async function readPdfSections(document: PdfOutlineDocument): Promise<ReadingSection[]> {
  const entries: ReadingSection[] = [];
  async function visit(items: PdfOutlineItem[], path: string, depth: number) {
    for (const [i, item] of items.entries()) {
      const id = `${path}.${i}`;
      try {
        const dest = typeof item.dest === "string" ? await document.getDestination?.(item.dest) : item.dest;
        const page = dest?.[0];
        const index = typeof page === "number" ? page : page && typeof page === "object" ? await document.getPageIndex?.(page) : undefined;
        if (typeof index === "number" && Number.isInteger(index) && index >= 0 && index < document.numPages && item.title?.trim())
          entries.push({ id, title: item.title.trim(), first: index + 1, last: document.numPages, depth });
      } catch { /* A broken destination does not invalidate the other outline entries. */ }
      if (item.items?.length) await visit(item.items, id, depth + 1);
    }
  }
  await visit(await document.getOutline?.() ?? [], "outline", 0);
  const stack: ReadingSection[] = [];
  for (const entry of entries) {
    while (stack.length && stack.at(-1)!.depth! >= entry.depth!) {
      const previous = stack.pop()!;
      previous.last = Math.max(previous.first, entry.first - 1);
    }
    stack.push(entry);
  }
  return entries;
}

export function readingPageCoverage(total: number | undefined, sections: ReadingSection[], complete: boolean, readCount: number) {
  if (total === undefined || !Number.isInteger(total) || total < 1) return undefined;
  if (complete) return { count: total, total, firstUnmarked: undefined };
  if (sections.length < readCount) return undefined;
  const ranges = [...sections].sort((a, b) => a.first - b.first);
  let last = 0, count = 0, firstUnmarked: number | undefined;
  for (const section of ranges) {
    if (!Number.isInteger(section.first) || !Number.isInteger(section.last) || section.first < 1
      || section.last > total || section.last < section.first) return undefined;
    if (section.last <= last) continue;
    if (section.first > last + 1) firstUnmarked ??= last + 1;
    count += section.last - Math.max(last, section.first - 1);
    last = section.last;
  }
  return { count, total, firstUnmarked: firstUnmarked ?? (last < total ? last + 1 : undefined) };
}

export function translationParts(page: DocumentPageText) {
  const breaks = new Set<number>([0, page.text.length]);
  for (const match of page.text.matchAll(/\n[ \t]*\n+/g)) breaks.add(match.index + match[0].length);
  let previous: DocumentPageText["spans"][number] | undefined;
  for (const span of page.spans ?? []) {
    if (!span.text.trim() || !span.height) continue;
    if (previous && span.startOffsetUtf16 > previous.startOffsetUtf16 &&
      (span.y - previous.y > 1.8 * Math.max(previous.height, span.height) || span.y + 0.1 < previous.y)) breaks.add(span.startOffsetUtf16);
    previous = span;
  }
  const bounds = [...breaks].sort((a, b) => a - b);
  const parts: { original: string; startOffsetUtf16: number }[] = [];
  for (let i = 1; i < bounds.length; i++) {
    let start = bounds[i - 1];
    while (start < bounds[i]) {
      let end = Math.min(start + 2400, bounds[i]);
      if (end < bounds[i]) {
        const tail = page.text.slice(end - 480, end);
        const cut = Math.max(tail.lastIndexOf(" "), tail.lastIndexOf("。"), tail.lastIndexOf("\n"));
        if (cut >= 0) end = end - tail.length + cut + 1;
        if (/[\uD800-\uDBFF]/.test(page.text[end - 1])) end--;
      }
      parts.push({ original: page.text.slice(start, end), startOffsetUtf16: start });
      start = end;
    }
  }
  return parts;
}

export const glossaryForText = (terms: GlossaryTerm[], text: string) => {
  const lower = text.toLowerCase();
  return terms.filter((term) => term.original.trim() && lower.includes(term.original.toLowerCase()))
    .map(({ original, translated }) => [original, translated]).sort(([a], [b]) => a.localeCompare(b));
};
