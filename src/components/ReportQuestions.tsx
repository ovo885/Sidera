import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ResearchReport } from "../types";
import { comparisonOutputLabel, reportQuestionOrigin, type LiteratureCandidate, type OpenQuestionSearch, type ReportQuestion, type ReportQuestionDocument } from "../lib/projectLiterature";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { papersForQuestions, QuestionEvidenceList, ReportQuestionMaterials, type ReviewQuestionMaterial } from "./ReportQuestionMaterials";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import type { OpenEvidenceComparison } from "./SavedEvidenceComparison";

type QuestionSource = { line: number; excerpt: string; question?: string };

export function ReportQuestionsPanel({ report, state, source, library, onWholeReport, onOverview, onDocument, onReviewMaterial, onSearch, onOpenWatch, onOpenComparison }: {
  report: ResearchReport; state: ProjectLiteratureState; source?: QuestionSource;
  onWholeReport: () => void; onOverview: (questionId: string) => void; onDocument: (target: ReportQuestionDocument) => void;
  library?: ProjectEvidenceTarget; onReviewMaterial: ReviewQuestionMaterial; onSearch: OpenQuestionSearch; onOpenWatch: (id: string) => void;
  onOpenComparison: OpenEvidenceComparison;
}) {
  const panel = useRef<HTMLDetailsElement>(null), input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(""), [error, setError] = useState(""), [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  useEffect(() => {
    if (source && panel.current) {
      panel.current.open = true;
      if (source.question) setText(source.question);
      input.current?.focus();
    }
    setNotice(""); setError("");
  }, [source]);
  const existing = state.data?.reportQuestions?.filter((item) => item.reportId === report.id) ?? [];
  const materials = useMemo(() => papersForQuestions(state.data?.candidates), [state.data?.candidates]);
  async function save() {
    const question = text.trim();
    if (!state.data || !question || busy.current) return;
    const entry: ReportQuestion = { id: crypto.randomUUID(), text: question, reportId: report.id, reportTopic: report.topic,
      line: source?.line, excerpt: source?.excerpt, createdAt: Date.now() };
    busy.current = true; setSaving(true); setError(""); setNotice("");
    try {
      const persisted = await state.update((current) => {
        if (current.reportQuestions?.some((item) => item.reportId === entry.reportId && item.line === entry.line && item.text === question)) return current;
        return { ...current, reportQuestions: [entry, ...(current.reportQuestions ?? [])] };
      });
      setNotice(persisted.reportQuestions?.some((item) => item.id === entry.id) ? "问题已存入课题总览。" : "这条问题已在课题清单中。");
      setText("");
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { busy.current = false; setSaving(false); }
  }
  if (!state.data) return null;
  return <details ref={panel} className="space-y-2 border-t border-line/40 py-2">
    <summary data-report-origin="report-questions">{report.literatureComparison ? `${comparisonOutputLabel(report)}待补问题` : "报告待补问题"}（{existing.length}）</summary>
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <fieldset disabled={saving} className="space-y-2">
        {source ? <div><blockquote>{source.excerpt}</blockquote><button type="button" className="secondary-action"
          onClick={onWholeReport}>改为针对整份报告</button></div> : <p className="text-sm text-ink/60">针对整份报告</p>}
        <label className="field-label">待补的问题<textarea ref={input} className="field-control w-full" rows={2} maxLength={1000}
          value={text} onChange={(e) => { setText(e.target.value); setNotice(""); }} /></label>
        <button type="submit" className="secondary-action" disabled={!text.trim()}>保存到课题总览</button>
      </fieldset>
    </form>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
    {existing.map((item) => <div className="space-y-1 border-t border-line/30 py-2" key={item.id} tabIndex={-1} data-report-origin={`question-${item.id}`}>
      <strong>{item.resolvedAt ? "已处理" : "待补"} · {item.text}</strong>
      {library ? <ReportQuestionMaterials item={item} papers={materials.get(item.id) ?? []} state={state} library={library}
        preferredTableId={report.literatureComparison?.comparisonId} onOpenComparison={onOpenComparison}
        onSearch={onSearch} onReviewMaterial={onReviewMaterial} onDocument={onDocument} onOpenWatch={onOpenWatch} />
        : !!item.evidence?.length && <details><summary>处理依据（{item.evidence.length}）</summary>
          <QuestionEvidenceList item={item} onDocument={onDocument} /></details>}
      {!item.resolvedAt && <button type="button" className="secondary-action" onClick={() => onSearch(item.text, item)}>按问题补查</button>}
      <QuestionAnswerEditor item={item} state={state} />
      <button className="secondary-action" onClick={() => onOverview(item.id)}>在总览查看</button>
    </div>)}
  </details>;
}

function QuestionAnswerEditor({ item, state }: { item: ReportQuestion; state: ProjectLiteratureState }) {
  const [draft, setDraft] = useState<{ text: string; original: string }>();
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const original = item.answer ?? "", answer = draft?.text ?? original;
  async function setResolved(resolved: boolean) {
    if (busy) return;
    const at = Date.now();
    setBusy(true); setError("");
    try {
      await state.update(current => {
        const latest = current.reportQuestions?.find(q => q.id === item.id);
        if (!latest || latest.reportId !== item.reportId) throw Error("这条问题已变化，请重新打开报告。");
        if (latest.resolvedAt !== item.resolvedAt || (latest.answer ?? "") !== (draft?.original ?? original)) {
          throw Error("处理说明或状态已有更新，请核对最新记录。");
        }
        return { ...current, reportQuestions: current.reportQuestions!.map(q => q.id === item.id
          ? { ...q, resolvedAt: resolved ? at : undefined, answer: item.resolvedAt && !resolved ? q.answer : answer.trim() } : q) };
      });
      setDraft(undefined);
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setBusy(false); }
  }
  return <>
    {item.resolvedAt ? <div>{item.answer && <p>处理结果 · {item.answer}</p>}
      <button type="button" className="secondary-action" disabled={busy} onClick={() => void setResolved(false)}>重新列为待补</button></div>
      : <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void setResolved(true); }}>
        <label className="field-label grow">处理结果（可选）<input className="field-control" maxLength={2000} value={answer} disabled={busy}
          onChange={e => setDraft({ original: draft?.original ?? original, text: e.target.value })} /></label>
        <button type="button" className="secondary-action" disabled={busy || answer.trim() === original} onClick={() => void setResolved(false)}>保存处理说明</button>
        <button className="secondary-action" disabled={busy}>标为已处理</button>
      </form>}
    {error && <p role="alert">{error}{draft && <button type="button" className="secondary-action" onClick={() => {
      setDraft(undefined); setError("");
    }}>读取已保存的说明</button>}</p>}
  </>;
}

