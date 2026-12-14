import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { abstractExcerptKey, abstractSourceLabel, addComparisonAbstract, comparisonAbstractSources, localAbstractSource, validAbstractExcerpt,
  type AbstractExcerpt, type AbstractSource } from "../lib/comparisonAbstracts";
import { getPapersByIds } from "../lib/desktop";
import { fieldsForComparison, normalizeLiteratureDoi, type ComparisonDiscoverySource, type ComparisonPaper, type LiteratureComparison } from "../lib/projectLiterature";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import type { Paper } from "../types";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { WorkbenchSideSheet } from "./WorkbenchSideSheet";

export function AbstractExcerptView({ excerpt }: { excerpt: AbstractExcerpt }) {
  if (!validAbstractExcerpt(excerpt)) return <p role="alert">这条摘录的位置与保存的摘要不符。</p>;
  return <div className="space-y-2 text-sm">
    <p><strong>{excerpt.title}</strong>{excerpt.doi && ` · DOI ${excerpt.doi}`}</p>
    <p>{abstractSourceLabel(excerpt)} · {excerpt.recordId || excerpt.originKey}</p>
    <p>{excerpt.capture === "library" ? "本地题录读取" : `检索词 · ${excerpt.query}`} · <time dateTime={new Date(excerpt.checkedAt).toISOString()}>{new Date(excerpt.checkedAt).toLocaleString()}</time></p>
    <p className="whitespace-pre-wrap">{excerpt.abstract.slice(0, excerpt.start)}<mark>{excerpt.quote}</mark>{excerpt.abstract.slice(excerpt.end)}</p>
  </div>;
}

type EditorProps = { paper: ComparisonPaper; table: LiteratureComparison; drafts: ProjectLiteratureState["drafts"];
  onVerificationChange: (delta: number) => void };

