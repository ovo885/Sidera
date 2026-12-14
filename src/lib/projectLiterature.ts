import type { Paper, PaperRankSignal, ResearchReport } from "../types";
import { abstractExcerptKey, abstractMarker, abstractSourceText, validAbstractExcerpt, type AbstractExcerpt, type AbstractRecord } from "./comparisonAbstracts.ts";
import rankPatterns from "./literatureRankPatterns.json" with { type: "json" };
import type { InstitutionReadingRoute } from "./agentInstitution";
import type { GlossaryTerm, ReadingMarks } from "./documentSections";
import type { DocumentEvidenceAnchor } from "./documentReaderContract";
import type { TableExcerptParts, TableExcerptRole } from "./tableExcerpt";
import type { ComparisonImport } from "./comparisonImport";
import { comparisonCellReportText, comparisonEvidenceKey, comparisonJudgmentText, comparisonSourceSection, escapeComparisonText, proposalGapText } from "./comparisonReportText.ts";
import { comparisonMaterialLabel, hasComparisonMaterial, reproductionFields, tableEvidencePrefix, type ComparisonCell } from "./comparisonCells.ts";
export { comparisonMaterialLabel, hasComparisonMaterial, materialLabels, type ComparisonCell, type ProjectMeasurement } from "./comparisonCells.ts";
import { proposalGapCoverage, type ProposalGap } from "./proposalGaps.ts";
import { writingAttribution, writingCoverage, writingGroupTitles, type WritingBasis, type WritingSection } from "./relatedWriting.ts";
import { hasProjectMeasurement, measurementReportLine } from "./reportMeasurements.ts";
export { hasProjectMeasurement } from "./reportMeasurements.ts";
import { comparabilityLabels, comparisonAnchorKey, judgmentCoverage, judgmentEvidence, type ComparisonJudgment } from "./comparisonJudgments.ts";
import type { SideraNormalizedCandidateDraft, SideraResearchSearchRequest, SideraResearchSearchSnapshot } from "./sideraInstitution";

export const screeningLabels = {
  pending: "待筛",
  included: "纳入",
  deferred: "暂缓",
  excluded: "排除",
} as const;

export const readingLabels = {
  unread: "待读",
  abstract: "已读摘要",
  partial: "已精读部分",
  complete: "已完成精读",
} as const;

export type LiteratureOrigin = {
  key: string;
  kind: "local" | "institution" | "open";
  source: string;
  access: string;
  recordId?: string;
  url?: string;
  fullTextUrl?: string;
  /** Project paper uniquely identified by this provider's record number during a combined search. */
  matchedLocalPaperId?: string;
  onlineReading?: { checkedAt: number } & (
    { route: InstitutionReadingRoute } | { paperId: string; sourceRecordId: string }
  );
  localFullTexts?: { id: string; label: string }[];
  sourceVersion?: string; publicationVersion?: string; retracted?: boolean;
  editorialNotices?: EditorialNotice[];
  record?: { title: string; doi?: string; authors?: string; year?: number; abstract?: string };
  searchTaskId?: string;
  agentRecord?: { conversationId: string; evidenceId?: string; query: string; capturedAt: number };
  resultId?: string;
  generation?: number;
  connectorVersion?: string;
};

type ScreeningDecision = { screening: keyof typeof screeningLabels; reason: string };

export type LiteratureCandidate = {
  id: string;
  addedAtMs?: number;
  title: string;
  doi?: string;
  paperId?: string;
  sources: string[];
  matchedSearchIds: string[];
  access: string;
  screening: keyof typeof screeningLabels;
  reading: keyof typeof readingLabels;
  readingBeforeVersions?: keyof typeof readingLabels;
  reason: string;
  origins?: LiteratureOrigin[];
  aliases?: string[];
  decisionHistory?: ScreeningDecision[];
  needsScreeningReview?: boolean;
  authors?: string;
  year?: number;
  abstract?: string;
  pinned?: boolean;
  methodTag?: string;
  hotspotMatches?: Record<string, string>;
  questionHits?: ReportQuestionHit[];
};

export const literatureRankLabels = { relevance: "最相关", foundation: "开题必读", newest: "近期进展", reproduce: "适合复现" } as const;
export type LiteratureRank = keyof typeof literatureRankLabels;
export const paperRankReasons: Record<PaperRankSignal, string> = {
  overview: "题名含综述或教程关键词", representative: "当前星图中的主题代表论文", code: "摘要提到代码或仓库",
  dataset: "摘要提到数据集或基准", pdf: "已有关联全文可核对",
};
const overviewTitle = new RegExp(rankPatterns.overview, "iu");
const codeAbstract = new RegExp(rankPatterns.code, "iu");
const datasetAbstract = new RegExp(rankPatterns.dataset, "iu");

export function rankLiteratureCandidates(candidates: LiteratureCandidate[], mode: LiteratureRank, researchQuestion: string) {
  const query = researchQuestion.trim().toLowerCase();
  const tokens = unique(query.match(/[\p{L}\p{N}]+/gu) ?? []);
  const matches = (text: string) => tokens.filter((token) => text.toLowerCase().includes(token)).length;
  return candidates.map((item, index) => {
    const abstract = item.abstract ?? "";
    const titleHits = matches(item.title);
    const abstractHits = matches(abstract);
    const reasons: string[] = [];
    let score = titleHits * 4 + abstractHits;
    if (query && item.doi && item.doi === normalizeLiteratureDoi(query)) { score += 50; reasons.push("DOI 精确匹配"); }
    if (titleHits) reasons.push(`题名命中 ${titleHits} 个检索词`);
    else if (abstractHits) reasons.push(`摘要命中 ${abstractHits} 个检索词`);
    if (mode === "foundation" && overviewTitle.test(item.title)) {
      score += 20; reasons.push(paperRankReasons.overview);
    }
    if (mode === "reproduce") {
      if (codeAbstract.test(abstract)) {
        score += 15; reasons.push(paperRankReasons.code);
      }
      if (datasetAbstract.test(abstract)) { score += 5; reasons.push(paperRankReasons.dataset); }
      if (item.access === "本地已有全文") { score += 3; reasons.push(paperRankReasons.pdf); }
    }
    if (mode === "newest") reasons.unshift(item.year ? `发表年份 ${item.year}` : "未提供年份");
    if (!reasons.length) reasons.push("按来源返回顺序排列");
    if (item.pinned) reasons.unshift("已置顶");
    return { item, reasons, score, index };
  }).sort((a, b) => Number(Boolean(b.item.pinned)) - Number(Boolean(a.item.pinned))
    || (mode === "newest" ? (b.item.year ?? 0) - (a.item.year ?? 0) : 0)
    || b.score - a.score || a.index - b.index);
}

export type LiteratureSearch = {
  id: string;
  request: Pick<SideraResearchSearchRequest, "query" | "filters" | "resultLimit" | "connectorIds">;
  candidateIds: string[];
  candidateCount: number;
  doiReturnedCount?: number;
  newCount: number;
  newCandidateIds?: string[];
  sourceDois?: Array<[string, string | null]>;
  partial: boolean;
  checkedAt: number;
};

export type RecentReading = {
  paperId: string;
  versionId: string;
  title: string;
  page: number;
  scrollOffset?: number;
  scale?: number;
  updatedAt: number;
};

export type DocumentTranslation = {
  paperId?: string;
  title?: string;
  page: number;
  selectionId?: string;
  versionId: string;
  sourceHash: string;
  documentSha256?: string;
  sourceKind?: DocumentEvidenceAnchor["sourceKind"];
  parts: Array<{ original: string; translated: string; startOffsetUtf16?: number }>;
  glossarySignature?: string;
  provider?: string;
  model?: string;
};

export const comparisonFields = ["方法", "数据集或样本", "实验条件", "指标", "结果", "局限"] as const;
export type ComparisonField = string;
export type ComparisonEvidence = {
  id: string;
  paperId: string;
  title?: string;
  anchor: DocumentEvidenceAnchor;
  tableRoles?: TableExcerptRole[];
};
export type EvidenceGroup = { id: string; title: string; note: string; evidence: ComparisonEvidence[]; tableParts?: TableExcerptParts<string> };
export type EvidenceContainer = { container: "group" | "question"; id: string };
export type VersionEvidenceReview = EvidenceContainer & {
  ref: ComparisonEvidence; revisedVersionId: string; decision: "retain" | "revise"; note: string; reviewedAt: number;
  updatedAt?: number;
  resolution?: { at: number; result: string; report?: Pick<ResearchReport, "id" | "topic">; reopenedAt?: number };
};
export type TranslationJob = { id: string; versionId: string; paperId: string; title: string; provider: string; model: string;
  batchId?: string; prepareOnly?: boolean; documentSha256?: string; versionLabel?: string;
  selection?: DocumentEvidenceAnchor;
  rangeLabel?: string;
  recognizeScans?: boolean; ocrPages?: number[];
  pages: number[]; finished: number[]; failed: { page: number; reason: string }[]; startedAt: number; updatedAt: number; session: string;
  status: "running" | "paused" | "cancelled" | "completed" | "failed" | "interrupted" };

export function translationPagesComplete(pages: readonly number[], finished: ReadonlySet<number>, failedCount: number) {
  return pages.length > 0 && failedCount === 0 && pages.every((page) => finished.has(page));
}

export function comparisonCellUsed(cell?: ComparisonCell) {
  return hasComparisonMaterial(cell) || hasProjectMeasurement(cell?.experiment);
}

export type ComparisonReportCitation = { offset: number; referenceIndex: number };
export type ComparisonReportParagraph = { line: number; field: string } & (
  { kind?: "paper" | "measurement"; paperId: string; sourceText?: string; abstractIndices?: number[] } | { kind: "cross-paper"; coverage: string; evidenceFields?: Record<string, string>; paperId?: never } |
  { kind: "proposal-gap"; gapId: string; category: ProposalGap["kind"]; question?: string; coverage: string; paperId?: never } |
  (WritingBasis & { kind: "writing"; sectionId: string; paragraphId: string; sourceText?: string; groupTitles: string[]; coverage: string; paperId?: never })
);

export type ComparisonSnapshotSource = {
  before: string; after: string;
  oldTopic?: { id: string; title: string }; newTopic?: { id: string; title: string };
  memberId: string; change: "added" | "removed"; corpus: boolean;
};
export type SnapshotComparisonFocus = { tableId: string; paperId: string; source: ComparisonSnapshotSource };
export type HotspotRunLocation = { followId: string; from: string; to: string; memberId?: string };
export type HotspotFollowLocation = HotspotRunLocation | { followId: string; from?: never; to?: never; memberId?: never };
export type HotspotSearchOrigin = { followId: string; snapshot: string; topic: string; title: string; from?: string };
export function hotspotSearchLocation(origin: HotspotSearchOrigin): HotspotFollowLocation {
  return origin.from ? { followId: origin.followId, from: origin.from, to: origin.snapshot } : { followId: origin.followId };
}
export function hotspotSearchKey(origin: HotspotSearchOrigin) {
  return JSON.stringify([origin.followId, origin.snapshot, origin.topic]);
}
export type HotspotSnapshotFocus = {
  follow: HotspotRunLocation;
  source: Pick<ComparisonSnapshotSource, "before" | "after" | "oldTopic" | "newTopic"> &
    Partial<Pick<ComparisonSnapshotSource, "memberId" | "change" | "corpus">>;
};
export type SnapshotViewFocus = SnapshotComparisonFocus | HotspotSnapshotFocus | { reportId: string; source: ComparisonSnapshotSource };
export type ComparisonDiscoverySource = Pick<ReportQuestionHit, "runId" | "resultId" | "request" | "checkedAt" | "origins"> & {
  field: string; review?: { batchId: string; candidateId: string; commitId: string; sourceRecordId: string; originalDoi?: string };
  record?: ReportQuestionHit["record"];
  abstractRecords?: AbstractRecord[];
  localMaterial?: keyof typeof comparisonIntakeLabels;
  localCheckedAt?: number;
};
export const comparisonIntakeLabels = { pdf: "本地已有全文", abstract: "本地仅有摘要", metadata: "本地仅有题录", unknown: "本地全文状态待核对" } as const;
export type PendingComparisonHit = Pick<ComparisonDiscoverySource, "runId" | "request" | "checkedAt" | "field"> & { hit: LiteratureCandidate };
export type ComparisonPaper = Pick<Paper, "id" | "title" | "doi"> & {
  snapshotSources?: ComparisonSnapshotSource[]; discoverySources?: ComparisonDiscoverySource[];
};

export function comparisonIntakeMaterial(paper: ComparisonPaper, field?: string) {
  let latest: ComparisonDiscoverySource | undefined;
  for (const source of paper.discoverySources ?? []) {
    if (!source.localMaterial || (field !== undefined && source.field !== field)) continue;
    if (!latest || (source.localCheckedAt ?? source.checkedAt) >= (latest.localCheckedAt ?? latest.checkedAt)) latest = source;
  }
  return latest?.localMaterial;
}

