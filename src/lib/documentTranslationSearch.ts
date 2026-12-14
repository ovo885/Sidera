import type { DocumentPageText } from "./documentReaderContract";
import type { DocumentTranslation, ProjectLiterature, TranslationJob } from "./projectLiterature";

export type TranslationHit = {
  translation: DocumentTranslation;
  index: number;
  paperId?: string;
  title?: string;
};
export type PassageSelection = { start: number; text: string };
export type TranslationScope = "both" | "original" | "translated";

export function projectTranslationPages(data: ProjectLiterature, paperId?: string, versionId?: string) {
  const sources = new Map<string, { paperId: string; title?: string } | null>();
  function remember(version: string, owner: string, title?: string) {
    if (!version || !owner) return;
    const existing = sources.get(version);
    if (!existing && existing !== null) sources.set(version, { paperId: owner, title });
    else if (existing && existing.paperId !== owner) sources.set(version, null);
    else if (existing && !existing.title) existing.title = title;
  }
  // Pages saved by earlier versions have no paper metadata. Never infer the paper from a title.
  for (const job of data.translationJobs ?? []) remember(job.versionId, job.paperId, job.title);
  if (data.recentReading) remember(data.recentReading.versionId, data.recentReading.paperId, data.recentReading.title);
  for (const marks of Object.values(data.readingMarks ?? {})) {
    if (marks.progress) remember(marks.progress.versionId, marks.progress.paperId);
  }
  const pages: DocumentTranslation[] = [];
  for (const [version, translations] of Object.entries(data.translations ?? {})) {
    if (versionId && versionId !== version) continue;
    const source = sources.get(version);
    for (const item of translations) {
      const owner = item.paperId || source?.paperId;
      if (!owner || (paperId && owner !== paperId) || item.versionId !== version || !Number.isInteger(item.page) || item.page < 1) continue;
      const title = item.title || (source?.paperId === owner ? source.title : undefined);
      pages.push({ ...item, paperId: owner, title });
    }
  }
  return pages.sort((a, b) => (a.title || a.paperId!).localeCompare(b.title || b.paperId!)
    || a.versionId.localeCompare(b.versionId) || a.page - b.page || Number(!!a.selectionId) - Number(!!b.selectionId));
}

export function translationPattern(query: string) {
  const words = query.trim().split(/\s+/u);
  if (!words[0]) return undefined;
  const escaped = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(escaped.join("\\s+"), "iu");
}

export function translationHitKey({ translation, index }: TranslationHit) {
  return JSON.stringify([translation.versionId, translation.page, translation.selectionId, translation.sourceHash, index]);
}

export function findTranslationHits(pages: readonly DocumentTranslation[], pattern: RegExp, scope: TranslationScope) {
  const hits: TranslationHit[] = [];
  for (const translation of pages) {
    translation.parts.forEach((part, index) => {
      if (!part.original.trim()) return;
      if ((scope !== "translated" && pattern.test(part.original)) || (scope !== "original" && pattern.test(part.translated))) {
        hits.push({ translation, index, paperId: translation.paperId, title: translation.title });
      }
    });
  }
  return hits;
}

export function originalTranslationPassage(hit: TranslationHit, source: DocumentPageText, jobs?: TranslationJob[], selection?: PassageSelection) {
  const { translation, index, paperId } = hit;
  const part = translation.parts[index];
  let start = part.startOffsetUtf16;
  if (start === undefined) {
    // Earlier translations saved consecutive segments without their page offsets.
    let base = 0;
    if (translation.selectionId) {
      const anchor = jobs?.find(job => job.paperId === paperId && job.versionId === translation.versionId
        && job.selection?.id === translation.selectionId)?.selection;
      if (!anchor || anchor.documentVersionId !== translation.versionId || anchor.pageIndex !== source.pageIndex
        || anchor.documentSha256 !== source.documentSha256 || anchor.sourceKind !== source.sourceKind
        || translation.parts.map(p => p.original).join("") !== anchor.quote) {
        throw Error("旧选段缺少可核对的位置，请打开原页重新选择。");
      }
      base = anchor.startOffsetUtf16;
    }
    start = base + translation.parts.slice(0, index).reduce((offset, previous) => offset + previous.original.length, 0);
  }
  if (source.documentVersionId !== translation.versionId || source.pageIndex !== translation.page - 1 ||
    (translation.documentSha256 && translation.documentSha256 !== source.documentSha256) ||
    (translation.paperId && paperId !== translation.paperId) ||
    (translation.sourceKind && translation.sourceKind !== source.sourceKind) || !Number.isInteger(start) || start < 0 ||
    source.textSha256 !== translation.sourceHash || source.text.slice(start, start + part.original.length) !== part.original) {
    throw Error("当前页面文字与译文保存时不同，请核对原页或重新翻译。");
  }
  if (!selection) return { start, text: part.original };
  if (!Number.isInteger(selection.start) || selection.start < 0 || !selection.text.trim()
    || part.original.slice(selection.start, selection.start + selection.text.length) !== selection.text) {
    throw Error("选中的原文已经变化，请重新选择。");
  }
  return { start: start + selection.start, text: selection.text };
}
