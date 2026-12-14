import type { DocumentPdfSession } from "./documentPdfJsAdapter";
import type { DocumentOcrSnapshot, DocumentReaderService, DocumentReaderTarget } from "./documentReaderContract";

export type TranslationPageOptions = { recognizeScans: boolean; signal: AbortSignal; onProgress: (message: string) => void };
type PageRequest = TranslationPageOptions & {
  service: DocumentReaderService;
  session: Pick<DocumentPdfSession, "renderPagePng">;
  target: DocumentReaderTarget & { versionId: string; pageIndex: number };
  sha256: string;
  prepareDocument?: () => Promise<void>;
};

const missingText = new Set(["SIDERA_DOCUMENT_PARSE_NOT_READY", "SIDERA_DOCUMENT_PAGE_TEXT_NOT_FOUND", "SIDERA_DOCUMENT_NATIVE_SOURCE_NOT_READY",
  "SIDERA_DOCUMENT_OCR_SOURCE_NOT_READY", "SIDERA_DOCUMENT_OCR_PAGE_NOT_PARSED", "SIDERA_DOCUMENT_OCR_NOT_PREPARED"]);
const errorCode = (error: unknown) => error instanceof Error ? error.message : String(error);
const running = (job: DocumentOcrSnapshot) => ["awaiting-upload", "queued", "running"].includes(job.state);
// The native start command retires abandoned jobs after DOCUMENT_OCR_JOB_TIMEOUT_MS.
const expired = (job: DocumentOcrSnapshot) => Date.now() - job.updatedAtMs >= 90_000;

function waitForOcr(signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, 450);
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function prepareTranslationPage({ service, session, target, sha256, prepareDocument, recognizeScans, signal, onProgress }: PageRequest) {
  const pageNumber = target.pageIndex + 1;
  async function read() {
    signal.throwIfAborted();
    try {
      const page = await service.loadPageText(target, signal);
      signal.throwIfAborted();
      if (page.documentVersionId !== target.versionId || page.documentSha256 !== sha256 || page.pageIndex !== target.pageIndex) {
        throw Error("本页文字与要翻译的 PDF 版本或页码不符。");
      }
      return page.text.trim() ? page : undefined;
    } catch (error) {
      if (!missingText.has(errorCode(error))) throw error;
    }
  }

  const existing = await read();
  if (existing) return existing;
  if (prepareDocument) {
    onProgress(`正在本机提取 PDF 文字 · 第 ${pageNumber} 页`);
    await prepareDocument();
    signal.throwIfAborted();
    const extracted = await read();
    if (extracted) return extracted;
  }
  if (!recognizeScans) throw Error("本页缺少可读文字。可启用「在本机识别扫描页」后重试此页。");
  const preference = await service.loadSourcePreference(target, signal);
  if (preference?.preference === "native") throw Error("本页已指定原生文字。可在「证据」中将文字来源改为自动后重试。");
  if (!service.startOcr || !service.loadOcrSnapshot || !service.loadOcrCapability) {
    throw Error("当前阅读器无法启动 OCR，请关联带文字的 PDF。");
  }
  signal.throwIfAborted();
  const checkJob = (job: DocumentOcrSnapshot, id?: string) => {
    if (!job.jobId || job.documentVersionId !== target.versionId || job.pageIndex !== target.pageIndex || (id && job.jobId !== id)) {
      throw Error("OCR 任务与所选 PDF 页面不符。");
    }
    return job;
  };
  let job = await service.loadCurrentOcr?.(target, signal);
  if (job) checkJob(job);
  let ownedId: string | undefined;
  try {
    signal.throwIfAborted();
    onProgress(`正在本机识别第 ${pageNumber} 页`);
    if (!job || (job.state !== "ready" && (!running(job) || expired(job)))) {
      if (!(await service.loadOcrCapability(signal)).installed) throw Error("本机缺少 OCR 模型，请安装模型或关联带文字的 PDF。");
      signal.throwIfAborted();
      const png = await session.renderPagePng({ pageNumber, signal });
      signal.throwIfAborted();
      try {
        job = checkJob(await service.startOcr({ ...target, png: png.blob }));
        ownedId = job.jobId;
      } catch (error) {
        if (errorCode(error) !== "SIDERA_DOCUMENT_OCR_BUSY") throw error;
        signal.throwIfAborted();
        // Another reader may have started this same page between our lookup and submission.
        job = await service.loadCurrentOcr?.(target, signal);
        if (!job || !(running(checkJob(job)) || job.state === "ready")) throw Error("另一页正在使用本机 OCR，完成后可重试此页。");
      }
    }
    const id = job.jobId;
    while (running(job)) {
      if (expired(job)) throw Error("此页 OCR 长时间未更新，可在任务中重试。");
      await waitForOcr(signal);
      job = checkJob(await service.loadOcrSnapshot({ ...target, jobId: id }, signal), id);
    }
    signal.throwIfAborted();
    if (job.state !== "ready") throw Error(`本页 OCR 未完成（${job.errorCode || job.state}）。`);
    const recognized = await read();
    if (!recognized) throw Error("本页 OCR 已完成，未识别出可供翻译的文字。");
    return recognized;
  } finally {
    if (ownedId && job && running(job)) await service.cancelOcr?.({ ...target, jobId: ownedId }).catch(() => {});
  }
}
