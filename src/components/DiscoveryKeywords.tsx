import { useEffect, useRef, useState } from "react";
import { suggestDiscoveryTerms } from "../ai/deepseek";
import type { GlossaryTerm } from "../lib/documentSections";
import type { AiSettings } from "../types";
import { discoverySourceLabels, exactDiscoveryDoi, type DiscoverySource, type LiteratureDiscovery } from "../lib/projectLiterature";

type Terms = Awaited<ReturnType<typeof suggestDiscoveryTerms>>;

export function DiscoveryKeywords({ query, openQuery, settings, glossary, onUse }: {
  query: string; openQuery: string; settings: AiSettings; glossary?: GlossaryTerm[];
  onUse: (query: string, openQuery: string) => void;
}) {
  const [suggestions, setSuggestions] = useState<{ question: string; open: string; terms: Terms }>();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const attempt = useRef(0);
  const hasModel = !!(settings.apiCredentialConfigured || settings.useEnvKey);
  const activeQuery = query.trim();
  const projectTerms = (glossary ?? []).filter(term => term.original.trim() && term.translated.trim() &&
    [term.original, term.translated].some(word => activeQuery.toLowerCase().includes(word.trim().toLowerCase())));
  useEffect(() => {
    setBusy(false); setError("");
    return () => { attempt.current++; };
  }, [query, settings.projectId, settings.provider, settings.model]);
  async function generate() {
    if (!activeQuery || busy || !hasModel) return;
    const owner = ++attempt.current;
    setBusy(true); setError("");
    try {
      const terms = await suggestDiscoveryTerms(activeQuery, settings);
      if (owner === attempt.current) setSuggestions({ question: activeQuery, open: openQuery, terms });
    } catch (failure) {
      if (owner === attempt.current) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (owner === attempt.current) setBusy(false);
    }
  }
  const visible = suggestions && (activeQuery === suggestions.question || suggestions.terms.some(pair => pair.chinese === activeQuery));
  return <div className="space-y-2 text-sm">
    {!!projectTerms.length && <div className="flex flex-wrap items-center gap-2">
      <span>课题术语</span>
      {projectTerms.map(term => <button key={JSON.stringify([term.original, term.translated])} type="button" className="secondary-action"
        onClick={() => onUse(query, [openQuery.trim(), term.original.trim()].filter(Boolean).join(" "))}
        disabled={openQuery.toLowerCase().includes(term.original.trim().toLowerCase())}>
        加入开放来源检索词 · {term.original}（{term.translated}）
      </button>)}
    </div>}
    {hasModel && <button type="button" disabled={!activeQuery || busy} className="secondary-action" onClick={() => void generate()}>
      {busy ? "正在提炼检索词…" : `将研究问题发给 ${settings.provider} 生成中英文检索词和同义词`}
    </button>}
    {visible && <div className="space-y-2">
      <p>原问题 · {suggestions.question}</p>
      {suggestions.terms.map(({ chinese, english }) => <div key={JSON.stringify([chinese, english])} className="flex flex-wrap items-center gap-2">
        <span>{chinese} · {english}</span>
        <button type="button" className="secondary-action" onClick={() => onUse(chinese, english)}>使用这组检索词</button>
        <button type="button" className="secondary-action" onClick={() => onUse(query, english)}>仅替换开放来源检索词</button>
      </div>)}
      {(activeQuery !== suggestions.question || openQuery !== suggestions.open) && <button type="button" className="secondary-action"
        onClick={() => onUse(suggestions.question, suggestions.open)}>恢复原检索词</button>}
    </div>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

function sourceQuery(result: LiteratureDiscovery, source: DiscoverySource) {
  const request = result.request;
  if (request.noticesFor) return request.noticesFor.doi;
  if (request.seed) return request.seed.work;
  if (request.entity) return `${request.entity.name} · ${request.entity.id}`;
  const doi = exactDiscoveryDoi(request);
  if (doi) return doi;
  return (source === "arxiv" || source === "openalex") && request.openQuery ? request.openQuery : request.query;
}

export function DiscoveryRequestDetails({ result }: { result: LiteratureDiscovery }) {
  const { yearFrom, yearTo } = result.request;
  return <details className="space-y-1 text-sm">
    <summary className="cursor-pointer">查看本轮检索条件 · {new Date(result.checkedAt).toLocaleString()}</summary>
    {(yearFrom || yearTo) && <p>年份 · {yearFrom || "不限"} 至 {yearTo || "不限"}</p>}
    {result.request.sources.map(source => <p key={source} className="break-words">
      {discoverySourceLabels[source]} · {sourceQuery(result, source)}
    </p>)}
  </details>;
}
