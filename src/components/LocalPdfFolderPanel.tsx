import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { dirname } from "@tauri-apps/api/path";
import { chooseExportDirectory, choosePdfFiles, documentVersionKindLabels, getDemoPaperSamplePath, getPaperDocumentSnapshot, getPapersByIds, importLocalPaperDocument, isDesktopRuntime,
  listPdfFolder, loadPdfMatchingCatalog, paperReadingVersions, preparePdfPreview, releasePdfPreview,
  type PdfMatchingPaper, type SideraDocumentVersionKind, type SideraPaperDocumentSnapshot } from "../lib/desktop";
import type { StagedPdfValidation } from "../lib/documentPdfJsAdapter";
import type { Paper } from "../types";
import type { ComparisonReadingSession } from "./ComparisonReadingWorkspace";
import { findPdfTargets, indexPdfCatalog, matchLocalPdf, pdfDoiConflict, pdfFileName, pdfMatchLabels, withPdfAttachment,
  type PdfCatalogIndex, type PdfFileMatch } from "../lib/localPdfMatching";

type FileRow = { path: string; match?: PdfFileMatch; target?: string; selected?: boolean;
  versionKind?: SideraDocumentVersionKind; versionId?: string; attached?: boolean; error?: string };
export type FolderAttachment = { path: string; file: PdfMatchingPaper; sha256: string; versionId: string };
export type PdfFolderSession = { directory: string; rows: FileRow[]; unreadable: string[]; index: PdfCatalogIndex; page: number; progress: string; focusPath?: string };
type CheckPdf = (uri: string, byteSize: number, signal?: AbortSignal) => Promise<StagedPdfValidation>;
const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);
const pageSize = 15;

function attachedInCatalog(row: FileRow, index?: PdfCatalogIndex | null) {
  return Boolean(row.target && row.match && index?.hashes.get(row.match.sha256)?.includes(row.target));
}

async function loadSelectedFiles(rows: FileRow[], databaseDir: string, projectId: string, signal: AbortSignal) {
  const papers: Paper[] = [];
  const documents: ComparisonReadingSession["documents"] = [];
  const files = new Map<string, { paperId: string; sha: string; row: FileRow }>();
  for (const row of rows) {
    if (!row.target || !row.match) throw Error("请先核对勾选文件的题录。");
    const key = JSON.stringify([row.target, row.match.sha256]);
    if (!files.has(key)) files.set(key, { paperId: row.target, sha: row.match.sha256, row });
  }
  const ids = [...new Set([...files.values()].map(file => file.paperId))];
  const catalog = new Map<string, { paper: Paper; snapshot: SideraPaperDocumentSnapshot }>();
  for (let at = 0; at < ids.length; at += 12) {
    const batch = ids.slice(at, at + 12);
    const [records, snapshots] = await Promise.all([getPapersByIds(databaseDir, projectId, batch),
      Promise.all(batch.map(paperId => getPaperDocumentSnapshot({ databaseDir, projectId, paperId })))]);
    signal.throwIfAborted();
    for (const [i, id] of batch.entries()) {
      const paper = records.find(item => item.id === id && item.projectId === projectId), snapshot = snapshots[i];
      if (!paper || snapshot.projectId !== projectId || snapshot.paperId !== id) throw Error("部分题录已变化，请重新核对这批文件。");
      papers.push(paper);
      catalog.set(id, { paper, snapshot });
    }
  }
  for (const { paperId, sha, row } of files.values()) {
    const { paper, snapshot } = catalog.get(paperId)!;
    const version = snapshot.versions.find(item => item.sha256 === sha && (!row.versionId || row.versionId === item.id));
    if (!version) throw Error(`《${pdfFileName(row.path)}》已不在这条题录的版本中，请重新匹配。`);
    documents.push({ paperId, title: paper.title, versionId: version.id, fileLabel: version.originalFileName ?? pdfFileName(row.path) });
  }
  const readingRecords = papers.map(paper => ({ paper, hasDocument: paperReadingVersions(catalog.get(paper.id)!.snapshot).length > 0 }));
  return { papers, documents, readingRecords };
}

