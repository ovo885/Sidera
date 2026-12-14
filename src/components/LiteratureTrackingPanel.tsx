import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { saveProjectTaskLog } from "../data/researchStore";
import { discoverLiterature } from "../lib/literatureDiscovery";
import { addWatchPapersToReadingList, candidateLocalIds, canAdmitToReadingList, comparisonSearchKey, deferLiteratureWatch, discoveryQueryKey, discoverySourceLabels, fieldsForComparison, hotspotSearchKey, hotspotSearchLocation, isOnReadingList,
  readingLabels, saveDiscovery, saveVersionEvidenceReview, screeningLabels, seedRelationLabels, settleLiteratureWatch, versionEvidenceReviewKey, watchCandidateIndex,
  type ComparisonEvidence, type ComparisonWatchMatch, type DiscoveryBatch, type DiscoveryRequest, type DiscoverySource, type EvidenceContainer, type LiteratureWatch,
  type HotspotFollowLocation, type ReportQuestion, type VersionEvidenceReview } from "../lib/projectLiterature";
import { changedLiteratureUses, trackingExcerptOrigin } from "../lib/literatureFollowUp";
import { comparisonAnchorKey, revisedCellExcerpts } from "../lib/comparisonJudgments";
import type { ComparisonCellLocation } from "./ComparisonReadingWorkspace";
import type { OpenEditionPair, OpenLiteratureReport } from "./LiteratureOverview";
import type { ResearchReport } from "../types";
import { openExternalUrl } from "../lib/desktop";
import { workspaceComparisonTables, type ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { EditorialRegistrations } from "./EditorialRegistrations";
import { VersionReviewResolution } from "./VersionReviewResolution";
import { DiscoveryComparisonIntake } from "./DiscoveryComparisonIntake";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";

const offlineInterruption = Symbol("watch-offline");
const workspaceInterruption = Symbol("watch-workspace-closed");

function VersionEvidenceDecision({ state, target, original, revisedVersionId, reports, onReport }: {
  state: ProjectLiteratureState; target: EvidenceContainer; original: ComparisonEvidence; revisedVersionId: string;
  reports: ResearchReport[]; onReport?: OpenLiteratureReport;
}) {
  const key = versionEvidenceReviewKey(target, original, revisedVersionId), saved = state.data?.versionEvidenceReviews?.[key];
  const [draft, setDraft] = useState<{ decision: VersionEvidenceReview["decision"] | ""; note: string; expectedAt?: number }>();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const decision = draft?.decision ?? saved?.decision ?? "", note = draft?.note ?? saved?.note ?? "";
  const wording = { retain: "原依据仍适用", revise: "需要修订判断" };
  async function save() {
    if (!draft?.decision || busy) return;
    const item: VersionEvidenceReview = { container: target.container, id: target.id, ref: original, revisedVersionId,
      decision: draft.decision, note: draft.note, reviewedAt: Date.now() };
    setBusy(true); setError("");
    try {
      await state.update((current) => saveVersionEvidenceReview(current, item, draft.expectedAt));
      setDraft(undefined);
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setBusy(false); }
  }
  return <details className="space-y-1 text-sm">
    <summary>{saved?.resolution && !saved.resolution.reopenedAt ? "已完成修订" : saved ? `已复核 · ${wording[saved.decision]}` : "记录新版复核决定"}</summary>
    {saved && <p>{new Date(saved.reviewedAt).toLocaleString()}{saved.note && ` · ${saved.note}`}</p>}
    <fieldset className="flex flex-wrap items-end gap-2" disabled={busy}>
      <label className="field-label">复核决定<select className="field-control" value={decision} onChange={(event) =>
        setDraft({ decision: event.target.value as typeof decision, note, expectedAt: draft ? draft.expectedAt : (saved?.updatedAt ?? saved?.reviewedAt) })}>
        <option value="">请选择</option><option value="retain">{wording.retain}</option><option value="revise">{wording.revise}</option>
      </select></label>
      <label className="field-label">复核说明<input className="field-control" value={note} maxLength={2000} onChange={(event) =>
        setDraft({ decision, note: event.target.value, expectedAt: draft ? draft.expectedAt : (saved?.updatedAt ?? saved?.reviewedAt) })} /></label>
      <button type="button" className="secondary-action" disabled={!decision || (decision === saved?.decision && note.trim() === saved.note)}
        onClick={() => void save()}>保存复核决定</button>
      {draft && <button type="button" className="secondary-action" onClick={() => { setDraft(undefined); setError(""); }}>取消编辑</button>}
    </fieldset>
    {saved?.decision === "revise" && <VersionReviewResolution review={saved} reports={reports} update={state.update} onReport={onReport} />}
    {error && <p role="alert">{error}</p>}
  </details>;
}
const needsNetwork = (rule: LiteratureWatch) => rule.request.sources.some((source) => source !== "local");
const watchOutcomes = { done: "完成", partial: "部分结果", failed: "失败", cancelled: "取消" };
type WatchProgress = { sources: DiscoverySource[]; completed: Partial<Record<DiscoverySource, string>>; institution?: string };

function canRunWatch(rule: LiteratureWatch, online: boolean) {
  return online || (!rule.waitingForNetwork && rule.request.sources.includes("local"));
}

export function useLiteratureTracking(state: ProjectLiteratureState, databaseDir: string, projectId: string, onChanges?: (text: string) => void) {
  const latest = useRef(state); latest.current = state;
  const notify = useRef(onChanges); notify.current = onChanges;
  const active = useRef<{ controller: AbortController; usesNetwork: boolean } | null>(null);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [running, setRunning] = useState(""), [error, setError] = useState("");
  const [progress, setProgress] = useState<WatchProgress>();
  const run = useCallback(async (ruleId: string, manual = true) => {
    if (!databaseDir || !projectId || active.current) return;
    const update = latest.current.update, runId = crypto.randomUUID(), start = Date.now();
    const controller = new AbortController();
    const execution = { controller, usesNetwork: false };
    active.current = execution; setRunning(ruleId); setError("");
    try {
      const claimed = await update((current) => {
        const row = current.watches?.find((r) => r.id === ruleId);
        if (!row || !canRunWatch(row, navigator.onLine) || (row.lease && row.lease.expires > start)
          || (!manual && (!row.enabled || row.nextAt > start))) return current;
        return { ...current, watches: current.watches!.map((r) => r.id === ruleId ? {
          ...r, lease: { id: runId, expires: start + 120000 },
        } : r) };
      });
      const rule = claimed.watches?.find((r) => r.id === ruleId && r.lease?.id === runId);
      if (!rule) return;
      const runLocalOnly = !navigator.onLine && needsNetwork(rule);
      execution.usesNetwork = !runLocalOnly && needsNetwork(rule);
      // An institutional sign-in can outlive an ordinary HTTP query. Renew only
      // our own lease. A closed app leaves a bounded lease for the next launch.
      const renew = setInterval(() => {
        if (controller.signal.aborted) return;
        void update((current) => {
          if (!current.watches?.some((r) => r.id === ruleId && r.lease?.id === runId)) return current;
          return { ...current, watches: current.watches.map((r) => r.id === ruleId ? { ...r, lease: { id: runId, expires: Date.now() + 120000 } } : r) };
        }).then((current) => { if (!current.watches?.some((r) => r.id === ruleId && r.lease?.id === runId)) controller.abort(); })
          .catch(() => controller.abort());
      }, 30000);
      const terminalBatches: DiscoveryBatch[] = [];
      try {
        const request = runLocalOnly ? { ...rule.request, sources: rule.request.sources.filter((source) => source === "local") } : rule.request;
        setProgress({ sources: request.sources, completed: {} });
        await discoverLiterature(request, { databaseDir, projectId }, controller.signal, batch => {
          terminalBatches.push(batch);
          if (active.current !== execution || controller.signal.aborted) return;
          const summary = batch.status === "failed" ? `失败 · ${batch.message}` :
            `${batch.rows.length} 篇${batch.status === "partial" ? " · 部分结果" : ""}`;
          setProgress(prior => prior && { ...prior, completed: { ...prior.completed, [batch.source]: summary } });
        }, message => {
          if (active.current === execution && !controller.signal.aborted) {
            setProgress(prior => prior && prior.institution !== message ? { ...prior, institution: message } : prior);
          }
        });
      } finally {
        clearInterval(renew);
        const interrupted = controller.signal.reason;
        const batches = rule.request.sources.flatMap((source) => terminalBatches.filter((part) => part.source === source));
        const missingOnlineSource = rule.request.sources.some((source) => source !== "local"
          && !batches.some((part) => part.source === source && part.status !== "failed"));
        const offline = missingOnlineSource && (runLocalOnly || interrupted === offlineInterruption || !navigator.onLine);
        const cancelled = controller.signal.aborted && interrupted !== offlineInterruption && interrupted !== workspaceInterruption;
        const completed = await update((current) => {
          if (interrupted === workspaceInterruption || (offline && !cancelled && !batches.some((part) => part.status !== "failed"))) {
            return deferLiteratureWatch(current, ruleId, runId, Date.now(), offline);
          }
          return settleLiteratureWatch(current, ruleId, runId, Date.now(), batches, cancelled, offline && !cancelled, rule.hotspotOrigins, start);
        });
        const receipt = completed.watches?.find((r) => r.id === ruleId)?.history.find((h) => h.runId === runId);
        if (receipt) await saveProjectTaskLog(projectId, { id: runId, stage: "crawl", title: `课题补查 · ${rule.request.query}`,
          status: receipt.outcome === "partial" ? "done" : receipt.outcome, inputSummary: rule.request.query,
          outputSummary: `新增 ${receipt.added.length} 篇。${receipt.message}`, durationMs: receipt.at - start });
        if (receipt && !controller.signal.aborted && completed.watches?.find((w) => w.id === ruleId)?.notification === "in-app"
          && (receipt.added.length || receipt.changes?.length || receipt.comparisonHits?.length)) {
          const matches = receipt.comparisonHits?.length ? `，比较项命中 ${receipt.comparisonHits.length} 篇` : "";
          notify.current?.(`课题补查「${rule.request.query}」新增 ${receipt.added.length} 篇，来源变化 ${receipt.changes?.length ?? 0} 项${matches}。可从总览查看。`);
        }
      }
    } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally {
      if (active.current?.controller === controller) { active.current = null; setRunning(""); setProgress(undefined); }
    }
  }, [databaseDir, projectId]);
  useEffect(() => {
    const tick = () => {
      if (active.current) return;
      const now = Date.now(), next = latest.current.data?.watches?.find((rule) => rule.enabled && rule.nextAt <= now
        && canRunWatch(rule, navigator.onLine) && (!rule.lease || rule.lease.expires <= now));
      if (next) void run(next.id, false);
    };
    const initial = setTimeout(tick, 500), interval = setInterval(tick, 15000);
    const connectionChanged = () => {
      setOnline(navigator.onLine);
      if (!navigator.onLine && active.current?.usesNetwork) active.current.controller.abort(offlineInterruption);
      tick();
    };
    window.addEventListener("online", connectionChanged);
    window.addEventListener("offline", connectionChanged);
    return () => {
      clearTimeout(initial); clearInterval(interval);
      window.removeEventListener("online", connectionChanged); window.removeEventListener("offline", connectionChanged);
      active.current?.controller.abort(workspaceInterruption);
    };
  }, [run]);
  const cancel = () => active.current?.controller.abort();
  return { run, running, cancel, error, online, progress };
}

export function TrackingTaskList({ watches, runner, focusRule, onRestored, onOpen }: {
  watches: LiteratureWatch[] | undefined; runner: ReturnType<typeof useLiteratureTracking>;
  focusRule?: string; onRestored: () => void; onOpen: (watchId: string, runId: string) => void;
}) {
  const panel = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(() => {
    if (!focusRule || !panel.current) return;
    const row = panel.current.querySelector<HTMLElement>(`[data-pipeline-watch="${CSS.escape(focusRule)}"]`);
    if (row) {
      panel.current.open = true; row.focus({ preventScroll: true }); row.scrollIntoView({ block: "nearest" });
    }
    onRestored();
  }, [focusRule, watches, onRestored]);
  useEffect(() => { if (runner.running && panel.current) panel.current.open = true; }, [runner.running]);
  if (!watches?.length) return null;
  return <details ref={panel} className="panel-card space-y-2 p-3" aria-label="课题补查任务">
    <summary>课题补查任务（{watches.length}）</summary>
    {watches.map(w => {
      const active = w.id === runner.running, last = w.history[0], progress = active ? runner.progress : undefined;
      return <article key={w.id} data-pipeline-watch={w.id} tabIndex={-1} className="space-y-1 border-t border-line/30 py-2">
        <strong>{w.request.query}</strong>
        <p className="text-sm">{w.request.sources.map(source => discoverySourceLabels[source]).join("、")}
          {w.request.seed && ` · ${seedRelationLabels[w.request.seed.relation]} ${w.request.seed.work}`}
          {" · "}{w.enabled ? w.waitingForNetwork ? "联网后补查" : `下次 ${new Date(w.nextAt).toLocaleString()}` : "定期补查已暂停"}</p>
        {active && <div role="status" className="text-sm">
          {progress ? <>已收到 {Object.keys(progress.completed).length} / {progress.sources.length} 个来源的结果
            {progress.sources.map(source => <p key={source}>{discoverySourceLabels[source]} · {
              progress.completed[source] ?? (source === "whu" && progress.institution ? progress.institution : "检索中")}</p>)}</> : "正在打开本次补查"}
        </div>}
        {last && <p className="text-sm">上次{watchOutcomes[last.outcome]} · {new Date(last.at).toLocaleString()} · 新增 {last.added.length} 篇 · 来源变化 {last.changes?.length ?? 0} 项</p>}
        <div className="flex flex-wrap gap-2">
          {active ? <button type="button" className="secondary-action" onClick={runner.cancel}>停止本次补查</button> :
            <button type="button" className="secondary-action" disabled={!!runner.running || !canRunWatch(w, runner.online)}
              onClick={() => void runner.run(w.id)}>立即补查</button>}
          {last && <button type="button" className="secondary-action" onClick={() => onOpen(w.id, last.runId)}>查看上次补查结果</button>}
        </div>
      </article>;
    })}
    {runner.error && <p role="alert">{runner.error}</p>}
  </details>;
}

function WatchNewPapers({ watchId, run, index, state, onOpen }: {
  watchId: string; run: LiteratureWatch["history"][number]; index: ReturnType<typeof watchCandidateIndex>;
  state: ProjectLiteratureState; onOpen?: (candidateId: string, origin: string) => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  const active = useRef(false);
  const papers = run.added.map(id => ({ id, item: index.get(id) }));
  const chosen = papers.filter(({ id, item }) => selected.has(id) && item && canAdmitToReadingList(item));
  async function queue() {
    if (!chosen.length || active.current) return;
    active.current = true; setSaving(true); setError(""); setMessage("");
    try {
      const ids = new Set(chosen.map(p => p.id));
      let summary = "";
      await state.update(current => {
        const result = addWatchPapersToReadingList(current, watchId, run.runId, ids);
        summary = result.receipt.message;
        return result.data;
      });
      setSelected(new Set()); setMessage(summary);
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { active.current = false; setSaving(false); }
  }
  return <div className="space-y-1" aria-label="本轮新增文献">
    {papers.map(({ id, item }) => {
      const origin = JSON.stringify([watchId, run.runId, "candidate", id]);
      return <div key={id} className="flex flex-wrap items-center gap-2">
        {item && canAdmitToReadingList(item) && <input type="checkbox" aria-label={`勾选待筛文献 ${item.title}`} checked={selected.has(id)} disabled={saving}
          onChange={e => {
            const checked = e.target.checked;
            setSelected(previous => { const next = new Set(previous); if (checked) next.add(id); else next.delete(id); return next; });
            setMessage(""); setError("");
          }} />}
        {item && onOpen ? <button type="button" className="secondary-action" data-tracking-candidate={origin} onClick={() => onOpen(item.id, origin)}>
          {item.title}</button> : <span>{item?.title ?? id}</span>}
        {item && <small>{item.needsScreeningReview ? "待核对合并决定" : isOnReadingList(item) ? "已在待读清单" :
          `${screeningLabels[item.screening]} · ${item.reading === "unread" ? "未读" : readingLabels[item.reading]}`}</small>}
      </div>;
    })}
    {papers.some(p => p.item && canAdmitToReadingList(p.item)) && <button type="button" className="secondary-action"
      disabled={saving || !chosen.length} onClick={() => void queue()}>{saving ? "正在加入…" : `加入课题待读（${chosen.length}）`}</button>}
    {message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
  </div>;
}

function ComparisonWatchPapers({ watch, run, target, index, state, library, onComparison }: {
  watch: LiteratureWatch; run: LiteratureWatch["history"][number]; target: ComparisonWatchMatch;
  index: ReturnType<typeof watchCandidateIndex>; state: ProjectLiteratureState; library: ProjectEvidenceTarget;
  onComparison: (id: string, origin?: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const ids = new Set(target.ids);
  const rows = open ? (run.comparisonHits ?? []).filter(hit => ids.has(hit.id)).map(hit => {
    const saved = index.get(hit.id);
    const allowed = saved && !saved.needsScreeningReview && (saved.screening === "pending" || saved.screening === "included");
    const localIds = [...new Set([...candidateLocalIds(hit), ...(saved ? candidateLocalIds(saved) : [])])];
    return { hit, localIds, saved, allowed };
  }) : [];
  const chosen = rows.filter(row => row.allowed && selected.includes(row.hit.id));
  const table = state.drafts.rows.get(target.tableId)?.comparison ?? state.data?.comparisons.find(t => t.id === target.tableId);
  return <details className="space-y-2 py-1" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>比较项补查 · {target.question} · {target.field}（{target.ids.length} 篇）</summary>
    {open && <>
      {table && fieldsForComparison(table).includes(target.field) && <button type="button" className="secondary-action"
        onClick={() => onComparison(target.tableId, target.origin)}>打开原比较项</button>}
      {rows.map(({ hit, saved, allowed }) => <div key={hit.id} className="space-y-1">
        <label className="flex items-start gap-2"><input type="checkbox" disabled={!allowed} checked={!!allowed && selected.includes(hit.id)}
          onChange={event => {
            const checked = event.target.checked;
            setSelected(items => checked ? [...items, hit.id] : items.filter(id => id !== hit.id));
          }} />{hit.title} · {saved && !saved.needsScreeningReview ? screeningLabels[saved.screening] : "待核对题录归属"}</label>
        <small>{[hit.year, hit.sources.join("、"), hit.access].filter(Boolean).join(" · ")}</small>
        {hit.abstract && <details><summary>查看命中时的摘要</summary><p className="text-sm">{hit.abstract}</p></details>}
      </div>)}
      {chosen.length > 0 && <DiscoveryComparisonIntake state={state} library={library} selection={chosen}
        watchId={watch.id} run={{ runId: run.runId, request: watch.request, checkedAt: run.at }}
        initialTarget={target} disabled={false} onOpen={(id, _field, origin) => onComparison(id, origin)} />}
    </>}
  </details>;
}

export function LiteratureTrackingPanel({ state, runner, library, onSearch, reports = [], onReport, onComparison, onOpenVersion,
  onOpenExcerpt, onOpenCandidate, onHotspotSource, onCollectVersion, onCompareEditions, onCompareCellEditions, returnOrigin, onReturned, taskReturn, weeklyQuery, weeklySources, onWeeklyHandled }: { state: ProjectLiteratureState;
  runner: ReturnType<typeof useLiteratureTracking>; onSearch: () => void; reports?: ResearchReport[];
  library?: ProjectEvidenceTarget;
  weeklyQuery?: string; weeklySources?: DiscoverySource[]; onWeeklyHandled?: () => void;
  onReport?: OpenLiteratureReport; onComparison?: (id: string, origin?: string) => void;
  onOpenExcerpt: (ref: ComparisonEvidence, title: string, origin: string) => void;
  onOpenCandidate?: (candidateId: string, origin: string) => void;
  onHotspotSource: (location: HotspotFollowLocation) => void;
  onCompareEditions?: OpenEditionPair;
  onCompareCellEditions?: (target: { cell: ComparisonCellLocation; title: string; original: ComparisonEvidence;
    versionId: string; revised?: ComparisonEvidence; trackingOrigin: string }) => void;
  onCollectVersion: (item: EvidenceContainer & { ref: ComparisonEvidence; title: string }, versionId: string, paperTitle: string, origin: string) => void;
  returnOrigin?: string; onReturned: () => void;
  taskReturn?: { origin: string; label: string; open: () => void };
  onOpenVersion?: (paperId: string, versionId: string, title: string) => void }) {
  const [chosen, setChosen] = useState(""), [days, setDays] = useState(7);
  const [linkError, setLinkError] = useState("");
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!returnOrigin) return;
    const selector = CSS.escape(returnOrigin);
    const trigger = panel.current?.querySelector<HTMLElement>(`[data-tracking-excerpt="${selector}"], [data-tracking-candidate="${selector}"], [data-literature-watch="${selector}"], [data-literature-run="${selector}"]`);
    if (trigger) {
      for (let parent = trigger.parentElement; parent && parent !== panel.current; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
      }
      trigger.focus({ preventScroll: true }); trigger.scrollIntoView({ block: "nearest" });
    }
    onReturned();
  }, [returnOrigin, onReturned]);
  const tables = workspaceComparisonTables(state, { includeWritingDrafts: true });
  const saved = state.data?.discoveries ?? [], watches = state.data?.watches ?? [];
  const candidateIndex = useMemo(() => watchCandidateIndex(state.data?.candidates ?? []), [state.data?.candidates]);
  const questionsByWatch = useMemo(() => {
    const byId = new Map<string, ReportQuestion[]>(), reportIds = new Set(reports.map(report => report.id));
    for (const question of state.data?.reportQuestions ?? []) {
      if (!reportIds.has(question.reportId)) continue;
      for (const { id } of question.followedSearches ?? []) {
        const rows = byId.get(id);
        if (rows) rows.push(question);
        else byId.set(id, [question]);
      }
    }
    return byId;
  }, [state.data?.reportQuestions, reports]);
  const query = saved.find((r) => r.id === chosen) ?? saved[0];
  const configured = query && watches.some((w) => w.id === query.id);
  return <section ref={panel} className="panel-card space-y-3 p-4" aria-label="课题跟踪">
    <h2 className="panel-title">课题跟踪</h2>
    {weeklyQuery !== undefined && <WeeklyTrackingDraft key={JSON.stringify([weeklyQuery, weeklySources])}
      suggested={weeklyQuery} initialSources={weeklySources} state={state} onClose={onWeeklyHandled} />}
    {saved.length ? <div className="flex flex-wrap items-end gap-2"><label className="field-label">已保存的检索<select className="field-control" value={query?.id ?? ""} onChange={(e) => setChosen(e.target.value)}>
      {saved.map((r) => <option key={r.id} value={r.id}>{r.request.query} · {r.request.sources.map((source) => discoverySourceLabels[source]).join("、")}</option>)}</select></label>
      <label className="field-label">补查频率<select className="field-control" value={days} onChange={(e) => setDays(Number(e.target.value))}>
        <option value={1}>每天</option><option value={7}>每周</option><option value={30}>每 30 天</option></select></label>
      <button className="secondary-action" disabled={!query || configured} onClick={() => query && void state.update((current) =>
        current.watches?.some((w) => w.id === query.id) ? current : { ...current, watches: [...(current.watches ?? []), { id: query.id, request: query.request,
          days, enabled: true, nextAt: Date.now() + days * 86400000, history: [], seenIds: query.seenIds }] }).catch(() => {})}>{configured ? "已设跟踪" : "确认跟踪此检索"}</button></div>
      : <button className="secondary-action" onClick={onSearch}>去工作台保存检索条件</button>}
    {runner.error && <p role="alert">{runner.error}</p>}
    {linkError && <p role="alert">{linkError}</p>}
    {watches.map((w) => <div className="space-y-1 border-t border-line/30 pt-2" key={w.id} data-literature-watch={w.id} tabIndex={-1}>
      <strong>{w.request.query}</strong>{w.request.entity && <span> · {w.request.entity.kind === "author" ? "作者" : "期刊"} {w.request.entity.id}</span>}
      {w.hotspotOrigins?.map((origin) => <div key={hotspotSearchKey(origin)} className="flex flex-wrap items-center gap-2 text-sm">
        <button type="button" className="secondary-action" onClick={() => onHotspotSource(hotspotSearchLocation(origin))}>打开热点来源 · {origin.title}</button>
        <span className="break-all text-xs text-ink/60">快照 {origin.snapshot}</span>
        <button type="button" className="secondary-action" onClick={() => void state.update((current) => ({ ...current,
          watches: current.watches?.map((item) => item.id === w.id ? { ...item, hotspotOrigins: item.hotspotOrigins?.filter((o) =>
            hotspotSearchKey(o) !== hotspotSearchKey(origin)) } : item) })).catch((e) => setLinkError(String(e)))}>解除热点关联</button>
      </div>)}
      {w.comparisonOrigins?.map(target => {
        const table = tables.find(t => t.id === target.tableId);
        const active = table && fieldsForComparison(table).includes(target.field);
        return <div key={comparisonSearchKey(target)} className="flex flex-wrap items-center gap-2 text-sm">
          {active && onComparison ? <button type="button" className="secondary-action" onClick={() => onComparison(target.tableId, target.origin)}>
            查看跟踪的比较项 · {table.question} · {target.field}</button>
            : <span>{target.question} · {target.field} · 原比较项已移出</span>}
          <button type="button" className="secondary-action" onClick={() => void state.update(current => ({ ...current,
            watches: current.watches?.map(rule => rule.id !== w.id ? rule : { ...rule, comparisonOrigins: rule.comparisonOrigins?.filter(link =>
              link.linkedAt !== target.linkedAt || comparisonSearchKey(link) !== comparisonSearchKey(target)) }) })).catch(e => setLinkError(String(e)))}>
            解除比较项关联</button>
        </div>;
      })}
      {onReport && questionsByWatch.get(w.id)?.map(q => <div key={q.id} className="text-sm">
        <button type="button" className="secondary-action" data-watch-question={q.id}
          onClick={() => onReport(q.reportId, `question-${q.id}`)}>查看报告问题 · {q.text}</button>
      </div>)}
      <p>{!w.enabled ? "已暂停" : (w.waitingForNetwork || (!runner.online && needsNetwork(w) && w.nextAt <= Date.now()))
        ? `每 ${w.days} 天 · ${runner.online ? "待继续联网补查" : "联网后补查在线来源"}`
        : `每 ${w.days} 天 · 下次 ${new Date(w.nextAt).toLocaleString()}`} · 打开课题时补跑到期检索</p>
      <label className="field-label">更新提醒<select className="field-control" value={w.notification ?? "overview"} onChange={(e) => {
        const notification = e.target.value === "in-app" ? "in-app" : "overview";
        void state.update((current) => ({ ...current, watches: current.watches?.map((item) => item.id === w.id ? { ...item, notification } : item) })).catch(() => {});
      }}><option value="overview">在总览查看</option><option value="in-app">有变化时在应用内提醒</option></select></label>
      <button className="secondary-action" onClick={() => void state.update((current) => ({ ...current,
        watches: current.watches?.map((item) => item.id === w.id ? { ...item, enabled: !item.enabled } : item) })).catch(() => {})}>{w.enabled ? "暂停定期补查" : "恢复定期补查"}</button>
      {runner.running === w.id ? <button className="secondary-action" onClick={runner.cancel}>停止本次补查</button> :
        <button className="secondary-action" disabled={!!runner.running || !canRunWatch(w, runner.online)} onClick={() => void runner.run(w.id)}>立即补查</button>}
      {w.history.map((h) => <details key={h.runId}><summary data-literature-run={JSON.stringify([w.id, h.runId])}>{new Date(h.at).toLocaleString()} · 新增 {h.added.length} 篇 · {
        watchOutcomes[h.outcome]}</summary>
        {taskReturn?.origin === JSON.stringify([w.id, h.runId]) && <button type="button" className="secondary-action" onClick={taskReturn.open}>{taskReturn.label}</button>}
        <p>{h.message}</p>
        {h.hotspotOrigins?.map((origin) => <button type="button" key={hotspotSearchKey(origin)} className="secondary-action"
          onClick={() => onHotspotSource(hotspotSearchLocation(origin))}>本轮检索起点 · {origin.title}</button>)}
        {h.added.length > 0 && <WatchNewPapers watchId={w.id} run={h} index={candidateIndex} state={state} onOpen={onOpenCandidate} />}
        {library && onComparison && h.comparisonMatches?.map(target => <ComparisonWatchPapers key={comparisonSearchKey(target)}
          watch={w} run={h} target={target} index={candidateIndex} state={state} library={library} onComparison={onComparison} />)}
        {h.changes?.map((c,i) => {
          const tracked = state.data?.candidates.find((item) => item.id === c.id || item.aliases?.includes(c.id));
          const { cells, paragraphs, excerpts, writing } = changedLiteratureUses(c, tracked, tables, reports, state.data ?? undefined);
          return <div key={`${c.id}:${i}`} className="border-t border-line/30 py-1"><strong>{c.title}</strong><p>{c.source} · {c.detail}</p>
            <EditorialRegistrations entries={c.registrations} />
            {c.paperId && c.documentVersionId && onOpenVersion && <button className="secondary-action"
              onClick={() => onOpenVersion(c.paperId!, c.documentVersionId!, c.title)}>打开新增全文</button>}
            {c.url && /^https?:\/\//i.test(c.url) && <button className="secondary-action" onClick={() => void openExternalUrl(c.url!).catch((e) => setLinkError(String(e)))}>核对来源</button>}
            {cells.map(({ table, paper, field, cell, originals, revised }) => {
              const origin = JSON.stringify([table.id, paper.id, field]);
              const versionId = c.documentVersionId;
              const summary = [cell.value, cell.unit, cell.conditions].filter(v => v?.trim()).join(" · ");
              return <div key={origin} className="space-y-1 py-1">
                <button type="button" className="secondary-action" onClick={() => onComparison?.(table.id, origin)}>复查比较项 · {table.question} · {field}</button>
                {onCompareCellEditions && versionId && !!originals.length && <details>
                  <summary>原引用 {originals.length} 条 · 新版已补 {revised.length} 条{summary && ` · ${summary}`}</summary>
                  {originals.map(original => {
                    const trackingOrigin = JSON.stringify([w.id, h.runId, c.id, "cell", origin, comparisonAnchorKey(original), versionId]);
                    const page = original.anchor.pageLabel || original.anchor.pageIndex + 1;
                    const paired = revisedCellExcerpts(cell, original).filter(ref => ref.anchor.documentVersionId === versionId).at(-1);
                    return <div className="space-y-1 py-1" key={trackingOrigin}>
                      <blockquote className="text-sm">{original.anchor.quote}</blockquote>
                      <button type="button" className="secondary-action" data-tracking-excerpt={trackingOrigin}
                        onClick={() => onCompareCellEditions({ cell: { tableId: table.id, field, paperId: paper.id },
                          title: paper.title, original, versionId, revised: paired ?? (!cell.editionLinks && revised.length === 1 ? revised[0] : undefined), trackingOrigin })}>
                        对照新版 · 原第 {page} 页{paired && ` · 新第 ${paired.anchor.pageLabel || paired.anchor.pageIndex + 1} 页`}</button>
                    </div>;
                  })}
                </details>}
              </div>;
            })}
            {!!excerpts.length && <details><summary>已保存的原文（{excerpts.length} 处使用）</summary>
              {excerpts.map((item) => {
                const origin = trackingExcerptOrigin(w.id, h.runId, c, item);
                return <div key={origin} className="space-y-1 py-1">
                  <p>{item.container === "group" ? "证据组" : "课题问题"} · {item.title}</p>
                  <blockquote className="text-sm">{item.ref.anchor.quote}</blockquote>
                  <button type="button" className="secondary-action" data-tracking-excerpt={origin}
                    onClick={() => onOpenExcerpt(item.ref, item.ref.title || c.title, origin)}>
                    复查原文第 {item.ref.anchor.pageLabel || item.ref.anchor.pageIndex + 1} 页</button>
                  {c.kind === "version" && c.paperId === item.ref.paperId && c.documentVersionId && c.documentVersionId !== item.ref.anchor.documentVersionId && <>
                    {onCompareEditions && <button type="button" className="secondary-action" data-tracking-excerpt={`${origin}-pair`}
                      onClick={() => onCompareEditions(item, c.documentVersionId!, item.ref.title || c.title, `${origin}-pair`)}>并排核对新旧全文</button>}
                    <button type="button" className="secondary-action" data-tracking-excerpt={`${origin}-new`}
                      onClick={() => onCollectVersion(item, c.documentVersionId!, c.title, `${origin}-new`)}>
                      从新版补充到{item.container === "group" ? "此组" : "此问题"}</button>
                    <VersionEvidenceDecision state={state} target={item} original={item.ref} revisedVersionId={c.documentVersionId} reports={reports} onReport={onReport} />
                  </>}
                </div>;
              })}
            </details>}
            {writing.map((entry) => <button key={entry.origin} type="button" className="secondary-action"
              onClick={() => onComparison?.(entry.table.id, entry.origin)} title={entry.text}>
              复查写作草稿 · {entry.table.question} · {entry.title} · 第 {entry.number} 段
            </button>)}
            {paragraphs.map(({ report, origin, referenceIndex, text }) => <button key={`${report.id}:${origin}`} className="secondary-action"
              onClick={() => onReport?.(report.id, origin, referenceIndex)}>复查报告引用 · {report.topic} · {text}</button>)}
          </div>;
        })}</details>)}
    </div>)}
  </section>;
}

function WeeklyTrackingDraft({ suggested, initialSources, state, onClose }: {
  suggested: string; initialSources?: DiscoverySource[]; state: ProjectLiteratureState; onClose?: () => void;
}) {
  const [query, setQuery] = useState(suggested), [sources, setSources] = useState<DiscoverySource[]>(initialSources ?? ["local"]);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function save() {
    if (busy || !query.trim() || !sources.length) return;
    const request: DiscoveryRequest = { query: query.trim(), sources }, id = discoveryQueryKey(request), at = Date.now();
    setBusy(true); setError("");
    try {
      await state.update((current) => {
        const existing = current.watches?.find((rule) => rule.id === id);
        if (existing) return { ...current, watches: current.watches?.map((rule) => rule.id === id ? {
          ...rule, enabled: true, days: 7, nextAt: at,
        } : rule) };
        const next = current.discoveries?.some((d) => d.id === id) ? current : saveDiscovery(current, request, [], crypto.randomUUID(), at);
        return { ...next, watches: [...(next.watches ?? []), { id, request, days: 7, enabled: true, nextAt: at, history: [],
          seenIds: next.discoveries?.find((record) => record.id === id)?.seenIds ?? [] }] };
      });
      onClose?.();
    } catch (e) { setError(String(e)); } finally { setBusy(false); }
  }
  return <fieldset className="space-y-2 rounded border border-line/40 p-3" disabled={busy}><legend>每周补查草稿</legend>
    <label className="field-label">检索词<input autoFocus className="field-control" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
    <div className="flex flex-wrap gap-3">{(["local", "arxiv", "openalex", "whu"] as const).map((source) =>
      <label key={source}><input type="checkbox" checked={sources.includes(source)} onChange={(e) =>
        setSources((current) => e.target.checked ? [...current, source] : current.filter((s) => s !== source))} /> {discoverySourceLabels[source]}</label>)}</div>
    <p>确认后开始首次检索，后续每 7 天补查。新增命中进入本课题的待筛清单。</p>
    <button className="primary-action" disabled={!query.trim() || !sources.length} onClick={() => void save()}>确认每周补查</button>
    <button className="secondary-action" onClick={onClose}>放弃草稿</button>{error && <p role="alert">{error}</p>}
  </fieldset>;
}
