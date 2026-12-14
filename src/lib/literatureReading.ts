import type { Paper } from "../types";
import type { SideraPaperDocumentSnapshot } from "./desktop";
import type { DocumentEvidenceAnchor } from "./documentReaderContract";
import { readingPageCoverage, readSections, type ReadingFile, type ReadingMarks, type ReadingSection } from "./documentSections.ts";
import { candidateLocalIds, recordLocalLiterature, type LiteratureCandidate, type LiteratureRank, type ProjectLiterature } from "./projectLiterature.ts";

export type ReadingProgress = NonNullable<ReadingMarks["progress"]> & {
  completed: boolean; readCount: number; coverage?: ReturnType<typeof readingPageCoverage>;
};
export type ReadingListFilter = "reading-list" | "in-progress" | "all" | LiteratureCandidate["screening"];
export type ReadingListReturn = { candidateId?: string; filter?: ReadingListFilter; overviewOrigin?: string; usage?: { origin: string; order: LiteratureRank | "saved"; paperId?: string } };
export type ReadingListTarget = { paperId: string; title: string; versionId: string; readingListId: string; readingListFilter?: ReadingListFilter;
  startPage?: number; overviewOrigin?: string; anchor?: DocumentEvidenceAnchor; usage?: ReadingListReturn["usage"] };
export type SaveReadingMarks = (file: ReadingFile, page: number, outline: ReadingSection[], change: (previous: ReadingMarks) => ReadingMarks) => Promise<void>;

export function isReadingInProgress(candidate: LiteratureCandidate) {
  return candidate.reading === "partial" && candidate.screening !== "excluded" && !candidate.needsScreeningReview;
}

export function readingProgressByPaper(marksByVersion?: ProjectLiterature["readingMarks"]) {
  const index = new Map<string, ReadingProgress[]>();
  for (const [versionId, marks] of Object.entries(marksByVersion ?? {})) {
    const file = marks.progress;
    if (!file || file.versionId !== versionId || (!marks.read.length && !marks.completed)) continue;
    const entries = index.get(file.paperId) ?? [];
    const completed = Boolean(marks.completed);
    entries.push({ ...file, completed, readCount: marks.read.length, coverage: readingPageCoverage(file.total, file.sections, completed, marks.read.length) });
    index.set(file.paperId, entries);
  }
  for (const entries of index.values()) entries.sort((a, b) => (b.markedAt ?? 0) - (a.markedAt ?? 0) || b.updatedAt - a.updatedAt);
  return index;
}

export function preferredReadingProgress(versions: ReadingProgress[] | undefined, state?: LiteratureCandidate["reading"]) {
  return (state === "partial" ? versions?.find((file) => !file.completed) : undefined) ?? versions?.[0];
}

export function linkLegacyReadingMarks(current: ProjectLiterature, files: SideraPaperDocumentSnapshot): ProjectLiterature {
  let readingMarks = current.readingMarks;
  for (const version of files.versions) {
    const marks = readingMarks?.[version.id];
    if (!marks?.read.length || marks.progress) continue;
    // Old bookmarks keep their page ranges. Outline-only marks need the PDF to resolve their titles.
    const sections = readSections(marks, []);
    readingMarks = { ...readingMarks, [version.id]: { ...marks, progress: {
      paperId: files.paperId, versionId: version.id, sha256: version.sha256, label: version.originalFileName ?? "",
      sections, updatedAt: 0,
    } } };
  }
  return readingMarks === current.readingMarks ? current : { ...current, readingMarks };
}

export function recordReadingMarks(current: ProjectLiterature, file: ReadingFile, page: number, outline: ReadingSection[],
  change: (previous: ReadingMarks) => ReadingMarks, paper: Paper | undefined, updatedAt: number) {
  const previous = current.readingMarks?.[file.versionId] ?? { bookmarks: [], read: [] };
  if (previous.progress && (previous.progress.paperId !== file.paperId || previous.progress.sha256 !== file.sha256)) {
    throw Error("阅读记录与当前 PDF 版本不符，请重新打开文献。");
  }
  const next = change(previous);
  const nowRead = !!(next.completed || next.read.length);
  const changed = Boolean(next.completed) !== Boolean(previous.completed) || next.read.length !== previous.read.length
    || next.read.some((id, index) => id !== previous.read[index]);
  let candidates = current.candidates;
  if (changed && nowRead && !candidates.some((item) => candidateLocalIds(item).includes(file.paperId))) {
    if (!paper || paper.id !== file.paperId) throw Error("请重新打开本课题的文献，再记录精读范围。");
    candidates = recordLocalLiterature(current, paper, true).candidates;
  }
  const marks = { ...next, progress: { ...file, page, updatedAt, markedAt: changed ? updatedAt : previous.progress?.markedAt,
    sections: readSections(next, outline) } };
  const readingMarks = { ...current.readingMarks, [file.versionId]: marks };
  if (!changed) return { ...current, candidates, readingMarks };
  const versions = readingProgressByPaper(readingMarks);
  candidates = candidates.map((item) => {
    const ids = candidateLocalIds(item);
    if (!ids.includes(file.paperId)) return item;
    const baseline = item.readingBeforeVersions ?? item.reading;
    // Looking up a citation in an old edition doesn't change the edition the user chose to study.
    const active = nowRead ? next : ids.flatMap((id) => versions.get(id)?.slice(0, 1) ?? [])
      .sort((a, b) => (b.markedAt ?? 0) - (a.markedAt ?? 0) || b.updatedAt - a.updatedAt)[0];
    const reading: LiteratureCandidate["reading"] = active ? active.completed ? "complete" : "partial" : baseline;
    return { ...item, reading, readingBeforeVersions: active ? baseline : undefined };
  });
  return { ...current, readingMarks, candidates };
}
