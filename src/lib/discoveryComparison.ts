import { findCandidateRecords } from "./candidateLocalMaterials";
import { loadReadingListPapers } from "./projectReadingFile";
import { candidateMaterialIdentity, comparisonSourceFromHit, normalizeLiteratureDoi, type ComparisonPaper, type LiteratureCandidate,
  type LiteratureDiscovery, type PendingComparisonHit } from "./projectLiterature";
import type { ProjectEvidenceTarget } from "./projectSavedEvidence";

export async function verifyComparisonColumns(library: ProjectEvidenceTarget, columns: ComparisonPaper[], signal: AbortSignal) {
  const records = await loadReadingListPapers(library.databaseDir, library.projectId, columns.map(p => p.id), signal);
  const byId = new Map(records.map(row => [row.paper.id, row]));
  const localCheckedAt = Date.now();
  return columns.map((column): ComparisonPaper => {
    const entry = byId.get(column.id);
    if (!entry) throw Error(`当前课题找不到《${column.title}》的题录。`);
    const { paper, hasDocument } = entry;
    const doi = normalizeLiteratureDoi(column.doi), localDoi = normalizeLiteratureDoi(paper.doi);
    if (doi && localDoi && doi !== localDoi) throw Error(`《${column.title}》的本地 DOI 与检索记录有差异，请核对后重试。`);
    const localMaterial = hasDocument === undefined ? "unknown" : hasDocument ? "pdf"
      : paper.abstract?.trim() && paper.abstract.trim() !== "暂无摘要" ? "abstract" : "metadata";
    return { id: paper.id, title: paper.title, doi: paper.doi,
      discoverySources: column.discoverySources?.map(source => ({ ...source, localMaterial, localCheckedAt })) };
  });
}

export async function prepareDiscoveryComparison(library: ProjectEvidenceTarget, run: Pick<LiteratureDiscovery, "runId" | "request" | "checkedAt">, field: string,
  choices: { hit: LiteratureCandidate; paperId?: string }[], signal: AbortSignal) {
  const columns: ComparisonPaper[] = [], pending: PendingComparisonHit[] = [];
  for (const { hit, paperId } of choices) {
    signal.throwIfAborted();
    let id = paperId;
    if (!id) {
      const identity = candidateMaterialIdentity(hit);
      const matches = identity ? await findCandidateRecords(library, identity, signal) : [];
      if (matches.length === 1) id = matches[0].paper.id;
    }
    if (id) columns.push({ id, title: hit.title, doi: hit.doi, discoverySources: [comparisonSourceFromHit(run, hit, field)] });
    else pending.push({ runId: run.runId, request: run.request, checkedAt: run.checkedAt, field, hit });
  }
  return { columns: await verifyComparisonColumns(library, columns, signal), pending };
}