function FileReview({ row, index, otherPath, busy, update, retry, attach, review, read }: {
  row: FileRow; index: PdfCatalogIndex; otherPath?: string; busy: boolean;
  update: (patch: Partial<FileRow>) => void; retry: () => void; attach: () => void;
  review: () => void; read: () => void;
}) {
  const [query, setQuery] = useState("");
  const options = useMemo(() => findPdfTargets(index, query), [index, query]);
  const match = row.match;
  const existing = match ? index.hashes.get(match.sha256) ?? [] : [];
  const ids = [...new Set([...(row.target ? [row.target] : []), ...(match?.candidates ?? []), ...existing, ...options.map((p) => p.id)])];
  const known = !!row.target && existing.includes(row.target);
  const target = row.target ? index.papers.get(row.target) : undefined;
  const conflict = target && match && pdfDoiConflict(target, match);
  return <article className="space-y-2 border-t border-line/40 py-3" data-folder-file={row.path}>
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2"><input type="checkbox" disabled={busy || !target || !match || (!known && conflict)}
        checked={Boolean(row.selected)} onChange={(e) => update({ selected: e.target.checked })} />
        <strong title={row.path}>{pdfFileName(row.path)}</strong></label>
      <span>{row.attached ? "已确认关联" : known || existing.length ? "已有相同文件" : match ? pdfMatchLabels[match.status] : row.error ? "核对失败" : "待识别"}</span>
      {otherPath && <span title={otherPath}>与目录中的 {pdfFileName(otherPath)} 内容相同</span>}
    </div>
    <small className="break-all">{row.path}</small>
    {row.error && <p role="alert">{row.error}</p>}
    {match && <details>
      <summary>查看识别依据与题录</summary>
      <p>{[`${match.pageCount} 页`, match.title, match.authors, ...match.dois].filter(Boolean).join(" · ")}</p>
      {match.reasons.length > 0 && <p>{match.reasons.join("。")}</p>}
      {match.excerpt && <blockquote className="whitespace-pre-line">{match.excerpt}</blockquote>}
      {existing.length > 0 && <p>已有全文归属 · {existing.map((id) => index.papers.get(id)?.title).filter(Boolean).join("、")}</p>}
    </details>}
    {match && !row.attached && <fieldset disabled={busy} className="flex flex-wrap items-end gap-2">
      <label className="field-label">查找其他题录<input type="search" className="field-control" value={query}
        onChange={(e) => setQuery(e.target.value)} placeholder="输入题名、作者或 DOI" /></label>
      <label className="field-label max-w-full">归属文献<select className="field-control max-w-full" value={row.target ?? ""}
        onChange={(e) => update({ target: e.target.value || undefined, selected: false, error: undefined })}>
        <option value="">请选择课题内的题录</option>
        {ids.map((id) => { const p = index.papers.get(id); return p && <option key={id} value={id}>{p.title} · {p.authors || p.doi || p.id}</option>; })}
      </select></label>
      <label className="field-label">版本类型<select className="field-control" value={row.versionKind ?? "user-import"}
        onChange={(e) => update({ versionKind: e.target.value as SideraDocumentVersionKind })}>
        {Object.entries(documentVersionKindLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
      <button className="secondary-action" disabled={!target || known || conflict} onClick={attach}>
        {known ? "该题录已关联相同文件" : "确认关联此文件"}</button>
      {query && !options.length && <small>课题内没有匹配的题录</small>}
    </fieldset>}
    {target && <p className="text-sm">所选题录 · {target.title} · {target.authors || "未提供作者"} · {target.doi || "未提供 DOI"}</p>}
    {conflict && <p role="alert">文件 DOI 与所选题录不同，请重新选择归属。</p>}
    {match && <button type="button" className="secondary-action" disabled={busy} onClick={review}>
      {row.attached || known ? "查看首页与版本设置" : target ? "核对文件首页" : "核对首页与题录"}</button>}
    {(row.attached || known) && target && <button type="button" data-folder-read className="primary-action" disabled={busy}
      onClick={read}>阅读此文件版本</button>}
    {row.error && !row.attached && <button className="secondary-action" disabled={busy} onClick={retry}>重新识别此文件</button>}
  </article>;
}

export function LocalPdfFolderPanel({ databaseDir, projectId, validatePdf, onAttached, attachment, onReview, onRead, onReadTogether, onQueue, resume, onRestored }: {
  databaseDir: string; projectId: string; validatePdf: CheckPdf; onAttached: (paperId: string, snapshot: SideraPaperDocumentSnapshot) => void;
  attachment?: FolderAttachment; onReview: (path: string, targetId: string | undefined, session: PdfFolderSession) => void;
  onRead: (paper: Pick<PdfMatchingPaper, "id" | "title">, versionId: string, session: PdfFolderSession) => void;
  onReadTogether: (files: Awaited<ReturnType<typeof loadSelectedFiles>>, session: PdfFolderSession) => void;
  onQueue?: (records: { paper: Paper; hasDocument: boolean }[]) => Promise<string>;
  resume?: PdfFolderSession; onRestored: () => void;
}) {
  const [directory, setDirectory] = useState(resume?.directory ?? "");
  const [rows, setRows] = useState<FileRow[]>(resume?.rows ?? []);
  const [unreadable, setUnreadable] = useState<string[]>(resume?.unreadable ?? []);
  const [index, setIndex] = useState<PdfCatalogIndex | null>(resume?.index ?? null);
  const [busy, setBusy] = useState<"preview" | "attach" | "read" | "queue" | null>(null);
  const [progress, setProgress] = useState(resume?.progress ?? "");
  const [error, setError] = useState("");
  const [page, setPage] = useState(resume?.page ?? 0);
  const controller = useRef<AbortController | null>(null);
  const alive = useRef(false);
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!resume || !panel.current) return;
    const button = panel.current.querySelector<HTMLButtonElement>(resume.focusPath
      ? `[data-folder-file="${CSS.escape(resume.focusPath)}"] button[data-folder-read]` : "button[data-folder-compare]");
    if (button && !button.disabled) {
      button.focus({ preventScroll: true }); button.scrollIntoView({ block: "nearest" }); onRestored();
    }
  }, [resume, rows, index, onRestored]);
  const onDrop = useRef<(paths: string[]) => void>(() => {});
  useEffect(() => {
    alive.current = true;
    let active = true, stop: (() => void) | undefined;
    if (isDesktopRuntime()) void getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (!active || payload.type !== "drop" || !panel.current) return;
      const { x, y } = payload.position;
      const hit = document.elementFromPoint(x / window.devicePixelRatio, y / window.devicePixelRatio);
      if (!hit || !panel.current.contains(hit) || controller.current) return;
      onDrop.current(payload.paths);
    }).then((release) => { if (active) stop = release; else release(); }).catch(() => {});
    return () => { active = false; alive.current = false; stop?.(); controller.current?.abort(); };
  }, []);

  function patch(path: string, change: Partial<FileRow>) {
    setRows((list) => list.map((row) => row.path === path ? { ...row, ...change } : row));
  }
  function remember(focusPath?: string): PdfFolderSession {
    return { directory, rows, unreadable, index: index!, page, progress, focusPath };
  }
  useEffect(() => {
    if (!attachment) return;
    const { path, sha256, file, versionId } = attachment;
    setRows(list => list.map(row => {
      if (row.match?.sha256 !== sha256) return row;
      if (row.path === path) return { ...row, target: file.id, attached: true, versionId, error: undefined };
      return !row.target && !row.match.existing.length ? { ...row, target: file.id, selected: false, versionId } : row;
    }));
    setIndex(current => current && withPdfAttachment(current, file, sha256));
  }, [attachment]);
  function begin(kind: "preview" | "attach" | "read" | "queue") {
    if (controller.current) return;
    const operation = new AbortController();
    controller.current = operation; setBusy(kind); setError(""); setProgress("");
    return operation;
  }
  function end(operation: AbortController) {
    if (controller.current === operation) {
      controller.current = null;
      if (alive.current) setBusy(null);
    }
  }

  async function scan(dir: string, paths: string[], catalog: PdfCatalogIndex, operation: AbortController) {
    const { signal } = operation;
    for (const [position, path] of paths.entries()) {
      if (signal.aborted) break;
      setProgress(`正在核对 ${position + 1} / ${paths.length} · ${pdfFileName(path)}`);
      const token = crypto.randomUUID();
      try {
        const preview = await preparePdfPreview(dir || await dirname(path), path, token);
        signal.throwIfAborted();
        const metadata = await validatePdf(preview.contentUri, preview.byteSize, signal);
        signal.throwIfAborted();
        const match = matchLocalPdf(catalog, path, preview.sha256, metadata);
        patch(path, { match, target: match.status === "exact" || match.existing.length === 1 ? match.candidates[0] : undefined,
          error: undefined, selected: false });
      } catch (failure) {
        if (!signal.aborted) patch(path, { error: messageOf(failure), match: undefined, target: undefined, selected: false });
      } finally { await releasePdfPreview(token).catch(() => {}); }
    }
    if (alive.current) setProgress(signal.aborted ? "已停止，已识别文件可以继续核对。" : `已处理 ${paths.length} 份文件。`);
  }

  async function browse(select: () => string | string[] | undefined | Promise<string | string[] | undefined>) {
    const operation = begin("preview");
    if (!operation) return;
    try {
      const selection = await select();
      if (!selection || (Array.isArray(selection) && !selection.length) || operation.signal.aborted) return;
      setProgress("正在读取 PDF 和当前课题题录…");
      const dir = typeof selection === "string" ? selection : "";
      const [folder, catalog] = await Promise.all([Array.isArray(selection) ? { paths: [...new Set(selection)], unreadable: [] } : listPdfFolder(selection),
        loadPdfMatchingCatalog(databaseDir, projectId)]);
      operation.signal.throwIfAborted();
      const lookup = indexPdfCatalog(catalog);
      setDirectory(dir); setRows(folder.paths.map((path) => ({ path }))); setUnreadable(folder.unreadable); setIndex(lookup); setPage(0);
      await scan(dir, folder.paths, lookup, operation);
    } catch (failure) { if (alive.current && !operation.signal.aborted) { setError(messageOf(failure)); setProgress(""); } }
    finally { end(operation); }
  }
  onDrop.current = (paths) => {
    if (paths.length > 0 && paths.every(path => /\.pdf$/i.test(path))) void browse(() => paths);
    else if (paths.length === 1) void browse(() => paths[0]);
    else setError("请拖入一份或多份 PDF，或单独拖入一个目录。");
  };

  async function retry(paths: string[]) {
    if (!index || !paths.length) return;
    const operation = begin("preview");
    if (!operation) return;
    try { await scan(directory, paths, index, operation); } finally { end(operation); }
  }

  async function attach(items: FileRow[]) {
    if (!index || !items.length) return;
    const operation = begin("attach");
    if (!operation) return;
    const hashes = new Map(index.hashes);
    let attached = 0, skipped = 0, failed = 0;
    try {
      for (const row of items) {
        if (operation.signal.aborted) break;
        const target = row.target, sha = row.match?.sha256;
        if (!target || !sha || row.attached || !row.match) continue;
        const paper = index.papers.get(target);
        if (!paper || pdfDoiConflict(paper, row.match)) {
          failed++; patch(row.path, { selected: false, error: "请核对题录与文件 DOI 后重新选择。" }); continue;
        }
        if (hashes.get(sha)?.includes(target)) { skipped++; continue; }
        setProgress(`正在关联 ${pdfFileName(row.path)}`);
        try {
          const snapshot = await importLocalPaperDocument({ databaseDir, projectId, paperId: target, filePath: row.path,
            expectedSha256: sha, versionKind: row.versionKind ?? "user-import" });
          const version = snapshot.versions.find(item => item.sha256 === sha);
          if (snapshot.projectId !== projectId || snapshot.paperId !== target || !version)
            throw new Error("无法核对关联回执，请重新打开目录。");
          hashes.set(sha, [...(hashes.get(sha) ?? []), target]); attached++;
          if (alive.current) {
            setIndex({ ...index, hashes: new Map(hashes) }); patch(row.path, { attached: true, versionId: version.id, error: undefined });
            onAttached(target, snapshot);
          }
        } catch (failure) {
          if (!alive.current) break;
          failed++;
          const text = messageOf(failure);
          patch(row.path, text.includes("FILE_CHANGED") ? { error: "预览后文件内容已变更，请重新识别并核对。", selected: false, match: undefined, target: undefined }
            : { error: text, selected: false });
        }
      }
      if (alive.current) setProgress(`已关联 ${attached} 份，已存在 ${skipped} 份，失败 ${failed} 份。`);
    } finally { end(operation); }
  }
  async function useFiles(files: FileRow[], action: "read" | "pair" | "queue") {
    if (!index || !files.length || !files.every(row => attachedInCatalog(row, index))) return;
    const operation = begin(action === "queue" ? "queue" : "read");
    if (!operation) return;
    try {
      const result = await loadSelectedFiles(files, databaseDir, projectId, operation.signal);
      if (action === "read") onRead(result.papers[0], result.documents[0].versionId, remember(files[0].path));
      if (action === "pair" && result.documents.length >= 2) onReadTogether(result, remember());
      if (action === "queue" && onQueue) {
        const message = await onQueue(result.readingRecords);
        if (!operation.signal.aborted) setProgress(message);
      }
    } catch (failure) { if (!operation.signal.aborted) setError(messageOf(failure)); }
    finally { end(operation); }
  }
  const duplicates = useMemo(() => {
    const paths = new Map<string, string[]>();
    for (const row of rows) if (row.match) {
      const files = paths.get(row.match.sha256);
      if (files) files.push(row.path); else paths.set(row.match.sha256, [row.path]);
    }
    return paths;
  }, [rows]);
  const selected = rows.filter(row => row.selected);
  const pending = selected.filter(row => !attachedInCatalog(row, index));
  const ready = !pending.length && selected.length > 0;
  const selectedPapers = new Set(selected.map(row => row.target)).size;
  const selectedVersions = new Set(selected.map(row => JSON.stringify([row.target, row.match?.sha256]))).size;
  const clearMatches = rows.filter(row => attachedInCatalog(row, index) || (row.match?.status === "exact" && row.target === row.match.candidates[0]));
  const waiting = rows.filter((row) => !row.attached && !row.match && !row.error);
  const failed = rows.filter((row) => !!row.error && !row.attached);
  return <section ref={panel} className="panel-card space-y-3 p-4" aria-label="目录 PDF 匹配">
    <h2 className="panel-title">目录 PDF 匹配</h2>
    <p className="text-sm">选择或拖入 PDF、目录。可匹配已有题录，也可根据首页新建题录。</p>
    <div className="flex flex-wrap gap-2">
      <button className="secondary-action" disabled={!!busy} onClick={() => void browse(() => chooseExportDirectory("选择待匹配的 PDF 目录"))}>选择 PDF 目录</button>
      <button className="secondary-action" disabled={!!busy} onClick={() => void browse(choosePdfFiles)}>选择 PDF 文件</button>
      {isDesktopRuntime() && <button className="secondary-action" disabled={!!busy}
        onClick={() => void browse(() => getDemoPaperSamplePath("meeting-pdfs"))}>匹配组会样例 PDF</button>}
      {(busy === "preview" || busy === "attach") && <button className="secondary-action" onClick={() => controller.current?.abort()}>{busy === "preview" ? "停止识别" : "处理完当前文件后停止"}</button>}
      {!!waiting.length && !busy && <button className="secondary-action" onClick={() => void retry(waiting.map((r) => r.path))}>继续识别（{waiting.length}）</button>}
      {!!failed.length && !busy && <button className="secondary-action" onClick={() => void retry(failed.map((r) => r.path))}>重新识别失败文件（{failed.length}）</button>}
      {clearMatches.length > 1 && clearMatches.some(row => !row.selected) && <button type="button" className="secondary-action" disabled={!!busy} onClick={() => {
        const paths = new Set(clearMatches.map(row => row.path)); setRows(list => list.map(row => paths.has(row.path) ? { ...row, selected: true } : row));
      }}>勾选匹配明确的 {clearMatches.length} 份文件</button>}
      {pending.length > 0 && <button className="primary-action" disabled={!!busy} onClick={() => void attach(pending)}>确认关联选中的 {pending.length} 份文件</button>}
      {ready && onQueue && <button type="button" className="secondary-action" disabled={!!busy} onClick={() => void useFiles(selected, "queue")}>加入课题待读（{selectedPapers} 篇）</button>}
      {ready && selectedVersions >= 2 && <button type="button" data-folder-compare className="primary-action" disabled={!!busy}
        onClick={() => void useFiles(selected, "pair")}>并排精读所选 PDF（{selectedVersions} 份）</button>}
      {selected.length > 0 && <button type="button" className="secondary-action" disabled={!!busy} onClick={() => setRows(list =>
        list.map(row => row.selected ? { ...row, selected: false } : row))}>清除勾选</button>}
    </div>
    {(directory || rows.length > 0) && <p className="break-all">{directory ? `${directory} · ` : ""}共 {rows.length} 份 PDF</p>}
    {progress && <p role="status">{progress}</p>}{error && <p role="alert">{error}</p>}
    {!!unreadable.length && <details><summary>无法读取的路径（{unreadable.length}）</summary>{unreadable.map((p, i) => <p key={i}>{p}</p>)}</details>}
    {index && rows.slice(page * pageSize, (page + 1) * pageSize).map((row) =>
      <FileReview key={row.path} row={row} index={index} busy={!!busy}
        otherPath={row.match && duplicates.get(row.match.sha256)?.find((p) => p !== row.path)}
        update={(change) => patch(row.path, change)} retry={() => void retry([row.path])} attach={() => void attach([row])}
        review={() => onReview(row.path, row.target, remember(row.path))} read={() => void useFiles([row], "read")} />)}
    {rows.length > pageSize && <div className="flex items-center gap-3">
      <button className="secondary-action" disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
      <span>{page + 1} / {Math.ceil(rows.length / pageSize)}</span>
      <button className="secondary-action" disabled={(page + 1) * pageSize >= rows.length} onClick={() => setPage(page + 1)}>下一页</button>
    </div>}
  </section>;
}
