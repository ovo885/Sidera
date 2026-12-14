import type { TaskLog } from "../types";
import { translationPagesComplete, type TranslationJob } from "./projectLiterature";

export const translationSession = crypto.randomUUID();

export function translationJobStatus(job: TranslationJob): TranslationJob["status"] {
  if (translationPagesComplete(job.pages, new Set(job.finished), job.failed.length)) return "completed";
  return job.status === "running" && job.session !== translationSession ? "interrupted" : job.status;
}

export function translationRange(job: TranslationJob) {
  if (job.selection) return `第 ${job.selection.pageIndex + 1} 页选段`;
  const first = job.pages[0], last = job.pages.at(-1);
  const pages = first === last ? `第 ${first} 页` : `第 ${first}–${last} 页`;
  return job.rangeLabel ? `${job.rangeLabel} · ${pages}` : pages;
}

export function translationTargetPage(job: TranslationJob) {
  const completed = new Set(job.finished);
  return job.failed[0]?.page ?? job.pages.find(page => !completed.has(page)) ?? job.pages[0] ?? 1;
}

export function translationLogFields(job: TranslationJob): Omit<TaskLog, "id" | "createdAt" | "projectId"> {
  const status = translationJobStatus(job);
  const range = translationRange(job);
  const ocr = job.ocrPages?.length ? `使用 OCR 原文的页面共 ${job.ocrPages.length} 页。` : "";
  return {
    stage: job.prepareOnly ? "document-text" : "translation",
    title: `${range} · ${job.title}`,
    status: status === "completed" ? "done" : status,
    inputSummary: job.prepareOnly ? `本机提取${job.recognizeScans ? "与扫描页识别" : ""} · ${range}` : `${job.provider} · ${job.model} · ${range}`,
    outputSummary: `已完成 ${job.finished.length}/${job.pages.length} 页，失败 ${job.failed.length} 页。${ocr}`,
    durationMs: job.updatedAt - job.startedAt,
  };
}

export function displayTranslationLog(log: TaskLog, job?: TranslationJob): TaskLog {
  // Early versions wrote every translation (including selections) as a review without report parameters.
  const legacy = log.stage === "review" && !log.rawInput && log.title.startsWith("全文翻译 · ");
  if (!legacy && log.stage !== "translation" && log.stage !== "document-text") return log;
  if (job) return { ...log, ...translationLogFields(job) };
  return legacy ? { ...log, stage: "translation" } : log;
}