export function snapshotSourceKey(source: ComparisonSnapshotSource) {
  return JSON.stringify([source.before, source.after, source.oldTopic?.id, source.newTopic?.id, source.memberId, source.change, source.corpus]);
}
export function snapshotComparisonOrigin({ tableId, paperId, source }: SnapshotComparisonFocus) {
  return JSON.stringify([tableId, paperId, "snapshot", snapshotSourceKey(source)]);
}
export function comparisonDiscoveryKey(source: ComparisonDiscoverySource) {
  return JSON.stringify([source.runId, source.resultId, source.field, ...(source.review ? [source.review.commitId, source.review.candidateId] : [])]);
}
export function pendingComparisonKey(row: PendingComparisonHit) {
  return JSON.stringify([row.runId, row.hit.id, row.field]);
}
export function comparisonSourceFromHit(run: Pick<LiteratureDiscovery, "runId" | "request" | "checkedAt">,
  hit: LiteratureCandidate, field: string): ComparisonDiscoverySource {
  const { title, doi, authors, year, abstract, access } = hit;
  const abstractRecords = (hit.origins ?? []).flatMap(origin => {
    const record = origin.record ?? (hit.origins?.length === 1 ? hit : undefined);
    if (!record?.abstract?.trim() || record.abstract.trim() === "暂无摘要") return [];
    return [{ kind: origin.kind, source: origin.source, originKey: origin.key, recordId: origin.recordId, url: origin.url,
      title: record.title, doi: record.doi, abstract: record.abstract }];
  });
  return { runId: run.runId, request: run.request, checkedAt: run.checkedAt, resultId: hit.id, field,
    origins: discoveryHitOrigins(hit), record: { title, doi, authors, year, abstract, access }, abstractRecords };
}
export function snapshotChangeLabel(change: Pick<ComparisonSnapshotSource, "change" | "corpus">) {
  if (change.corpus) return change.change === "added" ? "语料新增" : "移出语料";
  return change.change === "added" ? "主题新增成员" : "移出主题";
}

export type LiteratureComparison = {
  id: string;
  question: string;
  fields?: string[];
  papers: ComparisonPaper[];
  pendingHits?: PendingComparisonHit[];
  rows: Record<string, Partial<Record<ComparisonField, ComparisonCell>>>;
  judgments?: Partial<Record<ComparisonField, ComparisonJudgment>>;
  proposalGaps?: ProposalGap[];
  writingDraft?: true;
  writingSections?: WritingSection[];
};
export function isStandaloneWritingDraft(table?: LiteratureComparison) {
  return !!table?.writingDraft && !table.papers.length;
}
export function matchingComparisonPaper(papers: ComparisonPaper[], paper: Pick<Paper, "id" | "doi">) {
  const doi = normalizeLiteratureDoi(paper.doi);
  return papers.find((entry) => entry.id === paper.id)
    ?? (doi ? papers.find((entry) => normalizeLiteratureDoi(entry.doi) === doi) : undefined);
}