function AbstractSelection({ paper, table, drafts, onVerificationChange, records, initialField, readLocal }: EditorProps & {
  records: AbstractSource[]; initialField?: string; readLocal?: (signal: AbortSignal) => Promise<Paper>;
}) {
  const [origin, setOrigin] = useState(""), [field, setField] = useState(initialField ?? "");
  const [range, setRange] = useState<{ start: number; end: number }>();
  const [error, setError] = useState(""), [notice, setNotice] = useState(""), [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => active.current?.abort(), []);
  const selected = records.find(s => s.originKey === origin) ?? records[0];
  const textArea = useRef<HTMLTextAreaElement>(null);
  const sentences = useMemo(() => {
    if (!selected?.abstract || typeof Intl.Segmenter !== "function") return [];
    const parts = new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(selected.abstract);
    return [...parts].flatMap(({ index, segment }) => {
      const quote = segment.trim();
      const start = index + segment.length - segment.trimStart().length;
      return quote ? [{ start, end: start + quote.length, quote }] : [];
    });
  }, [selected?.abstract]);
  useLayoutEffect(() => { setRange(undefined); setNotice(""); setError(""); }, [selected?.originKey, selected?.abstract, selected?.checkedAt]);
  if (!selected) return null;
  const fields = fieldsForComparison(table), target = fields.includes(field) ? field : fields[0];
  const excerpt: AbstractExcerpt | undefined = range && { ...selected, ...range, quote: selected.abstract.slice(range.start, range.end) };
  const usable = excerpt && validAbstractExcerpt(excerpt);
  const duplicate = usable && target && table.rows[paper.id]?.[target]?.abstractExcerpts?.some(ref => abstractExcerptKey(ref) === abstractExcerptKey(excerpt));
  function readRange(el: HTMLTextAreaElement) {
    setRange(el.selectionEnd > el.selectionStart ? { start: el.selectionStart, end: el.selectionEnd } : undefined);
    setError(""); setNotice("");
  }
  async function save() {
    if (!target || !excerpt || !usable || active.current) return;
    const op = new AbortController();
    active.current = op; setBusy(true); setError(""); setNotice("");
    onVerificationChange(1);
    try {
      const local = await readLocal?.(op.signal);
      op.signal.throwIfAborted();
      await drafts.editFromSource(table, latest => {
        if (!fieldsForComparison(latest).includes(target)) throw Error("这个比较项已移出原表，请重新选择。");
        return addComparisonAbstract(latest, target, excerpt, local);
      }, (_, exists) => {
        op.signal.throwIfAborted();
        if (!exists) throw Error("这张比较表已移出课题。");
      });
      if (!op.signal.aborted) setNotice(`所选摘要原句已加入「${target}」。`);
    } catch (failure) { if (!op.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { onVerificationChange(-1); if (active.current === op) active.current = null; if (!op.signal.aborted) setBusy(false); }
  }
  return <>
    {records.length > 1 && <label className="field-label">摘要来源<select className="field-control" value={selected.originKey} disabled={busy}
      onChange={e => { setOrigin(e.target.value); setRange(undefined); setNotice(""); setError(""); }}>
      {records.map(r => <option key={r.originKey} value={r.originKey}>{abstractSourceLabel(r)} · {r.recordId || r.originKey}</option>)}</select></label>}
    <p>{abstractSourceLabel(selected)} · {selected.recordId || selected.originKey}</p>
    <textarea ref={textArea} key={selected.originKey} className="field-control w-full" rows={5} readOnly value={selected.abstract} aria-label={`选择《${paper.title}》中的摘要原句`}
      onSelect={e => readRange(e.currentTarget)} onMouseUp={e => readRange(e.currentTarget)} onKeyUp={e => readRange(e.currentTarget)} />
    {!!sentences.length && <details className="space-y-1"><summary>按句选取摘要</summary>
      {sentences.map(({ start, end, quote }) => <button key={start} type="button" className="secondary-action block w-full whitespace-normal text-left"
        disabled={busy} aria-pressed={range?.start === start && range.end === end} onClick={() => {
          textArea.current?.setSelectionRange(start, end);
          setRange({ start, end }); setError(""); setNotice("");
        }}>{quote}</button>)}
    </details>}
    {usable && <blockquote className="border-l-2 border-line/50 pl-2 text-sm">{excerpt.quote}</blockquote>}
    <div className="flex flex-wrap items-end gap-2">
      <label className="field-label">用于比较项<select className="field-control" value={target ?? ""} disabled={busy} onChange={e => { setField(e.target.value); setNotice(""); }}>
        {fields.map(f => <option key={f}>{f}</option>)}</select></label>
      <button type="button" className="secondary-action" disabled={busy || !usable || !target || !!duplicate} onClick={() => void save()}>
        {busy ? "正在保存…" : duplicate ? "该原句已引用" : "引用所选摘要原句"}</button>
    </div>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
  </>;
}

export function ComparisonAbstractSource({ source, ...props }: EditorProps & { source: ComparisonDiscoverySource }) {
  const records = comparisonAbstractSources({ ...props.paper, discoverySources: [source] });
  if (!records.length && !source.record?.abstract) return null;
  return <details className="space-y-2"><summary>检索当时的摘要</summary>
    {records.length ? <AbstractSelection {...props} records={records} initialField={source.field} />
      : <><p className="whitespace-pre-wrap">{source.record?.abstract}</p><p>这轮旧检索合并了多个来源，未记录各来源对应的摘要。</p></>}
  </details>;
}

export function LocalComparisonAbstract({ library, ...props }: EditorProps & { library: ProjectEvidenceTarget }) {
  const [record, setRecord] = useState<AbstractSource>(), [message, setMessage] = useState(""), [loading, setLoading] = useState(false);
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => active.current?.abort(), []);

  async function readLocal(signal: AbortSignal) {
    const rows = await getPapersByIds(library.databaseDir, library.projectId, [props.paper.id]);
    signal.throwIfAborted();
    const local = rows.find(p => p.id === props.paper.id && p.projectId === library.projectId);
    if (!local || (props.paper.doi && normalizeLiteratureDoi(props.paper.doi) !== normalizeLiteratureDoi(local.doi))) {
      throw Error("当前课题的本地题录与比较列不符，请核对论文。");
    }
    return local;
  }
  async function load() {
    if (active.current) return;
    const op = new AbortController();
    active.current = op;
    setLoading(true); setMessage(""); setRecord(undefined);
    try {
      const local = await readLocal(op.signal);
      const next = localAbstractSource(local, Date.now());
      setRecord(next);
      if (!next) setMessage("这条本地题录尚无摘要。");
    } catch (failure) {
      if (!op.signal.aborted) setMessage(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (active.current === op) active.current = null;
      if (!op.signal.aborted) setLoading(false);
    }
  }
  return <details className="space-y-2 text-sm font-normal" onToggle={e => {
    if (e.target === e.currentTarget && e.currentTarget.open && !record && !message) void load();
  }}>
    <summary>本地题录摘要</summary>
    {loading && <p role="status">正在读取摘要…</p>}
    {message && <p role="status">{message}</p>}
    {record && <AbstractSelection {...props} records={[record]} readLocal={readLocal} />}
    {!loading && <button type="button" className="secondary-action" onClick={() => void load()}>重新读取摘要</button>}
  </details>;
}

export function ReportAbstractViewer({ excerpt, onClose }: { excerpt?: AbstractExcerpt; onClose: () => void }) {
  return <WorkbenchSideSheet open={!!excerpt} onOpenChange={open => { if (!open) onClose(); }} title="核对题录摘要"
    description={excerpt?.capture === "library" ? "从本地题录读取的摘要及引用位置" : "检索时保存的摘要及引用位置"} closeLabel="返回报告">
    {excerpt && <AbstractExcerptView excerpt={excerpt} />}
  </WorkbenchSideSheet>;
}
