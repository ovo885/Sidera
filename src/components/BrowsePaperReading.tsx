import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { preferredReadingProgress, readingProgressByPaper, type ReadingProgress } from "../lib/literatureReading";
import { loadProjectReadingFile } from "../lib/projectReadingFile";
import { candidateLocalIds, readingLabels, screeningLabels, type LiteratureCandidate } from "../lib/projectLiterature";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

export type BrowseView = "galaxy" | "hotspots" | "reports";
export type BrowseReadingOrigin = { list: string; paperId: string; title: string; unmarked: boolean };
export type BrowseReadingTrip = BrowseReadingOrigin & { view: BrowseView; scope: string };
export const browseReturnLabel = { galaxy: "返回科研星图", hotspots: "返回热点库", reports: "返回报告引文" } as const;

type Context = {
  active: boolean;
  ready: boolean;
  progress: Map<string, ReadingProgress[]>;
  states: Map<string, LiteratureCandidate>;
  returned?: BrowseReadingOrigin;
  restored: () => void;
  feedback?: { row: string; error?: string };
  read: (origin: BrowseReadingOrigin, trigger: HTMLButtonElement, saved?: ReadingProgress, sourcesOnly?: boolean) => void;
};
const ReadingContext = createContext<Context | null>(null);

export function useBrowseReadingReturn(list: string) {
  const reading = useContext(ReadingContext);
  return reading?.active && reading.returned?.list === list ? { origin: reading.returned, restored: reading.restored } : undefined;
}

export function BrowseReadingProvider({ activeView, databaseDir, projectId, literature, returned, onRestored, onOpen, children }: {
  activeView?: BrowseView; databaseDir?: string; projectId?: string; literature: ProjectLiteratureState;
  returned?: BrowseReadingOrigin; onRestored: () => void;
  onOpen: (view: BrowseView, origin: BrowseReadingOrigin, versionId?: string, startPage?: number) => void;
  children: ReactNode;
}) {
  const marks = literature.data?.readingMarks, candidates = literature.data?.candidates;
  const progress = useMemo(() => readingProgressByPaper(marks), [marks]);
  const states = useMemo(() => {
    const byId = new Map<string, LiteratureCandidate>();
    for (const paper of candidates ?? []) for (const id of candidateLocalIds(paper)) byId.set(id, paper);
    return byId;
  }, [candidates]);
  const pending = useRef<AbortController | null>(null);
  const [feedback, setFeedback] = useState<Context["feedback"]>();
  const value = useMemo<Context>(() => ({ active: !!activeView, ready: !!literature.data && databaseDir !== undefined && !!projectId, progress, states,
    returned, restored: onRestored, feedback, read }), [activeView, literature.data, databaseDir, projectId, progress, states, returned, onRestored, feedback, onOpen]);
  useLayoutEffect(() => {
    setFeedback(undefined);
    return () => pending.current?.abort();
  }, [activeView, databaseDir, projectId]);
  async function read(origin: BrowseReadingOrigin, trigger: HTMLButtonElement, saved?: ReadingProgress, sourcesOnly = false) {
    if (!activeView || !literature.data || databaseDir === undefined || !projectId) return;
    pending.current?.abort();
    const request = new AbortController();
    pending.current = request;
    const row = JSON.stringify([origin.list, origin.paperId]);
    setFeedback({ row });
    try {
      const version = sourcesOnly ? undefined : await loadProjectReadingFile({ databaseDir, projectId }, origin.paperId, literature,
        { preferred: saved, resume: true, signal: request.signal });
      if (request.signal.aborted || !trigger.isConnected || !trigger.getClientRects().length) return;
      onOpen(activeView, origin, version?.id, origin.unmarked ? saved?.coverage?.firstUnmarked : undefined);
    } catch (failure) {
      if (!request.signal.aborted) setFeedback({ row, error: failure instanceof Error ? failure.message : String(failure) });
    } finally {
      if (pending.current === request && !request.signal.aborted) {
        pending.current = null;
        setFeedback((last) => last?.error ? last : undefined);
      }
    }
  }
  return <ReadingContext.Provider value={value}>
    {children}
  </ReadingContext.Provider>;
}

export function BrowsePaperReading({ list, paperId, title }: { list: string; paperId: string; title: string }) {
  const reading = useContext(ReadingContext);
  const main = useRef<HTMLButtonElement>(null), next = useRef<HTMLButtonElement>(null);
  const source = reading?.returned;
  useLayoutEffect(() => {
    if (!reading?.active || source?.list !== list || source.paperId !== paperId) return;
    const button = (source.unmarked && next.current) || main.current;
    if (!button || button.disabled) return;
    for (let parent = button.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    if (!button.getClientRects().length) return;
    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: "nearest", inline: "nearest" });
    reading.restored();
  }, [reading, source, list, paperId]);
  if (!reading) return null;
  const candidate = reading.states.get(paperId);
  const state = candidate?.reading;
  const versions = reading.progress.get(paperId);
  const saved = preferredReadingProgress(versions, state);
  const feedback = reading.feedback?.row === JSON.stringify([list, paperId]) ? reading.feedback : undefined;
  const busy = !!feedback && !feedback.error;
  const origin = { list, paperId, title, unmarked: false };
  return <span className="inline-flex flex-wrap items-center gap-2" data-browse-reading={paperId}>
    {candidate && (candidate.screening !== "included" || candidate.needsScreeningReview) && <span className="text-xs text-ink/60">
      {candidate.needsScreeningReview ? "筛选待裁定" : screeningLabels[candidate.screening]}</span>}
    {(saved || state) && <span className="text-xs text-ink/60">{saved
      ? [saved.label || saved.versionId, saved.completed ? "此版已读完" : saved.coverage
        ? `已读 ${saved.coverage.count} / ${saved.coverage.total} 页` : `已读 ${saved.readCount} 个页段`,
        saved.page && `停在第 ${saved.page} 页`].filter(Boolean).join(" · ")
      : state === "unread" && candidate?.screening !== "included" ? "尚未阅读" : readingLabels[state!]}</span>}
    <button type="button" className="secondary-action" ref={main} disabled={busy || !reading.ready} aria-busy={busy}
      onClick={(e) => reading.read(origin, e.currentTarget, saved)}>
      {busy ? "正在读取…" : saved ? (saved.completed ? "重读此版本" : "继续精读") : "查看全文"}
    </button>
    {saved?.coverage?.firstUnmarked !== undefined && <button type="button" className="secondary-action" ref={next} disabled={busy || !reading.ready}
      onClick={(e) => reading.read({ ...origin, unmarked: true }, e.currentTarget, saved)}>打开未标记的第 {saved.coverage.firstUnmarked} 页</button>}
    {feedback?.error && <span role="alert" className="text-sm">{feedback.error} <button type="button" className="secondary-action"
      onClick={(e) => reading.read(origin, e.currentTarget, undefined, true)}>查看全文来源</button></span>}
  </span>;
}