function mergeComparisonSources<T>(previous: T[] | undefined, incoming: T[] | undefined, key: (item: T) => string) {
  if (!incoming?.length) return previous;
  const seen = new Set(previous?.map(key));
  const added = incoming.filter((item) => {
    const id = key(item);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  return added.length ? [...(previous ?? []), ...added] : previous;
}

export function addComparisonPapers(table: LiteratureComparison, additions: ComparisonPaper[], matchBy: "paper-or-doi" | "paper-id" = "paper-or-doi") {
  const papers = [...table.papers];
  let changed = false;
  for (const paper of additions) {
    const member = matchBy === "paper-id" ? papers.find((row) => row.id === paper.id) : matchingComparisonPaper(papers, paper);
    if (!member) {
      papers.push(paper);
      changed = true;
    } else {
      const snapshotSources = mergeComparisonSources(member.snapshotSources, paper.snapshotSources, snapshotSourceKey);
      const discoverySources = mergeComparisonSources(member.discoverySources, paper.discoverySources, comparisonDiscoveryKey);
      if (snapshotSources !== member.snapshotSources || discoverySources !== member.discoverySources) {
        papers[papers.indexOf(member)] = { ...member,
          ...(snapshotSources !== member.snapshotSources && { snapshotSources }),
          ...(discoverySources !== member.discoverySources && { discoverySources }) };
        changed = true;
      }
    }
  }
  return changed ? { ...table, papers } : table;
}

function comparisonProviderKey(origin: Pick<LiteratureOrigin, "kind" | "source" | "key" | "recordId">) {
  const record = materialSourceRecord(origin.kind, origin.source, origin.recordId, origin.key);
  return record && JSON.stringify([origin.kind, record.source, origin.kind === "open" ? stableOpenRecordId(record.source, record.recordId) : record.recordId]);
}

export function addDiscoveryComparisonPapers(table: LiteratureComparison, columns: ComparisonPaper[], pending: PendingComparisonHit[] = [],
  matchBy: "paper-or-doi" | "paper-id" = "paper-id") {
  let updated = addComparisonPapers(table, columns, matchBy);
  const waiting = mergeComparisonSources(updated.pendingHits, pending, pendingComparisonKey);
  if (!waiting?.length) return updated;
  const attached = new Set(updated.papers.flatMap(paper => (paper.discoverySources ?? []).map(s => JSON.stringify([s.runId, s.resultId, s.field]))));
  const justStaged = new Set(pending.map(pendingComparisonKey));
  const remaining: PendingComparisonHit[] = [], recovered: ComparisonPaper[] = [];
  for (const row of waiting) {
    const key = pendingComparisonKey(row);
    if (attached.has(key)) continue;
    if (justStaged.has(key)) { remaining.push(row); continue; }
    // Only a newly verified column can resolve an earlier waiting hit. Old columns cannot settle an ambiguous lookup.
    const doi = savedCandidateDoi(row.hit);
    const providerKeys = new Set(row.hit.origins?.map(comparisonProviderKey).filter((k): k is string => !!k));
    const matches = columns.filter(column => {
      const localDoi = normalizeLiteratureDoi(column.doi);
      if (doi && localDoi && doi !== localDoi) return false;
      return column.discoverySources?.some(source => source.field === row.field && (doi && doi === localDoi
        || source.origins.some(origin => { const id = comparisonProviderKey(origin); return id !== undefined && providerKeys.has(id); })));
    });
    if (new Set(matches.map(p => p.id)).size !== 1 || (doi && updated.papers.filter(p => normalizeLiteratureDoi(p.doi) === doi).length > 1)) {
      remaining.push(row); continue;
    }
    const paper = matchBy === "paper-id" ? matches[0] : matchingComparisonPaper(updated.papers, matches[0])!;
    recovered.push({ id: paper.id, title: paper.title, doi: paper.doi, discoverySources: [comparisonSourceFromHit(row, row.hit, row.field)] });
  }
  if (recovered.length) updated = addComparisonPapers(updated, recovered, "paper-id");
  if (waiting === updated.pendingHits && remaining.length === waiting.length) return updated;
  return { ...updated, pendingHits: remaining.length ? remaining : undefined };
}

export const researchOutputLabels = { meeting: "组会简报", proposal: "开题综述", reproduction: "复现清单", related: "相关工作" } as const;
export type ResearchOutput = keyof typeof researchOutputLabels;
const outputHeadings = { meeting: "文献对照", proposal: "研究现状与依据", reproduction: "逐篇复现条件", related: "已有工作的比较" } as const;

export function comparisonOutputLabel(report: ResearchReport) {
  const purpose = report.literatureComparison?.purpose ?? (Object.keys(outputHeadings) as ResearchOutput[])
    .find((kind) => report.content.includes(`\n## ${outputHeadings[kind]}\n`)) ?? "meeting";
  return researchOutputLabels[purpose];
}

export function fieldsForComparison(table: LiteratureComparison) {
  const values = [...(table.fields ?? comparisonFields), ...Object.values(table.rows).flatMap(Object.keys),
    ...Object.keys(table.judgments ?? {}), ...Object.values(table.judgments ?? {}).flatMap((entry) => entry?.contextFields ?? []),
    ...(table.proposalGaps ?? []).map((gap) => gap.field)];
  return [...new Set(values)].filter((field) => field.trim() && !Object.hasOwn(Object.prototype, field) && field !== "prototype");
}

export function comparisonFieldInUse(table: LiteratureComparison, field: string) {
  return Boolean(table.judgments?.[field] || Object.values(table.judgments ?? {}).some((entry) => entry?.contextFields?.includes(field))
    || table.pendingHits?.some(row => row.field === field)
    || table.proposalGaps?.some((gap) => gap.field === field) || Object.values(table.rows).some((row) => comparisonCellUsed(row[field])));
}

export function addReadingExcerpt(table: LiteratureComparison, field: string, evidence: ComparisonEvidence,
  mode: "fill-empty" | "citation-only" = "fill-empty"): LiteratureComparison {
  const { paperId, anchor } = evidence;
  if (!table.papers.some((paper) => paper.id === paperId) || !fieldsForComparison(table).includes(field)) {
    throw new Error("该论文或字段已移出比较表，请重新选择。");
  }
  const row = table.rows[paperId] ?? {};
  const cell = row[field] ?? { value: "", material: "", evidence: [] };
  if (cell.evidence.some((item) => item.paperId === paperId && item.anchor.id === anchor.id
    && item.anchor.documentVersionId === anchor.documentVersionId && item.anchor.documentSha256 === anchor.documentSha256)) return table;
  const fillFromQuote = mode === "fill-empty" && !cell.value.trim() && ["", "missing", "full-text"].includes(cell.material);
  const next: ComparisonCell = {
    ...cell, value: fillFromQuote ? anchor.quote : cell.value,
    material: fillFromQuote || !cell.material ? "full-text" : cell.material,
    evidence: [...cell.evidence, evidence],
  };
  return { ...table, rows: { ...table.rows, [paperId]: { ...row, [field]: next } } };
}

export function addRevisedCellEvidence(table: LiteratureComparison, field: string, original: DocumentEvidenceAnchor,
  revisedVersionId: string, ref: ComparisonEvidence) {
  const originalKey = comparisonAnchorKey({ paperId: ref.paperId, id: original.id, anchor: original });
  const refs = table.rows[ref.paperId]?.[field]?.evidence;
  const bound = refs?.find((entry) => comparisonAnchorKey(entry) === originalKey);
  if (!bound || bound.anchor.pageIndex !== original.pageIndex || bound.anchor.quote !== original.quote) {
    throw Error("这条原引用已移出比较项或发生变化，请从补查记录重新核对。");
  }
  const { anchor } = ref;
  if (!revisedVersionId || original.documentVersionId === revisedVersionId || anchor.documentVersionId !== revisedVersionId
    || !anchor.documentSha256 || !anchor.quote.trim()) throw Error("请选择本次新增全文中的原文。");
  const existing = refs?.find((entry) => entry.paperId === ref.paperId && entry.anchor.documentVersionId === revisedVersionId
    && entry.anchor.documentSha256 === anchor.documentSha256 && entry.anchor.sourceKind === anchor.sourceKind
    && entry.anchor.pageIndex === anchor.pageIndex && entry.anchor.startOffsetUtf16 === anchor.startOffsetUtf16
    && entry.anchor.endOffsetUtf16 === anchor.endOffsetUtf16 && entry.anchor.quote === anchor.quote);
  const next = addReadingExcerpt(table, field, existing ?? ref, "citation-only");
  const row = next.rows[ref.paperId], cell = row[field]!;
  const revised = comparisonAnchorKey(existing ?? ref);
  const links = cell.editionLinks ?? [];
  if (links.some(link => link.original === originalKey && link.revised === revised)) return next;
  if (!cell.evidence.some(item => comparisonAnchorKey(item) === revised)) throw Error("新版摘录的位置已变化，请重新选取。");
  const editionLinks = [...links, { original: originalKey, revised }];
  return { ...next, rows: { ...next.rows, [ref.paperId]: { ...row, [field]: { ...cell, editionLinks } } } };
}

export type LiteratureComparisonDraft = {
  projectId: string;
  libraryKey: string;
  comparison: LiteratureComparison;
  updatedAt: number;
};

export type ReportQuestion = {
  id: string; reportId: string; reportTopic: string; line?: number; excerpt?: string;
  text: string; createdAt: number; resolvedAt?: number; answer?: string;
  evidence?: ReportQuestionEvidence[];
  followedSearches?: { id: string; seenIds: string[] }[];
};
export type ReportQuestionHit = {
  questionId: string; runId: string; resultId: string; request: DiscoveryRequest; checkedAt: number;
  watchId?: string; disposition?: "suggested" | "adopted" | "dismissed";
  record?: Pick<LiteratureCandidate, "title" | "doi" | "authors" | "year" | "abstract" | "access">;
  origins: (Pick<LiteratureOrigin, "key" | "kind" | "source" | "recordId"> & Partial<Pick<LiteratureOrigin, "access" | "url">>)[];
};
export type ReportQuestionEvidence = ComparisonEvidence & { title: string; doi?: string };
export type QuestionReadingPaper = { materialId: string; paperId: string; title: string; versionId: string; anchor?: DocumentEvidenceAnchor };
export type ReportQuestionDocument = { questionId: string; paperId: string; title: string; versionId?: string; anchor?: DocumentEvidenceAnchor;
  materialId?: string; returnToReport?: boolean; companion?: QuestionReadingPaper };
export type LiteratureSearchPrefill = Partial<DiscoveryRequest> & {
  query: string; rank?: LiteratureRank; questionId?: string; report?: Pick<ReportQuestion, "reportId" | "line">;
  comparison?: ComparisonSearchTarget;
  hotspot?: HotspotSearchOrigin;
  seedPaper?: { id: string; title: string };
  returnToReportQuestion?: boolean;
  savedHit?: { discoveryId: string; runId: string; candidateId: string } };
export type OpenQuestionSearch = (query: string, question?: ReportQuestion, savedHit?: LiteratureSearchPrefill["savedHit"],
  options?: Pick<LiteratureSearchPrefill, "sources" | "seed" | "comparison">) => void;
export function reportQuestionOrigin(item: Pick<ReportQuestion, "line">) {
  return item.line === undefined ? "report-questions" : `paragraph-${item.line}`;
}
export function findSavedQuestionHit(data: ProjectLiterature | null, prefill?: LiteratureSearchPrefill) {
  const requested = prefill?.savedHit;
  if (!data || !prefill?.questionId || !requested) return undefined;
  for (const paper of data.candidates) {
    const hit = paper.questionHits?.find((item) => item.questionId === prefill.questionId && item.runId === requested.runId
      && item.resultId === requested.candidateId && discoveryQueryKey(item.request) === requested.discoveryId);
    if (hit) return hit;
  }
}

export function attachQuestionEvidence(current: ProjectLiterature, questionId: string, ref: ReportQuestionEvidence): ProjectLiterature {
  const question = current.reportQuestions?.find((q) => q.id === questionId);
  if (!question) throw Error("这条待补问题已不在当前课题。");
  const key = comparisonAnchorKey(ref);
  if (question.evidence?.some((entry) => comparisonAnchorKey(entry) === key)) return current;
  return { ...current, reportQuestions: current.reportQuestions!.map((entry) => entry.id === questionId
    ? { ...entry, evidence: [...(entry.evidence ?? []), ref] } : entry) };
}

export function adoptedForQuestion(paper: LiteratureCandidate, questionId: string) {
  return paper.questionHits?.some(hit => hit.questionId === questionId && (!hit.disposition || hit.disposition === "adopted")) ?? false;
}

export function attachAdoptedQuestionEvidence(current: ProjectLiterature, questionId: string, candidateId: string, ref: ReportQuestionEvidence) {
  const matches = current.candidates.filter(paper => (paper.id === candidateId || paper.aliases?.includes(candidateId))
    && adoptedForQuestion(paper, questionId) && candidateLocalIds(paper).includes(ref.paperId));
  if (matches.length !== 1) throw Error("该论文在此问题中的采用状态或题录归属已变化，请重新打开问题。");
  return attachQuestionEvidence(current, questionId, ref);
}

export function addGroupExcerpt(current: ProjectLiterature, groupId: string, ref: ComparisonEvidence): ProjectLiterature {
  const group = current.evidenceGroups?.find((item) => item.id === groupId);
  if (!group) throw Error("这份证据组已不在当前课题，请重新选择。");
  const key = comparisonAnchorKey(ref);
  if (group.evidence.some((entry) => comparisonAnchorKey(entry) === key)) return current;
  return { ...current, evidenceGroups: current.evidenceGroups!.map((item) => item.id === group.id
    ? { ...item, evidence: [...item.evidence, ref] } : item) };
}

export function addReviewedVersionEvidence(current: ProjectLiterature, target: EvidenceContainer, originalKey: string,
  expectedVersion: string, ref: ReportQuestionEvidence): ProjectLiterature {
  const container = target.container === "group" ? current.evidenceGroups?.find((g) => g.id === target.id)
    : current.reportQuestions?.find((q) => q.id === target.id);
  const original = container?.evidence?.find((entry) => comparisonAnchorKey(entry) === originalKey);
  if (!original || original.paperId !== ref.paperId || !expectedVersion || ref.anchor.documentVersionId !== expectedVersion
      || original.anchor.documentVersionId === expectedVersion) throw Error("原依据、目标文件或所属记录已变化，请从补查记录重新打开。");
  if (target.container === "question") return attachQuestionEvidence(current, target.id, ref);
  return addGroupExcerpt(current, target.id, ref);
}

export function versionEvidenceReviewKey(target: EvidenceContainer, original: ComparisonEvidence, revisedVersionId: string) {
  return JSON.stringify([target.container, target.id, comparisonAnchorKey(original), revisedVersionId]);
}

export function saveVersionEvidenceReview(current: ProjectLiterature, review: VersionEvidenceReview, expectedAt?: number): ProjectLiterature {
  const originalKey = comparisonAnchorKey(review.ref);
  const container = review.container === "group" ? current.evidenceGroups?.find((group) => group.id === review.id)
    : current.reportQuestions?.find((question) => question.id === review.id);
  if (!review.revisedVersionId || review.ref.anchor.documentVersionId === review.revisedVersionId ||
      !container?.evidence?.some((ref) => comparisonAnchorKey(ref) === originalKey)) throw Error("这条原文或使用位置已更新，请重新核对。");
  const key = versionEvidenceReviewKey(review, review.ref, review.revisedVersionId);
  const previous = current.versionEvidenceReviews?.[key];
  const note = review.note.trim();
  if (previous?.decision === review.decision && previous.note === note) return current;
  if ((previous?.updatedAt ?? previous?.reviewedAt) !== expectedAt) throw Error("该项已有较新的复核决定，请重新打开后保存。");
  const updatedAt = Math.max(review.reviewedAt, (expectedAt ?? 0) + 1);
  return { ...current, versionEvidenceReviews: { ...current.versionEvidenceReviews, [key]: { ...review, note, updatedAt,
    resolution: previous?.resolution && { ...previous.resolution, reopenedAt: updatedAt } } } };
}

export function resolveVersionEvidenceReview(current: ProjectLiterature, key: string, expectedAt: number,
  action: { result: string; report?: Pick<ResearchReport, "id" | "topic"> } | "reopen", now: number): ProjectLiterature {
  const review = current.versionEvidenceReviews?.[key];
  if (!review || review.decision !== "revise") throw Error("该条原文的复核决定已变化。");
  const previous = review.resolution, complete = previous && !previous.reopenedAt;
  if (action === "reopen" && !complete) return current;
  if (action !== "reopen") {
    if (!action.result.trim() && !action.report) throw Error("请填写处理结果或选择修订版报告。");
    if (complete && previous.result === action.result.trim() && previous.report?.id === action.report?.id) return current;
  }
  if ((review.updatedAt ?? review.reviewedAt) !== expectedAt) throw Error("这项复核已有变化，请重新核对处理记录。");
  const updatedAt = Math.max(expectedAt + 1, now);
  const resolution = action === "reopen" ? { ...previous!, reopenedAt: updatedAt }
    : { at: updatedAt, result: action.result.trim(), report: action.report };
  return { ...current, versionEvidenceReviews: { ...current.versionEvidenceReviews, [key]: { ...review, resolution, updatedAt } } };
}

export type ProjectLiterature = {
  candidateSchema?: 1;
  question: string;
  candidates: LiteratureCandidate[];
  searches: LiteratureSearch[];
  recentReading?: RecentReading;
  comparisons: LiteratureComparison[];
  comparisonImports?: Record<string, ComparisonImport>;
  readingListImports?: Record<string, { candidateId: string; sourceKey: string; reviewCandidateId: string }>;
  reportQuestions?: ReportQuestion[];
  versionEvidenceReviews?: Record<string, VersionEvidenceReview>;
  translations?: Record<string, DocumentTranslation[]>;
  readingMarks?: Record<string, ReadingMarks>;
  glossary?: GlossaryTerm[];
  evidenceGroups?: EvidenceGroup[];
  translationJobs?: TranslationJob[];
  watches?: LiteratureWatch[];
  followedHotspots?: FollowedHotspot[];
  discoveries?: LiteratureDiscovery[];
};

export type DiscoverySource = "local" | "whu" | "arxiv" | "openalex" | "crossref";
export const discoverySourceLabels = { local: "本地文献库", whu: "武大图书馆", arxiv: "arXiv", openalex: "OpenAlex", crossref: "Crossref 更新通知" } as const;
export const seedRelationLabels = { references: "参考文献", citing: "后续引用", related: "主题相关论文" } as const;
export type DiscoverySeed = { work: string; relation: keyof typeof seedRelationLabels };
export type RelatedWorksCoverage = {
  listed: number; checked: number; unavailable: number; invalidIds: number; outsideYears: number; samePaper: number; eligible: number;
};
export type DiscoveryRequest = { query: string; openQuery?: string; sources: DiscoverySource[]; yearFrom?: number; yearTo?: number;
  seed?: DiscoverySeed;
  noticesFor?: { doi: string; title: string };
  entity?: { kind: "author" | "journal"; id: string; name: string } };
export type DiscoveryBatch = { source: DiscoverySource; status: "complete" | "partial" | "failed"; message?: string; rows: LiteratureCandidate[];
  relatedCoverage?: RelatedWorksCoverage;
  /** Number of source records before verifying an exact DOI, including records without a DOI. */
  doiReturnedCount?: number };
export type LiteratureDiscovery = { id: string; runId: string; request: DiscoveryRequest; checkedAt: number; batches: Array<Omit<DiscoveryBatch, "rows"> & { count: number }>;
  results: LiteratureCandidate[]; seenIds: string[]; newIds: string[]; sourceDois?: [string, string | null][];
  sourceFacts?: [string, SourceFacts][]; changes?: DiscoveryChange[] };
export type EditorialRegistration = { source: string; date?: string };
export type EditorialNotice = { doi: string; kind: "correction" | "retraction"; title: string; source: string; date?: string; dateConflict?: boolean;
  registrations?: EditorialRegistration[] };
type SourceFacts = { doi?: string; title: string; access: string; version?: string; publication?: string; retracted?: boolean; noticeKeys?: string[]; localVersionIds?: string[] };
export type DiscoveryChange = { id: string; title: string; source: string; url?: string; kind: "version" | "published" | "retraction" | "correction" | "metadata" | "fulltext";
  detail: string; paperId?: string; documentVersionId?: string; previousVersionIds?: string[]; registrations?: EditorialRegistration[] };
export type ComparisonSearchTarget = { tableId: string; field: string; origin: string };
type ComparisonSearchOrigin = ComparisonSearchTarget & { question: string };
export type ComparisonWatchMatch = ComparisonSearchOrigin & { ids: string[] };
export type LiteratureWatch = { id: string; request: DiscoveryRequest; days: number; enabled: boolean; nextAt: number;
  notification?: "overview" | "in-app";
  hotspotOrigins?: (HotspotSearchOrigin & { linkedAt: number })[];
  comparisonOrigins?: (ComparisonSearchOrigin & { linkedAt: number; seenIds: string[] })[];
  seenIds?: string[];
  waitingForNetwork?: boolean;
  lease?: { id: string; expires: number }; history: { at: number; runId: string; added: string[]; changes?: DiscoveryChange[];
    comparisonMatches?: ComparisonWatchMatch[]; comparisonHits?: LiteratureCandidate[];
    hotspotOrigins?: HotspotSearchOrigin[]; message: string; outcome: "done" | "partial" | "failed" | "cancelled" }[] };

function ensureDiscoveryWatch(watches: LiteratureWatch[] | undefined, baseline: LiteratureDiscovery, days: number, now: number): LiteratureWatch[] {
  const existing = watches?.find((w) => w.id === baseline.id);
  if (existing && watches) return existing.seenIds ? watches : watches.map((w) => w === existing ? { ...w, seenIds: baseline.seenIds } : w);
  return [...(watches ?? []), { id: baseline.id, request: baseline.request, days, enabled: true, nextAt: now + days * 86400000, history: [], seenIds: baseline.seenIds }];
}

export function comparisonSearchKey(target: Pick<ComparisonSearchTarget, "tableId" | "field">) {
  return JSON.stringify([target.tableId, target.field]);
}

export function followComparisonSearch(current: ProjectLiterature, table: LiteratureComparison, field: string, origin: string,
  discoveryId: string, runId: string, days: number, now: number): ProjectLiterature {
  const baseline = current.discoveries?.find(entry => entry.id === discoveryId && entry.runId === runId);
  if (!baseline?.batches.some(batch => batch.status !== "failed")) throw Error("请重新打开有来源返回的检索结果。");
  if (![1, 7, 30].includes(days) || !fieldsForComparison(table).includes(field)) throw Error("请核对比较字段和补查频率。");
  const watches = ensureDiscoveryWatch(current.watches, baseline, days, now);
  const target = { tableId: table.id, field, origin, question: table.question, linkedAt: now, seenIds: baseline.seenIds };
  const rule = watches.find(watch => watch.id === discoveryId)!;
  if (rule.comparisonOrigins?.some(item => comparisonSearchKey(item) === comparisonSearchKey(target))) return current;
  return { ...current, watches: watches.map(watch => watch === rule
    ? { ...watch, comparisonOrigins: [...(rule.comparisonOrigins ?? []), target] } : watch) };
}

export function followQuestionSearch(current: ProjectLiterature, questionId: string, request: DiscoveryRequest, now: number): ProjectLiterature {
  const id = discoveryQueryKey(request);
  const question = current.reportQuestions?.find((q) => q.id === questionId);
  if (!question || question.resolvedAt) throw Error("请在待补清单中打开这条未处理的问题。");
  const baseline = current.discoveries?.find((search) => search.id === id);
  if (!baseline) throw Error("检索条件已变化，请重新打开本次结果。");
  const configured = current.watches?.some((rule) => rule.id === id);
  const linked = question.followedSearches?.some((search) => search.id === id);
  if (configured && linked) return current;
  const watches = ensureDiscoveryWatch(current.watches, baseline, 7, now);
  return { ...current, watches, reportQuestions: current.reportQuestions!.map((q) => q.id === questionId && !linked
    ? { ...q, followedSearches: [...(q.followedSearches ?? []), { id, seenIds: baseline.seenIds }] } : q) };
}

export type HotspotFollowRun = {
  from: string; to: string; addedIds: string[]; removed: number; corpusAdded: number; at: number;
  oldTopic?: { id: string; title: string }; newTopic?: { id: string; title: string };
  /** Mixed batches require individual IDs. Older histories may contain counts only. */
  corpusAddedIds?: string[];
};
export type FollowedHotspot = { id: string; title: string; snapshot: string; topic: string; stoppedAt?: number; history: HotspotFollowRun[] };

export function setHotspotFollowActive(current: ProjectLiterature, id: string, active: boolean, at: number) {
  const follows = current.followedHotspots, follow = follows?.find((item) => item.id === id);
  if (!follows || !follow || (follow.stoppedAt === undefined) === active) return current;
  return { ...current, followedHotspots: follows.map((item) => item.id === id ? { ...item, stoppedAt: active ? undefined : at } : item) };
}

export function followHotspotSearch(current: ProjectLiterature, origin: HotspotSearchOrigin, discoveryId: string, runId: string,
  days: number, now: number): ProjectLiterature {
  const baseline = current.discoveries?.find((r) => r.id === discoveryId && r.runId === runId);
  if (!baseline?.batches.some((b) => b.status !== "failed")) throw Error("检索结果已更新或没有来源返回，请重新打开要跟踪的结果。");
  if (![1, 7, 30].includes(days)) throw Error("请选择有效的补查频率。");
  const follow = current.followedHotspots?.find((f) => f.id === origin.followId);
  const run = follow?.history.find((r) => r.to === origin.snapshot && r.newTopic?.id === origin.topic && (!origin.from || r.from === origin.from));
  const currentTopic = !origin.from && follow?.snapshot === origin.snapshot && follow.topic === origin.topic;
  const title = run?.newTopic?.title ?? (currentTopic ? follow.title : undefined);
  if (!title) throw Error("这次检索的热点起点已变化，请回到关注记录重新打开。");
  const watches = ensureDiscoveryWatch(current.watches, baseline, days, now);
  const source: HotspotSearchOrigin = { followId: origin.followId, snapshot: origin.snapshot, topic: origin.topic, title, ...(run && { from: run.from }) };
  const rule = watches.find((item) => item.id === discoveryId)!;
  if (rule.hotspotOrigins?.some((o) => hotspotSearchKey(o) === hotspotSearchKey(source))) return watches === current.watches ? current : { ...current, watches };
  return { ...current, watches: watches.map((w) => w === rule ? { ...w, hotspotOrigins: [...(w.hotspotOrigins ?? []), { ...source, linkedAt: now }] } : w) };
}

export function hotspotCorpusAdditions(run: HotspotFollowRun) {
  if (run.corpusAdded === 0) return new Set<string>();
  if (run.corpusAdded === run.addedIds.length) return new Set(run.addedIds);
  return run.corpusAddedIds && new Set(run.corpusAddedIds);
}

export function hotspotAdditionLabel(corpus?: boolean) {
  if (corpus === undefined) return "主题新增，旧记录未区分来源";
  return corpus ? "快照语料新增" : "已有文献转入主题";
}

export function localHotspotCandidates(candidates: LiteratureCandidate[]) {
  const index = new Map<string, LiteratureCandidate | null>();
  for (const paper of candidates) for (const id of candidateLocalIds(paper)) index.set(id, index.has(id) ? null : paper);
  return index;
}

export function addHotspotPapersToReadingList(current: ProjectLiterature, location: HotspotRunLocation, selection: ReadonlySet<string>) {
  const run = current.followedHotspots?.find((f) => f.id === location.followId)?.history.find((r) => r.from === location.from && r.to === location.to);
  if (!run) throw Error("这次热点更新已移出记录，请返回总览重新选择。");
  const membership = new Set(run.addedIds), index = localHotspotCandidates(current.candidates), ids = new Set<string>();
  for (const id of selection) {
    const paper = index.get(id);
    if (!membership.has(id) || !paper) throw Error("所选文献与这次热点更新的题录不符，请重新核对。");
    ids.add(paper.id);
  }
  return queueSavedPapers(current, ids, selection.size);
}

export function advanceFollowedHotspot(current: ProjectLiterature, expected: FollowedHotspot, to: string, topic: string,
  title: string, changes: { id: string; change: string; corpus: boolean }[], papers: Paper[], at: number) {
  const follow = current.followedHotspots?.find((row) => row.id === expected.id);
  if (!follow || follow.stoppedAt !== undefined || follow.snapshot !== expected.snapshot || follow.topic !== expected.topic || to === follow.snapshot) return current;
  const added = new Set(changes.filter((row) => row.change === "added").map((row) => row.id));
  const corpus = new Set(changes.filter((row) => row.change === "added" && row.corpus).map((row) => row.id));
  const previous = localHotspotCandidates(current.candidates);
  let candidates = current.candidates;
  for (const paper of papers) {
    if (!added.has(paper.id)) continue;
    const existing = previous.get(paper.id);
    const access = existing?.origins?.find((o) => o.kind === "local" && o.recordId === paper.id)?.access
      ?? (paper.abstract?.trim() ? "有摘要" : "仅有题录");
    candidates = upsertLiteratureCandidate(candidates, {
      id: `paper:${paper.id}`, paperId: paper.id, title: paper.title, doi: paper.doi, authors: paper.authors,
      year: paper.year, abstract: paper.abstract, sources: [paper.source], access, hotspotMatches: { [follow.id]: title },
      origins: [{ key: `paper:${paper.id}`, kind: "local", recordId: paper.id, access, source: paper.source, url: paper.url }],
    }, follow.id, at);
  }
  const history: HotspotFollowRun = { from: follow.snapshot, to, oldTopic: { id: follow.topic, title: follow.title }, newTopic: { id: topic, title },
    addedIds: [...added], removed: changes.filter((r) => r.change === "removed").length, corpusAdded: corpus.size, at,
    ...(corpus.size > 0 && corpus.size < added.size ? { corpusAddedIds: [...corpus] } : {}) };
  return { ...current, candidates, followedHotspots: current.followedHotspots!.map((r) => r.id !== follow.id ? r : {
    ...r, title, topic, snapshot: to, history: [history, ...r.history].slice(0, 30),
  }) };
}

export function deferLiteratureWatch(current: ProjectLiterature, id: string, runId: string, at: number, offline: boolean) {
  if (!current.watches?.some((row) => row.id === id && row.lease?.id === runId)) return current;
  return { ...current, watches: current.watches.map((row) => row.id !== id ? row : {
    ...row, lease: undefined, waitingForNetwork: offline || undefined, nextAt: Math.min(row.nextAt, at),
  }) };
}

export function settleLiteratureWatch(current: ProjectLiterature, id: string, runId: string, checkedAt: number, batches: DiscoveryBatch[],
  cancelled = false, waitingForNetwork = false, hotspotOrigins: HotspotSearchOrigin[] = [], startedAt = checkedAt) {
  const watch = current.watches?.find((row) => row.id === id && row.lease?.id === runId);
  if (!watch) return current;
  const previous = current.discoveries?.find((entry) => entry.id === discoveryQueryKey(watch.request));
  const attempt = assembleDiscovery(watch.request, batches, runId, checkedAt, previous);
  const successful = !cancelled && batches.some((part) => part.status !== "failed");
  const dois = new Map(attempt.sourceDois), exact = exactDiscoveryDoi(watch.request);
  const membership = watch.seenIds ? discoveryMembership(attempt.results, watch.seenIds, dois, exact) : attempt;
  const added = successful ? membership.newIds : [];
  const outcome: LiteratureWatch["history"][number]["outcome"] = cancelled ? "cancelled" : !successful ? "failed"
    : waitingForNetwork || batches.some((part) => part.status !== "complete") ? "partial" : "done";
  let message = cancelled ? "已取消本次补查" : attempt.batches.map((part) =>
    `${discoverySourceLabels[part.source]} · ${part.status === "failed" ? part.message || "失败" : discoveryBatchCount(part)}`).join("；");
  if (waitingForNetwork) {
    const pending = watch.request.sources.filter((source) => !batches.some((part) => part.source === source && part.status !== "failed"));
    if (pending.length) message = `${message}${message ? "；" : ""}${pending.map((source) => discoverySourceLabels[source]).join("、")} · 等待联网补查`;
  }
  const comparisonMatches: ComparisonWatchMatch[] = [];
  const matchedIds = new Set<string>();
  const comparisonOrigins = watch.comparisonOrigins?.map(link => {
    if (!successful || link.linkedAt > startedAt) return link;
    const delta = discoveryMembership(attempt.results, link.seenIds, dois, exact);
    if (delta.newIds.length) {
      const { tableId, field, question, origin } = link;
      comparisonMatches.push({ tableId, field, question, origin, ids: delta.newIds });
      delta.newIds.forEach(hit => matchedIds.add(hit));
    }
    return { ...link, seenIds: delta.seenIds };
  });
  // Preserve the actual result from this run. Later searches may merge more sources into the project card.
  const comparisonResults = matchedIds.size ? { comparisonMatches,
    comparisonHits: attempt.results.filter(hit => matchedIds.has(hit.id)) } : undefined;
  if (matchedIds.size) message += `。比较项补查命中 ${matchedIds.size} 篇，涉及 ${comparisonMatches.length} 项`;
  let next = successful ? persistDiscovery(current, attempt, [...new Set([...added, ...matchedIds])]) : current;
  // A later manual search must not consume discoveries on behalf of another question or rule.
  const reportQuestions = successful ? next.reportQuestions?.map((q) => {
    const link = q.followedSearches?.find((search) => search.id === id);
    if (!link || q.resolvedAt) return q;
    const delta = discoveryMembership(attempt.results, link.seenIds, dois, exact);
    if (delta.newIds.length) next = includeDiscoveryHits(next, attempt, new Set(delta.newIds), checkedAt, [{ questionId: q.id, watchId: id }]);
    return { ...q, followedSearches: q.followedSearches!.map((s) => s.id === id ? { ...s, seenIds: delta.seenIds } : s) };
  }) : next.reportQuestions;
  return { ...next, reportQuestions, watches: next.watches?.map((row): LiteratureWatch => row.id !== id ? row : { ...row, lease: undefined,
    seenIds: successful ? membership.seenIds : row.seenIds, comparisonOrigins,
    waitingForNetwork: waitingForNetwork || undefined, nextAt: waitingForNetwork ? Math.min(row.nextAt, checkedAt) : checkedAt + row.days * 86400000,
    history: [{ at: checkedAt, runId, added, hotspotOrigins, ...comparisonResults, changes: successful ? attempt.changes : [], outcome, message }, ...row.history].slice(0, 30) }) };
}

export function discoveryQueryKey(request: DiscoveryRequest) {
  const fields = [request.query.trim(), request.openQuery?.trim() || "", unique(request.sources).sort(),
    request.yearFrom ?? null, request.yearTo ?? null, request.seed?.work ?? "", request.seed?.relation ?? ""];
  if (request.entity) fields.push(request.entity.kind, request.entity.id);
  if (request.noticesFor) fields.push("crossref-updates", normalizeLiteratureDoi(request.noticesFor.doi) ?? "");
  return JSON.stringify(fields);
}

export function exactDiscoveryDoi(request: Pick<DiscoveryRequest, "query" | "seed" | "entity" | "noticesFor">) {
  return request.seed || request.entity || request.noticesFor ? undefined : normalizeLiteratureDoi(request.query);
}

export function matchLiteratureDoi<T extends { doi?: string | null }>(rows: T[], doi: string | undefined) {
  return doi ? rows.filter((row) => normalizeLiteratureDoi(row.doi) === doi) : rows;
}

export function verifyDiscoveryBatch(request: DiscoveryRequest, batch: DiscoveryBatch): DiscoveryBatch {
  if (batch.status === "failed" || batch.doiReturnedCount !== undefined) return batch;
  const openQuery = (batch.source === "arxiv" || batch.source === "openalex") && request.openQuery;
  const doi = exactDiscoveryDoi(request) ?? (openQuery ? exactDiscoveryDoi({ ...request, query: openQuery }) : undefined);
  return doi ? { ...batch, rows: matchLiteratureDoi(batch.rows, doi), doiReturnedCount: batch.rows.length } : batch;
}

export function discoveryBatchCount(batch: Pick<LiteratureDiscovery["batches"][number], "count" | "doiReturnedCount" | "status">, legacyExact = false) {
  let count = `${batch.count} 篇`;
  if (batch.doiReturnedCount !== undefined) count = `来源返回 ${batch.doiReturnedCount} 条，DOI 相符 ${batch.count} 条`;
  else if (legacyExact) count = `旧记录返回 ${batch.count} 条，重查可核对来源 DOI`;
  return batch.status === "partial" ? `${count} · 部分结果` : count;
}

// Older snapshots retain the provider's counts and their original search ID. Only DOI-identified
// hits are selectable when reopened. A new run can verify coverage for each individual source.
export function savedDiscoveryView(run: LiteratureDiscovery): LiteratureDiscovery {
  const doi = exactDiscoveryDoi(run.request);
  if (!doi || !run.batches.some((part) => part.status !== "failed" && part.doiReturnedCount === undefined)) return run;
  const results = matchLiteratureDoi(run.results, doi);
  const ids = new Set(results.map((row) => row.id));
  return { ...run, results, newIds: run.newIds.filter((id) => ids.has(id)) };
}

function seenLiteratureIds(ids: string[] | undefined, doi: string | undefined, canonical: (key: string) => string) {
  if (!doi) return new Set(ids?.map(canonical));
  // A legacy source ID without its own DOI was never a verified hit for this query.
  return new Set(ids?.some((key) => normalizeLiteratureDoi(key) === doi) ? [`doi:${doi}`] : []);
}

function discoveryMembership(results: LiteratureCandidate[], baseline: string[] | undefined, sourceDois: Map<string, string | null>, exactDoi?: string) {
  const canonical = (key: string) => sourceDois.get(key) ? `doi:${sourceDois.get(key)}` : key;
  const seen = seenLiteratureIds(baseline, exactDoi, canonical);
  // A known DOI is authoritative even when a provider later reuses its record ID.
  const keys = (row: LiteratureCandidate) => row.doi ? [`doi:${row.doi}`] : identityKeys(row).map(canonical);
  const newIds = baseline ? results.filter((row) => !keys(row).some((key) => seen.has(key))).map((row) => row.id) : [];
  for (const row of results) for (const key of keys(row)) seen.add(key);
  return { newIds, seenIds: [...seen] };
}

function reconcileDiscoveryRecords(batches: DiscoveryBatch[]) {
  const rows = batches.flatMap(batch => batch.rows);
  const local = new Map<string, LiteratureCandidate>();
  for (const batch of batches) if (batch.source === "local") {
    for (const row of batch.rows) if (row.paperId) local.set(row.paperId, row);
  }
  if (!local.size) return rows;

  const matches = new Map<LiteratureCandidate, LiteratureCandidate[]>();
  for (const row of rows) {
    if (row.paperId) continue;
    const owners = new Set(row.origins?.flatMap(origin => origin.matchedLocalPaperId ? [origin.matchedLocalPaperId] : []));
    if (owners.size !== 1) continue;
    const owner = local.get([...owners][0]);
    if (!owner) continue;
    const group = matches.get(owner) ?? [];
    group.push(row);
    matches.set(owner, group);
  }
  const replacements = new Map<LiteratureCandidate, LiteratureCandidate>();
  for (const [owner, group] of matches) {
    const dois = new Set([owner, ...group].flatMap(row => savedCandidateDoi(row) ?? []));
    if (dois.size > 1) continue;
    for (const row of group) if (row.id !== owner.id) {
      replacements.set(row, { ...row, id: owner.id, aliases: unique([row.id, ...(row.aliases ?? [])]) });
    }
  }
  return rows.map(row => replacements.get(row) ?? row);
}

export function assembleDiscovery(request: DiscoveryRequest, sourceBatches: DiscoveryBatch[], runId: string, checkedAt: number, previous?: LiteratureDiscovery): LiteratureDiscovery {
  const batches = sourceBatches.map((batch) => verifyDiscoveryBatch(request, batch));
  const results = repairLiteratureCandidates({ ...emptyProjectLiterature(), candidateSchema: undefined,
    candidates: reconcileDiscoveryRecords(batches) }).candidates;
  const sourceDois = new Map(previous?.sourceDois);
  for (const row of [...(previous && !previous.sourceDois ? previous.results : []), ...results]) {
    if (!row.doi) continue;
    for (const key of identityKeys(row)) if (!key.startsWith("doi:")) {
      sourceDois.set(key, !sourceDois.has(key) || sourceDois.get(key) === row.doi ? row.doi : null);
    }
  }
  const exactDoi = exactDiscoveryDoi(request);
  const membership = discoveryMembership(results, previous ? previous.seenIds ?? [] : undefined, sourceDois, exactDoi);
  const facts = new Map(exactDoi ? previous?.sourceFacts?.filter(([, fact]) => normalizeLiteratureDoi(fact.doi) === exactDoi) : previous?.sourceFacts);
  const changes: DiscoveryChange[] = [];
  for (const row of results) for (const origin of row.origins ?? []) {
    const fact: SourceFacts = { title: origin.record?.title ?? row.title, doi: origin.record?.doi ?? row.doi, access: origin.access,
      version: origin.sourceVersion, publication: origin.publicationVersion, retracted: origin.retracted };
    const prior = facts.get(origin.key);
    const old = prior?.doi && fact.doi && prior.doi !== fact.doi ? undefined : prior;
    if (origin.kind === "local" && old && !origin.localFullTexts) fact.access = old.access;
    if (origin.kind === "local" && origin.localFullTexts) {
      const known = new Set(old?.localVersionIds);
      const previousVersionIds = [...known];
      for (const file of origin.localFullTexts) {
        if (known.has(file.id)) continue;
        known.add(file.id);
        if (previousVersionIds.length) changes.push({ id: row.id, title: row.title, source: "本地文献库", kind: "version",
          detail: `本地新增全文版本 · ${file.label}`, paperId: origin.recordId, documentVersionId: file.id, previousVersionIds });
      }
      fact.localVersionIds = [...known];
    }
    const emit = (kind: DiscoveryChange["kind"], detail: string) => changes.push({ id: row.id, title: row.title, source: origin.source, url: origin.url, kind, detail });
    if (origin.editorialNotices) {
      const seenNotices = new Set(old?.noticeKeys);
      for (const notice of origin.editorialNotices) {
        const key = `${notice.kind}:${notice.doi}`;
        if (seenNotices.has(key)) continue;
        seenNotices.add(key);
        changes.push({ id: row.id, title: row.title, source: notice.source, url: `https://doi.org/${notice.doi}`, kind: notice.kind,
          registrations: notice.registrations,
          detail: `${notice.kind === "correction" ? "更正" : "撤稿"}通知 · ${notice.title}${notice.dateConflict ? " · 登记日期有差异" : notice.date ? ` · ${notice.date}` : ""}` });
      }
      fact.noticeKeys = [...seenNotices];
    }
    if (fact.retracted === true && old?.retracted !== true) emit("retraction", "来源记录标记为已撤稿");
    if (old) {
      if (fact.version && old.version && Number(fact.version.slice(1)) > Number(old.version.slice(1))) emit("version", `${old.version} → ${fact.version}`);
      if (old.publication && old.publication !== "publishedVersion" && fact.publication === "publishedVersion") emit("published", "来源已标注正式发表版本");
      if (fact.title !== old.title) emit("metadata", `题名更新 · ${old.title} → ${fact.title}`);
      if (!["有全文入口","本地已有全文"].includes(old.access) && ["有全文入口","本地已有全文"].includes(fact.access)) emit("fulltext", fact.access);
    }
    facts.set(origin.key, { ...old, ...fact, retracted: fact.retracted ?? old?.retracted, version: fact.version ?? old?.version,
      publication: fact.publication ?? old?.publication });
  }
  return { id: discoveryQueryKey(request), runId, request, checkedAt, results, ...membership, sourceDois: [...sourceDois], sourceFacts: [...facts], changes,
    batches: batches.map(({ rows, ...receipt }) => ({ ...receipt, count: rows.length })) };
}

type DiscoveryQuestionTarget = Pick<ReportQuestionHit, "questionId" | "watchId">;
type DiscoveryDestination = DiscoveryQuestionTarget[] | "reading-list";
export function discoveryHitOrigins(row: LiteratureCandidate): ReportQuestionHit["origins"] {
  return (row.origins ?? []).map(({ key, kind, source, recordId, access, url }) => ({ key, kind, source, recordId, access, url }));
}
export function saveDiscovery(current: ProjectLiterature, request: DiscoveryRequest, batches: DiscoveryBatch[], runId: string,
  checkedAt: number, selectedIds: string[] = [], destination: DiscoveryDestination = []) {
  const id = discoveryQueryKey(request);
  const previous = current.discoveries?.find((run) => run.id === id);
  const run = assembleDiscovery(request, batches, runId, checkedAt, previous);
  return persistDiscovery(current, run, selectedIds, destination);
}

function persistDiscovery(current: ProjectLiterature, run: LiteratureDiscovery, selectedIds: string[], destination: DiscoveryDestination = []) {
  const previous = current.discoveries?.find((entry) => entry.id === run.id);
  const next = includeDiscoveryHits(current, run, new Set(selectedIds), run.checkedAt, destination);
  const discoveries = previous && (previous.runId === run.runId || previous.checkedAt > run.checkedAt)
    ? current.discoveries : [run, ...(current.discoveries ?? []).filter((entry) => entry.id !== run.id)];
  return { ...next, discoveries };
}

function mergeQuestionHits(hits: ReportQuestionHit[]) {
  const merged = new Map<string, ReportQuestionHit>();
  for (const hit of hits) {
    const key = JSON.stringify([hit.questionId, hit.runId]);
    const previous = merged.get(key);
    if (!previous) merged.set(key, hit);
    else {
      const origins = new Map([...hit.origins, ...previous.origins].map((origin) => [origin.key, origin]));
      const adopted = !previous.disposition || previous.disposition === "adopted" || !hit.disposition || hit.disposition === "adopted";
      const disposition = adopted ? "adopted" : previous.disposition === "dismissed" || hit.disposition === "dismissed" ? "dismissed" : "suggested";
      merged.set(key, { ...previous, record: previous.record ?? hit.record, watchId: previous.watchId ?? hit.watchId, disposition, origins: [...origins.values()] });
    }
  }
  return [...merged.values()];
}

export function includeDiscoveryHits(current: ProjectLiterature, run: LiteratureDiscovery, selected: ReadonlySet<string>, addedAt: number,
  destination: DiscoveryDestination = []) {
  const targets = destination === "reading-list" ? [] : destination;
  if (targets.some((target) => !current.reportQuestions?.some((q) => q.id === target.questionId))) throw Error("这条待补问题已不在当前课题。");
  const hits = savedDiscoveryView(run).results.filter((row) => selected.has(row.id));
  if ((destination === "reading-list" || targets.some((target) => !target.watchId)) && (!hits.length || hits.length !== selected.size)) throw Error("所选命中已变化，请重新勾选。");
  let candidates = current.candidates;
  for (const row of hits) {
    candidates = upsertLiteratureCandidate(candidates, row, run.id, addedAt);
    const canonical = candidates[0];
    if (destination === "reading-list") {
      candidates[0] = admitToReadingList(canonical);
    } else if (targets.length) {
      const origins = discoveryHitOrigins(row);
      const { title, authors, year, doi, abstract, access } = row;
      const matches = targets.map((target): ReportQuestionHit => ({ ...target, runId: run.runId, resultId: row.id, request: run.request,
        checkedAt: run.checkedAt, record: { title, authors, year, doi, abstract, access }, origins, disposition: target.watchId ? "suggested" : "adopted" }));
      candidates[0] = { ...canonical, questionHits: mergeQuestionHits([...(canonical.questionHits ?? []), ...matches]) };
    }
  }
  return candidates === current.candidates ? current : { ...current, candidates };
}

export function decideQuestionHits(current: ProjectLiterature, questionId: string, candidateId: string, runIds: ReadonlySet<string>,
  decision: "adopted" | "dismissed" | "remove"): ProjectLiterature {
  const exact = current.candidates.find((c) => c.id === candidateId);
  const matching = exact ? [exact] : current.candidates.filter((c) => c.aliases?.includes(candidateId));
  if (matching.length !== 1) throw Error("这条命中的归属已变化，请在当前问题重新核对。");
  const candidate = matching[0];
  const hits = candidate.questionHits?.flatMap((hit) => {
    if (hit.questionId !== questionId || !runIds.has(hit.runId)) return [hit];
    return decision === "remove" ? [] : [{ ...hit, disposition: decision }];
  });
  return { ...current, candidates: current.candidates.map((c) => c === candidate ? { ...c, questionHits: hits } : c) };
}

export const emptyProjectLiterature = (): ProjectLiterature => ({
  candidateSchema: 1, question: "", candidates: [], searches: [], comparisons: [],
});

export function normalizeLiteratureDoi(value?: string | null) {
  const doi = value?.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:)/i, "").trim().replace(/[.,;]+$/, "").toLowerCase();
  return doi && doi.length <= 255 && /^10\.\d{4,9}\/[^\s\u0000-\u001f\u007f]+$/u.test(doi) ? doi : undefined;
}

