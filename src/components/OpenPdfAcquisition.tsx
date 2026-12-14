import { useEffect, useMemo, useRef, useState } from "react";
import { confirmOpenPdf, discardOpenPdf, getPendingOpenPdf, preparePdfPreview, releasePdfPreview,
  type SideraPaperDocumentSnapshot, type SideraPaperSourceRecord } from "../lib/desktop";
import type { StagedPdfValidation } from "../lib/documentPdfJsAdapter";
import { pdfMatchLabels, reviewPdfForPaper } from "../lib/localPdfMatching";
import type { Paper } from "../types";

export function OpenPdfAcquisition({ databaseDir, projectId, paper, source, failed, linkedVersionId, validate, onAttached, onRead, onFailure }: {
  databaseDir?: string; projectId: string; paper: Paper; source: SideraPaperSourceRecord; failed: boolean; linkedVersionId?: string;
  validate: (uri: string, size: number, signal: AbortSignal, canvas: HTMLCanvasElement) => Promise<StagedPdfValidation>;
  onAttached: (snapshot: SideraPaperDocumentSnapshot) => void; onRead: (versionId: string) => void; onFailure: () => void;
}) {
  const owner = useMemo(() => ({ databaseDir, projectId, paperId: paper.id, sourceRecordId: source.id }),
    [databaseDir, projectId, paper.id, source.id]);
  const [pending, setPending] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [review, setReview] = useState<ReturnType<typeof reviewPdfForPaper>>(), [verified, setVerified] = useState(false);
  const preview = review?.match;
  const [saved, setSaved] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const actionCount = useRef(0);
  const inFlight = useRef(false);
  const lifetime = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    const initialAction = actionCount.current;
    void getPendingOpenPdf(owner, false).then((result) => {
      if (!controller.signal.aborted && initialAction === actionCount.current) setPending(Boolean(result));
    }).catch((failure) => { if (!controller.signal.aborted && initialAction === actionCount.current) setError(String(failure)); });
    return () => controller.abort();
  }, [owner]);

  async function prepare() {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || inFlight.current) return;
    inFlight.current = true;
    actionCount.current++;
    const token = crypto.randomUUID();
    setBusy(true); setError(""); setSaved(false); setReview(undefined); setVerified(false);
    try {
      const staged = await getPendingOpenPdf(owner, true);
      signal.throwIfAborted();
      if (!staged) throw Error("来源没有返回待关联文件。");
      setPending(true);
      const file = await preparePdfPreview(staged.directory, staged.filePath, token);
      signal.throwIfAborted();
      const metadata = await validate(file.contentUri, file.byteSize, signal, canvas.current!);
      signal.throwIfAborted();
      setReview(reviewPdfForPaper(paper, staged.filePath, file.sha256, metadata));
    } catch (failure) {
      if (!signal.aborted) { setError(String(failure)); onFailure(); }
    } finally {
      await releasePdfPreview(token).catch(() => {});
      inFlight.current = false;
      if (!signal.aborted) setBusy(false);
    }
  }
  const canAttach = !!preview && !review?.doiConflict && (preview.status === "exact" || verified);
  async function finish(action: "discard" | "attach" | "read") {
    const signal = lifetime.current?.signal;
    if (!signal || signal.aborted || inFlight.current || (action !== "discard" && !canAttach)) return;
    inFlight.current = true;
    actionCount.current++;
    setBusy(true); setError("");
    try {
      if (action === "discard") await discardOpenPdf(owner);
      else {
        const receipt = await confirmOpenPdf(owner, preview!.sha256);
        signal.throwIfAborted();
        const version = receipt.versions.find((item) => item.sha256 === preview!.sha256);
        if (receipt.projectId !== projectId || receipt.paperId !== paper.id || !version || !receipt.acquisitions.some((entry) =>
          entry.sourceRecordId === source.id && entry.kind === "open-download" && entry.status === "complete" && entry.documentVersionId === version.id)) {
          throw Error("无法核对此来源的全文版本，请在文档版本中查看。");
        }
        onAttached(receipt); setSaved(true);
        if (action === "read") onRead(version.id);
      }
      if (!signal.aborted) { setPending(false); setReview(undefined); setVerified(false); }
    } catch (failure) { if (!signal.aborted) setError(String(failure)); }
    finally { inFlight.current = false; if (!signal.aborted) setBusy(false); }
  }
  return <fieldset className="w-full space-y-2" disabled={busy} aria-label={`${source.sourceDatabase} 开放全文`}>
    {linkedVersionId && <button type="button" className="secondary-action" onClick={() => onRead(linkedVersionId)}>阅读此来源已关联的全文</button>}
    {!review && <button type="button" className="secondary-action" onClick={() => void prepare()}>{busy ? "处理中…" : pending ? "已下载待关联 · 核对 PDF"
      : failed ? "重试获取开放全文" : linkedVersionId ? "重新获取开放全文" : "获取开放全文"}</button>}
    {pending && <button type="button" className="secondary-action" onClick={() => void finish("discard")}>放弃待关联文件</button>}
    {error && <p role="alert">{error}</p>}{saved && <p role="status">开放 PDF 已关联。</p>}
    <canvas ref={canvas} hidden={!review} className="h-auto max-h-[32rem] max-w-full object-contain" aria-label="开放 PDF 首页" />
    {preview && <div className="space-y-1 text-sm">
      <p>目标题录 · {paper.title} · {paper.authors || "作者未记录"} · {paper.doi || "DOI 未记录"}</p>
      <p>PDF 首页 · {preview.title || "未识别题名"} · {preview.authors || "未识别作者"} · {preview.dois.join("、") || "未识别 DOI"} · {preview.pageCount} 页</p>
      {preview.excerpt && <blockquote>{preview.excerpt}</blockquote>}
      <p>{pdfMatchLabels[preview.status]} · {preview.reasons.join("、") || "请核对首页与目标题录"}</p>
      {review.doiConflict ? <p role="alert">文件 DOI 与目标题录不同。可放弃此文件，并从其他来源获取。</p> : <>
        {preview.status !== "exact" && <label><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> 已核对首页与题录，确认文件归属</label>}
        <button type="button" className="primary-action" disabled={!canAttach} onClick={() => void finish("read")}>确认关联并阅读</button>
        <button type="button" className="secondary-action" disabled={!canAttach} onClick={() => void finish("attach")}>确认关联开放 PDF</button>
      </>}
    </div>}
  </fieldset>;
}
