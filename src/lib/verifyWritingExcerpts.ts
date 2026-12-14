import { getDocumentPageText, getPapersByIds } from "./desktop";
import { validateDocumentEvidenceText } from "./documentEvidenceNavigation";
import type { ComparisonEvidence } from "./projectLiterature";
import type { WritingExcerpt } from "./relatedWriting";

export async function verifyProjectExcerpts(databaseDir: string, projectId: string, refs: ComparisonEvidence[],
  signal: AbortSignal, expectedPaperId?: string): Promise<WritingExcerpt[]> {
  signal.throwIfAborted();
  if (expectedPaperId !== undefined && refs.some((ref) => ref.paperId !== expectedPaperId)) throw Error("所选原文与这篇论文不符。");
  const ids = expectedPaperId === undefined ? [...new Set(refs.map((ref) => ref.paperId))] : [expectedPaperId];
  const records = await getPapersByIds(databaseDir, projectId, ids);
  const papers = new Map(records.filter((paper) => !paper.projectId || paper.projectId === projectId).map((paper) => [paper.id, paper]));
  if (ids.some((id) => !papers.has(id))) throw Error("原文对应的题录已不在当前课题。");
  const pages = new Map<string, Awaited<ReturnType<typeof getDocumentPageText>>>();
  const excerpts: WritingExcerpt[] = [];
  for (const ref of refs) {
    signal.throwIfAborted();
    const paperId = ref.paperId, paper = papers.get(paperId)!;
    const { documentVersionId: versionId, pageIndex, sourceKind } = ref.anchor;
    const key = JSON.stringify([paperId, versionId, pageIndex, sourceKind]);
    const page = pages.get(key) ?? await getDocumentPageText({ databaseDir, projectId, paperId, versionId, pageIndex, sourceKind });
    pages.set(key, page);
    const anchor = await validateDocumentEvidenceText(ref.anchor, page);
    excerpts.push({ id: ref.id, paperId, anchor, title: paper.title, doi: paper.doi });
  }
  signal.throwIfAborted();
  return excerpts;
}

export function verifyWritingExcerpts(databaseDir: string, projectId: string, paperId: string,
  refs: ComparisonEvidence[], signal: AbortSignal) {
  return verifyProjectExcerpts(databaseDir, projectId, refs, signal, paperId);
}
