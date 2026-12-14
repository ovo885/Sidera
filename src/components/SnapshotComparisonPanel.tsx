import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FollowHotspotButton } from "./HotspotFollows";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { SnapshotMemberList, type SnapshotMemberChange, type SnapshotReportActions } from "./SnapshotMemberList";
import { SnapshotFlows } from "./SnapshotFlows";
import type { SnapshotTopics } from "../lib/snapshotFlows";
import { snapshotComparisonOrigin, type HotspotFollowLocation, type SnapshotViewFocus } from "../lib/projectLiterature";

import type { SnapshotSummary as Snapshot } from "../lib/snapshotReport";

export function SnapshotComparisonPanel({ databaseDir, projectId, onPaper, literature, focus, onComparison, onHotspotRun, reports }: {
  databaseDir: string; projectId: string; onPaper: (id: string) => void; literature?: ProjectLiteratureState;
  reports?: SnapshotReportActions;
  focus?: SnapshotViewFocus; onComparison?: (id: string, origin?: string) => void; onHotspotRun: (location: HotspotFollowLocation) => void;
}) {
  const [open, setOpen] = useState(!!focus), [retry, setRetry] = useState(0);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [before, setBefore] = useState(focus?.source.before ?? ""), [after, setAfter] = useState(focus?.source.after ?? "");
  const [topics, setTopics] = useState<SnapshotTopics | null>(null);
  const [oldTopic, setOldTopic] = useState(focus?.source.oldTopic?.id ?? ""), [newTopic, setNewTopic] = useState(focus?.source.newTopic?.id ?? "");
  const [changes, setChanges] = useState<{ key: string; rows: SnapshotMemberChange[] } | null>(null);
  const [error, setError] = useState(""), [loading, setLoading] = useState(!!focus);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const heading = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (focus && "follow" in focus && !focus.source.memberId) { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: "nearest" }); }
  }, [focus]);
  const first = snapshots.find(s => s.id === before), second = snapshots.find(s => s.id === after);
  const availablePair = !!first && !!second && before !== after;
  const changeKey = JSON.stringify([before, after, oldTopic, newTopic]);
  const matchesFocus = focus && focus.source.before === before && focus.source.after === after
    && (focus.source.oldTopic?.id ?? "") === oldTopic && (focus.source.newTopic?.id ?? "") === newTopic;
  useEffect(() => {
    let live = true;
    if (open) {
      setLoading(true); setError("");
      void invoke<Snapshot[]>("sidera_snapshot_history", { databaseDir, projectId }).then((records) => {
        if (!live) return;
        setSnapshots(records); setHistoryLoaded(true);
        setBefore((value) => value || records[1]?.id || ""); setAfter((value) => value || records[0]?.id || "");
      }).catch((e) => { if (live) setError(String(e)); }).finally(() => { if (live) setLoading(false); });
    }
    return () => { live = false; };
  }, [open, databaseDir, projectId, retry]);
  useEffect(() => {
    let live = true;
    if (open && availablePair) {
      setError(""); setTopics(null);
      void invoke<SnapshotTopics>("sidera_snapshot_topic_pairs", { databaseDir, projectId, before, after })
        .then((value) => { if (live) setTopics(value); }).catch((e) => { if (live) setError(String(e)); });
    }
    return () => { live = false; };
  }, [open, before, after, availablePair, projectId, databaseDir, retry]);
  useEffect(() => {
    let live = true; setChanges(null);
    if (topics && availablePair && open) {
      setError("");
      void invoke<SnapshotMemberChange[]>("sidera_snapshot_changes", { databaseDir, projectId, before, after, oldTopic, newTopic })
        .then((rows) => { if (live) setChanges({ key: changeKey, rows }); }).catch((e) => { if (live) setError(String(e)); });
    }
    return () => { live = false; };
  }, [topics, oldTopic, newTopic, before, after, availablePair, changeKey, databaseDir, projectId, retry, open]);
  const date = (value: string) => /^\d{13}$/.test(value) ? new Date(Number(value)).toLocaleString() : value;
  function selector(old: boolean) {
    const id = old ? before : after, target = snapshots.find((s) => s.id === id);
    return <div className="space-y-1"><label className="field-label">{old ? "起始快照" : "对照快照"}
      <select className="field-control w-full" value={id} onChange={(e) => {
        if (e.target.value === id) return;
        setTopics(null); setOldTopic(""); setNewTopic(""); (old ? setBefore : setAfter)(e.target.value);
      }}>{id && !target && <option value={id}>{id} · 原快照缺失</option>}
        {snapshots.map((item) => <option value={item.id} key={item.id}>{date(item.createdAt)} · {item.id}</option>)}</select></label>
      {target && <p className="text-xs">{target.paperCount} 篇 · {target.topicCount} 个热点 · 库修订 {target.libraryRevision}<br />
        算法 {target.algorithm} · 模型 {target.model || "未记录"} {target.modelRevision} · 布局 {target.layout} · 投影 {target.projection}</p>}
      {topics && before !== after && <label className="field-label">{old ? "起始主题" : "对照主题"}
        <select className="field-control" value={old ? oldTopic : newTopic} onChange={(e) => (old ? setOldTopic : setNewTopic)(e.target.value)}>
          <option value="">整份语料</option>{(old ? topics.before : topics.after).map((t) => <option key={t.id} value={t.id}>{t.title}（{t.count} 篇）</option>)}</select></label>}
    </div>;
  }
  const links = topics?.links.filter((link) => (!oldTopic || link.before === oldTopic) && (!newTopic || link.after === newTopic)) ?? [];
  const old = topics?.before.find((t) => t.id === oldTopic), next = topics?.after.find((t) => t.id === newTopic);
  const topicMissing = topics && ((oldTopic && !old) || (newTopic && !next));
  return <details className="panel-card mb-3 space-y-3 p-4" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary ref={heading} className="cursor-pointer font-semibold">比较两次热点快照</summary>
    {loading && <p role="status">正在读取当前课题快照…</p>}
    {error && <p role="alert">{error} <button className="secondary-action" onClick={() => setRetry(retry + 1)}>重新读取快照</button></p>}
    {focus && "tableId" in focus && onComparison && <button className="secondary-action" onClick={() => onComparison(focus.tableId, snapshotComparisonOrigin(focus))}>返回原比较表</button>}
    {focus && "follow" in focus && <button type="button" className="secondary-action" onClick={() => onHotspotRun(focus.follow)}>返回本次热点更新</button>}
    {focus && "reportId" in focus && reports && <button type="button" className="secondary-action"
      onClick={() => reports.open(focus.reportId, `snapshot-member-${focus.source.memberId}`)}>返回这份变化报告</button>}
    {historyLoaded && !loading && focus && !availablePair && open && matchesFocus && <p role="status">当前库缺少这次比较使用的快照。</p>}
    {historyLoaded && !loading && !error && snapshots.length < 2 && <p>当前课题已保存 {snapshots.length} 份完整快照，保存第二份后可比较。</p>}
    {snapshots.length >= 2 && <><div className="grid gap-3 md:grid-cols-2">{selector(true)}{selector(false)}</div>
      {before === after && <p>请选择两份不同的快照。</p>}
      {topics && next && literature && <FollowHotspotButton state={literature} snapshot={after} topic={next.id} title={next.title} onOpen={onHotspotRun} />}
      {topics && availablePair && <SnapshotFlows key={JSON.stringify([before, after])} topics={topics}
        scope={{ databaseDir, projectId, before, after, oldTopic, newTopic }}
        select={(origin, target) => { setOldTopic(origin); setNewTopic(target); }} />}
      {topics && links.length > 0 && <details><summary>已记录的主题演变关系（{links.length}）</summary>
        {links.map((link) => <button className="secondary-action" key={`${link.before}:${link.after}:${link.relation}`}
          onClick={() => { setOldTopic(link.before); setNewTopic(link.after); }}>
          {topics.before.find((t) => t.id === link.before)?.title ?? link.before} → {topics.after.find((t) => t.id === link.after)?.title ?? link.after}
          {" · "}{link.relation} · 成员重叠 {Math.round(link.overlap * 100)}%</button>)}</details>}
      {topicMissing && <p role="status">原主题未在选定快照中找到，请重新选择主题。</p>}
      {topics && availablePair && !topicMissing && changes?.key === changeKey && <SnapshotMemberList key={changeKey} rows={changes.rows}
        report={reports && { ...reports, before: first, after: second, topics }}
        databaseDir={databaseDir} projectId={projectId} focus={matchesFocus ? focus?.source : undefined} onPaper={onPaper} literature={literature} onComparison={onComparison}
        scope={{ before, after, oldTopic: old && { id: old.id, title: old.title }, newTopic: next && { id: next.id, title: next.title } }} />}
    </>}
  </details>;
}
