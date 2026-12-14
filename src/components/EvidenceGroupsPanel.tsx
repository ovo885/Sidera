import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getPapersByIds } from "../lib/desktop";
import { newWritingSection, writingOrigin } from "../lib/relatedWriting";
import { desktopProjectEvidenceService as service } from "../lib/projectSavedEvidenceDesktop";
import { addGroupExcerpt, type ComparisonEvidence, type EvidenceGroup } from "../lib/projectLiterature";
import { removeGroupRef, rolesForTableRef, tableRoleLabels } from "../lib/tableExcerpt";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { SavedEvidenceComparison, type OpenEvidenceComparison } from "./SavedEvidenceComparison";
import { SavedExcerptPicker, type SavedExcerptSearch } from "./SavedExcerptPicker";
import { EvidenceGroupQuestion } from "./EvidenceGroupQuestion";

export function EvidenceGroupsPanel({ state, databaseDir, projectId, onOriginal, onOpenComparison, onAskGroup, focusGroupId, restoreSearch, onSearchRestored }: {
  state: ProjectLiteratureState; databaseDir: string; projectId: string;
  onAskGroup: (group: EvidenceGroup) => void;
  focusGroupId?: string;
  restoreSearch?: SavedExcerptSearch; onSearchRestored: () => void;
  onOriginal: (reference: ComparisonEvidence, title: string, groupId: string, search?: SavedExcerptSearch) => void;
  onOpenComparison: OpenEvidenceComparison;
}) {
  const groups = state.data?.evidenceGroups ?? [];
  const [selected, setSelected] = useState(focusGroupId ?? ""), [title, setTitle] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [picking, setPicking] = useState(false), [writing, setWriting] = useState(false), [error, setError] = useState("");
  const busy = picking || writing;
  const request = useRef<AbortController | null>(null);
  const group = groups.find((g) => g.id === selected) ?? groups[0];
  const panel = useRef<HTMLDetailsElement>(null), picker = useRef<HTMLSelectElement>(null);
  const focusAvailable = !!focusGroupId && groups.some((g) => g.id === focusGroupId);
  useLayoutEffect(() => {
    if (!focusGroupId || !panel.current || !focusAvailable) return;
    setSelected(focusGroupId);
    panel.current.open = true;
    picker.current?.focus({ preventScroll: true });
    picker.current?.scrollIntoView({ block: "nearest" });
  }, [focusGroupId, focusAvailable]);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const ids = [...new Set(group?.evidence.filter((ref) => !ref.title).map((ref) => ref.paperId))];
    if (!ids.length) return;
    const op = new AbortController();
    void service.titles({ databaseDir, projectId, ids }, op.signal)
      .then((names) => { if (!op.signal.aborted) setTitles(names); }).catch(() => {});
    return () => op.abort();
  }, [group?.evidence, databaseDir, projectId]);
  function change(id: string, edit: (g: EvidenceGroup) => EvidenceGroup) {
    return state.update((current) => ({ ...current, evidenceGroups: (current.evidenceGroups ?? []).map((g) => g.id === id ? edit(g) : g) }));
  }
  async function writeFromGroup(group: EvidenceGroup) {
    if (busy || !state.drafts.ready) return;
    const id = `writing-${group.id}`;
    const saved = state.drafts.rows.get(id)?.comparison ?? state.data?.comparisons.find((table) => table.id === id);
    const existing = saved?.writingSections?.[0];
    if (existing) { onOpenComparison(id, writingOrigin(id, existing.id)); return; }
    request.current?.abort();
    const op = new AbortController(); request.current = op; setWriting(true); setError("");
    try {
      const papers = await getPapersByIds(databaseDir, projectId, [...new Set(group.evidence.map((ref) => ref.paperId))]);
      op.signal.throwIfAborted();
      const section = newWritingSection(group.title, [group.id]);
      const seed = saved ?? { id, question: group.title, papers: papers.map(({ id, title, doi }) => ({ id, title, doi })), rows: {} };
      if (!state.drafts.edit(seed, (latest) => latest.writingSections?.length ? latest : { ...latest, writingSections: [section] })) {
        throw Error("写作草稿尚未载入，请重新打开该证据组。");
      }
      await state.drafts.flush(id);
      op.signal.throwIfAborted();
      const active = state.drafts.rows.get(id)?.comparison.writingSections?.[0] ?? section;
      onOpenComparison(id, writingOrigin(id, active.id));
    } catch (failure) { if (!op.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (!op.signal.aborted) setWriting(false); }
  }
  return <details ref={panel} className="panel-card space-y-3 p-4"><summary className="cursor-pointer font-semibold">课题证据组（{groups.length}）</summary>
    <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
      event.preventDefault(); if (!title.trim()) return;
      const newGroup = { id: crypto.randomUUID(), title: title.trim(), note: "", evidence: [] };
      void state.update((current) => ({ ...current, evidenceGroups: [...(current.evidenceGroups ?? []), newGroup] }))
        .then(() => { setSelected(newGroup.id); setTitle(""); }).catch((e) => setError(String(e)));
    }}><label className="field-label">研究问题或用途<input className="field-control" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></label>
      <button className="secondary-action" disabled={!title.trim() || busy}>新建证据组</button></form>
    {error && <p role="alert">{error}</p>}
    {group && <>
      <label className="field-label">证据组<select ref={picker} className="field-control" disabled={busy} value={group.id} onChange={(e) => setSelected(e.target.value)}>
        {groups.map((g) => <option key={g.id} value={g.id}>{g.title}（{g.evidence.length}）</option>)}</select></label>
      <button type="button" className="secondary-action" disabled={busy || !state.drafts.ready} onClick={() => void writeFromGroup(group)}>用本组写相关工作</button>
      <EvidenceGroupQuestion groups={[group]} onAsk={selection => {
        const unsaved = groups.find(item => notes[item.id] !== undefined && notes[item.id] !== item.note);
        if (unsaved) {
          setError(`请先保存「${unsaved.title}」的组内笔记，再前往对话。`);
          return;
        }
        setError("");
        onAskGroup(selection);
      }} />
      <SavedEvidenceComparison key={JSON.stringify([databaseDir, projectId, group.id])} state={state} library={{ databaseDir, projectId }}
        source={{ container: "group", id: group.id }} question={group.title} evidence={group.evidence} group={group} onOpen={onOpenComparison} />
      <label className="field-label">组内笔记<textarea className="field-control w-full" value={notes[group.id] ?? group.note}
        onChange={(e) => setNotes({ ...notes, [group.id]: e.target.value })} /></label>
      <button className="secondary-action" disabled={notes[group.id] === undefined || notes[group.id] === group.note}
        onClick={() => void change(group.id, (g) => ({ ...g, note: notes[group.id] })).catch((e) => setError(String(e)))}>保存组内笔记</button>
      {group.evidence.map((e) => <div className="border-t border-line/30 py-1" key={`${e.paperId}:${e.id}`}>
        {group.tableParts && <strong>{rolesForTableRef(group.tableParts, e).map((role) => tableRoleLabels[role]).join("、")}</strong>}
        <p>{e.anchor.quote}</p><button className="secondary-action" onClick={() => onOriginal(e, e.title || titles[e.paperId] || e.paperId, group.id)}>
          {e.title || titles[e.paperId] || e.paperId} · 原文第 {e.anchor.pageLabel || e.anchor.pageIndex + 1} 页</button>
        <button className="secondary-action" onClick={() => void change(group.id, (g) => removeGroupRef(g, e))
          .catch((failure) => setError(String(failure)))}>移出此组</button>
      </div>)}
      <SavedExcerptPicker key={group.id} literature={state.data ?? undefined} library={{ databaseDir, projectId }} restoreSearch={restoreSearch} onRestored={onSearchRestored}
        disabled={writing} onActivity={(_, active) => setPicking(active)} used={group.evidence} actionLabel="加入本组" usedLabel="已在本组"
        onOriginal={(ref, search) => onOriginal(ref, ref.title, group.id, search)}
        onUse={(ref, _detail, signal) => state.update((current) => {
          signal.throwIfAborted();
          return addGroupExcerpt(current, group.id, ref);
        })} />
    </>}
  </details>;
}