export function savedCandidateDoi(item: Pick<LiteratureCandidate, "id" | "doi">) {
  return normalizeLiteratureDoi(item.doi ?? (item.id.startsWith("doi:") ? item.id : undefined));
}

export function stableOpenRecordId(source: string, providerId: string) {
  return source.toLowerCase() === "arxiv" ? providerId.replace(/v\d+$/iu, "") : providerId;
}

export type MaterialSourceRecord = { source: string; recordId: string };
export type CandidateMaterialIdentity = { kind: "doi"; doi: string } | { kind: "source"; records: MaterialSourceRecord[] };

export function materialSourceRecord(kind: unknown, source: unknown, id: unknown, key: string): MaterialSourceRecord | undefined {
  if (typeof source !== "string" || !source.trim() || typeof id !== "string" || !id.trim()) return;
  // A search-session candidate ID without a provider record number is not a library identity.
  if (kind === "institution" && key === JSON.stringify([kind, source, id])) return { source, recordId: id };
  if (kind === "open" && (source === "arxiv" || source === "openalex") && id.startsWith(`${source}:`)) return { source, recordId: id };
}

export function candidateMaterialIdentity(item: LiteratureCandidate): CandidateMaterialIdentity | undefined {
  const doi = savedCandidateDoi(item);
  if (doi) return { kind: "doi", doi };
  const records = new Map<string, MaterialSourceRecord>();
  function collect(kind: unknown, source: unknown, id: unknown, key: string) {
    const record = materialSourceRecord(kind, source, id, key);
    if (record) records.set(JSON.stringify([record.source, record.recordId]), record);
  }
  for (const origin of item.origins ?? []) collect(origin.kind, origin.source, origin.recordId, origin.key);
  if (!records.size && item.id.startsWith("[")) {
    try {
      const parts: unknown = JSON.parse(item.id);
      if (Array.isArray(parts) && parts.length === 3) collect(parts[0], parts[1], parts[2], item.id);
    } catch { /* Other legacy candidate IDs are opaque. */ }
  }
  return records.size ? { kind: "source", records: [...records.keys()].sort().map((key) => records.get(key)!) } : undefined;
}

