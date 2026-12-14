import { findPaperSourceMatches, getPaperDocumentSnapshot, getPapersByIds, queryPaperLibrary,
  type PaperSourceMatch, type SideraPaperDocumentSnapshot } from "./desktop";
import { matchLiteratureDoi, normalizeLiteratureDoi, type CandidateMaterialIdentity, type MaterialSourceRecord } from "./projectLiterature";
import type { ProjectEvidenceTarget } from "./projectSavedEvidence";
import type { Paper } from "../types";

export type LocalMaterialRecord = { paper: Paper; matches: PaperSourceMatch[] };
export type LocalPaperMaterial = LocalMaterialRecord & { identity: CandidateMaterialIdentity; files: SideraPaperDocumentSnapshot };

async function sourceRecords(library: ProjectEvidenceTarget, requested: MaterialSourceRecord[], signal: AbortSignal) {
  const matches = new Map<string, PaperSourceMatch[]>();
  for (const { source, recordId } of requested) {
    signal.throwIfAborted();
    const rows = await findPaperSourceMatches(library.databaseDir, library.projectId, source, recordId);
    signal.throwIfAborted();
    for (const row of rows) {
      const items = matches.get(row.paperId) ?? [];
      if (row.source === source && !items.some((m) => m.source === source && m.recordId === row.recordId && m.sourceRowId === row.sourceRowId)) {
        items.push(row);
        matches.set(row.paperId, items);
      }
    }
  }
  return matches;
}

export async function findCandidateRecords(library: ProjectEvidenceTarget, identity: CandidateMaterialIdentity,
  signal: AbortSignal): Promise<LocalMaterialRecord[]> {
  if (identity.kind === "source") {
    const matches = await sourceRecords(library, identity.records, signal);
    const papers = await getPapersByIds(library.databaseDir, library.projectId, [...matches.keys()]);
    signal.throwIfAborted();
    return papers.flatMap((paper) => {
      const sources = matches.get(paper.id);
      return paper.projectId === library.projectId && sources ? [{ paper, matches: sources }] : [];
    });
  }
  const found = new Map<string, LocalMaterialRecord>();
  let offset = 0;
  for (;;) {
    signal.throwIfAborted();
    const page = await queryPaperLibrary({ ...library, exactDoi: identity.doi, limit: 100, offset, sort: "newest" });
    signal.throwIfAborted();
    for (const paper of matchLiteratureDoi(page.rows, identity.doi)) {
      if (paper.projectId === library.projectId) found.set(paper.id, { paper, matches: [] });
    }
    offset += page.rows.length;
    if (!page.rows.length || offset >= page.total) return [...found.values()];
  }
}

export async function readCandidateMaterial(library: ProjectEvidenceTarget, identity: CandidateMaterialIdentity,
  record: LocalMaterialRecord, signal: AbortSignal): Promise<LocalPaperMaterial> {
  signal.throwIfAborted();
  const paperId = record.paper.id;
  const [rows, files] = await Promise.all([
    getPapersByIds(library.databaseDir, library.projectId, [paperId]), getPaperDocumentSnapshot({ ...library, paperId }),
  ]);
  signal.throwIfAborted();
  const paper = rows.find((p) => p.id === paperId && p.projectId === library.projectId);
  if (!paper || files.projectId !== library.projectId || files.paperId !== paperId) {
    throw Error("本地题录或全文归属已变化，请重新查找。");
  }
  const matches = record.matches.filter((match) => match.paperId === paper.id && (match.sourceRowId
    ? files.sources.some((s) => s.id === match.sourceRowId && s.sourceDatabase === match.source && s.providerRecordId === match.recordId)
    : paper.source === match.source && (paper.id === match.recordId || paper.id === `${library.projectId}:${match.recordId}`)));
  if (identity.kind === "doi" ? normalizeLiteratureDoi(paper.doi) !== identity.doi : !matches.length) {
    throw Error("本地记录的文献标识已变化，请重新查找。");
  }
  return { paper, identity, files, matches };
}
