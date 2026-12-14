import { getPaperDocumentSnapshot, getPaperReadingFileIds, getPapersByIds, paperReadingVersions } from "./desktop";
import { linkLegacyReadingMarks, preferredReadingProgress, readingProgressByPaper, type ReadingProgress } from "./literatureReading";
import { candidateLocalIds, type ProjectLiterature } from "./projectLiterature";
import type { Paper } from "../types";

type Literature = {
  data: ProjectLiterature | null;
  update: (edit: (current: ProjectLiterature) => ProjectLiterature) => Promise<ProjectLiterature>;
};

export async function loadProjectReadingFile(library: { databaseDir: string; projectId: string }, paperId: string,
  literature: Literature, options: { preferred?: ReadingProgress; resume?: boolean; signal: AbortSignal }) {
  const { signal } = options;
  const files = await getPaperDocumentSnapshot({ ...library, paperId });
  signal.throwIfAborted();
  if (files.projectId !== library.projectId || files.paperId !== paperId) throw Error("全文记录与当前课题文献不符，请重新打开题录。");
  let data = literature.data;
  let marks = data?.readingMarks;
  if (files.versions.some((version) => marks?.[version.id]?.read.length && !marks[version.id].progress)) {
    data = await literature.update((current) => linkLegacyReadingMarks(current, files));
    signal.throwIfAborted();
    marks = data.readingMarks;
  }
  let saved = options.preferred;
  if (!saved && options.resume) {
    const versions = readingProgressByPaper(marks).get(paperId);
    if (versions?.length) {
      const candidate = data?.candidates.find((row) => candidateLocalIds(row).includes(paperId));
      saved = preferredReadingProgress(versions, candidate?.reading);
    }
  }
  if (saved) {
    const version = files.versions.find((item) => item.id === saved.versionId && item.sha256 === saved.sha256);
    if (!version || saved.paperId !== paperId) throw Error("这份精读记录对应的 PDF 版本已不可用，请在文献详情核对文件。");
    return version;
  }
  return paperReadingVersions(files)[0];
}

export async function loadReadingListPapers(databaseDir: string | undefined, projectId: string, ids: string[], signal: AbortSignal) {
  const selected = [...new Set(ids)];
  const records: { paper: Paper; hasDocument?: boolean }[] = [];
  for (let offset = 0; offset < selected.length; offset += 80) {
    signal.throwIfAborted();
    const batch = selected.slice(offset, offset + 80);
    const [papers, files] = await Promise.all([getPapersByIds(databaseDir, projectId, batch),
      getPaperReadingFileIds(databaseDir, projectId, batch).catch(() => undefined)]);
    signal.throwIfAborted();
    const byId = new Map(papers.filter(paper => paper.projectId === projectId).map(paper => [paper.id, paper]));
    for (const id of batch) {
      const paper = byId.get(id);
      if (!paper) throw Error("所选题录已变化，请刷新后重新勾选。");
      records.push({ paper, hasDocument: files?.has(id) });
    }
  }
  return records;
}