export function citationSeedWork(doi: string | undefined, openAlexRecords: (string | undefined)[]) {
  const normalized = normalizeLiteratureDoi(doi);
  if (normalized) return normalized;
  const works = new Set<string>();
  for (const record of openAlexRecords) {
    const match = record?.trim().match(/^(?:openalex:|https?:\/\/openalex\.org\/)?(W\d+)\/?$/iu);
    if (match) works.add(match[1].toUpperCase());
  }
  return works.size === 1 ? works.values().next().value : undefined;
}

export function candidateCitationSeed(candidate: LiteratureCandidate) {
  return citationSeedWork(candidate.doi, candidate.origins?.filter(origin => origin.source.toLowerCase() === "openalex"
    || /^openalex:W\d+$/iu.test(origin.recordId ?? "")).map(origin => origin.recordId) ?? []);
}

export function institutionRecordKey(candidate: SideraNormalizedCandidateDraft) {
  return candidate.providerRecordId ? JSON.stringify(["institution", candidate.sourceDatabase, candidate.providerRecordId])
    : `institution:${candidate.id}`;
}
export function institutionCandidateId(candidate: SideraNormalizedCandidateDraft) {
  const doi = normalizeLiteratureDoi(candidate.doi);
  return doi ? `doi:${doi}` : institutionRecordKey(candidate);
}

