import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { changeProjectLiterature, getResearchRestoreRevision, saveProjectTaskLog, subscribeToResearchRestore } from "../data/researchStore";
import { agentResearchWorkspaceKey } from "../lib/agentResearchWorkspace";
import { createProcessingJobs, documentTranslationConfig, inspectProcessingFile, previewProcessingFiles, processDocument, processingRange,
  type DocumentTools, type ProcessingChoice, type ProcessingFile, type ProcessingPreview } from "../lib/documentProcessing";
import { sectionLabels, type ResearchSection } from "../lib/documentSections";
import { translationJobStatus, translationLogFields, translationRange, translationSession } from "../lib/documentTranslationJobs";
import { stopTranslation, type TranslationRun } from "../lib/translateDocumentPage";
import type { TranslationJob } from "../lib/projectLiterature";
import type { AiSettings, Paper } from "../types";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { TranslationJobActions, type OpenTranslation } from "./DocumentTranslationPanel";

function canSend(settings: AiSettings) {
  return !!(settings.model.trim() && (settings.apiCredentialConfigured || settings.useEnvKey || settings.manualApiKey?.trim()));
}

export function useDocumentProcessing(literature: ProjectLiteratureState, projectId: string, settings: AiSettings | undefined, tools: DocumentTools) {
  const config = settings && documentTranslationConfig(literature, projectId, settings);
  const [active, setActive] = useState(""), [progress, setProgress] = useState(""), [error, setError] = useState("");
  const running = useRef<TranslationRun | null>(null);
  const scope = JSON.stringify([projectId, settings?.databaseDir, settings?.provider, settings?.customProviderName, settings?.model, settings?.baseUrl]);
  useLayoutEffect(() => {
    function stop() {
      stopTranslation(running.current, "interrupted");
      running.current = null;
      setActive(""); setProgress(""); setError("");
    }
    const unsubscribe = subscribeToResearchRestore(stop);
    return () => { unsubscribe(); stop(); };
  }, [scope]);

  async function start(jobs: TranslationJob[], mode: "create" | "resume" | "failed") {
    const batchId = jobs[0]?.batchId;
    if (!config || !batchId || running.current || !jobs.every(job => job.batchId === batchId)) return;
    if (jobs.some(job => !job.prepareOnly && (!canSend(config.settings) || job.model !== config.settings.model ||
      job.provider !== (config.settings.customProviderName || config.settings.provider)))) {
      setError("请在设置中确认本批使用的模型，或用当前模型重新建立批次。");
      return;
    }
    const run: TranslationRun = { controller: new AbortController() };
    const revision = getResearchRestoreRevision(), ids = new Set(jobs.map(job => job.id));
    const libraryKey = agentResearchWorkspaceKey(config.settings.databaseDir, projectId);
    const reserved = jobs.map(job => ({ ...job, status: "running" as const, session: translationSession, updatedAt: Date.now() }));
    let claimed = false;
    running.current = run;
    setActive(batchId); setProgress("正在准备文献"); setError("");
    try {
      const latest = await literature.update(current => {
        run.controller.signal.throwIfAborted();
        const prior = current.translationJobs ?? [];
        if (prior.some(item => translationJobStatus(item) === "running" && jobs.some(job => job.versionId === item.versionId))) {
          throw Error("所选版本已有任务在处理，请等待完成后再继续。");
        }
        if (mode !== "create" && jobs.some(job => !prior.some(item => item.id === job.id && item.updatedAt === job.updatedAt &&
          item.batchId === batchId && item.versionId === job.versionId && item.documentSha256 === job.documentSha256))) {
          throw Error("批次进度已变化，请按最新进度继续。");
        }
        return { ...current, translationJobs: [...reserved, ...prior.filter(job => !ids.has(job.id))] };
      });
      claimed = true;
      const currentConfig = { ...config, saved: latest.translations ?? {}, glossary: latest.glossary };
      for (const [index, job] of reserved.entries()) {
        if (run.controller.signal.aborted || revision !== getResearchRestoreRevision()) break;
        await processDocument(job, currentConfig, tools, run, mode === "failed", message => {
          if (running.current === run) setProgress(`${index + 1}/${jobs.length} · ${job.title} · ${message}`);
        });
      }
    } catch (failure) {
      if (running.current === run && !run.controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (claimed && revision === getResearchRestoreRevision()) {
        try {
          const settled: TranslationJob[] = [];
          const release = (current: NonNullable<ProjectLiteratureState["data"]>) => {
            const translationJobs = current.translationJobs?.map(job => {
              if (!ids.has(job.id) || job.batchId !== batchId || job.session !== translationSession || job.status !== "running") return job;
              const stopped: TranslationJob = { ...job, status: run.stopped ?? "interrupted", updatedAt: Date.now() };
              settled.push(stopped);
              return stopped;
            });
            return settled.length ? { ...current, translationJobs } : current;
          };
          if (running.current === run) await literature.update(release);
          else await changeProjectLiterature(projectId, libraryKey, release, revision);
          for (const job of settled) await saveProjectTaskLog(projectId, { id: job.id, ...translationLogFields(job) });
        } catch (failure) {
          if (running.current === run) setError(failure instanceof Error ? failure.message : String(failure));
        }
      }
      if (running.current === run) {
        running.current = null; setActive(""); setProgress("");
      }
    }
  }
  return { config, tools, active, progress, error, start, readingMarks: literature.data?.readingMarks,
    stop: (reason: "paused" | "cancelled") => stopTranslation(running.current, reason) };
}

export type DocumentProcessing = ReturnType<typeof useDocumentProcessing>;

export function BatchDocumentPanel({ papers, runner, initialMode }: { papers: Paper[]; runner: DocumentProcessing; initialMode?: "translate" | "prepare" }) {
  const [preview, setPreview] = useState<ProcessingPreview>();
  const [skip, setSkip] = useState<string[]>([]);
  const [count, setCount] = useState<number>(), [error, setError] = useState("");
  const [prepareOnly, setPrepareOnly] = useState(initialMode !== "translate"), [ocr, setOcr] = useState(true);
  const [first, setFirst] = useState("1"), [last, setLast] = useState("");
  const [kind, setKind] = useState<ResearchSection | "">("");
  const [choices, setChoices] = useState<Record<string, ProcessingChoice | undefined>>({});
  const [switching, setSwitching] = useState("");
  const operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);
  const { config, tools } = runner;
  if (!config || !papers.length) return null;
  const { settings, projectId } = config;
  const provider = settings.customProviderName || settings.provider;
  const from = Number(first), to = last.trim() ? Number(last) : undefined;
  const rows = (preview?.files ?? []).map(file => {
    const marks = runner.readingMarks?.[file.versionId];
    const bookmarks = marks && (!marks.progress || (marks.progress.paperId === file.paperId && marks.progress.sha256 === file.sha256))
      ? marks.bookmarks : [];
    const document = bookmarks.length ? { ...file, sections: [...file.sections, ...bookmarks] } : file;
    const choice = choices[file.versionId];
    return { file: document, choice, range: processingRange(document, from, to, kind, choice), included: !skip.includes(file.paperId) };
  });
  const selected = rows.flatMap(({ file, range, included }) => included && typeof range !== "string" ? [{ ...file, range }] : []);
  const unresolved = rows.filter(row => row.included && typeof row.range === "string" && (row.choice || kind || from <= row.file.pageCount)).length;
  const total = selected.reduce((sum, file) => sum + file.range.last - file.range.first + 1, 0);
  function choose(versionId: string, value?: ProcessingChoice) {
    setChoices(current => ({ ...current, [versionId]: value }));
  }
  async function switchVersion(file: ProcessingFile, id: string) {
    const requested = file.versions.find(v => v.id === id);
    if (!requested || operation.current || id === file.versionId) return;
    const controller = new AbortController();
    operation.current = controller;
    setSwitching(file.paperId); setError("");
    try {
      const next = await inspectProcessingFile({ id: file.paperId, title: file.title }, projectId, settings.databaseDir, tools, controller.signal, requested);
      controller.signal.throwIfAborted();
      setPreview(previous => previous && { ...previous, files: previous.files.map(item => item.paperId === file.paperId ? next : item) });
      choose(next.versionId);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally { operation.current = null; setSwitching(""); }
  }
  async function inspect() {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setCount(0); setSkip([]); setChoices({}); setError(""); setPreview(undefined);
    try {
      const result = await previewProcessingFiles(papers, projectId, settings.databaseDir, tools, controller.signal, setCount);
      if (!controller.signal.aborted) setPreview(result);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally { operation.current = null; setCount(undefined); }
  }
  return <details className="panel-card space-y-3 p-4" aria-label="批量提取与翻译" open={!!initialMode || undefined}>
    <summary>批量提取文字、识别扫描页或翻译（已选 {papers.length} 篇）</summary>
    <button className="secondary-action" type="button" disabled={count !== undefined || !!switching || !!runner.active} onClick={() => void inspect()}>
      {count !== undefined ? `核对中 ${count}/${papers.length}` : "核对默认 PDF 版本与页数"}
    </button>
    {(count !== undefined || switching) && <button type="button" className="secondary-action" onClick={() => operation.current?.abort()}>停止核对</button>}
    {error && <p role="alert">{error}</p>}
    {!!preview?.missing.length && <details><summary>暂时无法处理（{preview.missing.length}）</summary>
      {preview.missing.map((row, i) => <p key={i}>{row.title} · {row.reason}</p>)}</details>}
    {!!preview?.files.length && <fieldset disabled={!!runner.active || !!switching} className="space-y-2 text-sm">
      <div className="flex flex-wrap items-end gap-2">
        <label className="field-label">处理方式<select className="field-control" value={prepareOnly ? "prepare" : "translate"}
          onChange={e => setPrepareOnly(e.target.value === "prepare")}>
          <option value="prepare">仅在本机提取文字</option><option value="translate">提取文字并翻译</option>
        </select></label>
        <label className="field-label">批量范围<select className="field-control" value={kind} onChange={e => setKind(e.target.value as ResearchSection | "")}>
          <option value="">按页码</option>{Object.entries(sectionLabels).map(([value, label]) =>
            <option value={value} key={value}>按章节 · {label}</option>)}</select></label>
        {!kind && <>
          <label className="field-label">每篇起始页<input className="field-control w-24" type="number" min={1} value={first} onChange={e => setFirst(e.target.value)} /></label>
          <label className="field-label">截止页<input className="field-control w-28" type="number" min={1} placeholder="至末页" value={last} onChange={e => setLast(e.target.value)} /></label>
        </>}
        {Object.values(choices).some(Boolean) && <button type="button" className="secondary-action" onClick={() => setChoices({})}>全部使用批量范围</button>}
        <label><input type="checkbox" checked={ocr} onChange={e => setOcr(e.target.checked)} /> 在本机识别扫描页</label>
      </div>
      <div className="max-h-80 space-y-2 overflow-y-auto">
        {rows.map(({ file, choice, range, included }) => <div key={file.paperId} className="space-y-1 border-t border-line/30 py-2">
          <label className="block break-words">
            <input type="checkbox" checked={included} onChange={e => setSkip(e.target.checked
              ? skip.filter(id => id !== file.paperId) : [...skip, file.paperId])} /> {file.title} · {file.label} · 共 {file.pageCount} 页
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {file.versions.length > 1 && <select className="field-control max-w-72" aria-label={`${file.title}的处理版本`} value={file.versionId}
              onChange={e => void switchVersion(file, e.target.value)}>
              {file.versions.map(v => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>}
            <select className="field-control max-w-60" aria-label={`${file.title}的处理范围`} disabled={!included}
              value={choice?.mode === "section" ? `section:${choice.id}` : choice?.mode ?? ""} onChange={event => {
                const mode = event.target.value;
                if (!mode) choose(file.versionId);
                else if (mode === "all") choose(file.versionId, { mode: "all" });
                else if (mode === "custom") choose(file.versionId, { mode, first: "1", last: "" });
                else choose(file.versionId, { mode: "section", id: mode.slice("section:".length) });
              }}>
              <option value="">使用批量范围</option><option value="all">本篇全文</option><option value="custom">本篇指定页码</option>
              {file.sections.map(section => <option key={section.id} value={`section:${section.id}`}>
                {section.title} · 第 {section.first}–{section.last} 页</option>)}
            </select>
            {choice?.mode === "custom" && <>{(["first", "last"] as const).map(part =>
              <input key={part} type="number" className="field-control w-24" min={1} max={file.pageCount} value={choice[part]}
                disabled={!included} placeholder={part === "last" ? "至末页" : "起始页"} aria-label={`${file.title}的${part === "first" ? "起始页" : "截止页"}`}
                onChange={event => choose(file.versionId, { ...choice, [part]: event.target.value })} />)}</>}
            {switching === file.paperId ? <span role="status">正在读取所选版本…</span> : included && (typeof range === "string"
              ? <span className="text-amber">{range}</span>
              : <span>{range.label && `${range.label} · `}第 {range.first}–{range.last} 页</span>)}
          </div>
        </div>)}
      </div>
      {!!unresolved && <p className="text-amber">有 {unresolved} 篇待指定范围，可调整本篇页码或取消勾选。</p>}
      <p>{selected.length} 篇 · 共 {total} 页。每份 PDF 在本机按文件解析，扫描识别和翻译按所选页处理。</p>
      {!prepareOnly && <p>{canSend(settings) ? `将所选页原文和命中的课题术语发给 ${provider} · ${settings.model}。已有相同译文的页面将复用。` : "请在设置中配置翻译模型和凭据。"}</p>}
      <button type="button" className="primary-action" disabled={!total || !!unresolved || (!prepareOnly && !canSend(settings))}
        onClick={() => void runner.start(createProcessingJobs(selected, config, from, to, prepareOnly, ocr), "create")}>
        {prepareOnly ? "开始本机处理" : "确认发送并批量翻译"}
      </button>
    </fieldset>}
    <BatchDocumentTasks runner={runner} compact />
  </details>;
}

export function BatchDocumentTasks({ runner, onOpen, compact }: { runner: DocumentProcessing; onOpen?: OpenTranslation; compact?: boolean }) {
  const groups = new Map<string, TranslationJob[]>();
  for (const job of runner.config?.jobs ?? []) {
    if (!job.batchId) continue;
    const group = groups.get(job.batchId) ?? [];
    group.push(job);
    groups.set(job.batchId, group);
  }
  if (!groups.size && !runner.error && !runner.active) return null;
  const rows = [...groups].sort((a, b) => b[1][0].updatedAt - a[1][0].updatedAt);
  return <section className={compact ? "space-y-2" : "panel-card space-y-2 p-4"} aria-label="批量文档任务">
    {!compact && <h3 className="panel-title">批量文档任务</h3>}
    {runner.error && <p role="alert">{runner.error}</p>}
    {runner.active && <div className="flex flex-wrap items-center gap-2">
      <p role="status">{runner.progress}</p>
      <button type="button" className="secondary-action" onClick={() => runner.stop("paused")}>暂停批次</button>
      <button type="button" className="secondary-action" onClick={() => runner.stop("cancelled")}>取消批次</button>
    </div>}
    {(compact ? rows.slice(0, 1) : rows).map(([id, jobs]) => {
      const remaining = jobs.filter(job => translationJobStatus(job) !== "completed");
      const failed = jobs.filter(job => job.failed.length > 0);
      const cancelled = remaining.length > 0 && remaining.every(job => job.status === "cancelled");
      const first = jobs[0];
      const kind = first.prepareOnly ? "本机提取" : `批量翻译 · ${first.provider} · ${first.model}`;
      const status = runner.active === id ? "处理中" : cancelled ? "已取消" : !remaining.length ? "已完成" : failed.length ? "有失败页" : "待继续";
      return <details key={id} open={compact || undefined} className="space-y-2 text-sm">
        <summary>{kind} · {status} · 已完成 {jobs.length - remaining.length}/{jobs.length} 篇 · {new Date(first.startedAt).toLocaleString()}</summary>
        {jobs.map(job => <div key={job.id} className="space-y-1 border-t border-line/30 py-2">
          <p>{job.title} · {job.versionLabel || job.versionId} · {translationRange(job)} · 完成 {job.finished.length}/{job.pages.length} 页 · 失败 {job.failed.length} 页</p>
          {onOpen && <TranslationJobActions job={job} onOpen={onOpen} />}
        </div>)}
        {!runner.active && !!remaining.length && <div className="flex flex-wrap gap-2">
          {!first.prepareOnly && <p>继续时将对应页原文与命中的术语发送至 {first.provider} · {first.model}。</p>}
          <button type="button" className="secondary-action" onClick={() => void runner.start(remaining, "resume")}>继续本批未完成页</button>
          {!!failed.length && <button type="button" className="secondary-action" onClick={() => void runner.start(failed, "failed")}>只重试本批失败页</button>}
        </div>}
      </details>;
    })}
    {compact && <p className="text-sm">分析流水线和任务日志可查看各篇结果并打开原页。</p>}
  </section>;
}
