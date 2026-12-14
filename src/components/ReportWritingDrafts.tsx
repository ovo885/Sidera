import { useEffect, useRef, useState } from "react";
import type { LiteratureComparison } from "../lib/projectLiterature";
import { newWritingSection, pendingWritingReviews, writingOrigin } from "../lib/relatedWriting";
import { workspaceComparisonTables, type ProjectLiteratureState } from "./ProjectLiteraturePanels";

export function ReportWritingDrafts({ state, onOpen }: {
  state: ProjectLiteratureState;
  onOpen: (id: string, origin: string) => void;
}) {
  const [title, setTitle] = useState(""), [selectedId, setSelectedId] = useState(""), [position, setPosition] = useState("");
  const [creating, setCreating] = useState(false), [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const drafts = workspaceComparisonTables(state, { includeWritingDrafts: true }).filter((draft) => draft.writingDraft || draft.writingSections?.length);
  const selected = drafts.find((draft) => draft.id === selectedId) ?? drafts[0];
  const reviews = selected ? pendingWritingReviews(selected) : [];
  const positions = selected?.writingSections?.flatMap((section) => section.paragraphs.length
    ? section.paragraphs.map((row, i) => ({ origin: writingOrigin(selected.id, section.id, row.id),
        label: `${section.title || "未命名章节"} · 第 ${i + 1} 段${row.text.trim() ? ` · ${row.text.trim().slice(0, 40)}` : ""}` }))
    : [{ origin: writingOrigin(selected.id, section.id), label: section.title || "未命名章节" }]) ?? [];
  const target = positions.find((item) => item.origin === position) ?? positions[0];
  async function create() {
    if (!title.trim() || pending.current || !state.drafts.ready || !state.data) return;
    const op = new AbortController();
    pending.current = op; setCreating(true); setError("");
    const section = newWritingSection("研究现状");
    const draft: LiteratureComparison = { id: crypto.randomUUID(), question: title.trim(), papers: [], rows: {}, writingDraft: true, writingSections: [section] };
    try {
      await state.drafts.editFromSource(draft, (current) => current, (_, exists) => {
        op.signal.throwIfAborted();
        if (exists) throw Error("草稿标识已被占用，请重新创建。");
      });
      if (!op.signal.aborted) onOpen(draft.id, writingOrigin(draft.id, section.id, section.paragraphs[0].id));
    } catch (failure) { if (!op.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { pending.current = null; if (!op.signal.aborted) setCreating(false); }
  }
  return <details className="space-y-2 text-sm">
    <summary className="cursor-pointer font-semibold">写相关工作</summary>
    {state.error || state.drafts.loadError ? <p role="alert">{state.error || state.drafts.loadError} <button type="button" className="secondary-action"
      onClick={() => { if (state.error) state.reload(); if (state.drafts.loadError) state.drafts.retry(); }}>重试</button></p>
      : !state.drafts.ready || !state.data ? <p role="status">正在读取课题草稿…</p> : <>
        <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void create(); }}>
          <label className="field-label">新草稿标题<input className="field-control w-full" maxLength={200} value={title}
            onChange={(event) => setTitle(event.target.value)} /></label>
          <button className="primary-action" disabled={creating || !title.trim()}>创建并写作</button>
        </form>
        {selected && <div className="space-y-2 border-t border-line/30 pt-2">
          <label className="field-label">已有写作草稿<select className="field-control w-full" value={selected.id}
            onChange={(event) => { setSelectedId(event.target.value); setPosition(""); }}>
            {drafts.map((draft) => <option key={draft.id} value={draft.id}>{draft.question.trim() || "未命名草稿"}</option>)}
          </select></label>
          {positions.length > 1 && <label className="field-label">继续的位置<select className="field-control w-full" value={target.origin}
            onChange={(event) => setPosition(event.target.value)}>
            {positions.map((item) => <option key={item.origin} value={item.origin}>{item.label}</option>)}
          </select></label>}
          <button type="button" className="secondary-action" disabled={creating}
            onClick={() => onOpen(selected.id, target?.origin ?? writingOrigin(selected.id))}>继续写作</button>
          {reviews.length > 0 && <details open><summary>依据待核对（{reviews.length} 段）</summary>
            {reviews.map(review => <button type="button" key={review.origin} className="secondary-action block text-left"
              disabled={creating} onClick={() => onOpen(review.tableId, review.origin)}>
              {review.section || "未命名章节"} · 第 {review.number} 段 · {review.text.slice(0, 50) || "待撰写"}
            </button>)}
          </details>}
        </div>}
        {error && <p role="alert">{error}</p>}
      </>}
  </details>;
}
