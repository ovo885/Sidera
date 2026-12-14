import type { Paper, SearchOptions, SearchResultPaper } from "../types";
import { findPaperSourceMatches, getPaperDocumentSnapshot, paperReadingVersions, queryPaperLibrary } from "./desktop";
import { cancelSideraResearchSearch, DEFAULT_SIDERA_RESEARCH_FILTERS, getSideraResearchSearchState, startSideraResearchSearch,
  type SideraResearchSearchSnapshot } from "./sideraInstitution";
import { fetchAcademicSourceRecords, fetchRelatedOpenAlexWorks } from "./searchSources";
import { findEditorialNotices } from "./editorialNotices";
import { candidateFromSource, exactDiscoveryDoi, institutionLiteratureRecord, matchLiteratureDoi, materialSourceRecord, normalizeLiteratureDoi, stableOpenRecordId, verifyDiscoveryBatch,
  type DiscoveryBatch, type DiscoveryRequest, type DiscoverySource, type LiteratureCandidate } from "./projectLiterature";

function usableAbstract(value?: string | null) {
  const text = value?.trim();
  return text && text !== "暂无摘要" ? text : undefined;
}

function sourcePaper(paper: SearchResultPaper, local: boolean): LiteratureCandidate {
  const abstract = usableAbstract(paper.abstract);
  const access = !local && paper.openFullTextUrl ? "有全文入口" : abstract ? "有摘要" : "仅有题录";
  const stableRecord = stableOpenRecordId(paper.source, paper.id);
  const id = local ? `paper:${paper.id}` : JSON.stringify(["open", paper.source, stableRecord]);
  return candidateFromSource({ id, title: paper.title, doi: normalizeLiteratureDoi(paper.doi), paperId: local ? paper.id : undefined,
    sources: [paper.source], access, abstract, authors: paper.authors, year: paper.year,
    origins: [{ key: id, kind: local ? "local" : "open", source: paper.source, recordId: paper.id,
      url: paper.url, fullTextUrl: paper.openFullTextUrl, access,
      sourceVersion: paper.sourceVersion, publicationVersion: paper.publicationVersion, retracted: paper.retracted,
      record: { title: paper.title, doi: normalizeLiteratureDoi(paper.doi), authors: paper.authors, year: paper.year, abstract } }] });
}

export const discoveryServices = {
  queryLocal: queryPaperLibrary, document: getPaperDocumentSnapshot, findSource: findPaperSourceMatches,
  open: fetchAcademicSourceRecords, related: fetchRelatedOpenAlexWorks,
  start: startSideraResearchSearch, inspect: getSideraResearchSearchState, cancel: cancelSideraResearchSearch,
};

function waitForStatus(signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, 500);
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    signal.addEventListener("abort", abort, { once: true });
  });
}