export function literatureSearchId(request: LiteratureSearch["request"]) {
  const filters = request.filters;
  return JSON.stringify([request.query.trim(), [...request.connectorIds].sort(), [...filters.recordKinds].sort(),
    filters.yearFrom ?? null, filters.yearTo ?? null, filters.fullTextOnly, request.resultLimit]);
}

export function institutionSearchSummary(item: LiteratureSearch) {
  const partial = item.partial ? " · 部分结果" : "";
  if (item.doiReturnedCount === undefined && normalizeLiteratureDoi(item.request.query)) {
    return `旧记录返回 ${item.candidateCount} 篇，重查可核对来源 DOI${partial}`;
  }
  const count = item.doiReturnedCount === undefined ? `${item.candidateCount} 篇`
    : `馆方返回 ${item.doiReturnedCount} 条，按 DOI 确认 ${item.candidateCount} 篇文献`;
  return `${count} · ${item.newCount} 篇新命中${partial}`;
}

export function recordLiteratureSearch(current: ProjectLiterature, snapshot: SideraResearchSearchSnapshot, save = false) {
  if (snapshot.status !== "complete" && snapshot.status !== "partial") return current;
  const { query, filters, resultLimit, connectorIds } = snapshot.request;
  const request = { query, filters, resultLimit, connectorIds };
  const id = literatureSearchId(request);
  const previous = current.searches.find((item) => item.id === id);
  const checkedAt = snapshot.finishedAtMs ?? snapshot.updatedAtMs;
  if ((!save && !previous) || (previous && previous.checkedAt >= checkedAt)) return current;
  const sourceDois = new Map(previous?.sourceDois ?? []);
  const exactDoi = normalizeLiteratureDoi(query);
  const matches = matchLiteratureDoi(snapshot.candidates, exactDoi);
  for (const candidate of matches) {
    const doi = normalizeLiteratureDoi(candidate.doi);
    if (!doi) continue;
    const key = institutionRecordKey(candidate);
    sourceDois.set(key, !sourceDois.has(key) || sourceDois.get(key) === doi ? doi : null);
  }
  const canonical = (key: string) => sourceDois.get(key) ? `doi:${sourceDois.get(key)}` : key;
  const ids = [...new Set(matches.map((item) => canonical(institutionCandidateId(item))))];
  const seen = seenLiteratureIds(previous?.candidateIds, exactDoi, canonical);
  const newCandidateIds = previous ? ids.filter((value) => !seen.has(value)) : [];
  const updated = { id, request, candidateIds: [...new Set([...seen, ...ids])],
    candidateCount: ids.length, doiReturnedCount: exactDoi ? snapshot.candidates.length : undefined,
    newCount: newCandidateIds.length, newCandidateIds, sourceDois: [...sourceDois.entries()], partial: snapshot.status === "partial", checkedAt };
  return { ...current, searches: [updated, ...current.searches.filter((item) => item.id !== id)] };
}

export type CandidateInput = Pick<LiteratureCandidate, "id" | "title" | "doi" | "paperId" | "sources" | "access" | "origins" | "year" | "abstract" | "authors" | "hotspotMatches">;
const unique = <T,>(values: T[]) => [...new Set(values)];
const readingOrder: LiteratureCandidate["reading"][] = ["unread", "abstract", "partial", "complete"];
const accessOrder = ["仅有题录", "有摘要", "需机构登录", "官网仅在线阅读", "有全文入口", "来源标记可获取全文", "已下载待关联", "本地已有全文"];

export function literatureOriginAccess(origin: LiteratureOrigin) {
  return origin.onlineReading ? "官网仅在线阅读" : origin.access;
}

function bestOriginAccess(origins: LiteratureOrigin[], fallback: string) {
  return origins.map(literatureOriginAccess).reduce((best, access) =>
    accessOrder.indexOf(access) > accessOrder.indexOf(best) ? access : best, origins.length ? literatureOriginAccess(origins[0]) : fallback);
}

export function updateLocalReadingFiles(current: ProjectLiterature, paperId: string, files: NonNullable<LiteratureOrigin["localFullTexts"]>) {
  const row = current.candidates.find(item => candidateLocalIds(item).includes(paperId));
  if (!row) return current;
  const key = `paper:${paperId}`;
  const origins = canonicalCandidate(row).origins!;
  const origin = origins.find(item => item.key === key);
  const access = files.length ? "本地已有全文" : row.abstract?.trim() ? "有摘要" : "仅有题录";
  if (origin?.access === access && JSON.stringify(origin.localFullTexts) === JSON.stringify(files)) return current;
  const local: LiteratureOrigin = { kind: "local", source: "本地文献库", ...origin, key, recordId: paperId, access, localFullTexts: files };
  const updated = origin ? origins.map(item => item === origin ? local : item) : [...origins, local];
  return { ...current, candidates: current.candidates.map(item => item === row
    ? { ...row, origins: updated, access: bestOriginAccess(updated, row.access) } : item) };
}

export function clearOnlineReading(current: ProjectLiterature, itemId: string, originKey: string): ProjectLiterature {
  return { ...current, candidates: current.candidates.map((row) => {
    if (row.id !== itemId || !row.origins?.some((origin) => origin.key === originKey && origin.onlineReading)) return row;
    const origins = row.origins.map((origin) => origin.key === originKey ? { ...origin, onlineReading: undefined } : origin);
    return { ...row, origins, access: bestOriginAccess(origins, row.access) };
  }) };
}

function canonicalCandidate(item: LiteratureCandidate): LiteratureCandidate {
  const doi = savedCandidateDoi(item);
  const id = doi ? `doi:${doi}` : item.id;
  const origins = item.origins?.length ? item.origins : [{
    key: item.paperId ? `paper:${item.paperId}` : item.id,
    kind: item.paperId ? "local" as const : "institution" as const,
    source: item.sources[0] || "旧清单", access: item.access, recordId: item.paperId,
  }];
  return { ...item, id, doi, origins, aliases: unique([item.id, ...(item.aliases ?? [])]).filter((key) => key !== id) };
}

function identityKeys(item: LiteratureCandidate) {
  return [item.id, ...(item.aliases ?? []), ...(item.paperId ? [`paper:${item.paperId}`] : []),
    ...(item.origins ?? []).map((entry) => entry.key)];
}

export function isOnReadingList(item?: LiteratureCandidate) {
  return item?.screening === "included" && item.reading === "unread" && !item.needsScreeningReview;
}

export function canAdmitToReadingList(item: LiteratureCandidate) {
  return item.screening === "pending" && item.reading === "unread" && !item.needsScreeningReview;
}

function admitToReadingList(item: LiteratureCandidate): LiteratureCandidate {
  return canAdmitToReadingList(item) ? { ...item, screening: "included" } : item;
}

export function candidateLocalIds(item: LiteratureCandidate) {
  return unique([...(item.paperId ? [item.paperId] : []), ...(item.origins ?? []).flatMap((entry) =>
    entry.kind === "local" && entry.recordId ? [entry.recordId] : [])]);
}

// Inputs are oldest to newest. Research judgments are preserved independently of newer metadata.
function mergeCandidateRecords(records: LiteratureCandidate[]): LiteratureCandidate {
  if (records.length === 1) return records[0];
  const newest = records[records.length - 1];
  const firstLocal = records.find((item) => item.paperId);
  const doi = records.find((item) => item.doi)?.doi;
  const id = doi ? `doi:${doi}` : firstLocal?.id ?? newest.id;
  const origins = new Map<string, LiteratureOrigin>();
  for (const item of records) for (const entry of item.origins ?? []) {
    const previous = origins.get(entry.key)?.onlineReading;
    const checked = entry.onlineReading;
    origins.set(entry.key, previous && (!checked || previous.checkedAt > checked.checkedAt) ? { ...entry, onlineReading: previous } : entry);
  }
  const decisions = records.filter((item) => !item.needsScreeningReview && (item.screening !== "pending" || item.reason.trim()))
    .map(({ screening, reason }) => ({ screening, reason }));
  const history = new Map<string, ScreeningDecision>();
  for (const decision of [...records.flatMap((item) => item.decisionHistory ?? []), ...decisions]) {
    history.set(JSON.stringify([decision.screening, decision.reason]), decision);
  }
  const needsReview = records.some((item) => item.needsScreeningReview) || new Set(decisions.map((d) => d.screening)).size > 1;
  const decision = decisions.find((d) => d.reason.trim()) ?? decisions[0];
  const access = bestOriginAccess([...origins.values()], newest.access);
  const recent = [...records].reverse();
  const dated = records.flatMap((item) => item.addedAtMs === undefined ? [] : [item.addedAtMs]);
  const hotspotMatches = Object.assign({}, ...records.map((record) => record.hotspotMatches));
  const questionHits = mergeQuestionHits(records.flatMap((record) => record.questionHits ?? []));
  return {
    ...newest, id, doi, addedAtMs: dated.length ? Math.min(...dated) : undefined,
    paperId: firstLocal?.paperId, methodTag: recent.find((item) => item.methodTag)?.methodTag,
    hotspotMatches: Object.keys(hotspotMatches).length ? hotspotMatches : undefined,
    questionHits: questionHits.length ? questionHits : undefined,
    title: recent.find((item) => item.paperId && item.title)?.title || newest.title,
    sources: unique(records.flatMap((item) => item.sources)), matchedSearchIds: unique(records.flatMap((item) => item.matchedSearchIds)),
    origins: [...origins.values()], aliases: unique(records.flatMap((item) => [item.id, ...(item.aliases ?? [])])).filter((key) => key !== id),
    access, reading: records.reduce((best, item) => readingOrder.indexOf(item.reading) > readingOrder.indexOf(best) ? item.reading : best, newest.reading),
    readingBeforeVersions: records.some((item) => item.readingBeforeVersions !== undefined)
      ? records.reduce((best, item) => {
        const baseline = item.readingBeforeVersions ?? item.reading;
        return readingOrder.indexOf(baseline) > readingOrder.indexOf(best) ? baseline : best;
      }, "unread" as LiteratureCandidate["reading"]) : undefined,
    screening: needsReview ? "pending" : decision?.screening ?? "pending",
    reason: needsReview ? records.find((row) => row.needsScreeningReview && row.reason)?.reason ?? "" : decision?.reason ?? "",
    decisionHistory: history.size > 1 || records.some((r) => r.decisionHistory?.length) ? [...history.values()] : undefined,
    needsScreeningReview: needsReview || undefined,
    authors: recent.find((item) => item.authors)?.authors, year: recent.find((item) => item.year)?.year,
    abstract: recent.find((item) => item.abstract)?.abstract, pinned: records.some((item) => item.pinned) || undefined,
  };
}

