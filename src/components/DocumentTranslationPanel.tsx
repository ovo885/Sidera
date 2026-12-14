import { useEffect, useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { stopTranslation, translateDocumentPage, type TranslationRun } from "../lib/translateDocumentPage";
import type { DocumentPageText, DocumentEvidenceAnchor } from "../lib/documentReaderContract";
import type { ReadingTranslationRequest } from "../lib/agentResearchWorkspace";
import type { TranslationPageOptions } from "../lib/documentTranslationSource";
import { translationJobStatus, translationRange, translationSession, translationTargetPage } from "../lib/documentTranslationJobs";
import { originalTranslationPassage, translationHitKey, type PassageSelection, type TranslationHit } from "../lib/documentTranslationSearch";
import { TranslationSearch } from "./TranslationSearch";
import { translationPagesComplete, type DocumentTranslation, type TranslationJob } from "../lib/projectLiterature";
import type { AiSettings } from "../types";
import type { GlossaryTerm, ReadingSection } from "../lib/documentSections";
import { WorkbenchSideSheet } from "./WorkbenchSideSheet";

export type DocumentTranslationConfig = {
  projectId: string;
  settings: AiSettings;
  saved: Record<string, DocumentTranslation[]>;
  save: (translation: DocumentTranslation) => Promise<void>;
  glossary?: GlossaryTerm[];
  changeGlossary?: (change: (terms: GlossaryTerm[]) => GlossaryTerm[]) => Promise<void>;
  jobs?: TranslationJob[];
  saveJob?: (job: TranslationJob) => Promise<void>;
};

const statusLabels = { running: "翻译中", interrupted: "上次中断", paused: "已暂停", cancelled: "已取消", completed: "已完成", failed: "有失败页" };

function matchesPreview(preview: DocumentPageText, source: DocumentPageText) {
  return preview.documentVersionId === source.documentVersionId && preview.documentSha256 === source.documentSha256
    && preview.pageIndex === source.pageIndex && preview.sourceKind === source.sourceKind && preview.textSha256 === source.textSha256;
}

function OcrSources({ job }: { job: TranslationJob }) {
  if (!job.ocrPages?.length) return null;
  return <details className="text-sm"><summary>使用 OCR 原文的页面（{job.ocrPages.length}）</summary>
    <p className="break-words">{job.ocrPages.join("、")}</p></details>;
}

export type OpenTranslation = (job: TranslationJob, page: number) => void;

export function TranslationJobActions({ job, onOpen }: { job: TranslationJob; onOpen: OpenTranslation }) {
  const page = translationTargetPage(job);
  const completed = translationJobStatus(job) === "completed";
  return <div className="space-y-1 text-sm">
    <button type="button" className="secondary-action" onClick={() => onOpen(job, page)}>
      {job.prepareOnly ? `打开第 ${page} 页原文` : completed ? `打开第 ${page} 页译文` : `到第 ${page} 页查看续做选项`}
    </button>
    <OcrSources job={job} />
    {!!job.failed.length && <details>
      <summary>失败页与原因（{job.failed.length}）</summary>
      {job.failed.map(failure => <div key={failure.page} className="flex flex-wrap items-center gap-2 py-1">
        <button type="button" className="secondary-action" onClick={() => onOpen(job, failure.page)}>查看第 {failure.page} 页</button>
        <span className="break-words">{failure.reason}</span>
      </div>)}
    </details>}
  </div>;
}

export function TranslationTaskList({ jobs, onOpen, resumeOnly = false }: { jobs?: TranslationJob[]; onOpen: OpenTranslation; resumeOnly?: boolean }) {
  const [limit, setLimit] = useState(resumeOnly ? 3 : 10);
  const items = useMemo(() => (jobs ?? []).filter(job => !job.prepareOnly &&
    (!resumeOnly || ["paused", "interrupted", "failed"].includes(translationJobStatus(job)))), [jobs, resumeOnly]);
  if (!items.length) return null;
  const title = resumeOnly ? "待继续的翻译" : "文献翻译任务";
  return <details className="panel-card space-y-2 p-3" aria-label={resumeOnly ? title : "课题文献翻译任务"} open={resumeOnly || undefined}>
    <summary>{title}（{items.length}）</summary>
    {items.slice(0, limit).map(job => <div key={job.id} className="space-y-1 border-t border-line/30 py-2">
      <strong>{job.title}</strong>
      <p>{translationRange(job)} · {statusLabels[translationJobStatus(job)]} · 完成 {job.finished.length}/{job.pages.length} 页</p>
      {job.selection && <p>{job.selection.quote.slice(0, 100)}</p>}
      <p className="text-sm text-ink/60">{job.provider} · {job.model}</p>
      <TranslationJobActions job={job} onOpen={onOpen} />
    </div>)}
    {items.length > limit && <button type="button" className="secondary-action" onClick={() => setLimit(value => value + 10)}>显示更多翻译任务</button>}
  </details>;
}

export function DocumentTranslationPanel({ open, onOpenChange, parallel, config, versionId, paperId, title, page, pageCount, loadPage, preparePage, preparingReader, onGoToPage, sections = [], onOriginal, originalEvidence, initialJobId, selectedAnchor, initialRequest }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  parallel?: { open: boolean; setOpen: (open: boolean) => void };
  config: DocumentTranslationConfig;
  versionId: string;
  paperId?: string; title?: string;
  initialJobId?: string;
  initialRequest?: ReadingTranslationRequest;
  selectedAnchor?: DocumentEvidenceAnchor;
  page: number;
  pageCount: number;
  loadPage: (pageNumber: number) => Promise<DocumentPageText>;
  preparePage?: (pageNumber: number, options: TranslationPageOptions) => Promise<DocumentPageText>;
  preparingReader?: boolean;
  onGoToPage: (pageNumber: number) => void;
  sections?: ReadingSection[];
  onOriginal?: (page: DocumentPageText, start: number, original: string, action: "locate" | "select", signal: AbortSignal) => Promise<void>;
  originalEvidence?: { label: string; title: string; save: (page: DocumentPageText, start: number, original: string) => Promise<boolean> };
}) {
  const requested = initialRequest?.versionId === versionId && initialRequest.paperId === paperId ? initialRequest : undefined;
  const selection = selectedAnchor?.documentVersionId === versionId ? selectedAnchor
    : requested?.range === "selection" ? requested.anchor : undefined;
  const [range, setRange] = useState<"selection" | "page" | "range" | "all" | "section">(
    selection ? "selection" : requested?.range === "all" ? "all" : requested?.range === "page" ? "range" : "page");
  useEffect(() => { if (selection) setRange("selection"); else setRange((r) => r === "selection" ? "page" : r); }, [selection]);
  const [sectionId, setSectionId] = useState("");
  const [term, setTerm] = useState({ original: "", translated: "" });
  const [locateError, setLocateError] = useState("");
  const originalRequest = useRef<AbortController | null>(null);
  const [readingOriginal, setReadingOriginal] = useState(false);
  const [savedPart, setSavedPart] = useState("");
  const [locatedPart, setLocatedPart] = useState("");
  const [excerpt, setExcerpt] = useState<{ key: string; start: number; text: string }>();
  const [expandedTranslations, setExpandedTranslations] = useState<Record<string, boolean>>({});
  const parallelPage = parallel?.open && !open ? page : undefined;
  const parallelText = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (parallelText.current) parallelText.current.scrollTop = 0;
  }, [page]);
  useEffect(() => {
    setReadingOriginal(false); setSavedPart(""); setLocatedPart(""); setLocateError(""); setExcerpt(undefined);
    return () => { originalRequest.current?.abort(); originalRequest.current = null; };
  }, [open, parallelPage, versionId]);
  const [first, setFirst] = useState(String(requested?.page ?? page));
  const [last, setLast] = useState(String(requested?.page ?? page));
  const [progress, setProgress] = useState("");
  const [lastAttempt, setLastAttempt] = useState<TranslationJob>();
  const [busy, setBusy] = useState(false);
  const current = useRef<TranslationRun | null>(null);
  const initialJobElement = useRef<HTMLDetailsElement | null>(null);
  const [recognizeScans, setRecognizeScans] = useState(true);
  const [retryRecognition, setRetryRecognition] = useState<Record<string, boolean>>({});
  const previewRequest = useRef<AbortController | null>(null);
  const [previewInput, setPreviewInput] = useState<string>();
  const [preview, setPreview] = useState<DocumentPageText>();
  const [previewProgress, setPreviewProgress] = useState("");
  const [previewError, setPreviewError] = useState("");
  const configRef = useRef(config);
  configRef.current = config;
  const saved = config.saved[versionId];
  const byPage = useMemo(() => {
    const result = new Map<number, DocumentTranslation[]>();
    for (const item of saved ?? []) {
      if (item.versionId !== versionId || (item.paperId && paperId && item.paperId !== paperId)
        || !Number.isInteger(item.page) || item.page < 1 || item.page > pageCount) continue;
      const entries = result.get(item.page) ?? [];
      entries.push(item);
      result.set(item.page, entries);
    }
    for (const entries of result.values()) entries.sort((a, b) =>
      Number(!!a.selectionId) - Number(!!b.selectionId) || (a.parts[0]?.startOffsetUtf16 ?? 0) - (b.parts[0]?.startOffsetUtf16 ?? 0));
    return result;
  }, [saved, versionId, paperId, pageCount]);
  const translatedPages = useMemo(() => [...byPage.keys()].sort((a, b) => a - b), [byPage]);
  const orderedTranslations = useMemo(() => translatedPages.flatMap(number => byPage.get(number)!), [byPage, translatedPages]);
  const pageTranslations = byPage.get(page);

  useEffect(() => () => stopTranslation(current.current, "interrupted"), []);
  const initialJobAvailable = config.jobs?.some(job => job.id === initialJobId && job.versionId === versionId && job.paperId === paperId);
  useEffect(() => {
    if (!open || !initialJobAvailable) return;
    const frame = requestAnimationFrame(() => initialJobElement.current?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [initialJobAvailable, initialJobId, open]);

  const section = sections.find((entry) => entry.id === sectionId) ?? [...sections].reverse().find((entry) => entry.first <= page && page <= entry.last) ?? sections[0];
  const from = range === "selection" ? (selection?.pageIndex ?? -1) + 1 : range === "section" ? section?.first ?? 0 : range === "all" ? 1 : range === "page" ? page : Number(first);
  const to = range === "selection" ? from : range === "section" ? section?.last ?? 0 : range === "all" ? pageCount : range === "page" ? page : Number(last);
  const validRange = Number.isInteger(from) && Number.isInteger(to) && from >= 1 && from <= to && to <= pageCount;
  const previewNumber = Number(previewInput ?? from);
  const validPreview = validRange && Number.isInteger(previewNumber) && previewNumber >= from && previewNumber <= to;
  const previewKey = preview && `preview:${preview.documentVersionId}:${preview.pageIndex}:${preview.sourceKind}:${preview.textSha256}`;
  const previewSelection = previewKey && excerpt?.key === previewKey ? excerpt : undefined;
  const { settings } = config;
  const provider = settings.customProviderName || settings.provider;
  const credentialReady = Boolean(settings.apiCredentialConfigured || settings.useEnvKey || settings.manualApiKey.trim());
  const processing = config.jobs?.some(job => job.versionId === versionId && job.batchId && translationJobStatus(job) === "running");
  const canTranslate = !busy && !processing && !previewProgress && !preparingReader && credentialReady && !!settings.model.trim();
  const retryScans = (job: TranslationJob) => retryRecognition[job.id] ?? job.recognizeScans ?? false;

  useEffect(() => setPreviewInput(undefined), [open, versionId, range, from, to]);
  useEffect(() => {
    setPreview(undefined); setPreviewProgress(""); setPreviewError("");
    setExcerpt(value => value?.key.startsWith("preview:") ? undefined : value);
    return () => {
      previewRequest.current?.abort();
      previewRequest.current = null;
    };
  }, [open, versionId, from, to, range, previewNumber, recognizeScans]);

  async function previewPage(action: "read" | "locate" | "save" | "select" = "read") {
    if (!preparePage || current.current || previewRequest.current || !validPreview || range === "selection") return;
    if (action !== "read" && !previewSelection) return;
    const request = new AbortController();
    previewRequest.current = request;
    if (action === "read") {
      setPreview(undefined);
      setExcerpt(undefined);
    }
    setSavedPart(""); setPreviewProgress(`正在读取第 ${previewNumber} 页`); setPreviewError("");
    try {
      const source = await preparePage(previewNumber, { recognizeScans: action === "read" && recognizeScans, signal: request.signal, onProgress: message => {
        if (!request.signal.aborted) setPreviewProgress(message);
      } });
      if (request.signal.aborted) return;
      if (action === "read") {
        setPreview(source);
        return;
      }
      if (!preview || !previewSelection || !matchesPreview(preview, source)
        || source.text.slice(previewSelection.start, previewSelection.start + previewSelection.text.length) !== previewSelection.text) {
        throw Error("选中的原文已变化，请重新预览并选取。");
      }
      const { start, text, key } = previewSelection;
      if (action === "save") {
        if (await originalEvidence?.save(source, start, text) && !request.signal.aborted) setSavedPart(key);
      } else {
        await onOriginal?.(source, start, text, action, request.signal);
      }
    } catch (error) {
      if (!request.signal.aborted) setPreviewError(error instanceof Error ? error.message : String(error));
    } finally {
      if (previewRequest.current === request) { previewRequest.current = null; setPreviewProgress(""); }
    }
  }

  function retrySourceOption(job: TranslationJob) {
    if (!preparePage || job.selection) return null;
    return <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={retryScans(job)} disabled={busy} onChange={e => {
        const checked = e.target.checked;
        setRetryRecognition(values => ({ ...values, [job.id]: checked }));
      }} />续做时在本机识别扫描页
    </label>;
  }

  async function translate(pages: Iterable<number>, previous?: TranslationJob, anchor?: DocumentEvidenceAnchor) {
    if (current.current || previewRequest.current || !canTranslate) return;
    const run: TranslationRun = { controller: new AbortController() };
    const { signal } = run.controller;
    current.current = run;
    setBusy(true);
    const finished = new Set(previous?.finished ?? []);
    const list = [...new Set(pages)].filter(n => !finished.has(n));
    const errors = new Map(previous?.failed.map((entry) => [entry.page, entry.reason]));
    const ocrPages = new Set(previous?.ocrPages);
    const selected = previous?.selection ?? anchor;
    const allowOcr = !!preparePage && !selected && (previous ? retryScans(previous) : recognizeScans);
    const job: TranslationJob = { id: previous?.id ?? crypto.randomUUID(), versionId, paperId: paperId ?? "", title: title || versionId, provider, model: settings.model, selection: selected,
      batchId: previous?.batchId, documentSha256: previous?.documentSha256, versionLabel: previous?.versionLabel,
      rangeLabel: previous ? previous.rangeLabel : range === "section" ? section?.title : range === "all" ? "全文" : undefined,
      recognizeScans: allowOcr,
      pages: previous?.pages ?? list, finished: [], failed: [], session: translationSession, startedAt: previous?.startedAt ?? Date.now(), updatedAt: Date.now(), status: "running" };
    const persist = async (status: TranslationJob["status"]) => {
      const snapshot = { ...job, status, updatedAt: Date.now(), finished: [...finished],
        ocrPages: [...ocrPages].sort((a, b) => a - b),
        failed: [...errors].map(([page, reason]) => ({ page, reason })) };
      setLastAttempt(snapshot);
      if (paperId && config.saveJob) await config.saveJob(snapshot);
    };
    try {
      await persist("running");
      for (const pageNumber of list) {
        if (signal.aborted) break;
        setProgress(`正在处理第 ${pageNumber} 页`);
        try {
          const source = !selected && preparePage
            ? await preparePage(pageNumber, { recognizeScans: allowOcr, signal, onProgress: message => {
              if (!signal.aborted) setProgress(message);
            } }) : await loadPage(pageNumber);
          if (signal.aborted) break;
          if (source.documentVersionId !== versionId || source.pageIndex !== pageNumber - 1 ||
            (job.documentSha256 && source.documentSha256 !== job.documentSha256)) {
            throw new Error("读取的 PDF 版本或页码与选定范围不同。");
          }
          if (!previous && !selected && preview?.pageIndex === source.pageIndex && !matchesPreview(preview, source)) {
            throw Error("本页文字已变化，请重新预览后再翻译。");
          }
          if (source.sourceKind === "ocr") ocrPages.add(pageNumber);
          else ocrPages.delete(pageNumber);
          await translateDocumentPage({ ...config, saved: configRef.current.saved }, run, source,
            { paperId, title, versionId, pageNumber }, setProgress, selected);
          finished.add(pageNumber);
          errors.delete(pageNumber);
        } catch (failure) {
          if (!signal.aborted) {
            const reason = failure instanceof Error ? failure.message : String(failure);
            errors.set(pageNumber, reason);
          }
        }
        if (!signal.aborted) await persist("running");
      }
      const complete = translationPagesComplete(job.pages, finished, errors.size);
      await persist(complete ? "completed" : run.stopped ?? (errors.size ? "failed" : "paused"));
      setProgress(signal.aborted && !complete ? "翻译已停止，已完成页面可继续阅读。" : `已完成 ${finished.size}/${job.pages.length} 页，失败 ${errors.size} 页。`);
    } catch (e) {
      setProgress(`翻译任务写入失败：${e instanceof Error ? e.message : String(e)}`);
    } finally {
      current.current = null;
      setBusy(false);
    }
  }

  function* selectedPages() {
    for (let number = from; number <= to; number += 1) yield number;
  }

  function selectOriginal(element: HTMLElement, key: string) {
    const selection = element.ownerDocument.getSelection();
    const range = selection?.rangeCount === 1 ? selection.getRangeAt(0) : undefined;
    const text = range?.toString() ?? "";
    setSavedPart("");
    setExcerpt(range && text.trim() && range.startContainer === element.firstChild && range.endContainer === element.firstChild
      ? { key, start: range.startOffset, text } : undefined);
  }

  async function readPassage(hit: TranslationHit, selection: PassageSelection | undefined, signal: AbortSignal) {
    if (hit.translation.versionId !== versionId) throw Error("当前 PDF 版本与译文不符，请重新打开译文。");
    const source = await loadPage(hit.translation.page);
    signal.throwIfAborted();
    return { source, ...originalTranslationPassage({ ...hit, paperId: paperId ?? hit.paperId }, source, config.jobs, selection) };
  }

  async function locatePassage(hit: TranslationHit, selection: PassageSelection | undefined, signal: AbortSignal) {
    if (!onOriginal) { onGoToPage(hit.translation.page); return; }
    const { source, start, text } = await readPassage(hit, selection, signal);
    await onOriginal(source, start, text, "locate", signal);
    if (!signal.aborted) setLocatedPart(translationHitKey(hit));
  }

  async function savePassage(hit: TranslationHit, selection: PassageSelection | undefined, signal: AbortSignal) {
    const { source, start, text } = await readPassage(hit, selection, signal);
    if (!await originalEvidence?.save(source, start, text)) throw Error("原文未保存，请稍后重试。");
  }

  async function useOriginal(translation: DocumentTranslation, index: number, action: "locate" | "save") {
    if (originalRequest.current) return;
    const hit = { translation, index }, key = translationHitKey(hit);
    const operation = new AbortController();
    originalRequest.current = operation;
    setReadingOriginal(true); setLocateError(""); setSavedPart("");
    try {
      if (action === "save") {
        await savePassage(hit, excerpt?.key === key ? excerpt : undefined, operation.signal);
        if (!operation.signal.aborted) setSavedPart(key);
      } else {
        await locatePassage(hit, undefined, operation.signal);
      }
    } catch (failure) {
      if (!operation.signal.aborted) setLocateError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (originalRequest.current === operation) { originalRequest.current = null; setReadingOriginal(false); }
    }
  }

  function renderPart(translation: DocumentTranslation, index: number, besidePdf: boolean) {
    const part = translation.parts[index], key = translationHitKey({ translation, index });
    const original = <p className="whitespace-pre-wrap break-words select-text"
      onPointerUp={originalEvidence && (e => selectOriginal(e.currentTarget, key))}
      onKeyUp={originalEvidence && (e => selectOriginal(e.currentTarget, key))}>{part.original}</p>;
    const translated = <button type="button" className="whitespace-pre-wrap break-words text-left underline-offset-2 hover:underline"
      disabled={readingOriginal} aria-current={locatedPart === key ? "location" : undefined}
      title={`在第 ${translation.page} 页定位原段`} onClick={() => void useOriginal(translation, index, "locate")}>{part.translated}</button>;
    const actions = originalEvidence && part.original.trim() && <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
      <button type="button" className="secondary-action" disabled={readingOriginal} title={originalEvidence.title}
        onClick={() => void useOriginal(translation, index, "save")}>{originalEvidence.label}</button>
      {excerpt?.key === key && <>
        <small>已选 {Array.from(excerpt.text).length} 个字符</small>
        <button type="button" className="secondary-action" disabled={readingOriginal} onClick={() => {
          setExcerpt(undefined); setSavedPart(""); window.getSelection()?.removeAllRanges();
        }}>改用整段</button>
      </>}
      {savedPart === key && <small role="status">已保存第 {translation.page} 页的原文依据</small>}
    </div>;
    return besidePdf ? <div key={key} className="document-reader-translated-passage">
      {translated}
      <details><summary>{originalEvidence ? "摘取原文" : "查看原文"}</summary>{original}{actions}</details>
    </div> : <div key={key} className="grid gap-2 border-b border-line/30 py-2 sm:grid-cols-2">{original}{translated}{actions}</div>;
  }

  const search = <TranslationSearch pages={orderedTranslations} sections={sections} disabled={readingOriginal}
    onLocate={locatePassage} onSave={originalEvidence && savePassage} saveLabel={originalEvidence?.label} />;
  return <>
    {parallel?.open && <aside className="document-reader-parallel-translation" aria-label="与 PDF 同页的译文" inert={open}>
      <header className="document-reader-parallel-heading">
        <h2>第 {page} 页译文</h2>
        <button type="button" className="secondary-action" aria-label="关闭并排译文" onClick={() => parallel.setOpen(false)}><X size={16} aria-hidden="true" /></button>
      </header>
      <div className="document-reader-parallel-controls">
        {!!translatedPages.length && <label>已译页<select className="field-control" value={pageTranslations ? page : ""}
          onChange={e => onGoToPage(Number(e.target.value))}>
          {!pageTranslations && <option value="" disabled>选择页码</option>}
          {translatedPages.map(p => <option key={p} value={p}>第 {p} 页</option>)}
        </select></label>}
        <button type="button" className="secondary-action" onClick={() => {
          if (!busy) setRange("page");
          onOpenChange(true);
        }}>{busy ? "查看翻译进度" : "翻译范围与任务"}</button>
      </div>
      <div className="document-reader-parallel-text" ref={parallelText}>
        {search}
        <div key={page}>
        {!pageTranslations && <p>{busy ? progress || "正在翻译…" : "本页尚无译文。"}</p>}
        {!open && locateError && <p role="alert">{locateError}</p>}
        {pageTranslations?.map(t => <section key={t.selectionId ?? "page"} aria-label={t.selectionId ? "选段译文" : "整页译文"}>
          {(t.selectionId || pageTranslations.length > 1) && <h3>{t.selectionId ? "选段译文" : "整页译文"}</h3>}
          {t.parts.map((_, index) => renderPart(t, index, true))}
        </section>)}
        </div>
      </div>
    </aside>}
    <WorkbenchSideSheet open={open} onOpenChange={onOpenChange} title="双语阅读"
      description="译文按版本和页码保存，点击译段可定位对应原文。">
      <div className="space-y-3">
        {parallel && (translatedPages.length > 0 || busy) && <button type="button" className="secondary-action" onClick={() => {
          parallel.setOpen(true);
          onOpenChange(false);
        }}>并排阅读译文</button>}
        {open && search}
        <label className="field-label">发送范围
          <select className="field-control" value={range} disabled={busy}
            onChange={(event) => setRange(event.target.value as typeof range)}>
            <option value="page">当前页</option><option value="range">指定页码范围</option><option value="all">全文</option>
            <option value="section" disabled={!sections.length}>章节或已保存的页段</option>
            {selection && <option value="selection">所选原文</option>}
          </select>
        </label>
        {range === "section" && <label className="field-label">选择章节<select className="field-control" disabled={busy}
          value={section?.id ?? ""} onChange={(e) => setSectionId(e.target.value)}>{sections.map((entry) =>
            <option key={entry.id} value={entry.id}>{entry.title} · 第 {entry.first}–{entry.last} 页</option>)}</select></label>}
        {range === "range" && <div className="flex gap-2">
          <label className="field-label">起始页<input type="number" className="field-control" min={1} max={pageCount}
            disabled={busy} value={first} onChange={(event) => setFirst(event.target.value)} /></label>
          <label className="field-label">结束页<input type="number" className="field-control" min={1} max={pageCount}
            disabled={busy} value={last} onChange={(event) => setLast(event.target.value)} /></label>
        </div>}
        {!validRange && !preparingReader && <p role="alert">页码超出范围，请在第 1–{pageCount} 页内选择起止页。</p>}
        {config.changeGlossary && <details><summary>课题术语表（{config.glossary?.length ?? 0}）</summary>
          <fieldset disabled={busy} className="flex flex-wrap items-end gap-2">
            <label className="field-label">原词<input className="field-control" maxLength={100} value={term.original} onChange={(e) => setTerm({ ...term, original: e.target.value })} /></label>
            <label className="field-label">译名<input className="field-control" maxLength={150} value={term.translated} onChange={(e) => setTerm({ ...term, translated: e.target.value })} /></label>
            <button className="secondary-action" disabled={!term.original.trim() || !term.translated.trim()} onClick={() => {
              const entry = { original: term.original.trim(), translated: term.translated.trim() };
              void config.changeGlossary!((list) => [...list.filter((item) => item.original.toLowerCase() !== entry.original.toLowerCase()), entry])
                .then(() => setTerm({ original: "", translated: "" })).catch((e) => setLocateError(String(e)));
            }}>保存术语</button>
          </fieldset>
          {config.glossary?.map((entry) => <div className="flex justify-between" key={entry.original}>{entry.original} · {entry.translated}
            <button disabled={busy} onClick={() => void config.changeGlossary!((list) => list.filter((item) => item.original !== entry.original)).catch((e) => setLocateError(String(e)))}>移除</button></div>)}
        </details>}
        {preparePage && range !== "selection" && <div className="space-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={recognizeScans} disabled={busy} onChange={e => setRecognizeScans(e.target.checked)} />
            在本机识别扫描页
          </label>
          {validRange && <div className="flex flex-wrap items-center gap-2">
            {from !== to && <label className="flex items-center gap-2">预览页
              <input type="number" className="field-control w-24" min={from} max={to} disabled={busy || !!previewProgress}
                value={previewInput ?? from} onChange={event => setPreviewInput(event.target.value)} />
            </label>}
            {previewProgress ? <>
              <span role="status">{previewProgress}</span>
              <button type="button" className="secondary-action" onClick={() => previewRequest.current?.abort()}>停止预览</button>
            </> : validPreview ? <button type="button" className="secondary-action" disabled={busy || preparingReader}
              onClick={() => void previewPage()}>在本机预览第 {previewNumber} 页原文</button> : <span>请输入第 {from}–{to} 页内的页码</span>}
          </div>}
          {previewError && <p role="alert">{previewError}</p>}
          {preview && previewKey && <details open onToggle={event => {
            if (!event.currentTarget.open && previewSelection) setExcerpt(undefined);
          }}><summary>第 {preview.pageIndex + 1} 页 · {preview.sourceKind === "ocr" ? "OCR 原文" : "PDF 原生文字"}</summary>
            <p className="max-h-56 overflow-auto whitespace-pre-wrap break-words select-text"
              onPointerUp={event => selectOriginal(event.currentTarget, previewKey)}
              onKeyUp={event => selectOriginal(event.currentTarget, previewKey)}>{preview.text}</p>
            {previewSelection ? <fieldset className="flex flex-wrap items-center gap-2 py-2" disabled={busy || !!previewProgress}>
              <small>已选 {Array.from(previewSelection.text).length} 个字符</small>
              {onOriginal && <button type="button" className="secondary-action" onClick={() => void previewPage("locate")}>定位原文</button>}
              {originalEvidence && <button type="button" className="secondary-action" onClick={() => void previewPage("save")}>{originalEvidence.label}</button>}
              {onOriginal && <button type="button" className="secondary-action" onClick={() => void previewPage("select")}>将选段设为翻译范围</button>}
              <button type="button" className="secondary-action" onClick={() => {
                setExcerpt(undefined); setSavedPart(""); window.getSelection()?.removeAllRanges();
              }}>取消选取</button>
              {savedPart === previewKey && <small role="status">已保存第 {preview.pageIndex + 1} 页的原文依据</small>}
            </fieldset> : <small>选中原文可定位、保存证据或只翻译选段。</small>}
          </details>}
        </div>}
        <p className="break-words text-sm">供应商 {provider} · 模型 {settings.model} · 地址 {settings.baseUrl}</p>
        {validRange && !previewSelection && (range === "selection" && selection ? <div className="text-sm"><p>发送第 {from} 页选中的 {Array.from(selection.quote).length} 个字符</p>
          <blockquote className="whitespace-pre-wrap">{selection.quote}</blockquote></div> :
          <p className="text-sm">确认后发送当前版本第 {from}{from === to ? "" : `–${to}`} 页的提取文字{preparePage && recognizeScans ? "，含扫描页识别出的文字" : ""}。公式和图表请与原页核对。</p>)}
        {!credentialReady && <p className="text-sm">请在设置中配置模型凭据。</p>}
        {processing && <p role="status">该版本正在批量处理，可在分析流水线查看进度。</p>}
        {!previewSelection && <button className="primary-action" disabled={!validRange || !canTranslate}
          onClick={() => void translate(selectedPages(), undefined, range === "selection" ? selection : undefined)}>确认发送并翻译</button>}
        {busy && <button className="secondary-action ml-2" onClick={() => {
          stopTranslation(current.current, "paused"); setProgress("正在暂停");
        }}>暂停</button>}
        {busy && <button className="secondary-action ml-2" onClick={() => {
          stopTranslation(current.current, "cancelled"); setProgress("正在停止");
        }}>停止</button>}
        {progress && <p role="status">{progress}</p>}
        {locateError && <p role="alert">{locateError}</p>}
        {lastAttempt?.failed.map((failure) => <p key={failure.page} role="alert">第 {failure.page} 页：{failure.reason}</p>)}
        {(!config.saveJob || !paperId) && !busy && credentialReady && lastAttempt && lastAttempt.failed.length > 0 && <>
          {retrySourceOption(lastAttempt)}
          <button className="secondary-action" disabled={!canTranslate}
          onClick={() => void translate(lastAttempt.failed.map((item) => item.page), lastAttempt)}>
          {lastAttempt.selection ? "重试原选段" : "只重试以上失败页"}</button></>}
        {config.jobs?.filter((j) => !j.prepareOnly && j.versionId === versionId && (!paperId || j.paperId === paperId)).map((job) => {
          const status = translationJobStatus(job);
          return <details key={job.id} ref={job.id === initialJobId ? initialJobElement : undefined} open={job.id === initialJobId || undefined}>
            <summary>{statusLabels[status]} · {translationRange(job)} · {job.model}</summary>
            <p>{job.provider} · 已完成 {job.finished.length}/{job.pages.length} 页</p>
            {job.selection && <blockquote className="whitespace-pre-wrap">{job.selection.quote}</blockquote>}
            <OcrSources job={job} />
            {status !== "completed" && status !== "running" && retrySourceOption(job)}
            {job.failed.map((f) => <div key={f.page} className="flex flex-wrap items-center gap-2"><p>第 {f.page} 页 · {f.reason}</p>
              {job.failed.length > 1 && !job.selection && status !== "running" && <button type="button" className="secondary-action" disabled={!canTranslate}
                onClick={() => void translate([f.page], job)}>只重试第 {f.page} 页</button>}
            </div>)}
            {status !== "completed" && status !== "running" && <button className="secondary-action" disabled={!canTranslate}
              onClick={() => void translate(job.pages.filter((p) => !job.finished.includes(p)), job)}>继续未完成页</button>}
            {job.failed.length > 0 && status !== "running" && <button className="secondary-action" disabled={!canTranslate}
              onClick={() => void translate(job.failed.map((f) => f.page), job)}>{job.selection ? "重试原选段" : "只重试失败页"}</button>}
          </details>;
        })}
        {originalEvidence && !!config.saved[versionId]?.length && <p className="text-sm text-ink/60">可保存整段原文，也可在原文中选取要引用的文字。</p>}
        {open && orderedTranslations.map((translation) => {
          const id = `${translation.versionId}:${translation.page}:${translation.selectionId ?? "page"}`;
          const expanded = expandedTranslations[id] ?? (translation.page === page);
          return <details key={id} open={expanded} className="border-t border-line/40 pt-2" onToggle={event => {
            const next = event.currentTarget.open;
            if (next !== expanded) setExpandedTranslations(values => ({ ...values, [id]: next }));
          }}>
            <summary className="cursor-pointer">第 {translation.page} 页{translation.selectionId ? "选段译文" : "译文"}</summary>
            {expanded && translation.parts.map((_, index) => renderPart(translation, index, false))}
          </details>;
        })}
      </div>
    </WorkbenchSideSheet>
  </>;
}
