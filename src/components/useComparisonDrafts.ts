import { useEffect, useMemo, useReducer, useRef } from "react";
import { editComparisonDraft, getComparisonDrafts, getResearchRestoreRevision, subscribeToResearchRestore, type CheckComparisonSource } from "../data/researchStore";
import type { LiteratureComparison, LiteratureComparisonDraft } from "../lib/projectLiterature";

type Edit = (table: LiteratureComparison) => LiteratureComparison;

type PendingEdit = {
  seed: LiteratureComparison;
  edits: Edit[];
  writing?: Promise<void>;
  error?: string;
};

type DraftWorkspace = {
  rows: Map<string, LiteratureComparisonDraft>;
  pending: Map<string, PendingEdit>;
  listeners: Set<() => void>;
  ready: boolean;
  loadError: string;
};

// A user can leave and reopen the editor before its queued writes finish.
// Keep only workspaces with outstanding edits (including failed writes).
const unsettled = new Map<string, DraftWorkspace>();
subscribeToResearchRestore(() => unsettled.clear());

export function useComparisonDrafts(projectId: string, libraryKey: string, enabled: boolean, revision: number) {
  const key = JSON.stringify([projectId, libraryKey]);
  const workspace = useMemo<DraftWorkspace>(() => unsettled.get(key) ?? ({
    rows: new Map<string, LiteratureComparisonDraft>(),
    pending: new Map<string, PendingEdit>(),
    listeners: new Set<() => void>(),
    ready: false,
    loadError: "",
  }), [key, enabled, revision]);
  const current = useRef(workspace);
  current.current = workspace;
  const [, redraw] = useReducer((value: number) => value + 1, 0);
  const [attempt, retry] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    workspace.listeners.add(redraw);
    if (!workspace.ready) void getComparisonDrafts(projectId, libraryKey).then((drafts) => {
      if (!active) return;
      for (const draft of drafts) workspace.rows.set(draft.comparison.id, draft);
      workspace.loadError = "";
      workspace.ready = true;
      redraw();
    }).catch(() => {
      if (!active) return;
      workspace.loadError = "比较表草稿读取失败，请重试。";
      redraw();
    });
    return () => { active = false; workspace.listeners.delete(redraw); };
  }, [projectId, libraryKey, enabled, workspace, attempt]);

  function flush(id: string): Promise<void> {
    const pending = workspace.pending.get(id);
    if (!pending) return Promise.resolve();
    if (pending.writing) return pending.writing;
    pending.error = undefined;
    pending.writing = (async () => {
      while (pending.edits.length) {
        const batch = pending.edits.slice();
        const saved = await editComparisonDraft(projectId, libraryKey, pending.seed,
          (base) => batch.reduce((table, edit) => edit(table), base), revision);
        pending.edits.splice(0, batch.length);
        pending.seed = saved.comparison;
        if (!pending.edits.length) workspace.rows.set(id, saved);
      }
      workspace.pending.delete(id);
      if (!workspace.pending.size && unsettled.get(key) === workspace) unsettled.delete(key);
    })().catch((error) => {
      pending.error = error instanceof Error ? error.message : "比较表草稿保存失败。";
      throw error;
    }).finally(() => {
      pending.writing = undefined;
      workspace.listeners.forEach((notify) => notify());
    });
    return pending.writing;
  }

  function edit(seed: LiteratureComparison, change: Edit) {
    if (!enabled || !workspace.ready || current.current !== workspace || revision !== getResearchRestoreRevision()) return false;
    const pending = workspace.pending.get(seed.id) ?? { seed, edits: [] };
    const local = workspace.rows.get(seed.id)?.comparison ?? seed;
    workspace.rows.set(seed.id, { projectId, libraryKey, comparison: change(local), updatedAt: Date.now() });
    pending.edits.push(change);
    workspace.pending.set(seed.id, pending);
    unsettled.set(key, workspace);
    redraw();
    void flush(seed.id).catch(() => {});
    return true;
  }

  async function editFromSource(seed: LiteratureComparison, change: Edit, checkSource: CheckComparisonSource) {
    await flush(seed.id);
    if (!enabled || !workspace.ready || current.current !== workspace || revision !== getResearchRestoreRevision()) {
      throw Error("课题或论文库已切换，请重新选择原文。");
    }
    // Source membership and the destination cell must agree at the same write.
    const saved = await editComparisonDraft(projectId, libraryKey, seed, change, revision, checkSource);
    if (!workspace.pending.has(seed.id)) workspace.rows.set(seed.id, saved);
    workspace.listeners.forEach((notify) => notify());
  }

  function committed(id: string, savedRow?: LiteratureComparisonDraft) {
    if (workspace.rows.get(id) === savedRow) workspace.rows.delete(id);
    workspace.listeners.forEach((notify) => notify());
  }

  return {
    rows: workspace.rows, pending: workspace.pending, ready: workspace.ready,
    loadError: workspace.loadError, retry, edit, editFromSource, flush, committed,
  };
}
