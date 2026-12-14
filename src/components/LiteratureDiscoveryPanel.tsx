import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DiscoveryKeywords, DiscoveryRequestDetails } from "./DiscoveryKeywords";
import { openExternalUrl, type SideraImportReviewBatch } from "../lib/desktop";
import { matchesReviewSource, prepareSavedCandidateReview, reviewSavedSources, reviewSourceKind, type LiteratureReviewKind } from "../lib/literatureReview";
import { SavedCandidateReview, type ReviewSavedCandidate } from "./SavedCandidateReview";
import { openSideraResearchResult } from "../lib/sideraInstitution";
import { discoverLiterature } from "../lib/literatureDiscovery";
import { assembleDiscovery, candidateCitationSeed, candidateLocalIds, discoveryBatchCount, discoveryHitOrigins, discoveryQueryKey, discoverySourceLabels, exactDiscoveryDoi, findSavedQuestionHit,
  candidateMaterialIdentity, isOnReadingList, literatureRankLabels, projectCandidateLookup, readingLabels, screeningLabels, seedRelationLabels, type DiscoverySeed,
  followComparisonSearch, followHotspotSearch, followQuestionSearch, hotspotSearchKey, includeDiscoveryHits, rankLiteratureCandidates, saveDiscovery, savedDiscoveryView, type DiscoveryBatch, type DiscoveryRequest, type DiscoverySource,
  type LiteratureCandidate, type LiteratureComparison, type LiteratureDiscovery, type LiteratureRank, type LiteratureSearchPrefill } from "../lib/projectLiterature";
import { CandidateComparisonLink } from "./CandidateComparisonLink";
import { DiscoveryLocalMaterials } from "./CandidateLocalMaterials";
import { DiscoveryComparisonIntake } from "./DiscoveryComparisonIntake";
import { comparisonImportFromSearch, type ComparisonImport } from "../lib/comparisonImport";
import type { AiSettings } from "../types";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { findOpenAlexEntities, type OpenAlexEntity } from "../lib/searchSources";
import { EditorialRegistrations } from "./EditorialRegistrations";
import { discoveryOriginAccess, emptyDiscoveryFilter, hasScreeningDecision, matchesDiscoveryFilter, screenDiscoveryHits, type DiscoveryFilter, type Screening } from "../lib/discoveryScreening";
import { ScreenDiscoveryHits } from "./ScreenDiscoveryHits";

type Run = { request: DiscoveryRequest; id: string; checkedAt: number; batches: DiscoveryBatch[]; previous?: LiteratureDiscovery };
const sources: DiscoverySource[] = ["local", "whu", "arxiv", "openalex"];
const initialSources: DiscoverySource[] = ["local", "arxiv"];

type DiscoverySelection = { result: LiteratureDiscovery; run: Run | null; candidateId: string; selected: string[]; rank: LiteratureRank; filter?: DiscoveryFilter };
type SeedOrigin = DiscoverySelection & { work: string; relation: DiscoverySeed["relation"]; title: string };
export type DiscoveryReadingReturn = DiscoverySelection & { paperId: string; versionId: string; seedTrail?: SeedOrigin[]; fromLocalLookup?: boolean };
export type DiscoverySelectionReturn = DiscoverySelection & { fromSelection: true; seedTrail?: SeedOrigin[]; comparison?: { tableId: string; field: string }; fromMaterial?: boolean };
export type DiscoveryReviewContext = { view: DiscoverySelectionReturn; hitByCandidate: Map<string, string> };

