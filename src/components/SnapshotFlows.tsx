import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { topicFlows, type SnapshotTopics } from "../lib/snapshotFlows";
import { BrowsePaperReading } from "./BrowsePaperReading";

type PairScope = { databaseDir: string; projectId: string; before: string; after: string; oldTopic: string; newTopic: string };
type SharedPaper = { id: string; title: string | null };
const pageSize = 25;

function SharedPapers({ scope, count }: { scope: PairScope; count: number }) {
  const [open, setOpen] = useState(false), [page, setPage] = useState(0);
  const [rows, setRows] = useState<SharedPaper[]>(), [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const { databaseDir, projectId, before, after, oldTopic, newTopic } = scope;
  const list = JSON.stringify(["shared", before, after, oldTopic, newTopic, page]);
  useEffect(() => {
    if (!open) return;
    let live = true;
    setRows(undefined); setError("");
    void invoke<SharedPaper[]>("sidera_snapshot_shared_papers",
      { databaseDir, projectId, before, after, oldTopic, newTopic, offset: page * pageSize })
      .then(value => { if (live) setRows(value); })
      .catch(e => { if (live) setError(String(e)); });
    return () => { live = false; };
  }, [open, page, retry, databaseDir, projectId, before, after, oldTopic, newTopic]);
  return <details className="space-y-2" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>两边共有 {count} 篇 · 查看论文</summary>
    {error ? <p role="alert">{error} <button type="button" className="secondary-action" onClick={() => setRetry(n => n + 1)}>重试</button></p>
      : !rows && <p role="status">正在读取共同文献…</p>}
    {rows?.map(row => <div key={row.id} className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 break-words">{row.title || `${row.id} · 当前库缺少题录`}</span>
      {row.title && <BrowsePaperReading list={list} paperId={row.id} title={row.title} />}
    </div>)}
    {count > pageSize && <div className="flex items-center gap-2">
      <button type="button" className="secondary-action" disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
      <span>{page + 1} / {Math.ceil(count / pageSize)}</span>
      <button type="button" className="secondary-action" disabled={(page + 1) * pageSize >= count} onClick={() => setPage(page + 1)}>下一页</button>
    </div>}
  </details>;
}

export function SnapshotFlows({ topics, scope, select }: {
  topics: SnapshotTopics; scope: PairScope; select: (before: string, after: string) => void;
}) {
  const result = useMemo(() => topicFlows(topics), [topics]);
  const [direction, setDirection] = useState<"from" | "into">("from");
  const [chosen, setChosen] = useState("");
  if (!topics.flows) return null;
  const { splits, merges, newGroups, absentGroups, outgoing, incoming, before, after } = result;
  const from = direction === "from";
  const options = from ? topics.before : topics.after;
  const groups = from ? outgoing : incoming;
  const current = options.find(t => t.id === chosen) ?? options.find(t => t.id === (from ? scope.oldTopic : scope.newTopic))
    ?? (from ? splits : merges)[0] ?? options[0];
  const rows = current && groups.get(current.id);
  const shared = outgoing.get(scope.oldTopic)?.find(flow => flow.after === scope.newTopic)?.shared;
  return <div className="space-y-2">
    <details className="space-y-2">
      <summary>主题成员流向 · 分流 {splits.length} 个 · 汇合 {merges.length} 个</summary>
      <p className="text-sm">按同一课题里的论文 ID 统计。原主题的论文分布到多个主题时记作分流，新主题接收多个原主题的论文时记作汇合。</p>
      <div className="flex flex-wrap gap-2">
        <label className="field-label">查看方向
          <select className="field-control" value={direction} onChange={e => {
            setDirection(e.target.value === "into" ? "into" : "from"); setChosen("");
          }}>
            <option value="from">原主题的去向</option><option value="into">新主题的来源</option>
          </select>
        </label>
        <label className="field-label min-w-0 flex-1">{from ? "原主题" : "新主题"}
          <select className="field-control w-full" value={current?.id ?? ""} onChange={e => setChosen(e.target.value)}>
            {options.map(topic => <option key={topic.id} value={topic.id}>{topic.title} · {topic.count} 篇 ·
              {groups.get(topic.id)?.length ?? 0} 个{from ? "去向" : "来源"}</option>)}
          </select>
        </label>
      </div>
      {rows?.map(flow => <button className="secondary-action mr-2" type="button" key={`${flow.before}/${flow.after}`}
        aria-pressed={flow.before === scope.oldTopic && flow.after === scope.newTopic}
        onClick={() => select(flow.before, flow.after)}>
        {from ? after.get(flow.after)?.title : before.get(flow.before)?.title} · 共有 {flow.shared} 篇
        {current.count > 0 && `（占所选主题 ${Math.round(1000 * flow.shared / current.count) / 10}%）`}
      </button>)}
      {!rows?.length && <p>另一份快照中没有这个主题的成员。</p>}
      {newGroups.length > 0 && <p>全部成员为语料新增的主题　{newGroups.map(t => `${t.title}（${t.count} 篇）`).join("、")}</p>}
      {absentGroups.length > 0 && <p>全部成员已移出语料的主题　{absentGroups.map(t => `${t.title}（${t.count} 篇）`).join("、")}</p>}
    </details>
    {shared ? <SharedPapers key={JSON.stringify([scope.before, scope.after, scope.oldTopic, scope.newTopic])} scope={scope} count={shared} />
      : scope.oldTopic && scope.newTopic && <p>两个主题没有共同论文。</p>}
  </div>;
}
