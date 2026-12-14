import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getPapersByIds } from "../lib/desktop";
import { advanceFollowedHotspot, discoverySourceLabels, localHotspotCandidates, setHotspotFollowActive, snapshotChangeLabel, type FollowedHotspot, type HotspotFollowLocation, type LiteratureCandidate } from "../lib/projectLiterature";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { HotspotRunResults, type HotspotRunActions } from "./HotspotRunResults";
import type { SnapshotMemberChange } from "./SnapshotMemberList";
import type { Paper } from "../types";
import { topicSuccessors, type SnapshotTopics, type Successor as Topic } from "../lib/snapshotFlows";

type Snapshot = { id: string; createdAt: string };
type Context = { databaseDir: string; projectId: string };

export function FollowHotspotButton({ snapshot, topic, title, state, onOpen }: {
  snapshot: string; topic: string; title: string; state: ProjectLiteratureState;
  onOpen: (location: HotspotFollowLocation) => void;
}) {
  const matches = (f: FollowedHotspot) => f.snapshot === snapshot && f.topic === topic;
  const existing = state.data?.followedHotspots?.filter(matches) ?? [];
  const subscribed = existing.find((f) => f.stoppedAt === undefined);
  if (subscribed) return <button type="button" className="secondary-action" onClick={() => onOpen({ followId: subscribed.id })}>查看这条热点关注</button>;
  return <button type="button" className="secondary-action" disabled={!state.data} onClick={() => void state.update((current) => {
    const records = current.followedHotspots?.filter(matches) ?? [];
    if (records.some((f) => f.stoppedAt === undefined)) return current;
    if (records.length) return setHotspotFollowActive(current, records[0].id, true, Date.now());
    return { ...current, followedHotspots: [...(current.followedHotspots ?? []), { id: `hotspot:${crypto.randomUUID()}`,
      snapshot, topic, title, history: [] }] };
  }).catch(() => {})}>{existing.length ? "继续关注此热点" : "关注此热点"}</button>;
}

type OpenWatch = (id: string, runId?: string) => void;