function QuestionRow({ item, papers, report, state, library, onReport, onSearch, onDocument, onReviewMaterial, onOpenWatch, onOpenComparison }: {
  item: ReportQuestion; papers: LiteratureCandidate[]; report?: ResearchReport; state: ProjectLiteratureState; library: { databaseDir: string; projectId: string };
  onReport: (id: string, origin: string) => void; onSearch: OpenQuestionSearch; onDocument: (target: ReportQuestionDocument) => void;
  onReviewMaterial?: ReviewQuestionMaterial; onOpenWatch?: (id: string) => void;
  onOpenComparison: OpenEvidenceComparison;
}) {
  return <article tabIndex={-1} data-report-question={item.id} className="space-y-1 border-t border-line/30 py-2">
    <strong>{item.text}</strong><p className="text-sm text-ink/60">{item.reportTopic} · {new Date(item.createdAt).toLocaleDateString()}</p>
    {item.excerpt && <blockquote className="text-sm">{item.excerpt}</blockquote>}
    <div className="flex flex-wrap items-center gap-2">
      {report ? <button className="secondary-action" onClick={() => onReport(item.reportId, reportQuestionOrigin(item))}>
        {item.line === undefined ? "打开原报告" : "回到报告原段"}</button> : <span className="text-xs">原报告已移出本课题</span>}
      <button className="secondary-action" onClick={() => onSearch(item.text, item)}>按问题补查</button>
    </div>
    <ReportQuestionMaterials item={item} papers={papers} state={state} library={library} onSearch={onSearch} onDocument={onDocument}
      onReviewMaterial={onReviewMaterial} onOpenWatch={onOpenWatch} onOpenComparison={onOpenComparison} preferredTableId={report?.literatureComparison?.comparisonId} />
    <QuestionAnswerEditor item={item} state={state} />
  </article>;
}

export function ReportQuestionQueue({ state, focusId, reports, library, onReport, onSearch, onDocument, onReviewMaterial, onOpenWatch, onOpenComparison }: {
  state: ProjectLiteratureState; focusId?: string; reports: ResearchReport[];
  library: { databaseDir: string; projectId: string };
  onReport: (id: string, origin: string) => void; onSearch: OpenQuestionSearch; onDocument: (target: ReportQuestionDocument) => void;
  onReviewMaterial?: ReviewQuestionMaterial; onOpenWatch?: (id: string) => void;
  onOpenComparison: OpenEvidenceComparison;
}) {
  const panel = useRef<HTMLDetailsElement>(null), handled = useRef("");
  const questions = state.data?.reportQuestions;
  const candidates = state.data?.candidates;
  const papersByQuestion = useMemo(() => papersForQuestions(candidates), [candidates]);
  useLayoutEffect(() => {
    if (!focusId || handled.current === focusId) return;
    const row = panel.current?.querySelector<HTMLElement>(`[data-report-question="${CSS.escape(focusId)}"]`);
    if (!row) return;
    for (let parent = row.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
      if (parent === panel.current) break;
    }
    handled.current = focusId;
    row.focus({ preventScroll: true }); row.scrollIntoView({ block: "nearest" });
  }, [focusId, questions]);
  if (!questions?.length) return null;
  const pending = questions.filter((q) => !q.resolvedAt), done = questions.filter((q) => q.resolvedAt);
  const reportsById = new Map(reports.map((r) => [r.id, r]));
  const row = (item: ReportQuestion) => <QuestionRow key={item.id} item={item} papers={papersByQuestion.get(item.id) ?? []} report={reportsById.get(item.reportId)}
    state={state} library={library} onReport={onReport} onSearch={onSearch} onDocument={onDocument}
    onReviewMaterial={onReviewMaterial} onOpenWatch={onOpenWatch} onOpenComparison={onOpenComparison} />;
  return <details ref={panel} className="space-y-2 border-t border-line/30 py-2"><summary>课题待补问题（{pending.length}）</summary>
    {pending.map(row)}
    {done.length > 0 && <details><summary>已处理（{done.length}）</summary>{done.map(row)}</details>}
  </details>;
}
