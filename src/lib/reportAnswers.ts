import type { ResearchReport } from "../types";
import type { ReportQuestion, ReportQuestionEvidence } from "./projectLiterature";
import { comparisonEvidenceKey, escapeComparisonText } from "./comparisonReportText.ts";

export type ReportAnswer = {
  questionId: string; sourceReportId: string; sourceTopic: string; line?: number; excerpt?: string;
  question: string; answer: string; resolvedAt: number; evidence: ReportQuestionEvidence[];
};

export function snapshotReportAnswer(question: ReportQuestion): ReportAnswer {
  if (!question.resolvedAt || !question.answer?.trim()) throw Error("请先填写处理说明并将问题标为已处理。");
  return { questionId: question.id, sourceReportId: question.reportId, sourceTopic: question.reportTopic,
    line: question.line, excerpt: question.excerpt, question: question.text, answer: question.answer.trim(),
    resolvedAt: question.resolvedAt, evidence: structuredClone(question.evidence ?? []) };
}

export function reportAnswerKey(answer: ReportAnswer) {
  return JSON.stringify([answer.questionId, answer.sourceReportId, answer.sourceTopic, answer.line, answer.excerpt,
    answer.question, answer.answer, answer.resolvedAt, answer.evidence.map((ref) => [comparisonEvidenceKey(ref),
      ref.title, ref.doi, ref.anchor.pageIndex, ref.anchor.pageLabel, ref.anchor.sourceKind,
      ref.anchor.startOffsetUtf16, ref.anchor.endOffsetUtf16, ref.anchor.quote])]);
}

export function reportAnswerOrigin(questionId: string, index: number) {
  return `answer-${questionId}-${index}`;
}

export function reportInLiteratureWorkspace(report: ResearchReport, libraryKey: string) {
  return (!report.literatureComparison || report.literatureComparison.libraryKey === libraryKey)
    && (!report.snapshotComparison || report.snapshotComparison.libraryKey === libraryKey)
    && (!report.questionAppendix || report.questionAppendix.libraryKey === libraryKey);
}

export function reportAnswerLayout(report: ResearchReport, content = report.content) {
  const ranges: { answer: ReportAnswer; first: number; last: number }[] = [];
  const evidenceLinks: { key: string; marker: string; claim: number; source: number }[] = [];
  const answers = report.questionAppendix?.answers;
  if (!answers?.length) return { text: content, insertionOffset: content.length, ranges, evidenceLinks };
  // Keep the original bibliography last, including for Word/HTML which rebuild it.
  const heading = /^#{1,4}[ \t]+(?:原文依据|参考文献|References)[ \t]*\r?$/im.exec(content);
  const insertionOffset = heading?.index ?? content.length;
  const prefix = `${content.slice(0, insertionOffset).trimEnd()}\n\n`;
  const firstAppendixLine = prefix.split(/\r\n?|\n/).length;
  const lines = ["## 会后补查"];
  let nextLineStart = prefix.length + lines[0].length + 1;
  function append(line: string) {
    const start = nextLineStart;
    lines.push(line);
    nextLineStart += line.length + 1;
    return start;
  }
  const safe = escapeComparisonText;
  answers.forEach((answer, i) => {
    const first = firstAppendixLine + lines.length + 1;
    const marker = (index: number) => `〔补${i + 1}.${index + 1}〕`;
    append(""); append(`### ${safe(answer.question)}`); append("");
    const statement = safe(answer.answer);
    let claim = append(statement + answer.evidence.map((_, j) => marker(j)).join("")) + statement.length;
    if (answer.excerpt) { append(""); append(`原报告判断 · ${safe(answer.excerpt)}`); }
    if (!answer.evidence.length) { append(""); append("此项为处理说明，尚无页级原文依据。"); }
    for (const [j, ref] of answer.evidence.entries()) {
      const page = ref.anchor.pageLabel || String(ref.anchor.pageIndex + 1);
      if (j === 0) append("");
      const citation = marker(j);
      const source = append(`- ${citation}${safe(ref.title)}${ref.doi ? ` · DOI ${safe(ref.doi)}` : ""} · 第 ${safe(page)} 页 · 版本 ${safe(ref.anchor.documentVersionId)} · ${safe(ref.anchor.quote)}`) + 2;
      evidenceLinks.push({ key: `answer-${i + 1}-${j + 1}`, marker: citation, claim, source });
      claim += citation.length;
    }
    ranges.push({ answer, first, last: firstAppendixLine + lines.length - 1 });
  });
  const suffix = content.slice(insertionOffset);
  return { text: `${prefix}${lines.join("\n")}${suffix ? `\n\n${suffix}` : ""}`, insertionOffset, ranges, evidenceLinks };
}

export function reportBodyWithAnswers(report: ResearchReport, content = report.content) {
  return reportAnswerLayout(report, content).text;
}