function FollowUpdate({ follow, state, context, snapshots, onPaper, onSnapshot, onDiscover, onWatch, papers, focus }: HotspotRunActions & { follow: FollowedHotspot;
  state: ProjectLiteratureState; context: Context; snapshots: Snapshot[]; papers: Map<string, LiteratureCandidate | null>; focus?: HotspotFollowLocation; onWatch: OpenWatch }) {
  const header = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!focus || focus.from !== undefined || !header.current) return;
    for (let p = header.current.parentElement; p; p = p.parentElement) if (p instanceof HTMLDetailsElement) p.open = true;
    header.current.focus({ preventScroll: true }); header.current.scrollIntoView({ block: "nearest" });
  }, [focus]);
  const rules = state.data?.watches?.filter((w) => w.hotspotOrigins?.some((origin) => origin.followId === follow.id)) ?? [];
  const position = snapshots.findIndex((s) => s.id === follow.snapshot);
  const active = follow.stoppedAt === undefined;
  const next = active && position > 0 ? snapshots[position - 1] : undefined;
  const [options, setOptions] = useState<{ from: string; to: string; beforeTopic: string; topics: Topic[] }>();
  const choices = options?.from === follow.snapshot && options.beforeTopic === follow.topic && options.to === next?.id ? options.topics : [];
  const [selection, setSelection] = useState<{ from: string; to: string; beforeTopic: string; topic: Topic; confirmed?: SnapshotMemberChange[] }>();
  const [preview, setPreview] = useState<{ choice: NonNullable<typeof selection>; changes: SnapshotMemberChange[] }>();
  const [limit, setLimit] = useState(8);
  const [retry, setRetry] = useState(0), [error, setError] = useState(""), [pending, setPending] = useState(false);
  const selected = selection?.from === follow.snapshot && selection.beforeTopic === follow.topic && selection.to === next?.id ? selection : undefined;
  useEffect(() => {
    let live = true;
    if (!selected) setOptions(undefined);
    setPreview(undefined); setLimit(8); setError(""); setPending(Boolean(next));
    if (!next) return;
    const args = { ...context, before: follow.snapshot, after: next.id };
    const advance = async () => {
      const pair = await invoke<SnapshotTopics>("sidera_snapshot_topic_pairs", args);
      if (!live) return;
      const { choices, automatic } = topicSuccessors(pair, follow.topic);
      if (!automatic) {
        if (!pair.after.length) throw Error("新快照暂无可继续关注的主题。");
        setOptions({ from: follow.snapshot, to: args.after, beforeTopic: follow.topic, topics: choices });
        return;
      }
      await read(automatic, true);
    };
    async function read(topic: Topic, commit: boolean) {
      const changes = selected?.confirmed ?? await invoke<SnapshotMemberChange[]>("sidera_snapshot_changes", { ...args, oldTopic: follow.topic, newTopic: topic.id });
      if (!live) return;
      if (!commit && selected) { setPreview({ choice: selected, changes }); return; }
      const added = changes.filter((r) => r.change === "added").map((r) => r.id);
      const papers: Paper[] = [];
      for (let offset = 0; offset < added.length && live; offset += 100) {
        papers.push(...await getPapersByIds(context.databaseDir, context.projectId, added.slice(offset, offset + 100)));
      }
      if (live) await state.update((current) => advanceFollowedHotspot(current, follow, args.after, topic.id, topic.title,
        changes, papers.filter((p) => p.projectId === context.projectId), Date.now()));
    }
    const work = selected ? read(selected.topic, !!selected.confirmed) : advance();
    void work.catch((e) => { if (live) setError(String(e)); }).finally(() => { if (live) setPending(false); });
    return () => { live = false; };
  }, [context.databaseDir, context.projectId, follow.id, follow.snapshot, follow.topic, next?.id, retry, selected, state.update]);
  return <div className="space-y-1 border-t border-line/30 py-2"><strong ref={header} tabIndex={-1} data-hotspot-follow={follow.id}>{follow.title}</strong>
    <p className="text-xs">已检查快照 {follow.snapshot}</p>
    <button type="button" className="secondary-action" onClick={() => onDiscover({ followId: follow.id, snapshot: follow.snapshot, topic: follow.topic, title: follow.title })}>按此方向查文献</button>
    {rules.length > 0 && <details className="space-y-2"><summary>关联的文献补查（{rules.length}）</summary>{rules.map((rule) => {
      const linkedAt = Math.min(...rule.hotspotOrigins!.filter((o) => o.followId === follow.id).map((o) => o.linkedAt));
      const latest = rule.history.find((r) => r.hotspotOrigins ? r.hotspotOrigins.some((o) => o.followId === follow.id) : r.at >= linkedAt);
      return <div key={rule.id} className="space-y-1">
        <p>{rule.request.query} · {rule.request.sources.map((s) => discoverySourceLabels[s]).join("、")} · {rule.enabled ? `每 ${rule.days} 天` : "定期补查已暂停"}</p>
        <button type="button" className="secondary-action" onClick={() => onWatch(rule.id)}>管理这条补查规则</button>
        {latest && <button type="button" className="secondary-action" onClick={() => onWatch(rule.id, latest.runId)}>打开最近补查 · 新增 {latest.added.length} 篇</button>}
      </div>;
    })}</details>}
    {position < 0 && snapshots.length > 0 && <p>原快照未在当前库中找到，可在热点库重新选择关注起点。</p>}
    {pending && <p role="status">正在核对新快照的成员…</p>}
    {error && <p role="alert">{error} <button className="secondary-action" onClick={() => setRetry(retry + 1)}>重试核对</button></p>}
    {next && choices.length > 0 && <label className="field-label">选择继续关注的主题<select value={selected?.topic.id ?? ""} className="field-control"
      disabled={pending && !!selected?.confirmed} onChange={(e) => {
      const topic = choices.find((t) => t.id === e.target.value);
      setSelection(topic ? { from: follow.snapshot, to: next.id, beforeTopic: follow.topic, topic } : undefined);
    }}>
      <option value="">选择主题以预览成员变化</option>{choices.map((t) => <option key={t.id} value={t.id}>
        {t.title}（{t.count} 篇{t.shared !== undefined && ` · 与原主题共有 ${t.shared} 篇`}
        {t.overlap !== undefined ? ` · 成员重叠 ${Math.round(t.overlap * 100)}%` : " · 未记录演变关系"}）</option>)}</select></label>}
    {selected && preview?.choice === selected && <div className="space-y-2" aria-label="热点分支预览">
      <p>{follow.title} → {selected.topic.title} · 新增 {preview.changes.filter((r) => r.change === "added").length} 篇，移出 {preview.changes.filter((r) => r.change === "removed").length} 篇</p>
      {preview.changes.slice(0, limit).map((r) => <p className="text-sm" key={r.id}>{snapshotChangeLabel(r)} · {r.title || r.id}</p>)}
      {preview.changes.length > limit && <button type="button" className="secondary-action" onClick={() => setLimit(limit + 25)}>显示更多成员</button>}
      <button type="button" className="secondary-action" disabled={pending} onClick={() => setSelection({ ...selected, confirmed: preview.changes })}>沿此主题继续关注</button>
    </div>}
    {follow.history.map((run) => <HotspotRunResults key={JSON.stringify([run.from, run.to])} run={run} followId={follow.id}
      state={state} papers={papers} onPaper={onPaper} onSnapshot={onSnapshot} onDiscover={onDiscover}
      focus={focus?.from === run.from && focus?.to === run.to ? focus : undefined} />)}
    <button type="button" className="secondary-action" onClick={() => void state.update((current) =>
      setHotspotFollowActive(current, follow.id, !active, Date.now())).catch((e) => setError(String(e)))}>{active ? rules.length ? "停止跟踪快照变化" : "取消关注" : "继续关注此热点"}</button>
  </div>;
}