/** A source/local ID may bridge a missing DOI only when it resolves to one known DOI. */
export function repairLiteratureCandidates(current: ProjectLiterature): ProjectLiterature {
  if (current.candidateSchema === 1) return current;
  const rows = current.candidates.map(canonicalCandidate);
  const doiByKey = new Map<string, string | null>();
  for (const row of rows) {
    if (!row.doi) continue;
    for (const key of identityKeys(row)) doiByKey.set(key, !doiByKey.has(key) || doiByKey.get(key) === row.doi ? row.doi : null);
  }
  const groups = new Map<string, LiteratureCandidate[]>();
  for (const row of rows) {
    const known = unique(identityKeys(row).flatMap((key) => doiByKey.get(key) || []));
    const id = !row.doi && known.length === 1 ? `doi:${known[0]}` : row.id;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  const candidates = [...groups.values()].map((group) => mergeCandidateRecords(group.reverse()));
  const aliases = new Map<string, string | null>();
  for (const row of candidates) for (const key of identityKeys(row)) {
    aliases.set(key, !aliases.has(key) || aliases.get(key) === row.id ? row.id : null);
  }
  const remap = (ids: string[]) => unique(ids.map((id) => aliases.get(id) ?? id));
  return { ...current, candidateSchema: 1, candidates, searches: current.searches.map((search) => {
    const newCandidateIds = search.newCandidateIds && remap(search.newCandidateIds);
    return { ...search, candidateIds: remap(search.candidateIds), newCandidateIds, newCount: newCandidateIds?.length ?? search.newCount };
  }) };
}

function consistentCandidateMatches(possible: LiteratureCandidate[], incomingDoi: string | undefined) {
  const seenDois = unique(possible.flatMap((row) => normalizeLiteratureDoi(row.doi) || []));
  return possible.filter((row) => {
    const doi = normalizeLiteratureDoi(row.doi);
    return !doi || (incomingDoi ? doi === incomingDoi : seenDois.length === 1);
  });
}

export function projectCandidateLookup(candidates: LiteratureCandidate[]) {
  const byKey = new Map<string, LiteratureCandidate[]>();
  for (const candidate of candidates) {
    const keys = new Set(identityKeys(candidate));
    const doi = normalizeLiteratureDoi(candidate.doi);
    if (doi) keys.add(`doi:${doi}`);
    for (const key of keys) {
      const rows = byKey.get(key);
      if (rows) rows.push(candidate); else byKey.set(key, [candidate]);
    }
  }
  return (hit: LiteratureCandidate) => {
    const possible = new Set(identityKeys(hit).flatMap((key) => byKey.get(key) ?? []));
    const doi = normalizeLiteratureDoi(hit.doi);
    if (doi) for (const row of byKey.get(`doi:${doi}`) ?? []) possible.add(row);
    const matches = consistentCandidateMatches([...possible], doi);
    return matches.length === 1 ? matches[0] : undefined;
  };
}

export function upsertLiteratureCandidate(candidates: LiteratureCandidate[], next: CandidateInput, searchId?: string, addedAtMs = Date.now()) {
  const incoming = candidateFromSource(next, searchId);
  const keys = new Set(identityKeys(incoming));
  const possible = candidates.filter((row) => identityKeys(row).some((key) => keys.has(key))
    || Boolean(incoming.doi && incoming.doi === normalizeLiteratureDoi(row.doi)));
  const matches = consistentCandidateMatches(possible, incoming.doi);
  if (!matches.length) incoming.addedAtMs = addedAtMs;
  const matched = new Set(matches);
  return [mergeCandidateRecords([...matches].reverse().map(canonicalCandidate).concat(incoming)), ...candidates.filter((row) => !matched.has(row))];
}

export function candidateFromSource(next: CandidateInput, searchId?: string) {
  return canonicalCandidate({ ...next, questionHits: undefined, matchedSearchIds: searchId ? [searchId] : [], screening: "pending", reading: "unread", reason: "" });
}

export function institutionLiteratureRecord(candidate: SideraNormalizedCandidateDraft, searchTaskId?: string,
  onlineReading?: LiteratureOrigin["onlineReading"], generation?: number): CandidateInput {
  const access = candidate.fullTextStatus === "available" ? "来源标记可获取全文"
    : candidate.fullTextLocator ? "有全文入口" : candidate.abstractText?.trim() ? "有摘要" : "仅有题录";
  return { id: institutionCandidateId(candidate), doi: normalizeLiteratureDoi(candidate.doi), title: candidate.title,
    sources: [candidate.sourceDatabase, ...candidate.connectorIds], access: onlineReading ? "官网仅在线阅读" : access, year: candidate.year ?? undefined,
    authors: candidate.authors.join("、"), abstract: candidate.abstractText?.trim(),
    origins: [{ key: institutionRecordKey(candidate), kind: "institution", source: candidate.sourceDatabase,
      record: { title: candidate.title, doi: normalizeLiteratureDoi(candidate.doi), authors: candidate.authors.join("、"), year: candidate.year ?? undefined, abstract: candidate.abstractText?.trim() },
      recordId: candidate.providerRecordId || candidate.id, resultId: candidate.id, searchTaskId, access, onlineReading,
      generation, connectorVersion: candidate.producerVersions?.length === 1 ? candidate.producerVersions[0] : undefined }] };
}

export function saveInstitutionSelection(data: ProjectLiterature, snapshot: SideraResearchSearchSnapshot, ids: string[],
  options: { readingList?: boolean; conversationId?: string; evidenceId?: string; onlineReading?: LiteratureOrigin["onlineReading"] } = {}) {
  if (snapshot.status !== "complete" && snapshot.status !== "partial") throw Error("请等本次检索结束后再选择文献。");
  const selected = new Set(ids);
  const picks = snapshot.candidates.filter(item => selected.has(item.id));
  if (new Set(picks.map(item => item.id)).size !== selected.size || picks.length !== selected.size) {
    throw Error("检索结果已变化，请重新勾选。");
  }
  // A historical answer contains one frozen record, not a complete run for increment tracking.
  const historical = !!options.evidenceId || snapshot.code === "SIDERA_SAVED_ABSTRACT_SNAPSHOT";
  const current = historical ? data : recordLiteratureSearch(data, snapshot, true);
  const queryId = literatureSearchId(snapshot.request);
  const exactDoi = normalizeLiteratureDoi(snapshot.request.query);
  let candidates = current.candidates;
  const savedIds = new Set<string>();
  for (const item of picks.reverse()) {
    const record = institutionLiteratureRecord(item, snapshot.taskId, options.onlineReading, snapshot.epoch);
    const origin = record.origins?.[0];
    if (origin && options.conversationId) {
      origin.agentRecord = { conversationId: options.conversationId, evidenceId: options.evidenceId, query: snapshot.request.query,
        capturedAt: snapshot.finishedAtMs ?? snapshot.updatedAtMs };
    }
    const linkSearch = !historical && (!exactDoi || normalizeLiteratureDoi(item.doi) === exactDoi);
    candidates = upsertLiteratureCandidate(candidates, record, linkSearch ? queryId : undefined);
    savedIds.add(candidates[0].id);
  }
  const next = { ...current, candidates };
  if (options.readingList) return queueSavedPapers(next, savedIds, picks.length);
  return { data: next, receipt: { candidateId: candidates[0]?.id,
    message: picks.length ? `已保存 ${picks.length} 条来源记录${historical ? "和历史摘要" : "及检索条件"}。` : "已保存检索条件。" } };
}

/** Attach only candidates already in this project's shortlist, using the confirmed import receipt. */
export function linkReviewedLiterature(current: ProjectLiterature, links: {
  paperId: string; sourceDatabase?: string; providerRecordId?: string; doi?: string;
}[]) {
  let candidates = current.candidates;
  for (const link of links) {
    const doi = normalizeLiteratureDoi(link.doi);
    const sourceKeys = link.sourceDatabase && link.providerRecordId ? [
      JSON.stringify(["institution", link.sourceDatabase, link.providerRecordId]),
      JSON.stringify(["open", link.sourceDatabase, link.providerRecordId]),
      JSON.stringify(["open", link.sourceDatabase, stableOpenRecordId(link.sourceDatabase, link.providerRecordId)]),
    ] : [];
    const row = candidates.find((item) => doi && item.doi === doi)
      ?? candidates.find((item) => sourceKeys.some((key) => identityKeys(item).includes(key)) && (!doi || !item.doi || doi === item.doi));
    if (!row || candidateLocalIds(row).includes(link.paperId)) continue;
    const access = row.abstract ? "有摘要" : "仅有题录";
    candidates = upsertLiteratureCandidate(candidates, { id: row.id, title: row.title, doi: doi ?? row.doi, paperId: link.paperId,
      sources: ["本地文献库"], access, origins: [{ kind: "local", key: `paper:${link.paperId}`,
        source: "本地文献库", recordId: link.paperId, access }] });
  }
  return candidates === current.candidates ? current : { ...current, candidates };
}

export function recordLocalLiterature(current: ProjectLiterature, paper: Paper, hasDocument?: boolean, candidateId = `paper:${paper.id}`) {
  const doi = normalizeLiteratureDoi(paper.doi);
  const existing = current.candidates.find((item) => candidateLocalIds(item).includes(paper.id));
  const origin = existing?.origins?.find(record => record.key === `paper:${paper.id}`);
  const localAccess = origin?.access ?? existing?.access;
  const access = hasDocument || (hasDocument === undefined && localAccess === "本地已有全文")
    ? "本地已有全文" : paper.abstract.trim() ? "有摘要" : "仅有题录";
  return { ...current, candidates: upsertLiteratureCandidate(current.candidates, {
    id: candidateId, title: paper.title, doi, paperId: paper.id, sources: [paper.source], access,
    authors: paper.authors, abstract: paper.abstract, year: paper.year,
    origins: [{ ...origin, kind: "local", key: `paper:${paper.id}`, recordId: paper.id, source: paper.source, access,
      url: paper.url ?? origin?.url, localFullTexts: hasDocument === false ? [] : origin?.localFullTexts }],
  }) };
}

export function linkLocalMaterialRecord(current: ProjectLiterature, candidateId: string, identity: CandidateMaterialIdentity, paper: Paper,
  files: NonNullable<LiteratureOrigin["localFullTexts"]>) {
  const candidates = current.candidates.filter((entry) => entry.id === candidateId || entry.aliases?.includes(candidateId));
  const row = candidates[0];
  const doi = normalizeLiteratureDoi(paper.doi);
  if (candidates.length !== 1 || JSON.stringify(candidateMaterialIdentity(row)) !== JSON.stringify(identity)
    || (identity.kind === "doi" && identity.doi !== doi)) {
    throw Error("清单条目或用于匹配的文献标识已变化，请重新核对。");
  }
  const local = candidateLocalIds(row);
  if ((local.length && !local.includes(paper.id)) || current.candidates.some((other) => other !== row
    && candidateLocalIds(other).includes(paper.id) && savedCandidateDoi(other) && savedCandidateDoi(other) !== doi)) {
    throw Error("这条记录的本地归属已变化，请重新打开清单。");
  }
  const linked = local.includes(paper.id) ? current : recordLocalLiterature(current, paper, files.length > 0, row.id);
  return updateLocalReadingFiles(linked, paper.id, files);
}

export function addLocalPapersToReadingList(current: ProjectLiterature, records: { paper: Paper; hasDocument?: boolean }[]) {
  const selected = new Set<string>();
  let data = current;
  for (const { paper, hasDocument } of [...records].reverse()) {
    data = recordLocalLiterature(data, paper, hasDocument);
    selected.add(data.candidates[0].id);
  }
  // An alias can acquire a DOI from a later record in this batch. Count the final, merged papers.
  return queueSavedPapers(data, selected, records.length);
}

export function watchCandidateIndex(candidates: LiteratureCandidate[]) {
  const index = new Map<string, LiteratureCandidate | null>();
  for (const paper of candidates) {
    for (const id of new Set([paper.id, ...(paper.aliases ?? [])])) {
      index.set(id, index.has(id) ? null : paper);
    }
  }
  return index;
}

export function addWatchPapersToReadingList(current: ProjectLiterature, watchId: string, runId: string, selection: ReadonlySet<string>) {
  const run = current.watches?.find(w => w.id === watchId)?.history.find(h => h.runId === runId);
  if (!run) throw Error("这次补查记录已变化，请重新打开补查结果。");
  const membership = new Set(run.added), index = watchCandidateIndex(current.candidates), ids = new Set<string>();
  for (const id of selection) {
    const paper = index.get(id);
    if (!membership.has(id) || !paper) throw Error("所选文献与本次补查的记录不符，请重新核对。");
    ids.add(paper.id);
  }
  return queueSavedPapers(current, ids, selection.size);
}

function queueSavedPapers(data: ProjectLiterature, selected: ReadonlySet<string>, sourceCount: number) {
  const added: string[] = [], alreadyQueued: string[] = [];
  let kept = 0;
  const candidates = data.candidates.map((paper) => {
    if (!selected.has(paper.id)) return paper;
    const accepted = admitToReadingList(paper);
    if (accepted !== paper) added.push(accepted.id);
    else if (isOnReadingList(paper)) alreadyQueued.push(paper.id);
    else kept++;
    return accepted;
  });
  const merged = sourceCount - added.length - alreadyQueued.length - kept;
  const receipt = {
    candidateId: added[0] ?? alreadyQueued[0],
    message: `新增待读 ${added.length} 篇，原已待读 ${alreadyQueued.length} 篇，保留原筛读状态 ${kept} 篇。${merged > 0 ? `另有 ${merged} 条重复题录已合并。` : ""}`,
  };
  return { data: added.length ? { ...data, candidates } : data, added, alreadyQueued, kept, receipt };
}

export function meetingBriefFields(comparison: LiteratureComparison) {
  return fieldsForComparison(comparison).filter((field) => {
    const judgment = comparison.judgments?.[field];
    return judgment?.assessment || judgment?.text.trim()
      || comparison.papers.some((paper) => comparisonCellUsed(comparison.rows[paper.id]?.[field]));
  });
}

export function comparisonReport(comparison: LiteratureComparison, purpose: ResearchOutput = "meeting", selectedMeetingFields?: readonly string[]) {
  const references: Array<ComparisonEvidence & { title: string; doi?: string }> = [];
  const abstractReferences: AbstractExcerpt[] = [];
  const abstractNumbers = new Map<string, number>();
  const citations: ComparisonReportCitation[] = [];
  const paragraphs: ComparisonReportParagraph[] = [];
  const papersById = new Map(comparison.papers.map((paper) => [paper.id, paper]));
  const referenceIndices = new Map<string, number>();
  const escape = escapeComparisonText;
  let content = `# ${purpose === "meeting" ? "" : `${researchOutputLabels[purpose]} · `}${escape(comparison.question)}`;
  let line = 0;
  function appendLines(...lines: string[]) {
    content += `\n${lines.join("\n")}`;
    line += lines.length;
  }
  function cite(ref: ComparisonEvidence, sourcePaper?: Pick<Paper, "title" | "doi">) {
    const paper = sourcePaper ?? papersById.get(ref.paperId);
    if (!paper) return;
    const key = sourcePaper ? comparisonAnchorKey(ref) : comparisonEvidenceKey(ref);
    let index = referenceIndices.get(key);
    if (index === undefined) {
      index = references.push({ ...ref, title: paper.title, doi: paper.doi }) - 1;
      referenceIndices.set(key, index);
    } else if (ref.tableRoles?.length) {
      const previous = references[index].tableRoles ?? [];
      references[index].tableRoles = [...new Set([...previous, ...ref.tableRoles])];
    }
    citations.push({ offset: content.length, referenceIndex: index });
    content += `〔${index + 1}〕`;
  }
  if (purpose === "related" && comparison.writingSections?.length) {
    for (const section of comparison.writingSections) {
      const written = section.paragraphs.filter((paragraph) => paragraph.text.trim());
      if (!written.length) continue;
      appendLines("", `## ${escape(section.title) || "未命名章节"}`, "");
      for (const paragraph of written) {
        const evidence = [...new Map(paragraph.evidence.filter((ref) => ref.anchor.quote.trim()).map((ref) => [comparisonAnchorKey(ref), ref])).values()];
        const coverage = writingCoverage(new Set(evidence.map((ref) => ref.paperId)).size);
        appendLines(`- ${escape(paragraph.text)}（${coverage}）`);
        paragraphs.push({ kind: "writing", line, sectionId: section.id, paragraphId: paragraph.id,
          field: section.title, groupTitles: writingGroupTitles(evidence), coverage, attributions: evidence.map(writingAttribution),
          judgment: paragraph.judgment, sourceText: escape(paragraph.text) });
        evidence.forEach((ref) => cite(ref, ref));
      }
    }
    if (!paragraphs.length) throw Error("请先在章节中写下一句判断或一段正文。");
    content += comparisonSourceSection(references);
    return { content, references, citations, paragraphs, abstractReferences: undefined, paperIds: [...new Set(references.map((ref) => ref.paperId))] };
  }
  let meetingFields: string[] | undefined;
  if (purpose === "meeting" && selectedMeetingFields !== undefined) {
    const selected = new Set(selectedMeetingFields);
    meetingFields = meetingBriefFields(comparison).filter((field) => selected.has(field));
    if (!meetingFields.length || meetingFields.length !== selected.size) {
      throw Error("请重新选择有比较记录或判断的汇报字段。");
    }
    appendLines("", `本次汇报字段为${meetingFields.map(escape).join("、")}。`);
  }
  const fields = meetingFields ?? fieldsForComparison(comparison);
  const judgments = fields.flatMap((field) => {
    const entry = comparison.judgments?.[field];
    return entry && (entry.text.trim() || entry.assessment) ? [{ field, entry }] : [];
  });
  if (judgments.length) {
    appendLines("", "## 跨论文判断", "");
    for (const { field, entry } of judgments) {
      const { selected, paperCount, evidenceFields } = judgmentEvidence(comparison, field);
      const coverage = judgmentCoverage(paperCount, 0);
      appendLines(`- ${comparisonJudgmentText(field, entry)}（${coverage}）`);
      paragraphs.push({ line, field, kind: "cross-paper", coverage, ...(Object.keys(evidenceFields).length && { evidenceFields }) });
      selected.forEach((ref) => cite(ref));
    }
  }
  const paperRows = comparison.papers.map((paper) => {
    const cells = fields.flatMap((field) => {
      const cell = comparison.rows[paper.id]?.[field];
      return cell && comparisonCellUsed(cell) ? [{ field, cell }] : [];
    });
    const awaiting = purpose === "meeting" && paper.discoverySources?.length ? fields.flatMap(field => {
      if (comparisonCellUsed(comparison.rows[paper.id]?.[field])) return [];
      const material = comparisonIntakeMaterial(paper, field);
      return material === "abstract" || material === "metadata" ? [{ field, material }] : [];
    }) : [];
    return { paper, cells, awaiting };
  }).filter(({ cells, awaiting }) => !meetingFields || cells.length > 0 || awaiting.length > 0);
  if (!meetingFields || paperRows.length) appendLines("", `## ${outputHeadings[purpose]}`);
  for (const { paper, cells, awaiting } of paperRows) {
    appendLines("", `### ${escape(paper.title)}${paper.doi ? ` · DOI ${escape(paper.doi)}` : ""}`, "");
    if (!cells.length && !awaiting.length && purpose !== "reproduction") appendLines("本表尚未记录比较结果。");
    for (const { field, cell } of cells) {
      const sourceText = comparisonCellReportText(field, cell);
      appendLines(`- ${sourceText}`);
      cell.evidence.filter((ref) => ref.paperId === paper.id).forEach((ref) => cite(ref));
      const abstractIndices = new Set<number>();
      for (const ref of cell.abstractExcerpts ?? []) {
        if (ref.paperId !== paper.id || !validAbstractExcerpt(ref)) throw Error(`《${paper.title}》的「${field}」摘要摘录位置已变化，请重新核对。`);
        const key = abstractExcerptKey(ref);
        const index = abstractNumbers.get(key) ?? abstractReferences.length;
        if (!abstractNumbers.has(key)) { abstractNumbers.set(key, index); abstractReferences.push(ref); }
        abstractIndices.add(index);
      }
      for (const index of abstractIndices) content += abstractMarker(index + 1);
      paragraphs.push({ line, paperId: paper.id, field, sourceText, ...(abstractIndices.size && { abstractIndices: [...abstractIndices] }) });
      const measurement = measurementReportLine(field, cell.experiment);
      if (measurement) appendLines(measurement);
    }
    for (const { field, material } of awaiting) {
      appendLines(`- ${escape(field)} · 待核对（选入时${comparisonIntakeLabels[material]}）`);
      paragraphs.push({ line, paperId: paper.id, field, sourceText: comparisonCellReportText(field) });
    }
    if (purpose === "reproduction") {
      for (const needed of reproductionFields) {
        if (!cells.some(({ field }) => field === needed)) {
          const sourceText = comparisonCellReportText(needed);
          appendLines(`- ${sourceText}`);
          paragraphs.push({ line, paperId: paper.id, field: needed, sourceText });
        }
      }
    }
  }
  if (purpose === "meeting" && comparison.pendingHits?.length) {
    const notes = comparison.pendingHits.filter(row => fields.includes(row.field))
      .map(row => `${escape(row.hit.title)} · 待审题录 · ${escape(row.field)}待核对。`);
    if (notes.length) appendLines("", "## 待审文献", "", ...[...new Set(notes)].flatMap(note => [note, ""]));
  }
  if (purpose === "proposal" || purpose === "related") {
    const gaps = comparison.papers.flatMap((paper) => Object.entries(comparison.rows[paper.id] ?? {}).flatMap(([field,cell]) =>
      cell?.material === "missing" || cell?.material === "incomparable" ? [`- ${escape(paper.title)} · ${escape(field)} · ${comparisonMaterialLabel(cell)}`] : []));
    if (gaps.length) appendLines("", `## ${purpose === "proposal" ? "待补材料与待核对的评价口径" : "引用范围与可比性"}`, "", ...gaps);
  }
  if (purpose === "proposal") {
    const gaps = comparison.proposalGaps?.filter((gap) => gap.question.trim()) ?? [];
    if (gaps.length) appendLines("", "## 开题研究缺口", "");
    for (const gap of gaps) {
      const { selected, paperCount } = judgmentEvidence(comparison, gap.field, gap.evidence);
      const coverage = proposalGapCoverage(gap.kind, paperCount);
      appendLines(`- ${proposalGapText(gap, comparison)}（${coverage}）`);
      paragraphs.push({ kind: "proposal-gap", line, field: gap.field, gapId: gap.id, category: gap.kind, question: gap.question.trim(), coverage });
      selected.forEach((ref) => cite(ref));
    }
  }
  content += comparisonSourceSection(references, true, abstractReferences);
  const paperIds = [...new Set([...paperRows.map(({ paper }) => paper.id), ...references.map((ref) => ref.paperId)])];
  return { content, references, citations, paragraphs, abstractReferences: abstractReferences.length ? abstractReferences : undefined, paperIds, meetingFields };
}

export function comparisonCsv(comparison: LiteratureComparison) {
  const cell = (value: string) => {
    const text = /^[\s]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const rows = [["研究问题", "论文", "DOI", "比较项", "内容", "材料范围", "依据", "单位", "实验条件"]];
  const measurements = comparison.papers.some((paper) => Object.values(comparison.rows[paper.id] ?? {}).some((item) => hasProjectMeasurement(item?.experiment)));
  if (measurements) rows[0].push("本课题实测值", "实测单位", "实测条件", "实验记录");
  function researchRow(label: string, field: string, text: string, coverage: string, selected: ComparisonEvidence[], evidenceFields?: Record<string, string>) {
    const sources = selected.map((ref) => {
      const { paperId, anchor } = ref;
      const paper = comparison.papers.find((p) => p.id === paperId)!;
      const sourceField = evidenceFields?.[comparisonAnchorKey(ref)];
      return `${paper.title}${paper.doi ? ` · DOI ${paper.doi}` : ""}${sourceField ? ` · 比较项 ${sourceField}` : ""} · ${tableEvidencePrefix(ref)}第 ${anchor.pageLabel || anchor.pageIndex + 1} 页 · ${anchor.documentVersionId} · ${anchor.quote}`;
    });
    rows.push([comparison.question, label, "", field, text, coverage, sources.join("\n"), "", "", ...(measurements ? ["", "", "", ""] : [])]);
  }
  for (const field of fieldsForComparison(comparison)) {
    const entry = comparison.judgments?.[field];
    if (!entry || (!entry.text.trim() && !entry.assessment)) continue;
    const { selected, detached, paperCount, evidenceFields } = judgmentEvidence(comparison, field);
    researchRow("跨论文判断", field, entry.text, `${comparabilityLabels[entry.assessment]} · ${judgmentCoverage(paperCount, detached.length)}`, selected, evidenceFields);
  }
  for (const gap of comparison.proposalGaps ?? []) {
    if (!gap.question.trim()) continue;
    const sources = judgmentEvidence(comparison, gap.field, gap.evidence);
    researchRow("开题研究缺口", gap.field, proposalGapText(gap, comparison, (text) => text.trim()), proposalGapCoverage(gap.kind, sources.paperCount), sources.selected);
  }
  for (const paper of comparison.papers) {
    for (const field of fieldsForComparison(comparison)) {
      const item = comparison.rows[paper.id]?.[field];
      rows.push([comparison.question, paper.title, paper.doi ?? "", field, item?.value ?? "",
        comparisonMaterialLabel(item), [...(item?.evidence ?? []).map((reference) => {
          const { anchor } = reference;
          return `${tableEvidencePrefix(reference)}第 ${anchor.pageLabel || anchor.pageIndex + 1} 页 · ${anchor.documentVersionId} · ${anchor.quote}`;
        }), ...(item?.abstractExcerpts ?? []).filter(ref => ref.paperId === paper.id && validAbstractExcerpt(ref)).map(ref => abstractSourceText(ref))].join("\n"),
        item?.unit ?? "", item?.conditions ?? "", ...(measurements ? [
          item?.experiment?.value ?? "", item?.experiment?.unit ?? "", item?.experiment?.conditions ?? "", item?.experiment?.record ?? "",
        ] : [])]);
    }
  }
  return `\ufeff${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