export function LiteratureDiscoveryPanel({ settings, projectId, literature, prefill, comparisonTarget, readingReturn, onReadingRestored, onRead, onReadSelection, onCompareSelection, onOpenLocal, onOpenReadingList, onInstitution, onReview }: {
  settings: AiSettings; projectId: string; literature: ProjectLiteratureState; prefill?: LiteratureSearchPrefill;
  readingReturn?: DiscoveryReadingReturn | DiscoverySelectionReturn; onReadingRestored: () => void;
  onRead: (view: DiscoveryReadingReturn, title: string) => void;
  onReadSelection?: (papers: LiteratureComparison["papers"], view: DiscoverySelectionReturn) => Promise<void>;
  onCompareSelection?: (tableId: string, origin: string, view: DiscoverySelectionReturn) => void;
  onOpenReadingList?: () => void;
  comparisonTarget?: { table: LiteratureComparison; field: string; origin: string; onOpen: (tableId: string, origin?: string) => void };
  onOpenLocal: (id: string, title: string, view?: DiscoverySelectionReturn) => void; onInstitution: () => void;
  onReview: (batch: SideraImportReviewBatch, comparison?: ComparisonImport, context?: DiscoveryReviewContext) => void;
}) {
  const [query, setQuery] = useState(prefill?.query ?? "");
  const [entity, setEntity] = useState<DiscoveryRequest["entity"]>(prefill?.entity);
  const [seed, setSeed] = useState<DiscoveryRequest["seed"]>(prefill?.seed);
  const [noticeTarget, setNoticeTarget] = useState<DiscoveryRequest["noticesFor"]>(prefill?.noticesFor);
  const [openQuery, setOpenQuery] = useState(prefill?.openQuery ?? "");
  const [years, setYears] = useState({ from: String(prefill?.yearFrom ?? ""), to: String(prefill?.yearTo ?? "") });
  const [selectedSources, setSources] = useState<DiscoverySource[]>(prefill?.sources ?? initialSources);
  const [run, setRun] = useState<Run | null>(null);
  const [historical, setHistorical] = useState<LiteratureDiscovery | null>(null);
  const [showSavedHit, setShowSavedHit] = useState(false);
  const [rank, setRank] = useState<LiteratureRank>(prefill?.rank ?? "relevance");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<DiscoveryFilter>(readingReturn?.filter ?? emptyDiscoveryFilter);
  const [seedTrail, setSeedTrail] = useState<SeedOrigin[]>(readingReturn?.seedTrail ?? []);
  const [returning, setReturning] = useState<SeedOrigin>();
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [followDays, setFollowDays] = useState(7);
  const [institutionProgress, setInstitutionProgress] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  const alive = useRef(false);
  const panel = useRef<HTMLElement>(null);
  const savedRecords = literature.data?.discoveries;
  const saved = useMemo(() => savedRecords?.map(savedDiscoveryView), [savedRecords]);
  const questionHit = useMemo(() => findSavedQuestionHit(literature.data, prefill), [literature.data, prefill]);
  const archivedHit = showSavedHit && questionHit;
  const latest = archivedHit && saved?.find((record) => record.id === discoveryQueryKey(archivedHit.request) && record.runId !== archivedHit.runId);
  const question = prefill?.questionId ? literature.data?.reportQuestions?.find((item) => item.id === prefill.questionId) : undefined;
  const appliedPrefill = useRef<LiteratureSearchPrefill | undefined>(readingReturn ? prefill : undefined);
  const exactDoi = exactDiscoveryDoi({ query, seed, entity, noticesFor: noticeTarget });
  const fixedOpenQuery = Boolean(exactDoi || seed || entity);
  const restored = useRef<typeof readingReturn>(undefined);
  useLayoutEffect(() => {
    if (!readingReturn) { restored.current = undefined; return; }
    if (restored.current !== readingReturn || historical !== readingReturn.result) {
      restored.current = readingReturn;
      displaySaved(readingReturn.result);
      setRun(readingReturn.run);
      setSelected(new Set(readingReturn.selected));
      setRank(readingReturn.rank);
      setFilter(readingReturn.filter ?? emptyDiscoveryFilter);
      setSeedTrail(readingReturn.seedTrail ?? []);
      return;
    }
    const card = panel.current?.querySelector<HTMLElement>(`[data-discovery-candidate="${CSS.escape(readingReturn.candidateId)}"]`);
    if ("fromSelection" in readingReturn) {
      if (readingReturn.fromMaterial && !card && (filter.status || filter.material || filter.text)) {
        const hit = readingReturn.result.results.find(row => row.id === readingReturn.candidateId);
        const current = hit && projectCandidateLookup(literature.data?.candidates ?? [])(hit);
        const next = { ...filter };
        if (hit) {
          for (const field of ["status", "material", "text"] as const) {
            const stillMatches = matchesDiscoveryFilter({ ...emptyDiscoveryFilter, [field]: filter[field] }, hit,
              current, selected, new Set(readingReturn.result.newIds));
            if (!stillMatches) next[field] = "";
          }
        }
        if (!hit || (next.status === filter.status && next.material === filter.material && next.text === filter.text)) {
          onReadingRestored();
          return;
        }
        setFilter(next);
        setMessage("已取消与这篇文献当前状态冲突的筛选条件。");
        return;
      }
      const action = (readingReturn.fromMaterial ? card?.querySelector<HTMLElement>("[data-open-material], [data-single-review] button")
        : panel.current?.querySelector<HTMLElement>(readingReturn.comparison ? "[data-discovery-comparison]" : "[data-discovery-pair]")) ?? card?.querySelector("input");
      action?.focus({ preventScroll: true }); action?.scrollIntoView({ block: "nearest" });
      onReadingRestored();
      return;
    }
    if (readingReturn.fromLocalLookup && card?.querySelector("[data-local-materials]")) return;
    const button = card?.querySelector<HTMLButtonElement>(`[data-discovery-version="${CSS.escape(readingReturn.versionId)}"][data-paper-id="${CSS.escape(readingReturn.paperId)}"]`);
    if (button) { button.focus({ preventScroll: true }); button.scrollIntoView({ block: "nearest" }); }
    onReadingRestored();
  }, [readingReturn, historical, filter, selected, literature.data, onReadingRestored]);
  useLayoutEffect(() => {
    if (!returning) return;
    const card = panel.current?.querySelector<HTMLElement>(`[data-discovery-candidate="${CSS.escape(returning.candidateId)}"]`);
    const action = card?.querySelector<HTMLButtonElement>(`[data-seed-relation="${returning.relation}"]`);
    action?.focus({ preventScroll: true }); action?.scrollIntoView({ block: "nearest" });
    setReturning(undefined);
  }, [returning]);
  useEffect(() => {
    if (!prefill || appliedPrefill.current === prefill) return;
    controller.current?.abort(); controller.current = null;
    setBusy(false); setRun(null); setHistorical(null); setShowSavedHit(false); setSelected(new Set()); setMessage(""); setError("");
    setFilter(emptyDiscoveryFilter);
    appliedPrefill.current = prefill;
    setSeedTrail([]);
    setQuery(prefill.query); setOpenQuery(prefill.openQuery ?? "");
    setEntity(prefill.entity); setSeed(prefill.seed); setNoticeTarget(prefill.noticesFor);
    setYears({ from: String(prefill.yearFrom ?? ""), to: String(prefill.yearTo ?? "") });
    setSources((current) => prefill.sources ?? (current.length && !current.includes("crossref") ? current : initialSources));
    if (prefill.rank) setRank(prefill.rank);
    if (prefill.savedHit) {
      const hit = prefill.savedHit;
      const record = saved?.find((r) => r.id === hit.discoveryId && r.runId === hit.runId && r.results.some((item) => item.id === hit.candidateId));
      if (record) { displaySaved(record); setSelected(new Set([hit.candidateId])); }
      else if (questionHit) { displayRequest(questionHit.request); setShowSavedHit(true); }
      else {
        setHistorical(null); setRun(null); setSelected(new Set());
        setMessage("该检索已有后续结果。已带入这篇论文，可重新查询当前来源。");
      }
    }
  }, [prefill, saved, questionHit]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; controller.current?.abort(); };
  }, []);
  const result = useMemo(() => run ? assembleDiscovery(run.request, run.batches, run.id, run.checkedAt, run.previous) : historical, [run, historical]);
  useLayoutEffect(() => {
    if (!result) return;
    // A later source can give an already checked hit its DOI or local paper ID.
    setSelected(current => {
      if (!current.size) return current;
      const next = new Set<string>();
      for (const id of current) {
        if (result.results.some(row => row.id === id)) next.add(id);
        else {
          const matches = result.results.filter(row => row.aliases?.includes(id));
          if (matches.length === 1) next.add(matches[0].id);
        }
      }
      return current.size === next.size && [...next].every(id => current.has(id)) ? current : next;
    });
  }, [result]);
  const hotspot = prefill?.hotspot;
  const followRule = result && literature.data?.watches?.find((w) => w.id === result.id);
  const hotspotLinked = hotspot && followRule?.hotspotOrigins?.some((o) => hotspotSearchKey(o) === hotspotSearchKey(hotspot));
  const comparisonLinked = comparisonTarget && followRule?.comparisonOrigins?.some(link =>
    link.tableId === comparisonTarget.table.id && link.field === comparisonTarget.field);
  const updatedRun = !run && historical && saved?.find((item) => item.id === historical.id && item.runId !== historical.runId);
  const findInProject = useMemo(() => projectCandidateLookup(literature.data?.candidates ?? []), [literature.data?.candidates]);
  const ordered = useMemo(() => {
    const projectRows = new Map(result?.results.map((hit) => [hit.id, findInProject(hit)]));
    const rows = result?.results.map((item) => projectRows.get(item.id)?.pinned ? { ...item, pinned: true } : item) ?? [];
    const request = result?.request;
    const rankQuery = request && request.seed?.relation !== "related" ? exactDiscoveryDoi(request) || request.openQuery || request.query : "";
    return rankLiteratureCandidates(rows, rank, rankQuery).map(entry => {
      const projectRow = projectRows.get(entry.item.id);
      const localIds = [...new Set([...candidateLocalIds(entry.item), ...(projectRow ? candidateLocalIds(projectRow) : [])])];
      const origins = [...(entry.item.origins ?? [])];
      for (const local of projectRow?.origins ?? []) {
        if (local.kind !== "local" || !local.recordId || !local.localFullTexts?.length) continue;
        const existing = origins.findIndex(origin => origin.kind === "local" && origin.recordId === local.recordId);
        if (existing === -1) origins.push(local);
        else if (!origins[existing].localFullTexts?.length) origins[existing] = local;
      }
      return { ...entry, projectRow, localIds, origins, seedWork: candidateCitationSeed(entry.item),
        materialIdentity: candidateLocalIds(entry.item).length ? undefined : candidateMaterialIdentity(entry.item) };
    });
  }, [result, rank, findInProject]);
  const newIds = useMemo(() => new Set(result?.newIds), [result]);
  const visible = ordered.filter(({ item, projectRow }) => matchesDiscoveryFilter(filter, item, projectRow, selected, newIds));
  const hiddenSelections = selected.size - visible.filter(({ item }) => selected.has(item.id)).length;
  const undecided = visible.filter(({ projectRow }) => !projectRow || (!projectRow.needsScreeningReview && !hasScreeningDecision(projectRow)));
  const pendingImport = result?.results.filter((item) => selected.has(item.id)) ?? [];
  const fileReturn = readingReturn && !("fromSelection" in readingReturn) ? readingReturn : undefined;
  const selectedHits = pendingImport.map(hit => {
    const row = candidateLocalIds(hit).length ? hit : findInProject(hit) ?? hit;
    return { hit, row, localIds: candidateLocalIds(row) };
  });
  const selectedPapers = selectedHits.flatMap(({ row, localIds }) => localIds.length === 1
    ? [{ id: localIds[0], title: row.title, doi: row.doi }] : []);
  const canReadSelection = selectedPapers.length >= 2 && selectedPapers.length === selected.size
    && new Set(selectedPapers.map(p => p.id)).size === selectedPapers.length;
  const reviewKinds = pendingImport.flatMap(item => (item.origins ?? []).map(reviewSourceKind));

  async function readSelection() {
    if (!onReadSelection || !canReadSelection || !result || busy || saving) return;
    setSaving(true); setError("");
    try {
      await onReadSelection(selectedPapers, { fromSelection: true, result, run, candidateId: pendingImport[0].id,
        selected: [...selected], rank, filter, seedTrail });
    } catch (failure) { if (alive.current) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (alive.current) setSaving(false); }
  }

  function materialView(result: LiteratureDiscovery, candidateId: string): DiscoverySelectionReturn {
    return { fromSelection: true, fromMaterial: true, result, run, candidateId, selected: [...selected], rank, filter, seedTrail };
  }

  function showReview(batch: SideraImportReviewBatch, result: LiteratureDiscovery, hits: LiteratureCandidate[], kind: LiteratureReviewKind) {
    const hitByCandidate = new Map<string, string>();
    for (const candidate of batch.candidates) {
      const matches = hits.filter(hit => hit.origins?.some(origin => matchesReviewSource(batch, candidate, origin)));
      if (matches.length === 1) hitByCandidate.set(candidate.id, matches[0].id);
    }
    const comparison = comparisonTarget && comparisonImportFromSearch(batch, result, hits, kind, comparisonTarget.table.id, comparisonTarget.field);
    const first = hitByCandidate.values().next().value ?? hits[0].id;
    onReview(batch, comparison, { view: materialView(result, first), hitByCandidate });
  }

  const reviewOne: ReviewSavedCandidate = async (hit, origin, signal) => {
    const kind = reviewSourceKind(origin);
    if (!kind || !result || busy || saving || updatedRun) return;
    const ensureCurrent = () => {
      signal.throwIfAborted();
      if (!alive.current) throw Error("请重新打开原检索记录。");
    };
    setSaving(true); setError(""); setMessage("");
    try {
      const data = await literature.update(current => {
        ensureCurrent();
        const next = run ? saveDiscovery(current, run.request, run.batches, run.id, run.checkedAt) : current;
        const saved = next.discoveries?.find(record => record.id === result.id && record.runId === result.runId);
        if (!saved) throw Error("检索记录已更新，请打开最新一轮。");
        return includeDiscoveryHits(next, saved, new Set([hit.id]), Date.now());
      });
      ensureCurrent();
      const item = projectCandidateLookup(data.candidates)(hit);
      if (!item || !item.origins?.some(saved => saved.key === origin.key)) throw Error("无法确定本篇的来源，请核对课题清单。");
      const batch = await prepareSavedCandidateReview({ databaseDir: settings.databaseDir, projectId },
        { data, update: literature.update }, item, origin, ensureCurrent);
      ensureCurrent();
      showReview(batch, result, [hit], kind);
      setMessage("已保存这篇文献和检索来源，可在下方审查题录。");
    } finally {
      if (alive.current) setSaving(false);
    }
  };

  async function review(kind: LiteratureReviewKind) {
    if (!result || busy || saving) return;
    setSaving(true); setError("");
    try {
      const target = { databaseDir: settings.databaseDir, projectId };
      const batch = await reviewSavedSources(target, result.request.query, pendingImport, kind);
      if (alive.current) {
        showReview(batch, result, pendingImport, kind);
        setMessage(`已创建待审批次，共 ${batch.candidates.length} 条。`);
      }
    } catch (failure) { if (alive.current) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (alive.current) setSaving(false); }
  }

  async function search(request: DiscoveryRequest, origin?: SeedOrigin) {
    if (controller.current || saving) return;
    setEntity(request.entity); setSeed(request.seed); setNoticeTarget(request.noticesFor);
    if (!request.query || !request.sources.length) { setError("请填写检索内容并选择至少一个来源。"); return; }
    if ([request.yearFrom, request.yearTo].some((year) => year !== undefined && (!Number.isInteger(year) || year < 1000 || year > 9999))
      || (request.yearFrom && request.yearTo && request.yearFrom > request.yearTo)) { setError("请核对起止年份。"); return; }
    const operation = new AbortController();
    controller.current = operation;
    const id = crypto.randomUUID(), checkedAt = Date.now(), previous = saved?.find((row) => row.id === discoveryQueryKey(request));
    const next: Run = { id, checkedAt, request, previous, batches: [] };
    if (origin) setSeedTrail((prior) => [...prior, origin]);
    else if (!request.seed || request.seed.work !== seedTrail.at(-1)?.work) setSeedTrail([]);
    setBusy(true); setSelected(new Set()); setFilter(emptyDiscoveryFilter);
    setError(""); setMessage(""); setInstitutionProgress(""); setShowSavedHit(false); setHistorical(null); setRun(next);
    try {
      const batches = await discoverLiterature(request, { projectId, databaseDir: settings.databaseDir }, operation.signal, (batch) => {
        if (!operation.signal.aborted) setRun((current) => current?.id === id
          ? { ...current, batches: [...current.batches, batch].sort((a, b) => request.sources.indexOf(a.source) - request.sources.indexOf(b.source)) } : current);
      }, (text) => { if (!operation.signal.aborted) setInstitutionProgress(text); });
      if (previous && !operation.signal.aborted && batches.some((batch) => batch.status !== "failed")) {
        await literature.update((current) => saveDiscovery(current, request, batches, id, checkedAt));
      }
    } catch (failure) {
      if (!operation.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (controller.current === operation) { controller.current = null; if (alive.current) setBusy(false); }
    }
  }

  function replaceSelection(ids: string[]) {
    setSelected(new Set(ids));
    if (!ids.length && filter.status === "selected") setFilter({ ...filter, status: "" });
  }

  async function screen(decision: Screening, reason: string) {
    if (!result || busy || saving || !selected.size || hiddenSelections || updatedRun) return;
    setSaving(true); setError(""); setMessage("");
    const at = Date.now();
    try {
      await literature.update(current => {
        const next = run ? saveDiscovery(current, run.request, run.batches, run.id, run.checkedAt) : current;
        return screenDiscoveryHits(next, result, selected, decision, reason, at, findInProject);
      });
      if (alive.current) {
        setMessage(`已在课题清单将 ${selected.size} 篇标为「${screeningLabels[decision]}」，并保存检索来源。`);
        replaceSelection([]);
      }
    } catch (failure) {
      if (alive.current) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (alive.current) setSaving(false);
    }
  }

  async function save(to: "candidates" | "question" | "reading-list" = "candidates") {
    if (!result || busy || saving || result.batches.every((batch) => batch.status === "failed") || (to === "question" && !question)) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const destination = to === "reading-list" ? to : to === "question" && question ? [{ questionId: question.id }] : [];
      const updated = await literature.update((current) => {
        if (run) return saveDiscovery(current, run.request, run.batches, run.id, run.checkedAt, [...selected], destination);
        const record = current.discoveries?.find((item) => item.id === result.id && item.runId === result.runId);
        if (!record) throw new Error("检索记录已更新，请重新打开。");
        return includeDiscoveryHits(current, record, selected, Date.now(), destination);
      });
      if (alive.current) {
        if (to === "reading-list") {
          const lookup = projectCandidateLookup(updated.candidates);
          const count = pendingImport.filter((hit) => isOnReadingList(lookup(hit))).length;
          setMessage(`所选 ${selected.size} 篇中，${count} 篇已在课题待读清单。${count < selected.size ? "其余文献可在结果卡查看已有筛读状态。" : ""}`);
        } else {
          setMessage(to === "question" ? `已将所选 ${selected.size} 篇论文及本次检索来源关联到待补问题。`
            : selected.size ? `已保存检索条件和 ${selected.size} 篇候选。` : "检索条件和本轮结果已保存。");
        }
        if (to !== "question") replaceSelection([]);
      }
    } catch (failure) { if (alive.current) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (alive.current) setSaving(false); }
  }

  async function follow(target: "question" | "hotspot" | "comparison") {
    if (!result || busy || saving || (target === "question" && (!question || question.resolvedAt)) ||
      (target === "hotspot" && !hotspot) || (target === "comparison" && !comparisonTarget)) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const now = Date.now();
      const saved = await literature.update((current) => {
        if (!run && !current.discoveries?.some((entry) => entry.id === result.id && entry.runId === result.runId)) throw Error("检索轮次已更新，请重新打开后关联。");
        const next = run ? saveDiscovery(current, run.request, run.batches, run.id, run.checkedAt) : current;
        if (target === "comparison" && comparisonTarget) {
          const { table, field, origin } = comparisonTarget;
          const latest = literature.drafts.rows.get(table.id)?.comparison ?? current.comparisons.find(t => t.id === table.id);
          if (!latest) throw Error("原比较表已移出课题，请重新选择。");
          return followComparisonSearch(next, latest, field, origin, result.id, result.runId, followDays, now);
        }
        return target === "hotspot" ? followHotspotSearch(next, hotspot!, result.id, result.runId, followDays, now)
          : followQuestionSearch(next, question!.id, result.request, now);
      });
      const rule = saved.watches?.find((w) => w.id === result.id);
      const note = target === "comparison" ? `后续命中可从总览选入「${comparisonTarget?.field}」。`
        : target === "hotspot" ? "可从该热点打开后续轮次。" : "新命中可在该问题下筛选。";
      if (alive.current && rule) setMessage(`已关联${rule.enabled ? `每 ${rule.days} 天执行的` : "已暂停的"}补查规则。${note}`);
    } catch (failure) { if (alive.current) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (alive.current) setSaving(false); }
  }

  function displaySaved(record: LiteratureDiscovery) {
    setSeedTrail([]);
    setFilter(emptyDiscoveryFilter);
    setHistorical(record); setRun(null); setSelected(new Set()); setShowSavedHit(false); setError(""); setMessage("");
    displayRequest(record.request);
  }

  function displayRequest(request: DiscoveryRequest) {
    setQuery(request.query); setOpenQuery(request.openQuery ?? ""); setSources(request.sources);
    setEntity(request.entity); setSeed(request.seed); setNoticeTarget(request.noticesFor);
    setYears({ from: String(request.yearFrom ?? ""), to: String(request.yearTo ?? "") });
  }

  function trace(item: LiteratureCandidate, work: string, relation: DiscoverySeed["relation"]) {
    if (!result) return;
    setQuery(item.title); setSources(["openalex"]); setOpenQuery(""); setYears({ from: "", to: "" });
    void search({ query: item.title, sources: ["openalex"], seed: { work, relation } },
      { result, run, candidateId: item.id, title: item.title, selected: [...selected], rank, filter, work, relation });
  }
  function backToSeed() {
    const origin = seedTrail.at(-1);
    if (!origin || saving) return;
    controller.current?.abort(); controller.current = null; setBusy(false);
    displaySaved(origin.result); setRun(origin.run); setSelected(new Set(origin.selected)); setRank(origin.rank);
    setFilter(origin.filter ?? emptyDiscoveryFilter);
    setSeedTrail(seedTrail.slice(0, -1)); setReturning(origin);
  }

  const openAction = (operation: Promise<unknown>) => { void operation.catch((failure) => {
    if (alive.current) setError(failure instanceof Error ? failure.message : String(failure));
  }); };

  return <section ref={panel} aria-label="跨来源检索" className="panel-card space-y-3 p-4">
    <h2 className="panel-title">跨来源检索</h2>
    {!!seedTrail.length && <button type="button" className="secondary-action" disabled={saving} onClick={backToSeed}>
      返回上一轮结果 · {seedTrail.at(-1)!.title}</button>}
    {question && <p className="text-sm">当前待补问题 · {question.text}</p>}
    {comparisonTarget && <p className="text-sm">补查比较项 · {comparisonTarget.table.question} · {comparisonTarget.field}</p>}
    <OpenAlexEntitySearch disabled={busy || saving} onChoose={(choice) => {
      const { kind, name, id } = choice;
      setQuery(name); setOpenQuery(""); setSources(["openalex"]); setYears({ from: "", to: "" });
      void search({ query: name, sources: ["openalex"], entity: { kind, name, id } });
    }} />
    <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void search({ query: query.trim(),
      openQuery: fixedOpenQuery ? undefined : openQuery.trim() || undefined, sources: selectedSources, entity, seed, noticesFor: noticeTarget,
      yearFrom: years.from ? Number(years.from) : undefined, yearTo: years.to ? Number(years.to) : undefined }); }}>
      <fieldset className="space-y-2" disabled={busy || saving}>
        <label className="field-label">研究问题、题名或 DOI<input className="field-control w-full" value={query} onChange={(e) => {
          setQuery(e.target.value); setEntity(undefined); setSeed(undefined);
          if (noticeTarget) { setNoticeTarget(undefined); setSources(initialSources); }
        }} /></label>
        {noticeTarget && <p>核对 Crossref 更新记录 · {noticeTarget.doi} <button type="button" className="secondary-action"
          onClick={() => { setNoticeTarget(undefined); setSources(initialSources); }}>返回文献检索</button></p>}
        {entity && <p>{entity.kind === "author" ? "限定作者" : "限定期刊"} · {entity.name} · {entity.id}
          <button type="button" className="secondary-action" onClick={() => setEntity(undefined)}>改为关键词检索</button></p>}
        {seed && <div className="flex flex-wrap items-end gap-2">
          <label className="field-label">与种子论文的关系<select className="field-control" value={seed.relation}
            onChange={event => setSeed({ ...seed, relation: event.target.value as DiscoverySeed["relation"] })}>
            {Object.entries(seedRelationLabels).map(([relation, label]) => <option key={relation} value={relation}>{label}</option>)}</select></label>
          <span>种子论文 · {seed.work}</span>
          <button type="button" className="secondary-action" onClick={() => setSeed(undefined)}>改为文献检索</button>
        </div>}
        {!noticeTarget && <div className="flex flex-wrap gap-4">{sources.map((source) => <label key={source} className="flex items-center gap-1">
          <input type="checkbox" disabled={Boolean(entity || seed)} checked={selectedSources.includes(source)} onChange={(e) => setSources((list) => e.target.checked ? [...list, source] : list.filter((v) => v !== source))} />
          {discoverySourceLabels[source]}</label>)}</div>}
        {!noticeTarget && <details><summary className="cursor-pointer">年份与英文检索词{(years.from || years.to) && ` · ${years.from || "不限"} 至 ${years.to || "不限"}`}</summary>
          <div className="flex flex-wrap items-end gap-2 pt-2">{(["from", "to"] as const).map((key) => <label key={key} className="field-label">
            {key === "from" ? "起始年份" : "结束年份"}<input className="field-control w-28" type="number" min="1000" max="9999" value={years[key]}
              onChange={(e) => setYears({ ...years, [key]: e.target.value })} /></label>)}
            <label className="field-label grow">开放来源检索词<input className="field-control w-full" disabled={fixedOpenQuery} value={fixedOpenQuery ? "" : openQuery}
              onChange={(e) => setOpenQuery(e.target.value)} placeholder={exactDoi ? "按上方 DOI 精确检索" : "默认沿用上方检索内容"} /></label>
          </div>
          {!fixedOpenQuery && <DiscoveryKeywords key={projectId} settings={settings} query={query} openQuery={openQuery}
            glossary={literature.data?.glossary} onUse={(local, open) => { setQuery(local); setOpenQuery(open); }} />}
        </details>}
        <button className="primary-action" type="submit" disabled={!query.trim() || !selectedSources.length}>检索所选来源</button>
      </fieldset>
    </form>
    {busy && <button className="secondary-action" onClick={() => { controller.current?.abort(); controller.current = null;
      setBusy(false); setMessage("已停止检索。"); }}>停止本次检索</button>}
    {saved?.length ? <details><summary>已保存的跨来源检索（{saved.length}）</summary>
      {saved.map((record) => <div className="flex flex-wrap items-center gap-2 py-1" key={record.id}>
        <button className="secondary-action" disabled={busy || saving} onClick={() => displaySaved(record)}>{record.request.query}</button>
        {record.request.seed && <span>{seedRelationLabels[record.request.seed.relation]} · {record.request.seed.work}</span>}
        <span>{record.results.length} 篇 · 新增 {record.newIds.length} 篇 · {new Date(record.checkedAt).toLocaleDateString()}</span>
        <button className="secondary-action" disabled={busy || saving} onClick={() => { displaySaved(record); void search(record.request); }}>按原条件重查</button>
      </div>)}</details> : null}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {archivedHit && <article aria-label="问题的历史检索命中" className="space-y-2 border-t border-line/40 pt-2">
      <h3>问题关联时的命中</h3>
      <p className="text-sm">{new Date(archivedHit.checkedAt).toLocaleString()} · {archivedHit.request.query} · {archivedHit.request.sources.map((key) => discoverySourceLabels[key]).join("、")}</p>
      {archivedHit.record ? <>
        <strong>{archivedHit.record.title}</strong>
        <p className="text-sm">{[archivedHit.record.authors, archivedHit.record.year, archivedHit.record.doi, archivedHit.record.access].filter(Boolean).join(" · ")}</p>
        {archivedHit.record.abstract ? <details><summary>当时的摘要</summary><p>{archivedHit.record.abstract}</p></details> : <p>该次命中只有题录。</p>}
      </> : <p>这条早期记录只保存了检索条件和来源标识。</p>}
      {archivedHit.origins.map((origin) => <p key={origin.key} className="flex flex-wrap items-center gap-2 break-all text-sm">
        {origin.kind === "local" ? "本地文献库" : origin.kind === "institution" ? `武大图书馆 · ${origin.source}` : origin.source}
        {" · "}{origin.recordId || origin.key}{origin.access && ` · ${origin.access}`}
        {origin.kind === "local" && origin.recordId && <button type="button" className="secondary-action" onClick={() => onOpenLocal(origin.recordId!, archivedHit.record?.title ?? "")}>打开当前本地文献</button>}
        {origin.url && /^https?:\/\//i.test(origin.url) && <button type="button" className="secondary-action" onClick={() => openAction(openExternalUrl(origin.url!))}>打开来源记录</button>}
      </p>)}
      {latest && <button type="button" className="secondary-action" onClick={() => displaySaved(latest)}>查看最近一轮检索结果</button>}
    </article>}
    {result && <>
      {updatedRun && <p role="status">这轮检索已有更新。<button type="button" className="secondary-action" onClick={() => displaySaved(updatedRun)}>查看新一轮结果</button></p>}
      {result.request.query !== query && <p className="text-sm">以下结果来自「{result.request.query}」</p>}
      <DiscoveryRequestDetails result={result} />
      <div className="flex flex-wrap gap-3 text-sm" aria-live="polite">{result.request.sources.map((source) => {
        const batch = result.batches.find((entry) => entry.source === source);
        return <span key={source}>{discoverySourceLabels[source]} · {batch ? (batch.status === "failed" ? `失败 · ${batch.message}` :
          `${discoveryBatchCount(batch, !run && Boolean(exactDiscoveryDoi(result.request)))}${batch.message ? ` · ${batch.message}` : ""}`)
          : busy ? source === "whu" && institutionProgress ? institutionProgress : "检索中" : "已停止"}</span>;
      })}{result.batches.length > 1 && <span>合并后共 {ordered.length} 篇</span>}</div>
      {result.request.seed && <p>本轮{seedRelationLabels[result.request.seed.relation]} · {result.request.seed.work}</p>}
      {result.request.entity && <p>{result.request.entity.kind === "author" ? "作者作品" : "期刊论文"} · {result.request.entity.name} · {result.request.entity.id}</p>}
      {result.request.sources.includes("whu") && <button className="secondary-action" onClick={onInstitution}>打开机构资源</button>}
      {ordered.length > 0 && <fieldset className="flex flex-wrap items-end gap-2" disabled={saving}>
        <label className="field-label grow">在结果中查找<input className="field-control w-full" type="search" maxLength={200}
          placeholder="题名、作者、DOI、摘要或筛选理由" value={filter.text} onChange={event => setFilter({ ...filter, text: event.target.value })} /></label>
        <label className="field-label">筛选状态<select className="field-control" value={filter.status}
          onChange={event => setFilter({ ...filter, status: event.target.value as DiscoveryFilter["status"] })}>
          <option value="">全部状态</option><option value="new">本次新增</option><option value="selected">已勾选</option>
          {Object.entries(screeningLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          <option value="review">合并待核对</option>
        </select></label>
        <label className="field-label">可用材料<select className="field-control" value={filter.material}
          onChange={event => setFilter({ ...filter, material: event.target.value as DiscoveryFilter["material"] })}>
          <option value="">全部材料</option><option value="local">本地已有全文</option><option value="entry">有在线全文入口</option>
          <option value="online">官网仅在线阅读</option><option value="login">需机构登录</option><option value="downloaded">已下载待关联</option>
          <option value="abstract">仅有摘要</option><option value="metadata">仅有题录</option>
        </select></label>
        <span className="text-sm" role="status">显示 {visible.length}/{ordered.length} 篇</span>
        {(filter.status || filter.material || filter.text) && <button type="button" className="secondary-action"
          onClick={() => setFilter(emptyDiscoveryFilter)}>清除结果筛选</button>}
        {undecided.length > 0 && <button type="button" className="secondary-action" disabled={busy}
          onClick={() => replaceSelection(undecided.map(row => row.item.id))}>只选当前未筛文献（{undecided.length}）</button>}
        {selected.size > 0 && <button type="button" className="secondary-action" onClick={() => replaceSelection([])}>清空勾选</button>}
      </fieldset>}
      {hiddenSelections > 0 && <p className="text-sm">已勾选 {selected.size} 篇，其中 {hiddenSelections} 篇在当前筛选之外。
        <button type="button" className="secondary-action" disabled={saving}
          onClick={() => setFilter({ ...emptyDiscoveryFilter, status: "selected" })}>查看所有勾选</button>
        <button type="button" className="secondary-action" disabled={saving}
          onClick={() => replaceSelection(visible.filter(row => selected.has(row.item.id)).map(row => row.item.id))}>仅保留当前可见勾选</button>
      </p>}
      {pendingImport.length > 0 && !hiddenSelections && !updatedRun && <ScreenDiscoveryHits
        key={JSON.stringify([result.runId, ...pendingImport.map(hit => {
          const existing = findInProject(hit);
          return [hit.id, existing?.screening, existing?.reason];
        })])}
        hits={pendingImport.map(hit => ({ hit, projectRow: findInProject(hit) }))}
        disabled={busy || saving} onSave={screen} />}
      <div className="flex flex-wrap items-end gap-2">
        <label className="field-label">结果排序<select className="field-control" value={rank} onChange={(e) => setRank(e.target.value as LiteratureRank)}>
          {Object.entries(literatureRankLabels).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
        <button className="primary-action" disabled={busy || saving || !result.batches.some((entry) => entry.status !== "failed")} onClick={() => void save()}>
          {selected.size ? `保存 ${selected.size} 篇到课题清单` : "保存检索条件"}</button>
        {selected.size > 0 && <button type="button" className="secondary-action" disabled={busy || saving}
          onClick={() => void save("reading-list")}>加入课题待读（{selected.size}）</button>}
        {onReadSelection && canReadSelection && <button type="button" data-discovery-pair className="secondary-action" disabled={busy || saving}
          onClick={() => void readSelection()}>对读所选文献（{selectedPapers.length}）</button>}
        {onOpenReadingList && ordered.some(({ projectRow }) => isOnReadingList(projectRow)) && <button type="button" className="secondary-action"
          onClick={onOpenReadingList}>查看课题待读</button>}
        {question && selected.size > 0 && <button type="button" className="secondary-action" disabled={busy || saving}
          onClick={() => void save("question")}>关联 {selected.size} 篇到此问题</button>}
        {question && !question.resolvedAt && <button type="button" className="secondary-action"
          disabled={busy || saving || question.followedSearches?.some((s) => s.id === result.id) || !result.batches.some((b) => b.status !== "failed")}
          onClick={() => void follow("question")}>{question.followedSearches?.some((s) => s.id === result.id) ? "此问题已关联补查规则" :
            literature.data?.watches?.some((w) => w.id === result.id) ? "关联已有补查规则" : "为此问题每周补查"}</button>}
        {(hotspot || comparisonTarget) && <fieldset className="flex flex-wrap items-end gap-2" disabled={busy || saving || !!updatedRun || !result.batches.some((b) => b.status !== "failed")}>
          {!followRule && <label className="field-label">{comparisonTarget ? "比较项补查频率" : "方向补查频率"}<select className="field-control" value={followDays} onChange={(e) => setFollowDays(Number(e.target.value))}>
            <option value={1}>每天</option><option value={7}>每周</option><option value={30}>每 30 天</option></select></label>}
          {hotspot && <button type="button" className="secondary-action" disabled={!!hotspotLinked} onClick={() => void follow("hotspot")}>
            {hotspotLinked ? "此方向已关联补查规则" : followRule ? "将已有补查规则关联到此方向" : "为此方向保存补查规则"}</button>}
          {comparisonTarget && <button type="button" className="secondary-action" disabled={!!comparisonLinked || !literature.drafts.ready}
            title={comparisonTarget.table.question} onClick={() => void follow("comparison")}>
            {comparisonLinked ? `「${comparisonTarget.field}」已关联补查规则` : followRule
              ? `将已有规则关联到「${comparisonTarget.field}」` : `为「${comparisonTarget.field}」保存补查规则`}</button>}
        </fieldset>}
        {(["arxiv", "openalex", "institution"] as const).map((source) => {
          const count = reviewKinds.filter(kind => kind === source).length;
          return count > 0 && <button key={source} className="secondary-action" disabled={busy || saving} onClick={() => void review(source)}>
            {source === "institution" ? "机构来源送审" : `${discoverySourceLabels[source]} 送审`}（{count}）</button>;
        })}
      </div>
      {onCompareSelection && selectedHits.length > 0 && <DiscoveryComparisonIntake key={JSON.stringify([projectId, settings.databaseDir, result.runId])}
        state={literature} library={{ projectId, databaseDir: settings.databaseDir }} run={result} selection={selectedHits} disabled={busy || saving}
        initialTarget={(readingReturn && "fromSelection" in readingReturn && readingReturn.comparison) ||
          (comparisonTarget && { tableId: comparisonTarget.table.id, field: comparisonTarget.field }) || undefined}
        onOpen={(tableId, field, origin) => onCompareSelection(tableId, origin, { fromSelection: true, result, run,
          candidateId: selectedHits[0].hit.id, selected: [...selected], rank, filter, seedTrail, comparison: { tableId, field } })} />}
      {visible.map(({ item, reasons, projectRow, localIds, origins, seedWork, materialIdentity }) => <article className="space-y-1 border-t border-line/40 pt-2" key={item.id} data-discovery-candidate={item.id}>
        <label className="flex items-start gap-2"><input type="checkbox" checked={selected.has(item.id)} disabled={saving}
          onChange={e => replaceSelection(e.target.checked ? [...selected, item.id] : [...selected].filter(id => id !== item.id))} /><strong>{item.title}</strong></label>
        <p className="text-xs">{[item.authors, item.year, item.doi, ...reasons, ...(result.newIds.includes(item.id) ? ["本次新增"] : [])].filter(Boolean).join(" · ")}</p>
        {projectRow && <p className="text-xs">课题清单 · {projectRow.needsScreeningReview ? "筛选决定待核对" : screeningLabels[projectRow.screening]} · {readingLabels[projectRow.reading]}
          {projectRow.reason && ` · ${projectRow.reason}`}</p>}
        <div className="flex flex-wrap gap-2">{origins.map((origin) => <div key={origin.key} className="flex flex-wrap items-center gap-1">
          <span>{origin.kind === "local" ? "本地文献库" : origin.source} · {discoveryOriginAccess(origin, projectRow)}</span>
          {origin.matchedLocalPaperId && candidateLocalIds(item).includes(origin.matchedLocalPaperId) &&
            <span className="text-xs">按来源记录号合并 · {origin.recordId}</span>}
          {origin.kind === "local" && origin.recordId && origin.localFullTexts?.map((version, index, versions) =>
            <button key={version.id} type="button" className="secondary-action" disabled={busy || saving} title={`${version.label} · ${version.id}`}
              data-discovery-version={version.id} data-paper-id={origin.recordId}
              onClick={() => onRead({ result, run, paperId: origin.recordId!, candidateId: item.id, versionId: version.id, selected: [...selected], rank, filter, seedTrail }, item.title)}>
              {versions.length > 1 ? `读版本 ${index + 1} · ${version.label}` : "阅读本地全文"}
            </button>)}
          {origin.kind === "institution" && origin.resultId && origin.searchTaskId && <button className="secondary-action"
            onClick={() => openAction(openSideraResearchResult({ searchId: origin.searchTaskId, candidateId: origin.resultId!, target: "record" }))}>核对机构记录</button>}
          {origin.url && /^https?:\/\//i.test(origin.url) && <button className="secondary-action" onClick={() => openAction(openExternalUrl(origin.url!))}>来源记录</button>}
          {origin.fullTextUrl && /^https?:\/\//i.test(origin.fullTextUrl) && <button className="secondary-action" onClick={() => openAction(openExternalUrl(origin.fullTextUrl!))}>打开全文来源</button>}
        </div>)}{localIds.map((id, index) => <button key={id} type="button" data-open-material={id} className="secondary-action" disabled={busy || saving}
          onClick={() => onOpenLocal(id, item.title, materialView(result, item.id))}>
          {localIds.length === 1 ? "打开本地文献" : `打开本地文献 ${index + 1}`}</button>)}</div>
        {!updatedRun && item.origins?.some(reviewSourceKind) && <fieldset data-single-review disabled={busy || saving}>
          <SavedCandidateReview key={result.runId} item={item} onReview={reviewOne} saveHit />
        </fieldset>}
        {materialIdentity && <div data-local-materials>
          <DiscoveryLocalMaterials key={JSON.stringify([settings.databaseDir, projectId, result.runId, item.id, materialIdentity])}
            library={{ databaseDir: settings.databaseDir, projectId }} identity={materialIdentity} disabled={busy || saving}
            restore={fileReturn?.fromLocalLookup && fileReturn.candidateId === item.id && fileReturn.result.runId === result.runId
              && fileReturn.result === historical ? fileReturn : undefined}
            onRestored={onReadingRestored} onRead={(paper, file) => onRead({
              result, run, paperId: paper.id, candidateId: item.id, versionId: file.id, selected: [...selected], rank, filter, seedTrail, fromLocalLookup: true,
            }, paper.title)} />
        </div>}
        {item.abstract && <details><summary>查看摘要</summary><p>{item.abstract}</p></details>}
        {comparisonTarget && !busy && !saving && <CandidateComparisonLink key={JSON.stringify([comparisonTarget.table.id, comparisonTarget.field, result.runId])}
          item={candidateLocalIds(item).length ? item : projectRow ?? item} tables={[comparisonTarget.table]}
          drafts={literature.drafts} library={{ databaseDir: settings.databaseDir, projectId }} onOpen={comparisonTarget.onOpen}
          discovery={{ runId: result.runId, resultId: item.id, checkedAt: result.checkedAt, request: result.request,
            field: comparisonTarget.field, origins: discoveryHitOrigins(item) }} />}
        {item.origins?.filter((origin) => origin.retracted).map((origin) => <p key={origin.key} className="text-amber">{origin.source} 标记此文为已撤稿</p>)}
        {item.origins?.flatMap((origin) => (origin.editorialNotices ?? []).map((notice) => <div key={`${origin.key}:${notice.kind}:${notice.doi}`}>
          {notice.kind === "retraction" ? "撤稿" : "更正"} · {notice.source} · {notice.dateConflict ? "登记日期有差异，请核对原文" : notice.date ?? "日期未记录"} · {notice.title}
          <button className="secondary-action" onClick={() => openAction(openExternalUrl(`https://doi.org/${notice.doi}`))}>核对通知原文</button>
          <EditorialRegistrations entries={notice.registrations} />
        </div>))}
        {result.changes?.filter((c) => c.id === item.id && c.kind !== "retraction" && c.kind !== "correction").map((c,i) => <p key={i}>{c.source} · {c.detail}</p>)}
        {seedWork && <div className="flex gap-2">
          <button className="secondary-action" data-seed-relation="references" disabled={busy || saving} onClick={() => trace(item, seedWork, "references")}>查参考文献</button>
          <button className="secondary-action" data-seed-relation="citing" disabled={busy || saving} onClick={() => trace(item, seedWork, "citing")}>查引用它的论文</button>
          <button className="secondary-action" data-seed-relation="related" disabled={busy || saving} onClick={() => trace(item, seedWork, "related")}>查主题相关论文</button>
        </div>}
        {item.doi && !result.request.noticesFor && <button className="secondary-action" disabled={busy || saving} onClick={() => {
          if (!item.doi) return;
          setQuery(item.title); setOpenQuery(""); setYears({ from: "", to: "" }); setSources(["crossref"]);
          void search({ query: item.title, sources: ["crossref"], noticesFor: { doi: item.doi, title: item.title } });
        }}>核对更正与撤稿</button>}
      </article>)}
    </>}
  </section>;
}

function OpenAlexEntitySearch({ disabled, onChoose }: { disabled: boolean; onChoose: (entity: OpenAlexEntity) => void }) {
  const [kind, setKind] = useState<"author" | "journal">("author"), [name, setName] = useState("");
  const [records, setRecords] = useState<OpenAlexEntity[]>([]), [message, setMessage] = useState(""), [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  function reset() {
    active.current?.abort(); active.current = null;
    setRecords([]); setMessage(""); setBusy(false);
  }
  async function find() {
    reset();
    const request = new AbortController();
    active.current = request; setBusy(true);
    try {
      const results = await findOpenAlexEntities(kind, name, request.signal);
      if (!request.signal.aborted) { setRecords(results); if (!results.length) setMessage("没有匹配的记录。"); }
    } catch (e) { if (!request.signal.aborted) setMessage(String(e)); }
    finally { if (active.current === request) { active.current = null; setBusy(false); } }
  }
  return <details><summary>按作者或期刊查找</summary><form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void find(); }}>
    <label className="field-label">查找范围<select value={kind} className="field-control" onChange={(e) => { reset(); setKind(e.target.value as typeof kind); }}>
      <option value="author">OpenAlex 作者</option><option value="journal">OpenAlex 期刊</option></select></label>
    <label className="field-label">名称<input className="field-control" value={name} onChange={(e) => { reset(); setName(e.target.value); }} /></label>
    <button className="secondary-action" disabled={disabled || busy || !name.trim()}>{busy ? "正在查找…" : "查找匹配记录"}</button></form>
    {message && <p role="status">{message}</p>}
    {records.map((record) => <button type="button" key={record.id} className="secondary-action" disabled={disabled}
      onClick={() => onChoose(record)}>{record.name} · {record.hint}</button>)}
  </details>;
}
