import type { SideraImportCommitResult, SideraImportReviewBatch } from "./desktop";
import { comparisonSourceFromHit, type ComparisonDiscoverySource, type LiteratureCandidate, type LiteratureDiscovery } from "./projectLiterature.ts";

export type ComparisonImport = Pick<ComparisonDiscoverySource, "field" | "runId" | "request" | "checkedAt"> & {
  tableId: string;
  pendingOriginKey?: string;
  rows: ({ candidateId: string; resultId: string; title: string; doi?: string } & Pick<ComparisonDiscoverySource, "origins" | "record" | "abstractRecords">)[];
};

type SearchRun = Pick<LiteratureDiscovery, "runId" | "request" | "checkedAt">;
export function comparisonImportFromSearch(batch: SideraImportReviewBatch, run: SearchRun,
  selected: LiteratureCandidate[], kind: "institution" | "arxiv" | "openalex", tableId: string, field: string): ComparisonImport {
  const rows = batch.candidates.flatMap((candidate) => {
    const provenance = candidate.provenance;
    if (!provenance || candidate.batchId !== batch.id) return [];
    const matches = selected.filter((hit) => hit.origins?.some((origin) => kind === "institution"
      ? origin.kind === "institution" && origin.resultId === provenance.resultId && origin.searchTaskId === provenance.searchId
        && origin.generation === provenance.generation && origin.connectorVersion === provenance.connectorVersion
      : origin.kind === "open" && origin.source === kind && origin.key === provenance.resultId
        && origin.recordId === candidate.providerRecordId));
    if (matches.length !== 1) return [];
    const hit = matches[0];
    const { record, origins, abstractRecords } = comparisonSourceFromHit(run, hit, field);
    return [{ candidateId: candidate.id, resultId: hit.id, title: candidate.title, doi: candidate.doi ?? hit.doi, origins, record, abstractRecords }];
  });
  return { tableId, field, runId: run.runId, request: run.request, checkedAt: run.checkedAt, rows };
}

export function reviewedComparisonRows(link: ComparisonImport, receipt: SideraImportCommitResult) {
  const items = new Map(receipt.items.map((item) => [item.candidateId, item]));
  return link.rows.flatMap((hit) => {
    const item = items.get(hit.candidateId);
    if (receipt.status !== "committed" || !item || item.action === "skip" || !item.paperId || !item.sourceRecordId) return [];
    const discovery: ComparisonDiscoverySource = { field: link.field, runId: link.runId,
      request: link.request, checkedAt: link.checkedAt, resultId: hit.resultId, origins: hit.origins, ...(hit.record && { record: hit.record }),
      ...(hit.abstractRecords && { abstractRecords: hit.abstractRecords }),
      review: { batchId: receipt.batchId, candidateId: item.candidateId, commitId: receipt.commitId,
        sourceRecordId: item.sourceRecordId, originalDoi: hit.doi } };
    return [{ candidateId: hit.candidateId, paperId: item.paperId, title: hit.title, action: item.action, discovery }];
  });
}