export function HotspotFollows({ state, databaseDir, projectId, onPaper, onSnapshot, onDiscover, onWatch, focus }: Context & HotspotRunActions & {
  state: ProjectLiteratureState; focus?: HotspotFollowLocation; onWatch: OpenWatch;
}) {
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]), [error, setError] = useState(""), [revision, setRevision] = useState(0);
  const follows = state.data?.followedHotspots ?? [];
  const active = follows.filter((f) => f.stoppedAt === undefined), stopped = follows.filter((f) => f.stoppedAt !== undefined);
  const papers = useMemo(() => localHotspotCandidates(state.data?.candidates ?? []), [state.data?.candidates]);
  useEffect(() => {
    let live = true;
    if (active.length) void invoke<Snapshot[]>("sidera_snapshot_history", { databaseDir, projectId })
      .then((v) => { if (live) { setSnapshots(v); setError(""); } }).catch((e) => { if (live) setError(String(e)); });
    return () => { live = false; };
  }, [databaseDir, projectId, active.length, revision]);
  const missing = focus && state.data && !follows.some((f) => f.id === focus.followId && (!focus.from || f.history.some((r) => r.from === focus.from && r.to === focus.to)));
  if (!follows.length && !missing) return null;
  const renderFollow = (follow: FollowedHotspot) => <FollowUpdate key={follow.id} follow={follow} state={state}
    context={{ databaseDir, projectId }} snapshots={snapshots} papers={papers} onPaper={onPaper} onSnapshot={onSnapshot} onDiscover={onDiscover} onWatch={onWatch}
    focus={focus?.followId === follow.id ? focus : undefined} />;
  return <section className="panel-card space-y-2 p-4" aria-label="关注的热点">
    <h2 className="panel-title">关注的热点</h2>{active.length > 0 && <button className="secondary-action" onClick={() => setRevision(revision + 1)}>检查新快照</button>}
    {missing && <p role="status">这次热点更新已移出当前课题的关注记录。</p>}
    {error && <p role="alert">{error}</p>}{active.map(renderFollow)}
    {stopped.length > 0 && <details className="space-y-2"><summary>已取消关注（{stopped.length}）</summary>{stopped.map(renderFollow)}</details>}
  </section>;
}
