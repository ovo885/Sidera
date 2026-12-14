import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { changeProjectLiterature, getProjectLiterature, getResearchRestoreRevision, saveComparisonDraft,
  subscribeToResearchRestore } from "../data/researchStore";
import { useComparisonDrafts } from "./useComparisonDrafts";
import { AbstractExcerptView, ComparisonAbstractSource, LocalComparisonAbstract } from "./ComparisonAbstractSource";
import { abstractExcerptKey } from "../lib/comparisonAbstracts";
import { PendingComparisonPapers, type OpenComparisonReview } from "./PendingComparisonPapers";
import {
  addReadingExcerpt, candidateLocalIds, clearOnlineReading, comparisonCellUsed, comparisonDiscoveryKey, comparisonFieldInUse, comparisonFields, fieldsForComparison, comparisonIntakeLabels, comparisonIntakeMaterial, comparisonMaterialLabel, meetingBriefFields,
  candidateMaterialIdentity, discoverySourceLabels, emptyProjectLiterature, hasProjectMeasurement, institutionSearchSummary, isOnReadingList, isStandaloneWritingDraft, linkLocalMaterialRecord, literatureOriginAccess, literatureRankLabels, materialLabels, rankLiteratureCandidates, readingLabels, screeningLabels, seedRelationLabels,
  hotspotAdditionLabel, type ComparisonCell, type ComparisonEvidence, type ComparisonField, type DiscoveryRequest, type HotspotRunLocation, type LiteratureCandidate, type LiteratureOrigin,
  type EvidenceGroup, type LiteratureComparison, type LiteratureRank, type LiteratureSearch, type LiteratureSearchPrefill, type ProjectLiterature, type RecentReading,
  researchOutputLabels, snapshotChangeLabel, snapshotComparisonOrigin, type OpenQuestionSearch, type ReportQuestionDocument, type SnapshotComparisonFocus, type ResearchOutput,
} from "../lib/projectLiterature";
import { desktopProjectEvidenceService } from "../lib/projectSavedEvidenceDesktop";
import { validateProjectEvidenceDetail, validateProjectEvidencePage, type ProjectEvidenceCursor, type ProjectEvidenceItem } from "../lib/projectSavedEvidence";
import { verifyProjectExcerpts } from "../lib/verifyWritingExcerpts";
import { comparisonAnchorKey } from "../lib/comparisonJudgments";
import { fillFromTableExcerpt, sameTableParts } from "../lib/tableExcerpt";
import { EvidenceVersionFilter } from "./ProjectEvidenceFilters";
import type { Paper, ResearchReport } from "../types";
import { LiteratureOverview, type OpenEditionPair, type OpenLiteratureReport, type OpenReviewVersion } from "./LiteratureOverview";
import type { VersionReviewVisit } from "./VersionReviewResolution";
import { comparisonSuggestions, applyComparisonSuggestion } from "../lib/comparisonSuggestions";
import { comparisonGapReason, hotspotHitsByCandidate, trackedQueryHitsByCandidate, weeklyCandidates } from "../lib/literatureFollowUp";
import { hasComparisonMaterial, reproductionEvidenceOrigin, reproductionFields, tableEvidencePrefix } from "../lib/comparisonCells";
import { comparisonReportEntries } from "../lib/comparisonReportText";
import { reportComparisonAdditions } from "../lib/reportComparisonAdditions";
import { updateScreening } from "../lib/discoveryScreening";
import { measurementOrigin, reportMeasurementChanges } from "../lib/reportMeasurements";
import { CandidateComparisonLink } from "./CandidateComparisonLink";
import { CandidateResearchUses } from "./CandidateResearchUses";
import { SavedCandidateReview, type ReviewSavedCandidate } from "./SavedCandidateReview";
import type { ReviewQuestionMaterial } from "./ReportQuestionMaterials";
import { ComparisonJudgmentEditor } from "./ComparisonJudgmentEditor";
import { ProposalGapsEditor } from "./ProposalGapsEditor";
import { RelatedWritingEditor, type WritingSearchReturn } from "./RelatedWritingEditor";
import { TranslatedExcerptPicker } from "./TranslatedExcerptPicker";
import type { SavedExcerptSearch } from "./SavedExcerptPicker";
import { ComparisonCellWriting } from "./ComparisonCellWriting";
import { ReportQuestionQueue } from "./ReportQuestions";
import { openExternalUrl, openInstitutionPaperSource, paperReadingVersions } from "../lib/desktop";
import { loadProjectReadingFile } from "../lib/projectReadingFile";
import { openSavedInstitutionReading } from "../lib/sideraInstitution";
import { isReadingInProgress, readingProgressByPaper, type ReadingListReturn, type ReadingListTarget, type ReadingProgress } from "../lib/literatureReading";

type UpdateLiterature = (change: (current: ProjectLiterature) => ProjectLiterature) => Promise<ProjectLiterature>;
type Notice = (message: string, tone?: "info" | "error") => void;
type CellEvidenceFilter = { query: string; versionId: string };

export function useProjectLiterature(projectId: string, scopeKey: string, enabled: boolean, notice: Notice) {
  const revision = useSyncExternalStore(subscribeToResearchRestore, getResearchRestoreRevision, getResearchRestoreRevision);
  const [loaded, setLoaded] = useState<{ key: string; revision: number; data: ProjectLiterature } | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const scope = useRef(scopeKey);
  const sequence = useRef(0);
  scope.current = scopeKey;
  const drafts = useComparisonDrafts(projectId, scopeKey, enabled, revision);

  useEffect(() => {
    setError("");
    if (!enabled) return;
    let active = true;
    const request = ++sequence.current;
    void getProjectLiterature(projectId, scopeKey).then((data) => {
      if (active && sequence.current === request) setLoaded({ key: scopeKey, revision, data });
    }).catch(() => {
      if (active && sequence.current === request) setError("课题文献记录读取失败，请重试。");
    });
    return () => { active = false; };
  }, [enabled, projectId, retry, scopeKey, revision]);

  const persist = useCallback(async (write: () => Promise<ProjectLiterature>) => {
    if (!enabled || scope.current !== scopeKey) throw new Error("课题或论文库已切换，请返回原课题再试。");
    const request = ++sequence.current;
    try {
      const data = await write();
      if (scope.current === scopeKey && sequence.current === request) setLoaded({ key: scopeKey, revision, data });
      return data;
    } catch (failure) {
      if (scope.current === scopeKey && getResearchRestoreRevision() === revision) {
        notice(failure instanceof Error ? failure.message : "保存课题文献记录失败。", "error");
        if (sequence.current === request) setRetry((value) => value + 1);
      }
      throw failure;
    }
  }, [enabled, notice, scopeKey, revision]);
  const update: UpdateLiterature = useCallback((change) =>
    persist(() => changeProjectLiterature(projectId, scopeKey, change, revision)), [persist, projectId, scopeKey, revision]);
  async function commitComparison(id: string) {
    await drafts.flush(id);
    const row = drafts.rows.get(id);
    const data = await persist(() => saveComparisonDraft(projectId, scopeKey, id, revision));
    drafts.committed(id, row);
    return data.comparisons.find((table) => table.id === id)!;
  }
  return {
    data: enabled && loaded?.key === scopeKey && loaded.revision === revision ? loaded.data : null,
    update,
    drafts,
    commitComparison,
    error,
    reload: () => setRetry((value) => value + 1),
  };
}

export type ProjectLiteratureState = ReturnType<typeof useProjectLiterature>;