async function searchInstitution(request: DiscoveryRequest, signal: AbortSignal, services: typeof discoveryServices,
  progress?: (message: string) => void): Promise<SideraResearchSearchSnapshot> {
  // A connector may still be showing the previous run while a new task is authenticating.
  const clientRequestId = crypto.randomUUID();
  const before = await services.inspect();
  signal.throwIfAborted();
  if (before.activeAttempt) throw new Error("已有机构检索在运行，可在机构资源页查看。");
  let state = await services.start({ query: request.query, clientRequestId, startReason: "user-search",
    filters: { ...DEFAULT_SIDERA_RESEARCH_FILTERS, yearFrom: request.yearFrom, yearTo: request.yearTo }, resultLimit: 40 });
  const owned = state.activeAttempt?.clientRequestId === clientRequestId ? state.activeAttempt.taskId
    : state.lastFailure?.clientRequestId === clientRequestId ? state.lastFailure.taskId
    : state.lifecycle.find((event) => event.clientRequestId === clientRequestId)?.taskId;
  if (!owned) throw new Error("机构检索未返回本轮任务身份，请从机构资源页检查。");
  const cancel = () => { void services.cancel(owned).catch(() => {}); };
  if (signal.aborted) { cancel(); signal.throwIfAborted(); }
  signal.addEventListener("abort", cancel, { once: true });
  try {
    while (true) {
      signal.throwIfAborted();
      if (state.lastFailure?.taskId === owned) throw new Error(state.lastFailure.message);
      const snapshot = state.displayedSnapshot;
      if (snapshot?.taskId === owned && (snapshot.status === "complete" || snapshot.status === "partial")) return snapshot;
      if (state.activeAttempt?.taskId !== owned) throw new Error("本次机构检索已结束，未收到该任务的结果。");
      progress?.(state.activeAttempt.message);
      await waitForStatus(signal);
      state = await services.inspect(owned);
    }
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

export async function discoverLiterature(request: DiscoveryRequest, target: { databaseDir: string; projectId: string }, signal: AbortSignal,
  onBatch: (batch: DiscoveryBatch) => void, onInstitutionProgress?: (message: string) => void, services = discoveryServices) {
  const exactDoi = exactDiscoveryDoi(request);
  const localRecordsBySource = new Map<string, Paper | null>();
  const recordKey = (source: string, id: string) => JSON.stringify([source, stableOpenRecordId(source, id)]);
  function noteLocalRecord(source: string, id: string, paper: Paper) {
    const key = recordKey(source, id), prior = localRecordsBySource.get(key);
    localRecordsBySource.set(key, prior === undefined || prior?.id === paper.id ? paper : null);
  }
  async function run(source: DiscoverySource): Promise<DiscoveryBatch> {
    signal.throwIfAborted();
    if (source === "local") {
      const page = await services.queryLocal({ ...target, query: exactDoi ? undefined : request.query, exactDoi,
        yearFrom: request.yearFrom, yearTo: request.yearTo, limit: 40, offset: 0, sort: "newest" });
      const rows: LiteratureCandidate[] = [];
      let unverified = 0;
      const localRecords = page.rows.filter((paper) => paper.projectId === target.projectId);
      const matches = matchLiteratureDoi(localRecords, exactDoi);
      for (let i = 0; i < matches.length; i += 4) {
        signal.throwIfAborted();
        const group = await Promise.all(matches.slice(i, i + 4).map(async (paper: Paper) => {
          const row = sourcePaper(paper, true);
          const prefix = `${target.projectId}:`;
          const legacyId = paper.id.startsWith(prefix) ? paper.id.slice(prefix.length) : paper.id;
          if ((paper.source === "arxiv" || paper.source === "openalex") && legacyId.startsWith(`${paper.source}:`)) {
            noteLocalRecord(paper.source, legacyId, paper);
          }
          try {
            const files = await services.document({ ...target, paperId: paper.id });
            if (files?.paperId !== paper.id || files.projectId !== target.projectId) throw new Error("版本归属不符");
            for (const record of files.sources ?? []) {
              if (record.providerRecordId) noteLocalRecord(record.sourceDatabase, record.providerRecordId, paper);
            }
            const readable = paperReadingVersions(files);
            if (readable.length) row.origins![0].access = row.access = "本地已有全文";
            row.origins![0].localFullTexts = readable
              .map((file) => ({ id: file.id, label: file.originalFileName || file.id }));
          } catch { unverified++; }
          return row;
        }));
        rows.push(...group);
      }
      return { source, rows, doiReturnedCount: exactDoi ? localRecords.length : undefined, status: unverified || page.total > page.rows.length ? "partial" : "complete",
        message: `本地共命中 ${page.total} 篇，显示 ${rows.length} 篇${unverified ? `，${unverified} 篇全文状态待核对` : ""}` };
    }
    if (source === "whu") {
      const snapshot = await searchInstitution(exactDoi ? { ...request, query: exactDoi } : request, signal, services, onInstitutionProgress);
      return { source, status: snapshot.status === "partial" ? "partial" : "complete", message: snapshot.message,
        rows: snapshot.candidates.map(item => candidateFromSource(institutionLiteratureRecord(item, snapshot.taskId, undefined, snapshot.epoch))) };
    }
    if (source === "crossref") {
      if (!request.noticesFor) throw Error("请从一篇带 DOI 的论文发起更新核对。");
      return findEditorialNotices(request.noticesFor, signal);
    }
    const query = exactDoi || request.openQuery || request.query;
    const options: SearchOptions = { query, sources: [source], maxResults: 40,
      startYear: request.yearFrom ?? 1000, endYear: request.yearTo ?? new Date().getFullYear() + 1 };
    if (source === "openalex" && request.seed?.relation === "related" && !request.entity) {
      const { papers, coverage: c } = await services.related(options, request.seed.work, signal);
      const limited = c.checked < c.listed || c.eligible > papers.length;
      const message = [`种子题录列出 ${c.listed} 个关联作品标识`, `本轮入选 ${papers.length} 条题录`,
        c.outsideYears && `年份范围外 ${c.outsideYears} 条`, c.unavailable && `题录或年份未核实 ${c.unavailable} 条`,
        c.samePaper && `排除种子本篇 ${c.samePaper} 条`, c.invalidIds && `另有 ${c.invalidIds} 个标识无法识别`,
        limited && `本次最多展示 ${options.maxResults} 条，已检查 ${c.checked} 个标识`].filter(Boolean).join("，");
      return { source, status: limited || c.unavailable || c.invalidIds ? "partial" : "complete", relatedCoverage: c, message,
        rows: papers.map((paper) => sourcePaper(paper, false)) };
    }
    const papers = await services.open(source, options, signal, request.seed, request.entity);
    return { source, status: papers.length >= 40 ? "partial" : "complete", message: "本次最多获取 40 条题录",
      rows: papers.map((paper) => sourcePaper(paper, false)) };
  }
  async function readBatch(source: DiscoverySource): Promise<DiscoveryBatch> {
    try { return verifyDiscoveryBatch(request, await run(source)); }
    catch (error) { return { source, rows: [], status: "failed", message: error instanceof Error ? error.message : String(error) }; }
  }
  async function matchReturnedRecords(batch: DiscoveryBatch): Promise<DiscoveryBatch> {
    const rows: LiteratureCandidate[] = [];
    let unverified = 0;
    for (const row of batch.rows) {
      signal.throwIfAborted();
      const origin = row.origins?.[0];
      const record = origin && materialSourceRecord(origin.kind, origin.source, origin.recordId, origin.key);
      const expected = record && localRecordsBySource.get(recordKey(record.source, record.recordId));
      let paperId: string | undefined;
      if (record && expected && (!row.doi || row.doi !== normalizeLiteratureDoi(expected.doi))) {
        // A duplicate outside the local result page also makes a provider ID ambiguous.
        try {
          const matches = await services.findSource(target.databaseDir, target.projectId, record.source, record.recordId);
          if (matches.length && matches.every(m => m.source === record.source && m.paperId === expected.id)) paperId = expected.id;
        } catch { unverified++; }
      }
      rows.push(paperId && origin ? { ...row, origins: row.origins!.map(o => o === origin ? { ...o, matchedLocalPaperId: paperId } : o) } : row);
    }
    return unverified ? { ...batch, rows, status: "partial", message: [batch.message, `${unverified} 条与本地的来源关联待核对`].filter(Boolean).join("，") }
      : { ...batch, rows };
  }
  const local = request.sources.includes("local") ? readBatch("local") : undefined;
  return Promise.all(request.sources.map(async (source) => {
    let batch = await (source === "local" && local ? local : readBatch(source));
    if (source !== "local" && source !== "crossref" && local && batch.rows.length && (await local).rows.length && localRecordsBySource.size) {
      batch = await matchReturnedRecords(batch);
    }
    signal.throwIfAborted();
    onBatch(batch);
    return batch;
  }));
}
