import { useEffect, useRef, useState } from "react";
import { discoverySourceLabels, type DiscoverySource, type LiteratureCandidate, type LiteratureOrigin, type LiteratureSearchPrefill } from "../lib/projectLiterature";
import { reviewSourceKind } from "../lib/literatureReview";

export type ReviewSavedCandidate = (item: LiteratureCandidate, source: LiteratureOrigin, signal: AbortSignal) => Promise<void>;

export function SavedCandidateReview({ item, onReview, onFind, saveHit }: {
  item: LiteratureCandidate; onReview: ReviewSavedCandidate; onFind?: (request: LiteratureSearchPrefill) => void;
  saveHit?: boolean;
}) {
  const sources = item.origins?.filter(origin => reviewSourceKind(origin)) ?? [];
  const [chosen, setChosen] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const selected = sources.find(origin => origin.key === chosen) ?? sources[0];
  const label = (origin: LiteratureOrigin) => origin.kind === "institution" ? origin.source : discoverySourceLabels[origin.source as "arxiv" | "openalex"];
  function findSource() {
    const providers = (selected ? [selected] : item.origins ?? []).flatMap<DiscoverySource>(origin =>
      origin.kind === "institution" ? ["whu"] : origin.source === "arxiv" || origin.source === "openalex" ? [origin.source] : []);
    onFind?.({ query: item.doi || item.title, sources: providers.length ? [...new Set(providers)] : undefined });
  }
  async function review() {
    if (!selected || request.current) return;
    const operation = new AbortController();
    request.current = operation;
    setBusy(true); setError("");
    try { await onReview(item, selected, operation.signal); }
    catch (failure) { if (!operation.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally {
      request.current = null;
      if (!operation.signal.aborted) setBusy(false);
    }
  }
  return <div className="flex flex-wrap items-center gap-2">
    {sources.length > 1 && <label className="field-label">送审来源<select className="field-control" value={selected.key} disabled={busy}
      onChange={e => { setChosen(e.target.value); setError(""); }}>
      {sources.map(origin => <option key={origin.key} value={origin.key}>{label(origin)} · {origin.recordId}</option>)}
    </select></label>}
    {selected && <button type="button" className="secondary-action" disabled={busy} onClick={() => void review()}>
      {busy ? "正在打开审查…" : `${saveHit ? "保存本篇并" : ""}审查${sources.length === 1 ? ` ${label(selected)} ` : "所选"}题录`}</button>}
    {error && <span role="alert" className="text-sm">{error}</span>}
    {(!selected || error) && onFind && <button type="button" className="secondary-action"
      onClick={findSource}>按{item.doi ? " DOI " : "题名"}补查来源</button>}
  </div>;
}