export function workspaceComparisonTables({ data, drafts }: ProjectLiteratureState, options?: { includeWritingDrafts: boolean }) {
  const draftRows = [...drafts.rows.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  const all = [...draftRows.map((row) => row.comparison), ...(data?.comparisons ?? []).filter((table) => !drafts.rows.has(table.id))];
  return options?.includeWritingDrafts ? all : all.filter((table) => !isStandaloneWritingDraft(table));
}

function textError(failure: unknown) {
  return failure instanceof Error ? failure.message : String(failure);
}

export type ReadingListAction = Extract<import("../lib/agentResearchWorkspace").AgentProjectTask, { kind: "reading-list" }>["action"];
export function ProjectLiteraturePanel({ state, overview, initialReadingList, onReadFromList, onReadingReturnHandled, onOpenGroup, reports, questionFocus, onOpenReport, onSearch, onQuestionDocument, onOpenPaper, onResume, onRunSearch, onOpenComparison, onInstitutionReadingOpened, sourceLibrary, onReviewSaved, onFindSavedSource, onOpenReviewBatch, onReviewQuestionMaterial, onOpenWatch, onHotspotRun, onReviewVersion, onReviewQuestion, reviewReturn, onReviewRestored, onCompareEditions, listAction, onBatch }: {
  state: ProjectLiteratureState;
  listAction?: ReadingListAction;
  onBatch?: (paperIds: string[], action: ReadingListAction) => void;
  overview?: boolean;
  initialReadingList?: ReadingListReturn;
  onReadFromList?: (target: ReadingListTarget) => void;
  onOpenGroup?: (id: string, returnTo: ReadingListReturn) => void;
  onReadingReturnHandled?: () => void;
  onOpenPaper: (item: LiteratureCandidate, returnTo?: ReadingListReturn) => void;
  onInstitutionReadingOpened?: () => void;
  sourceLibrary?: { databaseDir: string; projectId: string };
  onReviewSaved?: ReviewSavedCandidate;
  onReviewQuestionMaterial?: ReviewQuestionMaterial;
  onOpenWatch?: (id: string, runId?: string) => void;
  onHotspotRun: (location: HotspotRunLocation) => void;
  onFindSavedSource?: (request: LiteratureSearchPrefill) => void;
  onOpenReviewBatch?: (id: string) => void;
  onResume: (item: RecentReading) => void;
  onRunSearch: (item: LiteratureSearch) => Promise<void>;
  reports?: ResearchReport[];
  questionFocus?: string;
  onOpenReport?: OpenLiteratureReport;
  onReviewVersion?: OpenReviewVersion; onReviewQuestion?: (id: string) => void;
  reviewReturn?: VersionReviewVisit; onReviewRestored?: () => void;
  onCompareEditions?: OpenEditionPair;
  onSearch?: OpenQuestionSearch;
  onQuestionDocument?: (target: ReportQuestionDocument) => void;
  onOpenComparison: (id?: string, origin?: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  async function openCheckedReading(reading: NonNullable<LiteratureOrigin["onlineReading"]>) {
    try {
      if ("route" in reading) await openSavedInstitutionReading(reading.route);
      else if (sourceLibrary) await openInstitutionPaperSource({ ...sourceLibrary, paperId: reading.paperId, sourceRecordId: reading.sourceRecordId });
      else throw new Error("请在保存该来源的课题内打开。");
      onInstitutionReadingOpened?.();
    } catch (error) { setSearchError(textError(error)); }
  }
  const [filter, setFilter] = useState<keyof typeof screeningLabels | "all" | "reading-list" | "in-progress">(
    initialReadingList?.filter ?? (initialReadingList ? "reading-list" : "all"));
  const [order, setOrder] = useState<LiteratureRank | "saved">(initialReadingList?.usage?.order ?? "saved");
  const [picked, setPicked] = useState<string[]>([]);
  const [batchAction, setBatchAction] = useState<ReadingListAction>(listAction ?? "compare");
  useEffect(() => { setPicked([]); }, [filter, sourceLibrary?.databaseDir, sourceLibrary?.projectId]);
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>({});
  const [showAll, setShowAll] = useState(Boolean(initialReadingList?.candidateId));
  const [candidateFocus, setCandidateFocus] = useState(initialReadingList?.candidateId ?? "");
  const [readyUsage, setReadyUsage] = useState<ReadingListReturn["usage"]>();
  const readingRequest = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => readingRequest.current?.abort(), [filter, sourceLibrary?.databaseDir, sourceLibrary?.projectId]);
  const shortlist = useRef<HTMLDetailsElement>(null);
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!initialReadingList) return;
    setFilter(initialReadingList.filter ?? "reading-list");
    if (initialReadingList.usage) setOrder(initialReadingList.usage.order);
    if (initialReadingList.candidateId) {
      setShowAll(true);
      setCandidateFocus(initialReadingList.candidateId);
    }
  }, [initialReadingList]);
  useLayoutEffect(() => {
    if (!candidateFocus || !shortlist.current) return;
    const origin = initialReadingList?.overviewOrigin;
    const resume = origin && panel.current?.querySelector<HTMLButtonElement>(`[data-reading-origin="${CSS.escape(origin)}"]`);
    if (resume) {
      resume.closest("details")!.open = true;
      resume.focus();
      setCandidateFocus("");
      onReadingReturnHandled?.();
      return;
    }
    const row = state.data?.candidates.find((item) => item.id === candidateFocus || item.aliases?.includes(candidateFocus));
    if (!row) return;
    if ((filter === "reading-list" && !isOnReadingList(row)) || (filter === "in-progress" && !isReadingInProgress(row))
      || (Object.hasOwn(screeningLabels, filter) && row.screening !== filter)) {
      setFilter(isReadingInProgress(row) ? "in-progress" : "all");
      return;
    }
    const entry = shortlist.current.querySelector<HTMLElement>(`[data-candidate="${CSS.escape(row.id)}"]`);
    if (entry) {
      const usage = initialReadingList?.usage;
      shortlist.current.open = true;
      if (usage && usage !== readyUsage && !state.drafts.loadError && reports && onOpenReport
        && (candidateLocalIds(row).length || candidateMaterialIdentity(row))) return;
      const target = usage && entry.querySelector<HTMLElement>(`[data-paper-use="${CSS.escape(usage.origin)}"]`) || entry;
      for (let node: HTMLElement | null = target; node && node !== panel.current; node = node.parentElement) {
        if (node instanceof HTMLDetailsElement) node.open = true;
      }
      target.focus({ preventScroll: true }); target.scrollIntoView({ block: "center" });
      setCandidateFocus("");
      onReadingReturnHandled?.();
    }
  }, [candidateFocus, readyUsage, state.data, state.drafts.loadError, filter, initialReadingList, reports, onOpenReport, onReadingReturnHandled]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const data = state.data;
  const hotspotIndex = useMemo(() => hotspotHitsByCandidate(data?.candidates, data?.followedHotspots), [data?.candidates, data?.followedHotspots]);
  const queryHitIndex = useMemo(() => trackedQueryHitsByCandidate(data?.candidates, data?.watches), [data?.candidates, data?.watches]);
  const progressByPaper = useMemo(() => readingProgressByPaper(data?.readingMarks), [data?.readingMarks]);
  const reviewsBySource = useMemo(() => new Map(Object.entries(data?.readingListImports ?? {}).map(([id, link]) =>
    [JSON.stringify([link.candidateId, link.sourceKey]), id])), [data?.readingListImports]);
  if (!data) return state.error
    ? <section className="panel-card p-4"><p role="alert">{state.error}</p><button className="secondary-action" onClick={state.reload}>重试</button></section>
    : null;

  const filtered = data.candidates.filter((item) => filter === "reading-list" ? isOnReadingList(item)
    : filter === "in-progress" ? isReadingInProgress(item) : filter === "all" || item.screening === filter);
  const candidates = order === "saved" ? [...filtered].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    .map((item) => ({ item, reasons: [] as string[] })) : rankLiteratureCandidates(filtered, order, data.question);
  const allowBatch = onBatch && (filter === "reading-list" || filter === "included" || filter === "in-progress");
  const localIds = allowBatch ? [...new Set(candidates.flatMap(({ item }) => candidateLocalIds(item)))] : [];
  const checked = localIds.filter(id => picked.includes(id));
  const works = workspaceComparisonTables(state, { includeWritingDrafts: true });
  const tables = works.filter((table) => !isStandaloneWritingDraft(table));
  function saveCandidate(id: string, patch: Partial<Pick<LiteratureCandidate, "screening" | "reading" | "reason" | "pinned" | "methodTag">>) {
    return state.update((current) => ({
      ...current,
      candidates: current.candidates.map((item) => item.id === id ? { ...updateScreening(item, patch), ...patch,
        readingBeforeVersions: patch.reading !== undefined && item.readingBeforeVersions !== undefined ? patch.reading : item.readingBeforeVersions,
      } : item),
    }));
  }

  async function openCandidate(item: LiteratureCandidate, paperId: string, recorded?: ReadingProgress, startPage?: number, overviewOrigin?: string) {
    if ((!recorded && filter !== "reading-list" && filter !== "in-progress") || !sourceLibrary || !onReadFromList) {
      onOpenPaper({ ...item, paperId }); return;
    }
    readingRequest.current?.abort();
    const request = new AbortController();
    readingRequest.current = request;
    setSearchError("");
    try {
      const version = await loadProjectReadingFile(sourceLibrary, paperId, state, {
        preferred: recorded, resume: filter === "in-progress", signal: request.signal });
      if (request.signal.aborted) return;
      if (version) {
        onReadFromList({ paperId, title: item.title, versionId: version.id, readingListId: item.id, startPage, overviewOrigin,
          readingListFilter: filter === "reading-list" || filter === "in-progress" ? filter : "all" });
      } else onOpenPaper({ ...item, paperId }, { candidateId: item.id,
        filter: filter === "reading-list" || filter === "in-progress" ? filter : "all" });
    } catch (failure) { if (!request.signal.aborted) setSearchError(textError(failure)); }
  }

  function paperAction(item: LiteratureCandidate, paperId: string, index: number, total: number) {
    let action = total > 1 ? "打开本地记录" : "打开文献";
    if (onReadFromList && filter === "in-progress") action = "继续精读";
    if (onReadFromList && filter === "reading-list") {
      const local = item.origins?.find(origin => origin.kind === "local" && origin.recordId === paperId);
      action = (local?.access ?? item.access) === "本地已有全文" ? "开始阅读" : "查看全文来源";
    }
    return total > 1 ? `${action} ${index + 1}` : action;
  }

  return <section ref={panel} className="panel-card space-y-3 p-4" aria-label="课题文献记录">
    <h2 className="panel-title">{overview ? "继续当前课题" : "课题文献记录"}</h2>
    {overview && <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
      event.preventDefault();
      const submitted = draft;
      void state.update((current) => ({ ...current, question: (submitted ?? data.question).trim() }))
        .then(() => setDraft((latest) => latest === submitted ? null : latest)).catch(() => {});
    }}>
      <label className="field-label grow">研究问题
        <input className="field-control w-full" value={draft ?? data.question} onChange={(event) => setDraft(event.target.value)} />
      </label>
      <button type="submit" className="secondary-action" disabled={draft === null}>保存问题</button>
    </form>}
    {overview && reports && onOpenReport && onSearch && <LiteratureOverview data={data} reports={reports} update={state.update}
      weekly={weeklyCandidates(data, new Date(), hotspotIndex, queryHitIndex)} onHotspotRun={onHotspotRun} onWatch={onOpenWatch}
      tables={tables} reviewReturn={reviewReturn} onReviewRestored={onReviewRestored} onCompareEditions={onCompareEditions}
      progressByPaper={progressByPaper} onReadVersion={onReadFromList && ((candidate, version, page, origin) => void openCandidate(candidate, version.paperId, version, page, origin))}
      onCandidate={(item) => { setFilter("all"); setShowAll(true); setCandidateFocus(item.id); }}
      onComparison={onOpenComparison} onReport={onOpenReport} onSearch={onSearch} onReviewVersion={onReviewVersion} onReviewQuestion={onReviewQuestion} />}
    {overview && reports && onOpenReport && onSearch && sourceLibrary && onQuestionDocument && <ReportQuestionQueue state={state} focusId={questionFocus} reports={reports}
      library={sourceLibrary} onReport={onOpenReport} onSearch={onSearch} onDocument={onQuestionDocument}
      onReviewMaterial={onReviewQuestionMaterial} onOpenWatch={onOpenWatch} onOpenComparison={onOpenComparison} />}
    {data.recentReading && <button className="secondary-action" onClick={() => onResume(data.recentReading!)}>
      继续阅读 · {data.recentReading.title} · 第 {data.recentReading.page} 页
    </button>}
    {tables.length > 0 && <button className="secondary-action ml-2" onClick={() => onOpenComparison()}>
      打开比较表（{tables.length}）
    </button>}
    <details ref={shortlist} open={!overview} className="space-y-2">
      <summary className="cursor-pointer">待筛 {data.candidates.filter((item) => item.screening === "pending").length} 篇 · 待读 {data.candidates.filter(isOnReadingList).length} 篇 · 精读中 {data.candidates.filter(isReadingInProgress).length} 篇</summary>
      {data.candidates.length === 0 ? <p className="text-sm text-ink/60">可从本地文献详情或机构检索结果加入课题。</p> : <>
        <label className="field-label max-w-48">筛选状态
          <select className="field-control" value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
            <option value="all">全部</option>
            <option value="reading-list">待读（已纳入）</option>
            <option value="in-progress">精读中</option>
            {Object.entries(screeningLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        <label className="field-label max-w-48">清单排序
          <select className="field-control" value={order} onChange={(event) => setOrder(event.target.value as typeof order)}>
            <option value="saved">最近保存</option>
            {Object.entries(literatureRankLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {filter === "reading-list" && !candidates.length && <p className="text-sm">当前没有已纳入且待读的文献。</p>}
        {filter === "in-progress" && !candidates.length && <p className="text-sm">当前没有精读中的文献。</p>}
        {allowBatch && localIds.length > 0 && <div className="flex flex-wrap items-end gap-2" aria-label="处理清单文献">
          <label className="field-label">对勾选的文献
            <select className="field-control" value={batchAction} onChange={e => setBatchAction(e.target.value as ReadingListAction)}>
              <option value="compare">比较分析</option><option value="read">并排阅读</option>
              <option value="prepare">本机提取与 OCR</option><option value="translate">批量翻译</option>
            </select>
          </label>
          <button type="button" className="secondary-action" onClick={() => { setShowAll(true); setPicked(localIds); }}>
            选择当前清单全部本地题录（{localIds.length}）</button>
          {!!checked.length && <button className="secondary-action" type="button" onClick={() => setPicked([])}>清空选择</button>}
          <button type="button" className="primary-action" disabled={checked.length < (batchAction === "read" ? 2 : 1)}
            onClick={() => onBatch(checked, batchAction)}>{batchAction === "read" ? "开始对读" : "到批量分析核对"}（{checked.length} 篇）</button>
        </div>}
        {allowBatch && candidates.some(({ item }) => !candidateLocalIds(item).length) &&
          <p className="text-sm">仅有在线记录的文献可先审查题录，入库后即可勾选。</p>}
        {candidates.slice(0, showAll ? candidates.length : 8).map(({ item, reasons }) => <article className="space-y-2 border-t border-line/40 pt-2" key={item.id} tabIndex={-1} data-candidate={item.id}>
          <div className="flex flex-wrap items-center gap-2">
            <strong>{item.title}</strong>
            {allowBatch && candidateLocalIds(item).map((id, index, ids) => <label key={id} className="text-sm">
              <input type="checkbox" aria-label={`选择清单题录 ${item.title} ${index + 1}`} checked={picked.includes(id)}
                onChange={event => setPicked(event.target.checked ? [...picked, id] : picked.filter(other => other !== id))} />
              {ids.length === 1 ? " 选择" : ` 本地题录 ${index + 1} · ${id}`}
            </label>)}
            <span className="text-xs text-ink/60">{item.access} · {item.sources.join("、")}</span>
            {candidateLocalIds(item).map((paperId, index, ids) => <button key={paperId} className="secondary-action"
              title={ids.length > 1 ? paperId : undefined} onClick={() => void openCandidate(item, paperId)}>
              {paperAction(item, paperId, index, ids.length)}
            </button>)}
            <button className="secondary-action" aria-pressed={Boolean(item.pinned)}
              onClick={() => void saveCandidate(item.id, { pinned: !item.pinned }).catch(() => {})}>{item.pinned ? "取消置顶" : "置顶"}</button>
          </div>
          {reasons.length > 0 && <p className="text-xs text-ink/60">{reasons.join(" · ")}</p>}
          {candidateLocalIds(item).flatMap((id) => progressByPaper.get(id) ?? []).map((version) =>
            <details key={version.versionId} className="space-y-1 text-sm"><summary>精读记录 · {version.label || version.versionId} · {version.completed
              ? "已完成精读" : version.coverage ? `已读 ${version.coverage.count} / ${version.coverage.total} 页` : `已读 ${version.readCount} 个章节或页段`}{version.page ? ` · 停在第 ${version.page} 页` : ""}</summary>
              {onReadFromList && <button type="button" className="secondary-action" onClick={() => void openCandidate(item, version.paperId, version)}>继续阅读此版本</button>}
              {onReadFromList && version.coverage?.firstUnmarked && <button type="button" className="secondary-action"
                onClick={() => void openCandidate(item, version.paperId, version, version.coverage?.firstUnmarked)}>打开未标记的第 {version.coverage.firstUnmarked} 页</button>}
              {version.sections.map((section) => <div key={section.id}>
                {onReadFromList ? <button type="button" className="secondary-action" onClick={() => void openCandidate(item, version.paperId, version, section.first)}>
                  {section.title} · 第 {section.first === section.last ? section.first : `${section.first}–${section.last}`} 页
                </button> : <span>{section.title} · 第 {section.first}–{section.last} 页</span>}
              </div>)}
            </details>)}
          {filter === "reading-list" && item.abstract && <details>
            <summary>读摘要</summary><p className="whitespace-pre-wrap text-sm">{item.abstract}</p>
            <button type="button" className="secondary-action" onClick={() => void saveCandidate(item.id, { reading: "abstract" }).catch(() => {})}>标为已读摘要</button>
          </details>}
          {onReviewSaved && !candidateLocalIds(item).length && <SavedCandidateReview item={item} onReview={onReviewSaved} onFind={onFindSavedSource} />}
          {item.screening === "included" && sourceLibrary && (!onReviewSaved || candidateLocalIds(item).length > 0) && <CandidateComparisonLink item={item} tables={tables} drafts={state.drafts}
            library={sourceLibrary} onOpen={onOpenComparison} onSearch={onSearch} />}
          {state.drafts.ready && reports && onOpenReport && <CandidateResearchUses key={JSON.stringify([sourceLibrary?.databaseDir, sourceLibrary?.projectId, item.id])}
            item={item} tables={works} reports={reports} library={sourceLibrary}
            groups={data.evidenceGroups ?? []} questions={data.reportQuestions ?? []}
            onGroup={onOpenGroup && ((id, origin, paperId) => onOpenGroup(id, { candidateId: item.id, filter, usage: { origin, order, paperId } }))}
            restore={item.id === candidateFocus || item.aliases?.includes(candidateFocus) ? initialReadingList?.usage : undefined}
            onReadyToRestore={setReadyUsage}
            onReadLocal={onReadFromList && ((paper, version, origin) => onReadFromList({ paperId: paper.id, title: paper.title,
              versionId: version.id, readingListId: item.id, readingListFilter: filter, usage: { origin, order, paperId: paper.id } }))}
            onLinkLocal={async ({ paper, files, identity }, signal) => {
              if (!sourceLibrary || paper.projectId !== sourceLibrary.projectId) throw Error("请重新核对课题和本地题录。");
              const versions = paperReadingVersions(files).map((v) => ({ id: v.id, label: v.originalFileName || v.id }));
              await state.update((current) => {
                signal.throwIfAborted();
                return linkLocalMaterialRecord(current, item.id, identity, paper, versions);
              });
            }}
            onOriginal={onReadFromList && ((ref, origin) => onReadFromList({
              paperId: ref.paperId, title: ref.title || item.title, versionId: ref.anchor.documentVersionId, anchor: ref.anchor,
              readingListId: item.id, readingListFilter: filter, usage: { origin, order, paperId: ref.paperId },
            }))}
            onComparison={onOpenComparison} onReport={onOpenReport} />}
          <label className="field-label">方法标签<input key={`${item.id}:${item.methodTag ?? ""}`} className="field-control" maxLength={100}
            defaultValue={item.methodTag || ""} placeholder="例如，随机对照试验" onBlur={(e) => {
              const value = e.target.value.trim(); if (value !== (item.methodTag ?? "")) void saveCandidate(item.id, {methodTag: value}).catch(() => {});
            }} /></label>
          {(Boolean(item.origins?.length) || item.matchedSearchIds.length > 0) && <details>
            <summary>来源与命中条件</summary>
            {item.origins?.map((origin) => {
              const batchId = [item.id, ...(item.aliases ?? [])].map(id => reviewsBySource.get(JSON.stringify([id, origin.key]))).find(Boolean);
              return <div key={origin.key} className="flex flex-wrap items-center gap-2">
                <span>{origin.source} · {literatureOriginAccess(origin)}</span>
                {batchId && onOpenReviewBatch && <button type="button" className="secondary-action" onClick={() => onOpenReviewBatch(batchId)}>查看题录审查</button>}
                {origin.onlineReading && <>
                  <span className="text-xs text-ink/60">{new Date(origin.onlineReading.checkedAt).toLocaleDateString()} 人工核对</span>
                  {onInstitutionReadingOpened && <button className="secondary-action" onClick={() =>
                    void openCheckedReading(origin.onlineReading!)}>去官网阅读</button>}
                  <button className="secondary-action" onClick={() => void state.update((current) =>
                    clearOnlineReading(current, item.id, origin.key)).catch(() => {})}>清除核对标记</button>
                </>}
                {origin.url && /^https?:\/\//i.test(origin.url) && <button className="secondary-action"
                  onClick={() => void openExternalUrl(origin.url!).catch((e) => setSearchError(String(e)))}>查看来源记录</button>}
                {origin.fullTextUrl && /^https?:\/\//i.test(origin.fullTextUrl) && <button className="secondary-action"
                  onClick={() => void openExternalUrl(origin.fullTextUrl!).catch((e) => setSearchError(String(e)))}>打开全文来源</button>}
              </div>;
            })}
            {item.matchedSearchIds.map((id) => {
              const hotspot = item.hotspotMatches?.[id] ?? data.followedHotspots?.find((f) => f.id === id)?.title;
              if (hotspot) return <div key={id} className="space-y-1"><p>关注热点 · {hotspot}</p>
                {hotspotIndex.get(item.id)?.filter((hit) => hit.location.followId === id).map((hit) =>
                  <button key={JSON.stringify(hit.location)} type="button" className="secondary-action" onClick={() => onHotspotRun(hit.location)}>
                    {new Date(hit.at).toLocaleDateString()} · {hit.title ?? "热点更新"} · {hotspotAdditionLabel(hit.corpus)}</button>)}
              </div>;
              const watch = data.watches?.find((w) => w.id === id);
              const discovery = data.discoveries?.find((r) => r.id === id)?.request ?? watch?.request;
              const request = discovery ?? data.searches.find((r) => r.id === id)?.request;
              const runs = queryHitIndex.get(item.id)?.filter((hit) => hit.watchId === id);
              return <div key={id}>{request && <p>{watch ? "跟踪条件" : "检索条件"} · {request.query}</p>}
                {discovery?.seed && <p className="text-sm">OpenAlex · {seedRelationLabels[discovery.seed.relation]} · 种子文献 {discovery.seed.work}</p>}
                {onOpenWatch && runs?.map((hit) => <button type="button" key={hit.runId} className="secondary-action" onClick={() => onOpenWatch(id, hit.runId)}>
                  {new Date(hit.at).toLocaleDateString()} · {hit.label}</button>)}
              </div>;
            })}
          </details>}
          {item.needsScreeningReview && <p className="text-sm text-amber/80">合并的记录有不同筛选决定，请核对后选择。</p>}
          {Boolean(item.decisionHistory?.length) && <details className="text-sm"><summary>以往筛选记录</summary>
            {item.decisionHistory!.map((decision) => <p key={JSON.stringify(decision)}>{screeningLabels[decision.screening]} · {decision.reason || "未填写理由"}</p>)}
          </details>}
          <div className="flex flex-wrap items-end gap-2">
            <label className="field-label">筛选
              <select className="field-control" value={item.needsScreeningReview ? "" : item.screening} onChange={(event) => {
                void saveCandidate(item.id, { screening: event.target.value as LiteratureCandidate["screening"] }).catch(() => {});
              }}>{item.needsScreeningReview && <option value="" disabled>请选择合并后的决定</option>}
                {Object.entries(screeningLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
            </label>
            <label className="field-label">阅读
              <select className="field-control" value={item.reading} onChange={(event) => {
                void saveCandidate(item.id, { reading: event.target.value as LiteratureCandidate["reading"] }).catch(() => {});
              }}>{Object.entries(readingLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select>
            </label>
            <form className="flex grow items-end gap-2" onSubmit={(event) => {
              event.preventDefault();
              const submitted = reasonDrafts[item.id];
              void saveCandidate(item.id, { reason: submitted?.trim() ?? item.reason }).then(() => {
                setReasonDrafts((latest) => {
                  if (latest[item.id] !== submitted) return latest;
                  const { [item.id]: _saved, ...remaining } = latest;
                  return remaining;
                });
              }).catch(() => {});
            }}>
              <label className="field-label grow">筛选理由
                <input className="field-control w-full" maxLength={500} value={reasonDrafts[item.id] ?? item.reason}
                  onChange={(event) => setReasonDrafts({ ...reasonDrafts, [item.id]: event.target.value })} />
              </label>
              <button type="submit" className="secondary-action" disabled={reasonDrafts[item.id] === undefined}>保存</button>
            </form>
          </div>
        </article>)}
        {candidates.length > 8 && <button className="secondary-action" onClick={() => setShowAll(!showAll)}>
          {showAll ? "收起" : `展开全部 ${candidates.length} 篇`}
        </button>}
      </>}
    </details>
    {data.searches.length > 0 && <details className="space-y-2">
      <summary className="cursor-pointer">已保存的机构检索（{data.searches.length}）</summary>
      {searchError && <p role="alert">{searchError}</p>}
      {data.searches.map((item) => <div key={item.id} className="flex flex-wrap items-center gap-2">
        <strong>{item.request.query}</strong>
        <span className="text-xs text-ink/60">上次 {new Date(item.checkedAt).toLocaleString()} · {institutionSearchSummary(item)}</span>
        <button className="secondary-action" disabled={searching} onClick={() => {
          setSearchError("");
          setSearching(true);
          void onRunSearch(item).catch((failure) => setSearchError(textError(failure))).finally(() => setSearching(false));
        }}>重新检索</button>
      </div>)}
    </details>}
  </section>;
}

const emptyCell: ComparisonCell = { value: "", material: "", evidence: [] };

function ComparisonReportFollowUps({ table, reports, onRevise }: {
  table: LiteratureComparison; reports: ResearchReport[]; onRevise: (id: string, origin: string) => void;
}) {
  const matches = useMemo(() => {
    const related = reports.filter((report) => report.literatureComparison?.comparisonId === table.id);
    const parents = new Set(related.map((report) => report.parentReportId));
    return related.filter((report) => !parents.has(report.id)).flatMap((report) => {
      const entries = comparisonReportEntries(report, table);
      const paperChanges = entries.filter((entry) => entry.writing
        ? entry.writingUpdate : entry.additionalEvidence.length || entry.additionalAbstracts.length || entry.comparisonText).map((entry) => ({
        report, origin: `revise-${entry.line}`, label: entry.writing ? "相关工作" : entry.gapId ? "开题研究缺口" : entry.crossPaper ? "跨论文判断" : table.papers.find((paper) => paper.id === entry.paperId)?.title,
        field: entry.field, text: entry.text, action: "保存比较表并修订此段",
      }));
      const measurements = reportMeasurementChanges(report, table, entries).map((change) => ({
        report, origin: measurementOrigin(change), label: change.title, field: change.field,
        text: change.after || "移除本项实测记录", action: "保存比较表并核对实测变化",
      }));
      const additions = reportComparisonAdditions(report, table).map(row => ({
        report, origin: row.origin, label: row.paper.title, field: row.field, text: row.text, action: "保存比较表并补入报告",
      }));
      return [...paperChanges, ...additions, ...measurements];
    });
  }, [table, reports]);
  if (!matches.length) return null;
  return <details className="space-y-2 border-t border-line/40 py-2">
    <summary>可更新的报告段落（{matches.length}）</summary>
    {matches.map(({ report, origin, label, field, text, action }) => <div key={`${report.id}:${origin}`} className="space-y-1">
      <p>{report.topic} · {label} · {field}</p>
      <blockquote>{text}</blockquote>
      <button type="button" className="secondary-action" disabled={!table.question.trim()}
        onClick={() => onRevise(report.id, origin)}>{action}</button>
    </div>)}
  </details>;
}

export function LiteratureComparisonPanel({ state, papers, databaseDir, projectId, focusId, returnOrigin, writingSearchReturn, onReturned, onOpenEvidence, onCompareEvidence, onReadCell, onFindGap, onOpenWatch, onOpenImportReview, onReviewPending, searchSelection, reports, onOpenReport, onWritingLibrary, onOpenSnapshot, onCreateReport, onExportCsv, onViewed }: {
  state: ProjectLiteratureState;
  papers: Paper[];
  databaseDir: string;
  projectId: string;
  focusId?: string;
  returnOrigin?: string;
  writingSearchReturn?: WritingSearchReturn;
  onReturned?: () => void;
  onViewed?: (id: string) => void;
  onOpenEvidence: (evidence: ComparisonEvidence, title: string, comparisonId: string, origin: string, writing?: { search?: SavedExcerptSearch }) => void;
  onCompareEvidence?: (items: ComparisonEvidence[], table: LiteratureComparison, field: string, origin: string, exactPair?: boolean) => void | Promise<void>;
  onFindGap?: (query: string, tableId: string, field: string, origin: string, request?: DiscoveryRequest) => void;
  onOpenWatch?: (id: string, runId?: string) => void;
  onOpenImportReview?: (batchId: string, tableId: string, field: string, origin: string) => Promise<void>;
  onReviewPending?: OpenComparisonReview;
  searchSelection?: { tableId: string; open: () => void };
  onReadCell?: (table: LiteratureComparison, paperId: string, field: string, versionId?: string) => Promise<void>;
  reports?: ResearchReport[];
  onOpenReport?: OpenLiteratureReport;
  onWritingLibrary?: () => void;
  onOpenSnapshot?: (focus: SnapshotComparisonFocus) => void;
  onCreateReport: (comparison: LiteratureComparison, purpose?: ResearchOutput, meetingFields?: string[]) => Promise<void>;
  onExportCsv: (comparison: LiteratureComparison) => Promise<void>;
}) {
  const [activeId, setActiveId] = useState(focusId ?? "");
  const [writingFocus, setWritingFocus] = useState("");
  const tableRoot = useRef<HTMLElement>(null);
  const evidencePicker = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const target = returnOrigin || writingFocus;
    if (!target) return;
    const cell = tableRoot.current?.querySelector<HTMLElement>(`[data-comparison-origin="${CSS.escape(target)}"]`);
    if (cell && !cell.matches(":disabled")) {
      for (let parent = cell.parentElement; parent && parent !== tableRoot.current; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
      }
      if (cell.dataset.writingSection) setOutput("related");
      if (cell.dataset.proposalGap) setOutput("proposal");
      if (cell.dataset.outputPurpose) setOutput(cell.dataset.outputPurpose as ResearchOutput);
      cell.focus({ preventScroll: true }); cell.scrollIntoView({ block: "nearest", inline: "nearest" });
      if (returnOrigin) onReturned?.();
      else setWritingFocus("");
      if (returnOrigin && cell.dataset.reproductionEvidence) cell.click();
    }
  });
  const [fieldName, setFieldName] = useState("");
  const [outputChoices, setOutputChoices] = useState<Record<string, ResearchOutput>>({});
  const [briefSelections, setBriefSelections] = useState<Record<string, string[] | undefined>>({});
  const [activeCell, setActiveCell] = useState<{ paperId: string; field: ComparisonField; filter: CellEvidenceFilter } | null>(null);
  const [evidenceInput, setEvidenceInput] = useState("");
  const [verifiedEvidenceKeys, setVerifiedEvidenceKeys] = useState<Record<string, string>>({});
  const [evidenceChoices, setEvidenceChoices] = useState<ProjectEvidenceItem[]>([]);
  const [nextPage, setNextPage] = useState<ProjectEvidenceCursor | null>(null);
  const [loadingEvidence, setLoadingEvidence] = useState(false);
  const [bindingId, setBindingId] = useState("");
  const [sourceChecks, setSourceChecks] = useState(0);
  const checkingSource = !!bindingId || sourceChecks > 0;
  const onVerificationChange = (delta: number) => setSourceChecks(count => count + delta);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ownership = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; ownership.current?.abort(); };
  }, []);
  useEffect(() => {
    if (focusId !== undefined) selectComparison(focusId);
  }, [focusId]);
  const data = state.data ?? emptyProjectLiterature();
  if (!state.data) return state.error ? <section className="panel-card p-4" aria-label="文献比较表">
    <p role="alert">{state.error}</p><button className="secondary-action" onClick={state.reload}>重试</button>
  </section> : null;
  if (!state.drafts.ready) return <section className="panel-card p-4" aria-label="文献比较表">
    {state.drafts.loadError ? <><p role="alert">{state.drafts.loadError}</p>
      <button className="secondary-action" onClick={state.drafts.retry}>重试</button></> : <p role="status">正在读取比较表…</p>}
  </section>;
  const works = workspaceComparisonTables(state, { includeWritingDrafts: true });
  const tables = works.filter((table) => !isStandaloneWritingDraft(table));
  const draft = works.find((item) => item.id === activeId) ?? tables[0];
  const cellSources = activeCell ? draft?.rows[activeCell.paperId]?.[activeCell.field]?.evidence ?? [] : [];
  const boundIds = new Set(cellSources.map((ref) => ref.id));
  const boundAnchors = new Set(cellSources.map(comparisonAnchorKey));
  const pending = draft && state.drafts.pending.get(draft.id);
  const writingOnly = isStandaloneWritingDraft(draft);
  const output = writingOnly ? "related" : (draft && outputChoices[draft.id]) ?? (draft?.writingSections?.length ? "related" : "meeting");
  function setOutput(purpose: ResearchOutput) {
    if (draft) setOutputChoices((choices) => choices[draft.id] === purpose ? choices : { ...choices, [draft.id]: purpose });
  }
  const briefFields = output === "meeting" && draft ? meetingBriefFields(draft) : [];
  const selectedFields = output === "meeting" && draft
    ? briefSelections[draft.id]?.filter((field) => briefFields.includes(field)) : undefined;
  function setBriefFields(fields?: string[]) {
    if (draft) setBriefSelections((previous) => ({ ...previous, [draft.id]: fields }));
  }
  const writing = output === "related" && !!draft?.writingSections?.length;
  const canGenerate = writing ? draft.writingSections?.some((section) => section.paragraphs.some((row) => row.text.trim()))
    : draft && ((output === "reproduction" && draft.papers.length > 0) || (output === "proposal" && draft.proposalGaps?.some((gap) => gap.question.trim())) ||
      Object.values(draft.judgments ?? {}).some((entry) => entry && (entry.assessment || entry.text.trim())) ||
      Object.values(draft.rows).some((row) => Object.values(row).some(comparisonCellUsed)));

  function updateCell(paperId: string, field: ComparisonField, change: (cell: ComparisonCell) => ComparisonCell) {
    if (!draft) return;
    state.drafts.edit(draft, (current) => {
      const row = current.rows[paperId] ?? {};
      return { ...current, rows: { ...current.rows, [paperId]: { ...row, [field]: change(row[field] ?? emptyCell) } } };
    });
  }

  async function loadEvidence(paperId: string, field: ComparisonField, selected?: CellEvidenceFilter, more = false) {
    ownership.current?.abort();
    const controller = new AbortController();
    ownership.current = controller;
    setError("");
    const filter = selected ?? { query: "", versionId: "" };
    setActiveCell({ paperId, field, filter });
    if (!selected) {
      setEvidenceInput("");
      requestAnimationFrame(() => {
        evidencePicker.current?.focus({ preventScroll: true });
        evidencePicker.current?.scrollIntoView({ block: "nearest" });
      });
    }
    setBindingId("");
    setLoadingEvidence(true);
    if (!more) setEvidenceChoices([]);
    const cursor = more ? nextPage : null;
    if (!more) setNextPage(null);
    try {
      const target = { databaseDir, projectId };
      const input = { ...target, paperId, query: filter.query, versionId: filter.versionId || undefined, limit: 30, cursor };
      const page = validateProjectEvidencePage(await desktopProjectEvidenceService.query(input, controller.signal), input);
      if (controller.signal.aborted) return;
      setEvidenceChoices((current) => more
        ? [...current, ...page.items.filter((item) => !current.some((existing) => existing.id === item.id))]
        : page.items);
      setNextPage(page.nextCursor);
    } catch (failure) {
      if (!controller.signal.aborted) setError(textError(failure));
    } finally {
      if (!controller.signal.aborted) setLoadingEvidence(false);
    }
  }

  async function bindOriginal(evidence: ComparisonEvidence, signal: AbortSignal) {
    if (!draft || !activeCell || evidence.paperId !== activeCell.paperId ||
      (activeCell.filter.versionId && activeCell.filter.versionId !== evidence.anchor.documentVersionId)) {
      throw Error("原文与当前比较项或版本不符。");
    }
    await state.drafts.editFromSource(draft, latest => addReadingExcerpt(latest, activeCell.field, evidence, "citation-only"), (_, exists) => {
      signal.throwIfAborted();
      if (!exists) throw Error("这张比较表已移出课题，请重新选择。");
    });
    if (!signal.aborted) setVerifiedEvidenceKeys(keys => ({ ...keys, [evidence.id]: comparisonAnchorKey(evidence) }));
  }

  async function bindEvidence(item: ProjectEvidenceItem) {
    if (!draft || !activeCell || activeCell.paperId !== item.paperId || busy || bindingId || item.storedStatus !== "active"
      || (activeCell.filter.versionId && activeCell.filter.versionId !== item.documentVersionId)) return;
    ownership.current?.abort();
    const controller = new AbortController();
    ownership.current = controller;
    setBindingId(item.id);
    setError("");
    try {
      const detail = await desktopProjectEvidenceService.get({ databaseDir, projectId, evidenceId: item.id }, controller.signal);
      if (controller.signal.aborted) return;
      const ref = validateProjectEvidenceDetail(detail, item, projectId);
      const [evidence] = await verifyProjectExcerpts(databaseDir, projectId, [ref], controller.signal, activeCell.paperId);
      await bindOriginal(evidence, controller.signal);
    } catch (failure) {
      if (!controller.signal.aborted) setError(textError(failure));
    } finally {
      if (!controller.signal.aborted) setBindingId("");
    }
  }

  async function bindGroup(group: EvidenceGroup, paperId: string, field: string) {
    const refs = group.evidence.filter((ref) => ref.paperId === paperId);
    const parts = group.tableParts;
    if (!parts?.value || !refs.some((ref) => comparisonAnchorKey(ref) === parts.value)) {
      updateCell(paperId, field, (current) => ({ ...current, material: current.material || "full-text",
        evidence: [...current.evidence, ...refs.filter((ref) => !current.evidence.some((item) => item.id === ref.id))] }));
      return;
    }
    if (!draft || checkingSource) return;
    ownership.current?.abort();
    const controller = new AbortController();
    ownership.current = controller;
    setBindingId(group.id); setError("");
    try {
      const keys = new Set(Object.values(parts));
      const excerpts = await verifyProjectExcerpts(databaseDir, projectId, refs.filter((ref) => keys.has(comparisonAnchorKey(ref))), controller.signal, paperId);
      await state.drafts.editFromSource(draft, (latest) => fillFromTableExcerpt(latest, field, parts, excerpts), (current, exists) => {
        controller.signal.throwIfAborted();
        const source = current?.evidenceGroups?.find((g) => g.id === group.id);
        const members = new Set(source?.evidence.map(comparisonAnchorKey));
        if (!exists || !sameTableParts(source?.tableParts, parts) || excerpts.some((ref) => !members.has(comparisonAnchorKey(ref)))) {
          throw Error("比较表或表格摘录已变化，请重新选择。");
        }
      });
    } catch (failure) {
      if (!controller.signal.aborted) setError(textError(failure));
    } finally {
      if (!controller.signal.aborted) setBindingId("");
    }
  }

  function suggestionsForCell(id: string, field: string) {
    const refs = [...(draft?.rows[id]?.[field]?.evidence ?? []),
      ...(data.evidenceGroups ?? []).flatMap((group) => group.evidence)];
    return comparisonSuggestions(field, id, refs);
  }

  function save(afterSave?: (record: LiteratureComparison) => void | Promise<void>) {
    if (!draft || busy || checkingSource || !draft.question.trim()) return;
    setBusy(true);
    setError("");
    setActiveId(draft.id);
    void state.commitComparison(draft.id).then((record) => mounted.current ? afterSave?.(record) : undefined)
      .catch((failure) => setError(textError(failure)))
      .finally(() => setBusy(false));
  }

  function leaveAfterDraftSaved(open: () => void | Promise<void>) {
    if (!draft || busy || checkingSource) return;
    setBusy(true);
    setError("");
    void state.drafts.flush(draft.id).then(() => {
      if (mounted.current) return open();
    }).catch((failure) => setError(textError(failure))).finally(() => setBusy(false));
  }

  function fieldEvidence(field: string) {
    return draft?.papers.flatMap((paper) => {
      const ref = draft.rows[paper.id]?.[field]?.evidence.find((e) => e.paperId === paper.id);
      return ref ? [ref] : [];
    }) ?? [];
  }

  function selectComparison(id: string) {
    ownership.current?.abort();
    setActiveCell(null);
    setWritingFocus("");
    setActiveId(id);
    if (id) onViewed?.(id);
    setBindingId("");
    setLoadingEvidence(false);
    setError("");
  }

  return <section ref={tableRoot} className="panel-card space-y-3 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="panel-title">{writingOnly ? "相关工作草稿" : "文献比较表"}</h2>
      {draft && searchSelection?.tableId === draft.id && <button type="button" className="secondary-action" disabled={busy || checkingSource}
        onClick={() => leaveAfterDraftSaved(searchSelection.open)}>返回本轮检索选文</button>}
      {writingOnly && onWritingLibrary && <button type="button" className="secondary-action" disabled={busy || checkingSource}
        onClick={() => leaveAfterDraftSaved(onWritingLibrary)}>返回报告库</button>}
    </div>
    {!writingOnly && <div className="flex flex-wrap gap-2">
      <button className="secondary-action" disabled={papers.length < 2 || busy} onClick={() => {
        const table = { id: crypto.randomUUID(), question: data.question, papers: papers.map(({ id, title, doi }) => ({ id, title, doi })), rows: {} };
        state.drafts.edit(table, (current) => current);
        selectComparison(table.id);
      }}>从已选文献新建（{papers.length}）</button>
      {tables.map((item) => <button key={item.id} className="secondary-action" disabled={busy}
        aria-pressed={draft?.id === item.id} onClick={() => selectComparison(item.id)}>
        {item.question.trim() || `未命名 · ${item.papers[0]?.title ?? "比较表"}`}
      </button>)}
    </div>}
    {error && <p role="alert">{error}</p>}
    {draft && <fieldset className="space-y-3" disabled={busy}>
      <label className="field-label">{writingOnly ? "草稿标题" : "比较问题"}
        <input className="field-control w-full" value={draft.question} onChange={(event) => {
          const question = event.target.value;
          state.drafts.edit(draft, (current) => ({ ...current, question }));
        }} />
      </label>
      {onOpenWatch && data.watches?.flatMap(watch => watch.comparisonOrigins?.filter(link => link.tableId === draft.id).map(link => {
        const receipt = watch.history.find(run => run.comparisonMatches?.some(match => match.tableId === draft.id && match.field === link.field));
        return <button key={JSON.stringify([watch.id, link.field])} type="button" className="secondary-action"
          onClick={() => leaveAfterDraftSaved(() => onOpenWatch(watch.id, receipt?.runId))}>
          {link.field} · {watch.request.query} · {receipt ? "查看最近命中" : "查看补查规则"}</button>;
      }) ?? [])}
      {!writingOnly && <><details><summary>设置对照字段</summary>
        <div className="my-2 flex flex-wrap items-end gap-2">
          <label className="field-label">自定义字段<input className="field-control" value={fieldName} maxLength={64} onChange={(e) => setFieldName(e.target.value)} /></label>
          <button className="secondary-action" disabled={!fieldName.trim() || fieldsForComparison(draft).includes(fieldName.trim())
            || Object.hasOwn(Object.prototype, fieldName.trim()) || fieldName.trim() === "prototype"} onClick={() => {
            const field = fieldName.trim(); state.drafts.edit(draft, (current) => ({ ...current, fields: [...new Set([...fieldsForComparison(current), field])] }));
            setFieldName("");
          }}>添加字段</button>
        </div>
        <div className="flex flex-wrap gap-2">{[...new Set([...comparisonFields, ...fieldsForComparison(draft)])].map((field) => {
          const used = comparisonFieldInUse(draft, field);
          return <label key={field}><input type="checkbox" checked={fieldsForComparison(draft).includes(field)} disabled={used}
            title={used ? "此字段已有记录" : undefined} onChange={(e) => {
              const checked = e.target.checked;
              state.drafts.edit(draft, (current) => {
                if (checked) return { ...current, fields: [...new Set([...fieldsForComparison(current), field])] };
                // A second editor may have filled this field after it was displayed.
                if (comparisonFieldInUse(current, field)) return current;
                const rows = Object.fromEntries(Object.entries(current.rows).map(([id, cells]) => {
                  if (!cells[field]) return [id, cells];
                  const next = { ...cells }; delete next[field]; return [id, next];
                }));
                return { ...current, fields: fieldsForComparison(current).filter((name) => name !== field), rows };
              });
            }} /> {field}</label>;
        })}</div>
      </details>
      <PendingComparisonPapers table={draft} state={state} library={{ databaseDir, projectId }} onReview={onReviewPending}
        onSearch={onFindGap && ((query, id, field, origin, request) => leaveAfterDraftSaved(() => onFindGap(query, id, field, origin, request)))} />
      <div className="overflow-auto">
        <table className="w-full text-left">
          <thead><tr><th scope="col">条目</th>{draft.papers.map((paper) => {
            const material = comparisonIntakeMaterial(paper);
            return <th key={paper.id} scope="col" className="min-w-56 p-2">
            {paper.title}
            {material && <p className="text-sm font-normal">选入时 · {comparisonIntakeLabels[material]}</p>}
            <LocalComparisonAbstract key={draft.id} library={{ databaseDir, projectId }} paper={paper} table={draft} drafts={state.drafts}
              onVerificationChange={onVerificationChange} />
            {!!paper.discoverySources?.length && <details className="text-sm font-normal"><summary>{material ? "检索来源" : "补查来源"}（{paper.discoverySources.length}）</summary>
              {paper.discoverySources.map((source) => {
                const origin = JSON.stringify([draft.id, paper.id, "discovery", comparisonDiscoveryKey(source)]);
                const request = source.request;
                return <div key={origin} className="space-y-1 py-1">
                  <p>{source.field} · {request.query} · {new Date(source.checkedAt).toLocaleString()}</p>
                  <ComparisonAbstractSource paper={paper} table={draft} source={source} drafts={state.drafts} onVerificationChange={onVerificationChange} />
                  <p>检索范围 · {request.sources.map((key) => discoverySourceLabels[key]).join("、")}
                    {(request.yearFrom || request.yearTo) && ` · ${request.yearFrom ?? "不限"} 至 ${request.yearTo ?? "不限"}`}{request.openQuery && ` · ${request.openQuery}`}</p>
                  {source.origins.map((entry) => <p key={entry.key}>命中 · {entry.kind === "local" ? "本地文献库" : entry.source} · {entry.recordId ?? entry.key}</p>)}
                  {source.review?.originalDoi && source.review.originalDoi !== paper.doi &&
                    <p className="break-all">送审 DOI · {source.review.originalDoi}　入库 DOI · {paper.doi || "未提供"}</p>}
                  {source.review && onOpenImportReview && <button type="button" className="secondary-action" data-comparison-origin={`${origin}-review`}
                    onClick={() => leaveAfterDraftSaved(() => onOpenImportReview(source.review!.batchId, draft.id, source.field, `${origin}-review`))}>查看入库审查</button>}
                  {onFindGap && <button type="button" className="secondary-action" data-comparison-origin={origin}
                    onClick={() => leaveAfterDraftSaved(() => onFindGap(request.query, draft.id, source.field, origin, request))}>复用这次检索条件</button>}
                </div>;
              })}
            </details>}
            {!!paper.snapshotSources?.length && <details className="text-sm font-normal"><summary>快照来源（{paper.snapshotSources.length}）</summary>
              {paper.snapshotSources.map((source) => {
                const target = { tableId: draft.id, paperId: paper.id, source };
                const origin = snapshotComparisonOrigin(target);
                return <div className="space-y-1 py-1" key={origin}>
                  <p>{snapshotChangeLabel(source)} · {source.oldTopic?.title ?? "整份语料"} → {source.newTopic?.title ?? "整份语料"}</p>
                  <p className="break-all text-xs text-ink/60">{source.before} → {source.after}</p>
                  {onOpenSnapshot && <button type="button" className="secondary-action" data-comparison-origin={origin}
                    onClick={() => leaveAfterDraftSaved(() => onOpenSnapshot(target))}>查看这次快照变化</button>}
                </div>;
              })}
            </details>}
          </th>; })}</tr></thead>
          <tbody>{fieldsForComparison(draft).map((field) => <Fragment key={field}><tr>
            <th scope="row" className="whitespace-nowrap">{field}
              {onCompareEvidence && draft.papers.length > 1 && <button type="button" className="secondary-action block"
                title="定位已绑定的原文，待补证的论文打开默认全文" data-comparison-origin={JSON.stringify([draft.id, field])}
                onClick={() => {
                  const refs = fieldEvidence(field), origin = JSON.stringify([draft.id, field]);
                  leaveAfterDraftSaved(() => onCompareEvidence(refs, draft, field, origin));
                }}>{fieldEvidence(field).length >= 2 ? "对读此项原文" : "对读并补证"}</button>}
            </th>
            {draft.papers.map((paper) => {
              const cell = draft.rows[paper.id]?.[field] ?? emptyCell;
              return <td key={paper.id} className="space-y-1 p-2 align-top">
                <textarea className="field-control w-full" rows={2} data-comparison-origin={JSON.stringify([draft.id, paper.id, field])} aria-label={`${paper.title} · ${field}`}
                  value={cell.value} onChange={(event) => {
                    const value = event.target.value;
                    updateCell(paper.id, field, (current) => ({ ...current, value }));
                  }} />
                <select className="field-control w-full" aria-label={`${paper.title} · ${field}的证据范围`}
                  value={cell.material} onChange={(event) => {
                    const material = event.target.value as ComparisonCell["material"];
                    updateCell(paper.id, field, (current) => ({ ...current, material }));
                  }}>
                  {Object.entries(materialLabels).map(([key, label]) => <option key={key} value={key}
                    disabled={key === "full-text" && !cell.evidence.length}>{key === cell.material ? comparisonMaterialLabel(cell) : label}</option>)}
                </select>
                <button className="secondary-action" data-comparison-origin={reproductionEvidenceOrigin(draft.id, paper.id, field)}
                  data-reproduction-evidence="true" onClick={() => void loadEvidence(paper.id, field)}>选原文证据</button>
                {onFindGap && comparisonGapReason(cell) && <button type="button" className="secondary-action"
                  onClick={() => leaveAfterDraftSaved(() => onFindGap(`${paper.title} ${field}`, draft.id, field,
                    JSON.stringify([draft.id, paper.id, field])))}>按此缺项补查</button>}
                {data.evidenceGroups?.some((group) => group.evidence.some((entry) => entry.paperId === paper.id)) &&
                  <select className="field-control" value="" disabled={checkingSource} aria-label={`${paper.title} · ${field} · 从证据组绑定`} onChange={(e) => {
                    const group = data.evidenceGroups?.find((g) => g.id === e.target.value);
                    if (group) void bindGroup(group, paper.id, field);
                  }}><option value="">从证据组绑定本篇摘录</option>
                    {data.evidenceGroups.filter((group) => group.evidence.some((ref) => ref.paperId === paper.id)).map((g) =>
                      <option key={g.id} value={g.id}>{g.title}（{g.evidence.filter((ref) => ref.paperId === paper.id).length} 条）</option>)}
                  </select>}
                <details><summary>单位与实验条件</summary>
                  {(["unit", "conditions"] as const).map((key) => <label className="field-label" key={key}>{key === "unit" ? "原始单位" : "适用条件或评价协议"}
                    <input className="field-control w-full" value={cell[key] ?? ""} onChange={(e) => {
                      const value = e.target.value; updateCell(paper.id, field, (current) => ({ ...current, [key]: value }));
                    }} /></label>)}
                </details>
                <details><summary>{hasProjectMeasurement(cell.experiment) ? "本课题实测 · 已记录" : "本课题实测"}</summary>
                  {cell.material === "experiment" && !hasProjectMeasurement(cell.experiment) && <button type="button" className="secondary-action"
                    onClick={() => updateCell(paper.id, field, (current) => {
                      if (current.material !== "experiment" || hasProjectMeasurement(current.experiment)) return current;
                      return { ...current, experiment: { value: current.value, unit: current.unit, conditions: current.conditions },
                        value: "", unit: undefined, conditions: undefined, material: current.evidence.length ? "full-text" : "" };
                    })}>将已有实验值移入实测栏</button>}
                  {([["value", "实测值"], ["unit", "实测单位"], ["conditions", "实测条件"], ["record", "实验记录或运行编号"]] as const)
                    .map(([key, label]) => <label key={key} className="field-label">{label}
                      <input className="field-control w-full" value={cell.experiment?.[key] ?? ""} onChange={(event) => {
                        const value = event.target.value;
                        updateCell(paper.id, field, (current) => ({ ...current, experiment: { ...current.experiment, [key]: value } }));
                      }} /></label>)}
                </details>
                {cell.abstractExcerpts?.map(ref => <details key={abstractExcerptKey(ref)}><summary>摘要依据 · {ref.quote.slice(0, 44)}</summary>
                  <AbstractExcerptView excerpt={ref} />
                  <button type="button" className="secondary-action" onClick={() => updateCell(paper.id, field, current => {
                    const abstractExcerpts = current.abstractExcerpts?.filter(r => abstractExcerptKey(r) !== abstractExcerptKey(ref));
                    return { ...current, abstractExcerpts, material: !abstractExcerpts?.length && current.material === "abstract"
                      ? current.evidence.length ? "full-text" : "" : current.material };
                  })}>移除此摘要依据</button>
                </details>)}
                {cell.evidence.map((item) => {
                  const origin = JSON.stringify([draft.id, paper.id, field, item.id]);
                  const paired = cell.editionLinks?.some(link => link.revised === comparisonAnchorKey(item));
                  return <div key={item.id} className="flex flex-wrap gap-2">
                    <button className="secondary-action" disabled={Boolean(bindingId)} data-comparison-origin={origin}
                      title={item.anchor.quote} onClick={() => leaveAfterDraftSaved(() => onOpenEvidence(item, paper.title, draft.id, origin))}>{tableEvidencePrefix(item)}{paired ? "新版补证" : "原文"}第 {item.anchor.pageLabel || item.anchor.pageIndex + 1} 页</button>
                    <button className="secondary-action" aria-label={`移除第 ${item.anchor.pageLabel || item.anchor.pageIndex + 1} 页证据`}
                      onClick={() => updateCell(paper.id, field, (current) => {
                        const evidence = current.evidence.filter((entry) => entry.id !== item.id);
                        const editionLinks = current.editionLinks?.filter(link => link.revised !== comparisonAnchorKey(item));
                        return { ...current, evidence, editionLinks, material: !evidence.length && current.material === "full-text" ? "" : current.material };
                      })}>移除</button>
                    {!!cell.editionLinks?.length && <small className="block w-full break-words">{item.anchor.quote}</small>}
                  </div>;
                })}
              </td>;
            })}
          </tr><tr><td colSpan={draft.papers.length + 1}>
            <ComparisonJudgmentEditor key={draft.id} table={draft} field={field} edit={(change) => state.drafts.edit(draft, change)}
              writing={{ databaseDir, projectId, drafts: state.drafts, onVerificationChange,
                open: origin => { setOutput("related"); setWritingFocus(origin); } }}
              onCell={(paperId, sourceField) => setWritingFocus(JSON.stringify([draft.id, paperId, sourceField]))}
              onCompare={onCompareEvidence && ((refs, origin) => leaveAfterDraftSaved(() => onCompareEvidence(refs, draft, field, origin, true)))}
              onOriginal={(ref, title, origin) => leaveAfterDraftSaved(() => onOpenEvidence(ref, title, draft.id, origin))} />
          </td></tr></Fragment>)}</tbody>
        </table>
      </div>
      {activeCell && <section ref={evidencePicker} tabIndex={-1} className="space-y-2 border-t border-line/40 pt-2" aria-label={`${activeCell.field}的可选证据`}>
        <h3>{draft.papers.find((paper) => paper.id === activeCell.paperId)?.title} · {activeCell.field}</h3>
        <form onSubmit={(event) => {
          event.preventDefault();
          void loadEvidence(activeCell.paperId, activeCell.field, { ...activeCell.filter, query: evidenceInput.trim() });
        }}><fieldset className="flex flex-wrap items-end gap-2" disabled={Boolean(bindingId) || busy}>
          <label className="field-label">摘录、标签或用途<input className="field-control" maxLength={200} value={evidenceInput}
            onChange={(event) => setEvidenceInput(event.target.value)} /></label>
          <EvidenceVersionFilter key={activeCell.paperId} library={{ databaseDir, projectId }} paperId={activeCell.paperId}
            value={activeCell.filter.versionId} onChange={(versionId) => void loadEvidence(activeCell.paperId, activeCell.field, { query: evidenceInput.trim(), versionId })} />
          <button type="submit" className="secondary-action">查找本篇摘录</button>
          {(activeCell.filter.query || activeCell.filter.versionId) && <button type="button" className="secondary-action"
            onClick={() => void loadEvidence(activeCell.paperId, activeCell.field)}>清除筛选</button>}
        </fieldset></form>
        {onReadCell && <button type="button" className="secondary-action" onClick={() =>
          leaveAfterDraftSaved(() => onReadCell(draft, activeCell.paperId, activeCell.field, activeCell.filter.versionId || undefined))}>
          {activeCell.filter.versionId ? "打开所选版本补证" : "打开这篇文献补证"}</button>}
        {onFindGap && reproductionFields.includes(activeCell.field) && !hasComparisonMaterial(draft.rows[activeCell.paperId]?.[activeCell.field]) &&
          <button type="button" className="secondary-action" onClick={() => {
            const paper = draft.papers.find((p) => p.id === activeCell.paperId);
            if (paper) leaveAfterDraftSaved(() => onFindGap(`${paper.title} ${activeCell.field}`, draft.id, activeCell.field,
              JSON.stringify([draft.id, paper.id, activeCell.field])));
          }}>按题名和字段补查</button>}
        {data.translations && <TranslatedExcerptPicker key={JSON.stringify(["translations", draft.id, activeCell.paperId, activeCell.field])}
          data={data} library={{ databaseDir, projectId }} paperId={activeCell.paperId} versionId={activeCell.filter.versionId || undefined}
          disabled={busy || checkingSource || loadingEvidence} actionLabel={`引用到「${activeCell.field}」`}
          onBusy={active => onVerificationChange(active ? 1 : -1)} onUse={(ref, _detail, signal) => bindOriginal(ref, signal)} />}
        <ComparisonCellWriting key={JSON.stringify([draft.id, activeCell.paperId, activeCell.field])} table={draft} paperId={activeCell.paperId} field={activeCell.field}
          drafts={state.drafts} databaseDir={databaseDir} projectId={projectId}
          onVerificationChange={onVerificationChange}
          onOpenDestination={(purpose, origin) => { setOutput(purpose); setWritingFocus(origin); }} />
        {suggestionsForCell(activeCell.paperId, activeCell.field).map((proposal) => {
          const cell = draft.rows[activeCell.paperId]?.[activeCell.field] ?? emptyCell;
          return <div className="space-y-1 border-t border-line/30 py-2" key={JSON.stringify([proposal.evidence.id, proposal.value, proposal.unit])}>
            <p>建议值 · {proposal.value} {proposal.unit}</p>
            <blockquote>第 {proposal.evidence.anchor.pageLabel || proposal.evidence.anchor.pageIndex + 1} 页 · {proposal.conditions}</blockquote>
            <button type="button" className="secondary-action" disabled={Boolean(cell.value.trim()) || !["", "missing", "full-text"].includes(cell.material)}
              onClick={() => updateCell(activeCell.paperId, activeCell.field, (current) => applyComparisonSuggestion(current, proposal))}>采用建议并绑定原文</button>
          </div>;
        })}
        {loadingEvidence && <p role="status">正在读取证据列表…</p>}
        {!loadingEvidence && !error && evidenceChoices.length === 0 && <p className="text-sm" role="status">
          {activeCell.filter.query || activeCell.filter.versionId ? "当前筛选范围没有匹配的摘录。" : "从该论文的阅读器保存原文证据后，可在这里绑定。"}</p>}
        {evidenceChoices.map((item) => {
          const bound = boundIds.has(item.id) || boundAnchors.has(verifiedEvidenceKeys[item.id]);
          const available = item.anchorState === "stored" && item.storedStatus === "active";
          return <button type="button" className="secondary-action block h-auto whitespace-normal text-left" key={item.id}
            data-cell-evidence={item.id} disabled={!available || bound || loadingEvidence || Boolean(bindingId)} onClick={() => void bindEvidence(item)}>
            第 {item.pageLabel || (item.pageIndex === null ? "未知" : item.pageIndex + 1)} 页 · {item.quotePreview}
            <small className="block">版本 {item.documentSha256.slice(0, 8)}{item.label && ` · ${item.label}`}</small>
            {item.noteText && <span className="block text-sm">用途 · {item.noteText}</span>}
            {!available && (item.anchorState === "corrupt" ? "（位置记录损坏）" : "（原文位置待核对）")}
            {bindingId === item.id && "（正在核对）"}{bound && "（本格已引用）"}
          </button>;
        })}
        {nextPage && <button className="secondary-action" disabled={loadingEvidence || Boolean(bindingId)}
          onClick={() => void loadEvidence(activeCell.paperId, activeCell.field, activeCell.filter, true)}>更多证据</button>}
      </section>}
      </>}
      <p className="text-sm text-ink/60" role={pending?.error ? "alert" : "status"}>
        {pending?.error ?? (pending ? "正在保存草稿…" : state.drafts.rows.has(draft.id) || writingOnly ? "草稿已自动保存" : "比较表已保存")}
        {pending?.error && <button className="secondary-action ml-2" onClick={() => void state.drafts.flush(draft.id).catch(() => {})}>重试保存草稿</button>}
      </p>
      {!writingOnly && <><button className="primary-action" disabled={checkingSource || !draft.question.trim()} onClick={() => save()}>保存比较表</button>
      <button className="secondary-action ml-2" disabled={checkingSource || !draft.question.trim()} onClick={() => save(onExportCsv)}>导出 CSV 比较表</button>
      <label className="field-label">成果用途<select className="field-control" value={output}
        data-output-purpose={returnOrigin?.startsWith("output-") && Object.hasOwn(researchOutputLabels, returnOrigin.slice(7)) ? returnOrigin.slice(7) : undefined}
        data-comparison-origin={returnOrigin?.startsWith("output-") ? returnOrigin : undefined}
        onChange={(e) => setOutput(e.target.value as ResearchOutput)}>
        {Object.entries(researchOutputLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      {output === "meeting" && briefFields.length > 0 && <div className="space-y-2">
        <label className="field-label">简报范围
          <select className="field-control" value={selectedFields ? "selected" : "all"}
            onChange={(event) => setBriefFields(event.target.value === "selected" ? [] : undefined)}>
            <option value="all">整张比较表</option><option value="selected">选择汇报字段</option>
          </select>
        </label>
        {selectedFields && <fieldset className="flex flex-wrap gap-3"><legend className="field-label">汇报字段</legend>
          {briefFields.map((field) => <label key={field}>
            <input type="checkbox" checked={selectedFields.includes(field)} onChange={(event) =>
              setBriefFields(event.target.checked ? [...selectedFields, field] : selectedFields.filter((name) => name !== field))} /> {field}
          </label>)}
        </fieldset>}
      </div>}
      {(output === "proposal" || !!draft.proposalGaps?.length) && <ProposalGapsEditor key={`gaps-${draft.id}`} table={draft}
        edit={(change) => state.drafts.edit(draft, change)}
        onOriginal={(ref, title, origin) => leaveAfterDraftSaved(() => onOpenEvidence(ref, title, draft.id, origin))}
        onSearch={onFindGap && ((gap, origin) => leaveAfterDraftSaved(() => onFindGap(gap.question.trim(), draft.id, gap.field, origin)))}
        onCompare={onCompareEvidence && ((gap, refs, origin) => leaveAfterDraftSaved(() => onCompareEvidence(refs, draft, gap.field, origin)))} />}
      </>}
      {(output === "related" || !!draft.writingSections?.length) && <RelatedWritingEditor key={`writing-${draft.id}`} table={draft} literature={data}
        groups={data.evidenceGroups ?? []} databaseDir={databaseDir} projectId={projectId} drafts={state.drafts} restoreSearch={writingSearchReturn}
        onFocus={setWritingFocus}
        onSourceCell={(source) => {
          if (source.tableId === draft.id && draft.papers.some((paper) => paper.id === source.paperId) && fieldsForComparison(draft).includes(source.field)) {
            setWritingFocus(JSON.stringify([draft.id, source.paperId, source.field]));
          } else setError("这个比较项已移出原表，原文仍可从段落打开。");
        }}
        onVerificationChange={onVerificationChange}
        onOriginal={(ref, title, origin, search) => leaveAfterDraftSaved(() => onOpenEvidence(ref, title, draft.id, origin, { search }))} />}
      <button className="secondary-action ml-2" disabled={checkingSource || !draft.question.trim() || !canGenerate || selectedFields?.length === 0}
        onClick={() => save((record) => onCreateReport(record, output, selectedFields))}>保存并生成{researchOutputLabels[output]}草稿</button>
      {reports && onOpenReport && <ComparisonReportFollowUps table={draft} reports={reports}
        onRevise={(id, origin) => save(() => onOpenReport(id, origin))} />}
    </fieldset>}
  </section>;
}
