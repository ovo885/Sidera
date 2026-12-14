import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { comparisonAnchorKey } from "../lib/comparisonJudgments";
import type { ComparisonEvidence, ProjectLiterature } from "../lib/projectLiterature";
import { validateProjectEvidenceDetail, validateProjectEvidencePage, type ProjectEvidenceCursor, type ProjectEvidenceDetail,
  type ProjectEvidenceItem, type ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import { desktopProjectEvidenceService as service } from "../lib/projectSavedEvidenceDesktop";
import type { WritingExcerpt } from "../lib/relatedWriting";
import { verifyProjectExcerpts } from "../lib/verifyWritingExcerpts";
import { ProjectEvidenceFilters, type EvidenceScope } from "./ProjectEvidenceFilters";
import { TranslatedExcerptPicker } from "./TranslatedExcerptPicker";

export type SavedExcerptSearch = {
  scope: EvidenceScope; input: string; query: string; pages: number; evidenceId: string;
};
type Activity = "search" | "read" | "cite";
type Props = {
  literature?: ProjectLiterature;
  library: ProjectEvidenceTarget; used: ComparisonEvidence[]; actionLabel: string; usedLabel: string;
  restoreSearch?: SavedExcerptSearch; autoLoad?: boolean; disabled?: boolean; onRestored?: () => void;
  onActivity: (activity: Activity, active: boolean) => void;
  onOriginal: (ref: WritingExcerpt, search: SavedExcerptSearch) => void;
  onUse: (ref: WritingExcerpt, detail: ProjectEvidenceDetail, signal: AbortSignal) => Promise<unknown>;
};

export function SavedExcerptPicker({ library, literature, used, actionLabel, usedLabel, restoreSearch, autoLoad, disabled,
  onRestored, onActivity, onOriginal, onUse }: Props) {
  const [input, setInput] = useState(restoreSearch?.input ?? ""), [scope, setScope] = useState<EvidenceScope>(restoreSearch?.scope ?? {});
  const [items, setItems] = useState<ProjectEvidenceItem[]>([]), [titles, setTitles] = useState<Record<string, string>>({});
  const [verifiedKeys, setVerifiedKeys] = useState<Record<string, string>>({});
  const [cursor, setCursor] = useState<ProjectEvidenceCursor | null>(null), [pages, setPages] = useState(0);
  const [searched, setSearched] = useState<string>(), [focusId, setFocusId] = useState("");
  const [activity, setActivity] = useState<Activity>(), [error, setError] = useState("");
  const [usingTranslation, setUsingTranslation] = useState(false);
  const root = useRef<HTMLFieldSetElement>(null), request = useRef<AbortController | null>(null);
  const activityCallback = useRef(onActivity);
  activityCallback.current = onActivity;
  useLayoutEffect(() => {
    if (!activity) return;
    const callback = activityCallback.current;
    callback(activity, true);
    return () => callback(activity, false);
  }, [activity]);
  useEffect(() => {
    if (restoreSearch || autoLoad) void search(false, scope, restoreSearch);
    if (restoreSearch) onRestored?.();
    return () => request.current?.abort();
  }, []);
  useLayoutEffect(() => {
    if (!focusId) return;
    const el = root.current?.querySelector<HTMLButtonElement>(`[data-evidence-result="${CSS.escape(focusId)}"]`);
    el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "nearest" });
    setFocusId("");
  }, [focusId]);

  async function run(kind: Activity, work: (signal: AbortSignal) => Promise<void>) {
    request.current?.abort();
    const op = new AbortController();
    request.current = op; setActivity(kind); setError("");
    try { await work(op.signal); }
    catch (failure) { if (!op.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (!op.signal.aborted) { request.current = null; setActivity(undefined); } }
  }
  function search(more: boolean, filter = scope, restore?: SavedExcerptSearch) {
    return run("search", async (signal) => {
      if (!more) { setItems([]); setCursor(null); setSearched(undefined); }
      const query = { ...library, paperId: filter.paperId, versionId: filter.versionId, query: restore?.query ?? (more ? searched ?? "" : input.trim()),
        limit: 30, cursor: more ? cursor : null };
      const matches = new Map<string, ProjectEvidenceItem>();
      let count = 0;
      do {
        const page = validateProjectEvidencePage(await service.query(query, signal), query);
        page.items.forEach((item) => matches.set(item.id, item));
        query.cursor = page.nextCursor;
        count++;
      } while (query.cursor && count < (restore?.pages ?? 1));
      const rows = [...matches.values()];
      const names = await service.titles({ ...library, ids: [...new Set(rows.map((item) => item.paperId))] }, signal);
      signal.throwIfAborted();
      setTitles((previous) => ({ ...previous, ...names }));
      setCursor(query.cursor); setSearched(query.query); setPages((previous) => more ? previous + count : count);
      setItems((previous) => more ? [...previous, ...rows.filter((item) => !previous.some((old) => old.id === item.id))] : rows);
      if (restore) setFocusId(restore.evidenceId);
    });
  }
  function useResult(item: ProjectEvidenceItem, kind: "read" | "cite") {
    if (disabled || request.current || item.anchorState !== "stored" || item.storedStatus !== "active") return;
    void run(kind, async (signal) => {
      const detail = validateProjectEvidenceDetail(await service.get({ ...library, evidenceId: item.id }, signal), item, library.projectId);
      const [ref] = await verifyProjectExcerpts(library.databaseDir, library.projectId, [detail], signal);
      if (kind === "read") {
        onOriginal(ref, { scope, input, query: searched ?? "", pages, evidenceId: item.id });
      } else {
        await onUse(ref, detail, signal);
        signal.throwIfAborted();
        setVerifiedKeys((previous) => ({ ...previous, [item.id]: comparisonAnchorKey(ref) }));
      }
    });
  }
  const usedIds = new Set(used.map((ref) => JSON.stringify([ref.paperId, ref.id]))), usedAnchors = new Set(used.map(comparisonAnchorKey));
  return <fieldset ref={root} className="min-w-0 space-y-2" disabled={disabled || usingTranslation || activity === "read" || activity === "cite"}>
    <ProjectEvidenceFilters library={library} scope={scope} onChange={(next) => { setScope(next); void search(false, next); }} />
    {literature?.translations && <TranslatedExcerptPicker data={literature} library={library}
      paperId={scope.paperId} versionId={scope.versionId} actionLabel={actionLabel} disabled={!!activity} onUse={onUse}
      onBusy={active => { setUsingTranslation(active); onActivity("cite", active); }} />}
    <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void search(false); }}>
      <label className="field-label">已保存的原文证据<input className="field-control" maxLength={200} value={input} onChange={(e) => setInput(e.target.value)}
        placeholder="按摘录、标签或用途备注检索" /></label>
      <button className="secondary-action" disabled={!!activity}>查找原文证据</button>
    </form>
    {error && <p role="alert">{error}</p>}
    {activity === "search" && <p className="text-sm" role="status">正在查找摘录…</p>}
    {searched !== undefined && !activity && !error && !items.length && <p className="text-sm" role="status">当前范围没有匹配的摘录。</p>}
    {items.map((item) => {
      const available = item.anchorState === "stored" && item.storedStatus === "active";
      const included = usedIds.has(JSON.stringify([item.paperId, item.id])) || usedAnchors.has(verifiedKeys[item.id]);
      return <div key={item.id} className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 text-sm"><p>{titles[item.paperId] || item.paperId} · 第 {item.pageLabel ?? (item.pageIndex === null ? "未知" : item.pageIndex + 1)} 页</p>
          <blockquote>{item.quotePreview}</blockquote>
          <small className="break-all text-ink/60">版本 {item.documentVersionId}{item.label && ` · 标签 ${item.label}`}</small>
          {item.noteText && <p>用途备注 · {item.noteText}</p>}</div>
        <button type="button" className="secondary-action" data-evidence-result={item.id} disabled={!!activity || !available}
          onClick={() => useResult(item, "read")}>核对原页</button>
        <button type="button" className="secondary-action" disabled={!!activity || !available || included}
          onClick={() => useResult(item, "cite")}>{included ? usedLabel : actionLabel}</button>
      </div>;
    })}
    {cursor && <button type="button" className="secondary-action" disabled={!!activity} onClick={() => void search(true)}>更多已存证据</button>}
  </fieldset>;
}
