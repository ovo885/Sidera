import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { getResearchRestoreRevision, saveReportWithAnswers } from "../data/researchStore";
import { getDocumentPageText } from "../lib/desktop";
import { validateDocumentEvidenceText } from "../lib/documentEvidenceNavigation";
import type { ReportQuestion, ReportQuestionEvidence } from "../lib/projectLiterature";
import { reportAnswerKey, reportAnswerOrigin, snapshotReportAnswer } from "../lib/reportAnswers";
import type { ResearchReport } from "../types";

export function ReportQuestionAppendix({ report, reports, questions, projectId, libraryKey, databaseDir, onOpen, onRefresh, onSelect }: {
  report: ResearchReport; reports: ResearchReport[]; questions?: ReportQuestion[];
  projectId?: string; libraryKey: string; databaseDir?: string;
  onOpen: (ref: ReportQuestionEvidence, origin: string, index: number) => void;
  onRefresh: () => Promise<void>; onSelect: (id: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => saving.current?.abort(), [report.id, projectId, libraryKey]);

  const frozen = report.questionAppendix?.answers;
  const parent = reports.find((item) => item.id === report.parentReportId);
  const candidates = useMemo(() => {
    const byId = new Map(reports.map((item) => [item.id, item]));
    const ancestors = new Set<string>();
    let current: ResearchReport | undefined = report;
    while (current && !ancestors.has(current.id)) {
      ancestors.add(current.id);
      current = current.parentReportId ? byId.get(current.parentReportId) : undefined;
    }
    const saved = new Map(frozen?.map((answer) => [answer.questionId, reportAnswerKey(answer)]));
    return (questions ?? []).flatMap((question) => {
      if (!ancestors.has(question.reportId) || !question.resolvedAt || !question.answer?.trim()) return [];
      const answer = snapshotReportAnswer(question);
      const key = reportAnswerKey(answer);
      return saved.get(question.id) === key ? [] : [{ answer, key }];
    });
  }, [report, reports, questions, frozen]);
  const chosen = candidates.filter((candidate) => selected.includes(candidate.key));

  async function save() {
    if (!chosen.length || !projectId || saving.current) return;
    const revision = getResearchRestoreRevision();
    const controller = new AbortController();
    saving.current = controller;
    setBusy(true);
    setError("");
    try {
      const verified = [];
      for (const candidate of chosen) {
        const answer = structuredClone(candidate.answer);
        for (const ref of answer.evidence) {
          controller.signal.throwIfAborted();
          const page = await getDocumentPageText({ databaseDir, projectId, paperId: ref.paperId,
            versionId: ref.anchor.documentVersionId, pageIndex: ref.anchor.pageIndex });
          ref.anchor = await validateDocumentEvidenceText(ref.anchor, page);
        }
        verified.push(answer);
      }
      controller.signal.throwIfAborted();
      const next = await saveReportWithAnswers(projectId, libraryKey, report.id, verified, revision, controller.signal);
      if (controller.signal.aborted) return;
      await onRefresh();
      if (!controller.signal.aborted) onSelect(next.id);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      saving.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (!frozen?.length && !candidates.length) return null;
  return <section className="space-y-3 border-t border-line/40 py-3" aria-label="会后补查">
    <h2 className="panel-title">会后补查</h2>
    {frozen?.map((answer, i) => {
      const earlier = parent?.questionAppendix?.answers.find((item) => item.questionId === answer.questionId);
      return <article key={answer.questionId} className="space-y-1">
        <h3 className="font-medium">{answer.question}</h3>
        <p>{answer.answer}</p>
        {answer.excerpt && <blockquote className="text-sm text-ink/60">原报告判断 · {answer.excerpt}</blockquote>}
        {answer.evidence.map((ref, j) => {
          const origin = reportAnswerOrigin(answer.questionId, j);
          return <div key={origin}>
            <button className="secondary-action" data-report-origin={origin} onClick={() => onOpen(ref, origin, j)}>
              〔补{i + 1}.{j + 1}〕{ref.title} · 原文第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页
            </button>
            <blockquote className="text-sm">{ref.anchor.quote}</blockquote>
            <small className="break-all text-ink/60">{ref.doi && `DOI ${ref.doi} · `}版本 {ref.anchor.documentVersionId}</small>
          </div>;
        })}
        {!answer.evidence.length && <p className="text-sm text-ink/60">此项为处理说明，尚无页级原文依据。</p>}
        {parent && (!earlier || reportAnswerKey(earlier) !== reportAnswerKey(answer)) &&
          <small className="text-ink/60">{earlier ? "本版更新" : "本版新增"}</small>}
      </article>;
    })}
    {!!frozen?.length && parent && <button className="secondary-action" onClick={() => onSelect(parent.id)}>查看上一版报告</button>}
    {candidates.length > 0 && <details className="space-y-2">
      <summary>选择已处理问题（{candidates.length}）</summary>
      <fieldset disabled={busy} className="space-y-2">
        {candidates.map(({ answer, key }) => <label key={answer.questionId} className="block">
          <input type="checkbox" checked={selected.includes(key)}
            onChange={(event) => setSelected(event.target.checked ? [...selected, key] : selected.filter((item) => item !== key))} /> {answer.question}
          <span className="block text-sm">{answer.answer}</span>
          <small className="text-ink/60">{answer.evidence.length ? `${answer.evidence.length} 条页级原文` : "仅处理说明"}</small>
        </label>)}
        <button type="button" className="primary-action" disabled={!chosen.length || !projectId} onClick={() => void save()}>
          {busy ? "正在核对并保存…" : "保存为报告修订版"}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </details>}
  </section>;
}
