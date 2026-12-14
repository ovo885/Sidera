import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { DocumentTranslation } from "../lib/projectLiterature";
import type { ReadingSection } from "../lib/documentSections";
import { findTranslationHits, translationHitKey, translationPattern,
  type PassageSelection, type TranslationHit, type TranslationScope } from "../lib/documentTranslationSearch";

export type TranslationAction = (hit: TranslationHit, selection: PassageSelection | undefined, signal: AbortSignal) => Promise<void>;

type Props = {
  pages: DocumentTranslation[];
  sections?: ReadingSection[];
  showPaper?: boolean;
  disabled?: boolean;
  onLocate?: TranslationAction;
  onSave?: TranslationAction;
  saveLabel?: string;
  onBusy?: (active: boolean) => void;
};

function highlighted(text: string, pattern?: RegExp) {
  if (!pattern) return text;
  const pieces = text.split(new RegExp(`(${pattern.source})`, "iu"));
  return pieces.map((piece, index) => index % 2 ? <mark key={index}>{piece}</mark> : piece);
}

function selectedPassage(element: HTMLElement) {
  const selected = element.ownerDocument.getSelection();
  if (selected?.rangeCount !== 1 || selected.isCollapsed) return;
  const range = selected.getRangeAt(0);
  if (!element.contains(range.commonAncestorContainer)) return;
  const text = range.toString();
  if (!text.trim()) return;
  // The highlighted term can split a selection across multiple DOM text nodes.
  const prefix = range.cloneRange();
  prefix.selectNodeContents(element);
  prefix.setEnd(range.startContainer, range.startOffset);
  return { start: prefix.toString().length, text };
}

export function TranslationSearch({ pages, sections, showPaper, onLocate, onSave, saveLabel, disabled, onBusy }: Props) {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<TranslationScope>("both");
  const [sectionId, setSectionId] = useState("");
  const [active, setActive] = useState("");
  const [excerpt, setExcerpt] = useState<{ key: string; selection: PassageSelection }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => request.current?.abort(), []);
  const busyCallback = useRef(onBusy);
  busyCallback.current = onBusy;
  useLayoutEffect(() => {
    if (!busy) return;
    const callback = busyCallback.current;
    callback?.(true);
    return () => callback?.(false);
  }, [busy]);
  const section = sections?.find(item => item.id === sectionId);
  const pattern = useMemo(() => translationPattern(query), [query]);
  const hits = useMemo(() => {
    if (!pattern) return [];
    const within = section ? pages.filter(item => item.page >= section.first && item.page <= section.last) : pages;
    return findTranslationHits(within, pattern, scope);
  }, [pages, pattern, scope, section]);
  const position = Math.max(0, active ? hits.findIndex(hit => translationHitKey(hit) === active) : 0);
  const hit = hits[position];
  const key = hit && translationHitKey(hit);
  const part = hit?.translation.parts[hit.index];
  const selected = excerpt?.key === key ? excerpt?.selection : undefined;

  function choose(next?: TranslationHit) {
    setActive(next ? translationHitKey(next) : "");
    setExcerpt(undefined); setError(""); setMessage("");
  }
  function select(element: HTMLElement) {
    const selection = selectedPassage(element);
    setExcerpt(selection ? { key, selection } : undefined);
    setMessage(""); setError("");
  }
  async function useHit(action: TranslationAction) {
    if (!hit || request.current || disabled) return;
    const operation = new AbortController();
    request.current = operation;
    setBusy(true); setMessage(""); setError("");
    try {
      await action(hit, selected, operation.signal);
      if (!operation.signal.aborted && action === onSave) setMessage(`已保存第 ${hit.translation.page} 页${selected ? "选段" : "原段"}`);
    } catch (failure) {
      if (!operation.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      request.current = null;
      if (!operation.signal.aborted) setBusy(false);
    }
  }
  if (!pages.length) return null;
  return <details className="min-w-0 space-y-2 border-b border-line/30 py-2 text-sm" aria-label="双语检索">
    <summary className="cursor-pointer font-medium">查找已译原文和译文</summary>
    <fieldset className="min-w-0 space-y-2" disabled={busy || disabled}>
      <form className="flex flex-wrap items-center gap-2" onSubmit={event => {
        event.preventDefault();
        setQuery(input.trim()); choose();
      }}>
        <input type="search" aria-label="双语检索词" className="field-control min-w-0 flex-1" maxLength={200}
          placeholder="术语、原句或译文" value={input} onChange={event => {
            setInput(event.target.value);
            if (query) { setQuery(""); choose(); }
          }} />
        <button type="submit" className="secondary-action" disabled={!input.trim()}>查找译段</button>
      </form>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="检索语言范围" className="field-control" value={scope}
          onChange={event => { setScope(event.target.value as TranslationScope); choose(); }}>
          <option value="both">原文和译文</option><option value="original">仅原文</option><option value="translated">仅译文</option>
        </select>
        {!!sections?.length && <select className="field-control min-w-0 max-w-full" aria-label="检索章节" value={section?.id ?? ""}
          onChange={event => { setSectionId(event.target.value); choose(); }}>
          <option value="">全部已译页</option>
          {sections.map(item => <option key={item.id} value={item.id}>{item.title} · 第 {item.first}–{item.last} 页</option>)}
        </select>}
      </div>
      {pattern && !hit && <p role="status">已译内容中没有找到「{query}」。</p>}
      {hit && part && <>
        <div className="flex flex-wrap items-center gap-2">
          <span role="status">第 {position + 1}/{hits.length} 段 · 第 {hit.translation.page} 页{hit.translation.selectionId ? "选段" : ""}</span>
          {hits.length > 1 && <>
            <button type="button" className="secondary-action" onClick={() => choose(hits.at(position - 1))}>上一处</button>
            <button type="button" className="secondary-action" onClick={() => choose(hits[(position + 1) % hits.length])}>下一处</button>
          </>}
        </div>
        {showPaper && <p className="break-words font-medium">{hit.title || hit.paperId} · 版本 {hit.translation.documentSha256?.slice(0, 8) || hit.translation.versionId}</p>}
        <div key={key} className="max-h-64 space-y-2 overflow-auto overscroll-contain">
          <p className="whitespace-pre-wrap break-words">{highlighted(part.translated, scope === "original" ? undefined : pattern)}</p>
          <p className="select-text whitespace-pre-wrap break-words border-t border-line/30 pt-2" aria-label="命中译段的原文"
            onPointerUp={event => select(event.currentTarget)} onKeyUp={event => select(event.currentTarget)}>
            {highlighted(part.original, scope === "translated" ? undefined : pattern)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {selected ? <>
            <small>已选 {Array.from(selected.text).length} 个字符</small>
            <button type="button" className="secondary-action" onClick={() => { choose(hit); window.getSelection()?.removeAllRanges(); }}>改用整段</button>
          </> : <small>可在原文中选取一句</small>}
          {onLocate && <button type="button" className="secondary-action" onClick={() => void useHit(onLocate)}>定位到原页</button>}
          {onSave && <button type="button" className="secondary-action" onClick={() => void useHit(onSave)}>{saveLabel ?? "保存原文证据"}</button>}
        </div>
      </>}
    </fieldset>
    {busy && <p role="status">正在核对原文…</p>}
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
