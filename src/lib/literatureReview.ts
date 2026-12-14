import { createImportReviewBatchFromSearch, createOpenAcademicReview, getImportReviewCommitReceipt, openImportReviewBatch, type SideraImportReviewBatch } from "./desktop";
import type { LiteratureCandidate, LiteratureOrigin, ProjectLiterature } from "./projectLiterature";

export type LiteratureReviewKind = "arxiv" | "openalex" | "institution";
type Library = { databaseDir: string; projectId: string };

export function reviewSourceKind(origin: LiteratureOrigin): LiteratureReviewKind | undefined {
  if (origin.kind === "open" && (origin.source === "arxiv" || origin.source === "openalex")
    && origin.recordId?.startsWith(`${origin.source}:`)) return origin.source;
  if (origin.kind === "institution" && origin.resultId && origin.searchTaskId && origin.generation !== undefined && origin.connectorVersion) return "institution";
}

export async function reviewSavedSources(library: Library, query: string, items: LiteratureCandidate[], kind: LiteratureReviewKind, sourceKey?: string) {
  const records = items.flatMap(item => (item.origins ?? []).filter(origin =>
    reviewSourceKind(origin) === kind && (sourceKey === undefined || origin.key === sourceKey)).map(origin => ({ item, origin })));
  if (!records.length) throw Error("缺少可核对的来源记录，请按题名或 DOI 补查。");
  if (kind === "institution") {
    const first = records[0].origin;
    if (records.some(({ origin }) => origin.searchTaskId !== first.searchTaskId || origin.generation !== first.generation ||
      origin.connectorVersion !== first.connectorVersion || origin.agentRecord?.conversationId !== first.agentRecord?.conversationId ||
      origin.agentRecord?.evidenceId !== first.agentRecord?.evidenceId)) {
      throw Error("机构记录来自不同检索任务，请分开送审。");
    }
    return createImportReviewBatchFromSearch({ ...library, searchId: first.searchTaskId!, generation: first.generation!, connectorVersion: first.connectorVersion!,
      ...(first.agentRecord && { owner: { ...library, conversationId: first.agentRecord.conversationId }, evidenceId: first.agentRecord.evidenceId }),
      candidateIds: [...new Set(records.map(({ origin }) => origin.resultId!))] });
  }
  return createOpenAcademicReview({ ...library, query, requestId: crypto.randomUUID(),
    records: records.map(({ item, origin }) => {
      const record = origin.record ?? item;
      return { id: origin.key, providerRecordId: origin.recordId!, source: kind, title: record.title, doi: record.doi, year: record.year,
        authors: record.authors?.split(/、|;\s*|,\s+/).filter(Boolean) ?? [], abstractText: record.abstract, url: origin.url, fullTextUrl: origin.fullTextUrl };
    }) });
}

export function matchesReviewSource(batch: SideraImportReviewBatch, candidate: SideraImportReviewBatch["candidates"][number], origin: LiteratureOrigin) {
  const source = candidate.provenance;
  if (!source || candidate.batchId !== batch.id || !reviewSourceKind(origin)) return false;
  return origin.kind === "institution"
    ? origin.resultId === source.resultId && origin.searchTaskId === source.searchId && origin.generation === source.generation && origin.connectorVersion === source.connectorVersion
    : origin.key === source.resultId && origin.source === candidate.sourceDatabase && origin.recordId === candidate.providerRecordId;
}

type ReviewStore = { data: ProjectLiterature | null; update: (edit: (current: ProjectLiterature) => ProjectLiterature) => Promise<ProjectLiterature> };

export async function prepareSavedCandidateReview(target: Library, store: ReviewStore, item: LiteratureCandidate, origin: LiteratureOrigin,
  ensureCurrent: () => void) {
  const kind = reviewSourceKind(origin);
  if (!kind || !store.data) throw Error("来源记录已变化，请重新打开课题清单。");
  ensureCurrent();
  const previous = Object.entries(store.data.readingListImports ?? {}).reverse().find(([, link]) =>
    (link.candidateId === item.id || item.aliases?.includes(link.candidateId)) && link.sourceKey === origin.key);
  if (previous) {
    const saved = await openImportReviewBatch({ ...target, batchId: previous[0] });
    ensureCurrent();
    if (saved.projectId !== target.projectId || saved.id !== previous[0]) throw Error("这批题录的课题归属已变化。");
    const candidate = saved.candidates.find(entry => entry.id === previous[1].reviewCandidateId);
    if (candidate && matchesReviewSource(saved, candidate, origin)) {
      if (saved.status === "committed") {
        const receipt = await getImportReviewCommitReceipt({ ...target, batchId: saved.id });
        ensureCurrent();
        if (receipt?.projectId !== target.projectId || receipt.batchId !== saved.id || receipt.status !== "committed") throw Error("请在原审查批次中核对入库记录。");
        if (receipt.items.some(row => row.candidateId === candidate.id && row.action !== "skip" && row.paperId && row.sourceRecordId)) return saved;
      } else if (saved.status === "active" || saved.status === "committing" || saved.status === "commit-failed") return saved;
    }
  }
  const batch = await reviewSavedSources(target, item.title, [item], kind, origin.key);
  ensureCurrent();
  const candidate = batch.candidates[0];
  if (batch.projectId !== target.projectId || batch.candidates.length !== 1 || !matchesReviewSource(batch, candidate, origin)) {
    throw Error("待审题录与所选来源不一致，请在检索与导入中核对。");
  }
  await store.update(current => {
    ensureCurrent();
    if (!current.candidates.some(row => (row.id === item.id || row.aliases?.includes(item.id)) && row.origins?.some(o => o.key === origin.key))) {
      throw Error("清单中的来源已变化，请重新选择。");
    }
    return { ...current, readingListImports: { ...current.readingListImports,
      [batch.id]: { candidateId: item.id, sourceKey: origin.key, reviewCandidateId: candidate.id } } };
  });
  ensureCurrent();
  return batch;
}
