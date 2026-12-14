import { useEffect, useMemo, useRef, useState } from "react";
import { dirname } from "@tauri-apps/api/path";
import { createLocalPdfReview, documentRoleLabels, documentVersionKindLabels, executeImportReviewCommit, getImportReviewCommitReceipt,
  getPaperDocumentSnapshot, getPapersByIds, importLocalPaperDocument, loadPdfMatchingCatalog, prepareImportReviewCommit,
  paperReadingVersions, preparePdfPreview, releasePdfPreview, saveDocumentVersionPreference, saveImportReviewDecision, type DocumentVersionRole,
  type PdfMatchingPaper, type SideraDocumentVersionKind, type SideraPaperDocumentSnapshot } from "../lib/desktop";
import type { StagedPdfValidation } from "../lib/documentPdfJsAdapter";
import { findPdfTargets, indexPdfCatalog, matchLocalPdf, pdfDoiConflict, pdfFileName, reviewPdfForPaper, suggestedPdfTitle,
  type PdfCatalogIndex, type PdfFileMatch } from "../lib/localPdfMatching";
import { normalizeLiteratureDoi } from "../lib/projectLiterature";
import type { Paper } from "../types";

type Preview = { match: PdfFileMatch; metadata: StagedPdfValidation; index?: PdfCatalogIndex; bytes: number };
type ReviewedRecord = { batchId: string; candidateId: string; clientCommitId: string };

