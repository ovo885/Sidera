import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { addHotspotPapersToReadingList, canAdmitToReadingList, hotspotAdditionLabel, hotspotCorpusAdditions, isOnReadingList,
  readingLabels, screeningLabels, type HotspotFollowRun, type HotspotRunLocation, type HotspotSearchOrigin, type HotspotSnapshotFocus, type LiteratureCandidate } from "../lib/projectLiterature";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

const pageSize = 25;
export type HotspotRunActions = {
  onPaper: (id: string, location: HotspotRunLocation) => void;
  onSnapshot: (focus: HotspotSnapshotFocus) => void;
  onDiscover: (origin: HotspotSearchOrigin) => void;
};

export function HotspotRunResults({ followId, run, state, papers, focus, onPaper, onSnapshot, onDiscover }: HotspotRunActions & {
  followId: string; run: HotspotFollowRun; state: ProjectLiteratureState;
  papers: Map<string, LiteratureCandidate | null>; focus?: HotspotRunLocation;
}) {
  const root = useRef<HTMLDetailsElement>(null), handled = useRef<HotspotRunLocation | undefined>(undefined);
  const [open, setOpen] = useState(false), [page, setPage] = useState(0), [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false), [notice, setNotice] = useState(""), [error, setError] = useState("");
  const corpus = useMemo(() => open ? hotspotCorpusAdditions(run) : undefined, [open, run]);
  const location = (memberId?: string): HotspotRunLocation => ({ followId, from: run.from, to: run.to, memberId });
  const hasTopics = !!run.oldTopic && !!run.newTopic;

  useLayoutEffect(() => {
    if (!focus || handled.current === focus || !root.current) return;
    const index = focus.memberId ? run.addedIds.indexOf(focus.memberId) : -1;
    const desired = index < 0 ? 0 : Math.floor(index / pageSize);
    for (let el: HTMLElement | null = root.current; el; el = el.parentElement) {
      if (el instanceof HTMLDetailsElement) el.open = true;
    }
    if (!open || page !== desired) { setOpen(true); setPage(desired); return; }
    const target = (focus.memberId && root.current.querySelector<HTMLElement>(`[data-hotspot-member="${CSS.escape(focus.memberId)}"]`))
      || root.current.querySelector("summary");
    target?.focus({ preventScroll: true }); target?.scrollIntoView({ block: "nearest" }); handled.current = focus;
  }, [focus, open, page, run.addedIds]);

  function snapshot(memberId?: string) {
    onSnapshot({ follow: location(memberId), source: { before: run.from, after: run.to,
      ...(hasTopics && { oldTopic: run.oldTopic, newTopic: run.newTopic }),
      ...(hasTopics && memberId && { memberId, change: "added", corpus: corpus?.has(memberId) }) } });
  }
  async function queue() {
    if (saving || !selected.size) return;
    setSaving(true); setError(""); setNotice("");
    try {
      let message = "";
      await state.update((latest) => {
        const result = addHotspotPapersToReadingList(latest, location(), selected);
        message = result.receipt.message;
        return result.data;
      });
      setNotice(message); setSelected(new Set());
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setSaving(false); }
  }
  return <details ref={root} onToggle={(e) => setOpen(e.currentTarget.open)} className="space-y-2" data-hotspot-run={JSON.stringify([followId, run.from, run.to])}>
    <summary>{new Date(run.at).toLocaleDateString()} · 新增 {run.addedIds.length} 篇，移出 {run.removed} 篇</summary>
    {open && <>
      {hasTopics && <p>{run.oldTopic!.title} → {run.newTopic!.title}</p>}
      <p className="break-all text-xs text-ink/60">{run.from} → {run.to} · 语料新增 {run.corpusAdded} 篇 · 已有文献转入 {run.addedIds.length - run.corpusAdded} 篇</p>
      <button type="button" className="secondary-action" onClick={() => snapshot()}>{hasTopics ? "核对两次快照的成员变化" : "查看原快照并选择主题"}</button>
      {run.newTopic && <button type="button" className="secondary-action" onClick={() => onDiscover({
        followId, from: run.from, snapshot: run.to, topic: run.newTopic!.id, title: run.newTopic!.title,
      })}>按本轮主题查文献</button>}
      {!hasTopics && <p className="text-xs text-ink/60">这条旧记录没有保存当时选中的两个主题。</p>}
      {run.addedIds.slice(page * pageSize, (page + 1) * pageSize).map((id) => {
        const paper = papers.get(id);
        return <div key={id} className="flex flex-wrap items-center gap-2 border-t border-line/30 py-1" tabIndex={-1} data-hotspot-member={id}>
          {paper ? <>
            {canAdmitToReadingList(paper) && <input type="checkbox" disabled={saving} aria-label={`加入待读 · ${paper.title}`}
              checked={selected.has(id)} onChange={(e) => {
                const checked = e.target.checked;
                setSelected((previous) => { const next = new Set(previous); if (checked) next.add(id); else next.delete(id); return next; });
              }} />}
            <button type="button" className="secondary-action" onClick={() => onPaper(id, location(id))}>{paper.title}</button>
            <span className="text-xs">{paper.needsScreeningReview ? "筛选决定待核对" : isOnReadingList(paper) ? "已在待读"
              : paper.reading === "unread" ? screeningLabels[paper.screening] : `${screeningLabels[paper.screening]} · ${readingLabels[paper.reading]}`}</span>
          </> : <span>{id} · {paper === null ? "题录归属待核对" : "课题清单缺少题录"}</span>}
          <span className="text-xs text-ink/60">{hotspotAdditionLabel(corpus?.has(id))}</span>
          {hasTopics && <button type="button" className="secondary-action" onClick={() => snapshot(id)}>定位到快照中的这篇论文</button>}
        </div>;
      })}
      {run.addedIds.length > pageSize && <div className="flex items-center gap-2">
        <button type="button" className="secondary-action" disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
        <span>{page + 1} / {Math.ceil(run.addedIds.length / pageSize)}</span>
        <button type="button" className="secondary-action" disabled={(page + 1) * pageSize >= run.addedIds.length} onClick={() => setPage(page + 1)}>下一页</button>
      </div>}
      {selected.size > 0 && <button type="button" className="secondary-action" disabled={saving} onClick={() => void queue()}>将勾选的 {selected.size} 篇加入待读</button>}
      {notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
    </>}
  </details>;
}