export function LocalPaperPdfReview({ databaseDir, projectId, paper, filePath, initialTargetId, expectedSha256, validate, onClose, onAttached, onRecord, onQueue }: {
  databaseDir: string; projectId: string; paper?: Paper; filePath: string; initialTargetId?: string; expectedSha256?: string;
  validate: (uri: string, bytes: number, signal: AbortSignal, canvas: HTMLCanvasElement) => Promise<StagedPdfValidation>;
  onClose: () => void;
  onRecord: (paper: Paper) => void;
  onQueue?: (paper: Paper, hasDocument: boolean) => Promise<string>;
  onAttached: (paper: Paper, snapshot: SideraPaperDocumentSnapshot, versionId: string, read: boolean, queueMessage?: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const lifetime = useRef<AbortController | null>(null), writing = useRef(false);
  const [preview, setPreview] = useState<Preview>();
  const [targetId, setTargetId] = useState(""), [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false), [title, setTitle] = useState(""), [authors, setAuthors] = useState("");
  const [doi, setDoi] = useState(""), [year, setYear] = useState("");
  const [reviewed, setReviewed] = useState<ReviewedRecord>(), [committed, setCommitted] = useState<Paper>();
  const imported = useRef<{ paperId: string; sha256: string } | undefined>(undefined);
  const [kind, setKind] = useState<SideraDocumentVersionKind>("user-import");
  const [role, setRole] = useState<DocumentVersionRole | undefined>();
  const [preferred, setPreferred] = useState(false);
  const [confirmed, setConfirmed] = useState(false), [saving, setSaving] = useState(false);
  const [queue, setQueue] = useState(false);
  const [error, setError] = useState(""), [revision, setRevision] = useState(0);
  const [identityChanged, setIdentityChanged] = useState(false);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    const controller = new AbortController(), { signal } = controller, token = crypto.randomUUID();
    lifetime.current = controller;
    setPreview(undefined); setConfirmed(false); setError(""); setQuery(""); setTargetId(""); setIdentityChanged(false);
    setRole(undefined); setPreferred(false); imported.current = undefined;
    async function load() {
      try {
        const directory = await dirname(filePath);
        signal.throwIfAborted();
        const file = await preparePdfPreview(directory, filePath, token);
        signal.throwIfAborted();
        if (expectedSha256 && expectedSha256 !== file.sha256) throw Error("所选 PDF 与建立这条题录的文件不同，请重新选择原文件。");
        const [metadata, catalog, existing] = await Promise.all([validate(file.contentUri, file.byteSize, signal, canvas.current!),
          !paper ? loadPdfMatchingCatalog(databaseDir, projectId) : undefined,
          paper ? getPaperDocumentSnapshot({ databaseDir, projectId, paperId: paper.id }) : undefined]);
        signal.throwIfAborted();
        if (existing && (existing.projectId !== projectId || existing.paperId !== paper?.id)) throw Error("全文归属与当前课题的题录不一致。");
        const index = catalog && indexPdfCatalog(catalog);
        const match = paper ? reviewPdfForPaper(paper, filePath, file.sha256, metadata).match : matchLocalPdf(index!, filePath, file.sha256, metadata);
        if (paper && existing?.versions.some(v => v.sha256 === file.sha256)) match.existing = [paper.id];
        setPreview({ match, metadata, index, bytes: file.byteSize });
        const chosen = initialTargetId && index?.papers.has(initialTargetId) ? initialTargetId :
          match.existing.length === 1 ? match.existing[0] : match.status === "exact" ? match.candidates[0] : "";
        setTargetId(paper?.id ?? chosen);
        setCreating(!paper && !chosen && !match.candidates.length);
        setTitle(suggestedPdfTitle(match, filePath)); setAuthors(match.authors ?? "");
        setDoi(match.dois.length === 1 ? match.dois[0] : ""); setYear("");
      } catch (failure) {
        if (!signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
      } finally { await releasePdfPreview(token).catch(() => {}); }
    }
    void load();
    return () => controller.abort();
  }, [databaseDir, projectId, filePath, paper, initialTargetId, expectedSha256, revision, validate]);

  const index = preview?.index;
  const selected: PdfMatchingPaper | undefined = committed ?? paper ?? index?.papers.get(targetId);
  const recordReview = useMemo(() => selected && preview && reviewPdfForPaper(selected, filePath, preview.match.sha256, preview.metadata),
    [selected, filePath, preview]);
  const options = useMemo(() => !index || !preview ? [] : [...new Set([targetId, ...preview.match.candidates,
    ...findPdfTargets(index, query).map(item => item.id)])].flatMap(id => index.papers.get(id) ?? []), [index, preview, query, targetId]);
  const createRecord = !committed && creating;
  const existingFile = !createRecord && !!selected && preview?.match.existing.includes(selected.id);
  const newDoiConflict = preview && pdfDoiConflict({ doi: normalizeLiteratureDoi(doi) }, preview.match);
  const formValid = title.trim() && !newDoiConflict && (!doi.trim() || normalizeLiteratureDoi(doi))
    && (!year || /^\d{4}$/.test(year) && Number(year) >= 1000);
  const needsCheck = createRecord || (!committed && !existingFile && recordReview?.match.status !== "exact");
  const canAttach = !!preview && !saving && !identityChanged && (createRecord ? formValid : selected && (existingFile || !recordReview?.doiConflict))
    && (!needsCheck || confirmed);
  const library = { databaseDir, projectId };

  async function getRecord(id: string, signal: AbortSignal) {
    const records = await getPapersByIds(databaseDir, projectId, [id]);
    signal.throwIfAborted();
    const record = records.find(row => row.projectId === projectId && row.id === id);
    if (!record) throw Error("当前课题找不到这条题录，请重新匹配。");
    return record;
  }

  async function commitNewRecord(file: Preview, signal: AbortSignal) {
    let receipt = reviewed;
    if (!receipt) {
      const batch = await createLocalPdfReview({ ...library, requestId: crypto.randomUUID(), record: {
        filePath, sha256: file.match.sha256, byteSize: file.bytes, title: title.trim(),
        authors: authors.split(/[;；\n]/u).map(s => s.trim()).filter(Boolean), doi: normalizeLiteratureDoi(doi), year: year ? Number(year) : undefined,
      } });
      signal.throwIfAborted();
      const candidate = batch.candidates[0];
      if (batch.projectId !== projectId || batch.candidates.length !== 1 || candidate?.providerRecordId !== file.match.sha256) {
        throw Error("待审题录与这个 PDF 不符。");
      }
      if (candidate.classification !== "new") {
        const ids = candidate.identityMatches.map(item => item.paperId);
        if (!ids.length) throw Error(candidate.invalidReason || "题录身份尚待核对，请修改后再试。");
        const latest = indexPdfCatalog(await loadPdfMatchingCatalog(databaseDir, projectId));
        signal.throwIfAborted();
        const match = matchLocalPdf(latest, filePath, file.match.sha256, file.metadata);
        setPreview({ ...file, index: latest, match: { ...match, candidates: [...new Set([...ids, ...match.candidates])] } });
        setCreating(false); setConfirmed(false); setTargetId(ids.length === 1 ? ids[0] : "");
        throw Error("查重发现已有题录。请核对归属后将 PDF 关联到已有记录。");
      }
      receipt = { batchId: batch.id, candidateId: candidate.id, clientCommitId: crypto.randomUUID() };
      setReviewed(receipt);
    }
    const source = { ...library, batchId: receipt.batchId };
    let result = await getImportReviewCommitReceipt(source);
    signal.throwIfAborted();
    if (!result) {
      await saveImportReviewDecision({ ...source, candidateId: receipt.candidateId, decision: "accept-new" });
      signal.throwIfAborted();
      const plan = await prepareImportReviewCommit(source);
      signal.throwIfAborted();
      const item = plan.items[0];
      if (plan.projectId !== projectId || plan.batchId !== source.batchId || plan.items.length !== 1 ||
        item.candidateId !== receipt.candidateId || item.action !== "insert" || item.blockingCodes.length) {
        setIdentityChanged(true);
        throw Error("题录身份在核对期间发生变化，请重新匹配。");
      }
      result = await executeImportReviewCommit({ ...source, previewId: plan.previewId, previewHash: plan.previewHash,
        batchVersion: plan.batchVersion, expectedRevision: plan.expectedRevision, clientCommitId: receipt.clientCommitId });
      signal.throwIfAborted();
    }
    const id = result.items.find(item => item.candidateId === receipt.candidateId && item.action === "insert")?.paperId;
    if (result.projectId !== projectId || result.batchId !== source.batchId || result.status !== "committed" || !id) {
      setIdentityChanged(true); throw Error("这次题录提交已失效，请重新匹配。");
    }
    const record = await getRecord(id, signal);
    setCommitted(record);
    onRecord(record);
    return record;
  }

  async function attach(read: boolean) {
    const signal = lifetime.current?.signal;
    if (!canAttach || writing.current || !signal || signal.aborted || !preview) return;
    writing.current = true; setSaving(true); setError("");
    try {
      const record = committed ?? (createRecord ? await commitNewRecord(preview, signal) : await getRecord(paper?.id ?? targetId, signal));
      signal.throwIfAborted();
      const current = reviewPdfForPaper(record, filePath, preview.match.sha256, preview.metadata);
      if (current.doiConflict && !existingFile) throw Error("文件 DOI 与题录不同，请核对文件归属。");
      if (!createRecord && !committed && !existingFile && current.match.status !== "exact" && !confirmed) {
        setIdentityChanged(true); throw Error("匹配题录已变化，请重新读取并核对。");
      }
      const alreadySaved = imported.current?.paperId === record.id && imported.current.sha256 === preview.match.sha256;
      let snapshot = existingFile || alreadySaved
        ? await getPaperDocumentSnapshot({ ...library, paperId: record.id })
        : await importLocalPaperDocument({ ...library, paperId: record.id, filePath, versionKind: kind, expectedSha256: preview.match.sha256 });
      signal.throwIfAborted();
      const version = snapshot.versions.find(v => v.sha256 === preview.match.sha256);
      if (snapshot.projectId !== projectId || snapshot.paperId !== record.id || !version) {
        setIdentityChanged(true); throw Error("无法核对已保存的全文版本，请重新匹配。");
      }
      imported.current = { paperId: record.id, sha256: version.sha256 };
      if ((role !== undefined && (version.role ?? "") !== role) || (preferred && snapshot.defaultVersionId !== version.id)) {
        try {
          snapshot = await saveDocumentVersionPreference({ ...library, paperId: record.id, versionId: version.id, role,
            preferred: preferred ? true : undefined });
        } catch (failure) {
          throw Error(`全文已保存，阅读版本设置未完成。${failure instanceof Error ? failure.message : String(failure)}`);
        }
        signal.throwIfAborted();
        const saved = snapshot.versions.find(item => item.id === version.id && item.sha256 === version.sha256);
        if (snapshot.projectId !== projectId || snapshot.paperId !== record.id || !saved ||
          (role !== undefined && (saved.role ?? "") !== role) || (preferred && snapshot.defaultVersionId !== version.id)) {
          throw Error("全文已保存，请重试并核对阅读版本设置。");
        }
      }
      let queueMessage: string | undefined;
      if (queue && onQueue) {
        try { queueMessage = await onQueue(record, paperReadingVersions(snapshot).length > 0); }
        catch (failure) { throw Error(`全文已保存，加入待读未完成。${failure instanceof Error ? failure.message : String(failure)}`); }
        signal.throwIfAborted();
      }
      onAttached(record, snapshot, version.id, read, queueMessage);
    } catch (failure) {
      if (signal.aborted) return;
      const text = failure instanceof Error ? failure.message : String(failure);
      if (text.includes("FILE_CHANGED")) { setIdentityChanged(true); setError("文件在预览后发生了变化，请重新读取首页。"); }
      else setError(text);
    } finally { writing.current = false; if (!signal.aborted) setSaving(false); }
  }

  function choose(id: string) {
    setCreating(id === "@new"); setTargetId(id === "@new" ? "" : id); setConfirmed(false); setError("");
    setRole(undefined); setPreferred(false);
  }
  return <dialog ref={dialog} className="agent-dialog wide" aria-labelledby="local-pdf-review-title" onCancel={e => {
    e.preventDefault(); if (!writing.current) onClose();
  }}>
    <header><h2 id="local-pdf-review-title">核对本地 PDF</h2>
      <button type="button" className="secondary-action" disabled={saving} onClick={onClose}>关闭</button></header>
    <div className="agent-dialog-body grid gap-4 md:grid-cols-2">
      <div className="min-w-0">
        <p className="mb-2 break-all text-sm">{pdfFileName(filePath)}{preview && ` · 第 1 页，共 ${preview.match.pageCount} 页`}</p>
        <canvas ref={canvas} hidden={!preview} className="h-auto max-w-full" aria-label="所选 PDF 的首页" />
      </div>
      <div className="min-w-0 space-y-3">
        {!preview && !error && <p role="status">正在读取首页与题录…</p>}
        {preview && <>
          {!paper && !committed && <fieldset disabled={saving || !!reviewed} className="space-y-2">
            <label className="field-label">查找已有题录<input type="search" className="field-control" value={query}
              onChange={e => setQuery(e.target.value)} placeholder="题名、作者或 DOI" /></label>
            <label className="field-label">归属文献<select className="field-control max-w-full" value={createRecord ? "@new" : targetId}
              onChange={e => choose(e.target.value)}>
              <option value="">选择课题中的题录</option>
              {options.map(p => <option key={p.id} value={p.id}>{p.title} · {p.authors || p.doi || p.id}</option>)}
              {!preview.match.existing.length && <option value="@new">从 PDF 新建题录</option>}
            </select></label>
          </fieldset>}
          {createRecord ? <fieldset disabled={saving || !!reviewed} className="space-y-2">
            <label className="field-label">题名<input className="field-control" maxLength={2000} value={title}
              onChange={e => { setTitle(e.target.value); setConfirmed(false); }} /></label>
            <label className="field-label">作者<input className="field-control" value={authors} placeholder="多位作者可用分号分隔"
              onChange={e => { setAuthors(e.target.value); setConfirmed(false); }} /></label>
            <label className="field-label">DOI<input className="field-control" value={doi} onChange={e => { setDoi(e.target.value); setConfirmed(false); }} /></label>
            <label className="field-label">发表年份<input className="field-control" inputMode="numeric" value={year} maxLength={4}
              onChange={e => { setYear(e.target.value); setConfirmed(false); }} /></label>
            {!formValid && <p className="text-sm">{newDoiConflict ? "填写的 DOI 与文件识别出的 DOI 不同，请核对首页。" : "请填写题名，并核对 DOI 和四位年份。作者、DOI 和年份可留空。"}</p>}
          </fieldset> : selected && <><h3 className="font-semibold">{selected.title}</h3>
            <p className="break-words text-sm">{[selected.authors, selected.doi].filter(Boolean).join(" · ")}</p></>}
          <p className="break-words text-sm"><strong>文件识别结果</strong><br />
            {[preview.match.title, preview.match.authors, ...preview.match.dois].filter(Boolean).join(" · ") || "请根据左侧首页核对归属。"}</p>
          {(recordReview?.match.reasons ?? preview.match.reasons).length > 0 && <p className="text-sm">
            {(recordReview?.match.reasons ?? preview.match.reasons).join("。")}</p>}
          {existingFile && <p role="status">课题已保存这个文件，可直接打开相同版本。</p>}
          {committed && <p role="status">题录已保存，可继续关联这份 PDF。</p>}
          {!createRecord && recordReview?.doiConflict && <p role="alert">{existingFile
            ? "此文件已关联，识别出的 DOI 与题录不同，请在原文中核对。" : "文件 DOI 与目标题录不同，请重新选择题录或文件。"}</p>}
          {(createRecord || selected) && <details><summary>阅读版本设置</summary>
            <fieldset disabled={saving} className="space-y-2 py-2">
              {!existingFile && <label className="field-label">版本类型<select className="field-control" value={kind}
                onChange={e => setKind(e.target.value as SideraDocumentVersionKind)}>
                {Object.entries(documentVersionKindLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select></label>}
              <label className="field-label">版本用途<select className="field-control" value={role ?? "keep"}
                onChange={e => setRole(e.target.value === "keep" ? undefined : e.target.value as DocumentVersionRole)}>
                <option value="keep">沿用当前标注</option>
                {Object.entries(documentRoleLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select></label>
              <label className="flex gap-2 text-sm"><input type="checkbox" checked={preferred}
                onChange={e => setPreferred(e.target.checked)} />保存时设为默认阅读版本</label>
            </fieldset>
          </details>}
          {needsCheck && (createRecord || selected) && <label className="flex gap-2 text-sm"><input type="checkbox" disabled={saving}
            checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />{createRecord ? "已核对首页与新题录" : "已核对首页，确认属于这篇文献"}</label>}
          {onQueue && (createRecord || selected) && <label className="flex gap-2 text-sm"><input type="checkbox" disabled={saving}
            checked={queue} onChange={e => setQueue(e.target.checked)} />同时加入课题待读</label>}
          <div className="flex flex-wrap gap-2">
            {(!existingFile || role !== undefined || preferred || queue) && <button type="button" className="secondary-action" disabled={!canAttach}
              onClick={() => void attach(false)}>{existingFile ? "保存设置" : createRecord ? "创建题录并关联" : "确认关联"}</button>}
            <button type="button" className="primary-action" disabled={!canAttach} onClick={() => void attach(true)}>
              {saving ? "正在保存…" : existingFile ? "阅读已关联版本" : createRecord ? "创建、关联并阅读" : "确认关联并阅读"}</button>
          </div>
        </>}
        {error && <p role="alert">{error}</p>}
        {error && !saving && <button type="button" className="secondary-action" onClick={() => {
          setCommitted(undefined); setReviewed(undefined); setRevision(value => value + 1);
        }}>重新读取首页与匹配</button>}
      </div>
    </div>
  </dialog>;
}
