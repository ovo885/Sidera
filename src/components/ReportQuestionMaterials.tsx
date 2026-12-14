import { useEffect, useRef, useState } from "react";
import { comparisonAnchorKey } from "../lib/comparisonJudgments";
import { loadProjectReadingFile } from "../lib/projectReadingFile";
import { adoptedForQuestion, candidateCitationSeed, candidateLocalIds, decideQuestionHits, discoveryQueryKey, discoverySourceLabels, seedRelationLabels, type LiteratureCandidate, type OpenQuestionSearch,
  type ReportQuestion, type ReportQuestionDocument, type ReportQuestionEvidence, type ReportQuestionHit } from "../lib/projectLiterature";
import { SavedCandidateReview, type ReviewSavedCandidate } from "./SavedCandidateReview";
import { QuestionPaperEvidence } from "./QuestionPaperEvidence";
import { QuestionPaperPairPicker } from "./QuestionPaperPairPicker";
import { SavedEvidenceComparison, type OpenEvidenceComparison } from "./SavedEvidenceComparison";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

type OpenDocument = (target: ReportQuestionDocument) => void;
export type ReviewQuestionMaterial = (question: ReportQuestion, ...args: Parameters<ReviewSavedCandidate>) => Promise<void>;

export function papersForQuestions(candidates?: LiteratureCandidate[]) {
  const byQuestion = new Map<string, LiteratureCandidate[]>();
  for (const paper of candidates ?? []) {
    for (const id of new Set(paper.questionHits?.map(hit => hit.questionId))) {
      const entries = byQuestion.get(id);
      if (entries) entries.push(paper);
      else byQuestion.set(id, [paper]);
    }
  }
  return byQuestion;
}

function originLabel(origin: ReportQuestionHit["origins"][number]) {
  if (origin.kind === "local") return "本地文献库";
  if (origin.kind === "institution") return `武大图书馆 · ${origin.source}`;
  return origin.source === "openalex" ? "OpenAlex" : origin.source === "arxiv" ? "arXiv" : origin.source;
}

export function QuestionEvidenceList({ item, onDocument, onRemove }: {
  item: ReportQuestion; onDocument: OpenDocument; onRemove?: (ref: ReportQuestionEvidence) => void;
}) {
  return <>{item.evidence?.map((ref) => <div className="space-y-1 border-t border-line/30 py-1" key={comparisonAnchorKey(ref)}>
    <blockquote>{ref.anchor.quote}</blockquote>
    <button type="button" className="secondary-action" onClick={() => onDocument({ questionId: item.id, paperId: ref.paperId,
      title: ref.title, versionId: ref.anchor.documentVersionId, anchor: ref.anchor })}>
      {ref.title} · 原文第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页
    </button>
    <p className="break-all text-xs text-ink/60">{ref.doi && `DOI ${ref.doi} · `}{ref.anchor.sourceKind === "ocr" ? "OCR 原文" : "原生文字"} · 版本 {ref.anchor.documentVersionId}</p>
    {onRemove && <button type="button" className="secondary-action" onClick={() => onRemove(ref)}>解除这条原文的关联</button>}
  </div>)}</>;
}

export function ReportQuestionMaterials({ item, papers, state, library, onSearch, onDocument, onReviewMaterial, onOpenWatch, onOpenComparison, preferredTableId }: {
  item: ReportQuestion; papers: LiteratureCandidate[]; state: ProjectLiteratureState;
  library: { databaseDir: string; projectId: string }; onSearch: OpenQuestionSearch; onDocument: OpenDocument;
  onReviewMaterial?: ReviewQuestionMaterial; onOpenWatch?: (id: string) => void;
  onOpenComparison: OpenEvidenceComparison; preferredTableId?: string;
}) {
  const [error, setError] = useState(""), [loading, setLoading] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), [library.databaseDir, library.projectId, item.id]);
  async function openPaper(paperId: string, paper: LiteratureCandidate, adopted: boolean) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller; setLoading(paperId); setError("");
    try {
      const version = await loadProjectReadingFile(library, paperId, state, { resume: true, signal: controller.signal });
      if (controller.signal.aborted) return;
      onDocument({ questionId: item.id, paperId, title: paper.title, versionId: version?.id, materialId: adopted ? paper.id : undefined });
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setLoading("");
    }
  }
  const evidenceCount = item.evidence?.length ?? 0;
  const members = papers.map((paper) => {
    const hits = (paper.questionHits ?? []).filter((hit) => hit.questionId === item.id);
    const adopted = adoptedForQuestion(paper, item.id);
    return { paper, hits, adopted, pending: !adopted && hits.some((hit) => hit.disposition === "suggested") };
  });
  const pending = members.filter((member) => member.pending).length;
  if (!papers.length && !evidenceCount && !item.followedSearches?.length) return null;
  return <details className="space-y-2"><summary>补查材料（已采用 {members.filter((m) => m.adopted).length} 篇，{evidenceCount} 条原文{pending > 0 ? `，待筛 ${pending} 篇` : ""}）</summary>
    <QuestionPaperPairPicker question={item} materials={papers} library={library} state={state} onOpen={onDocument} />
    {!!item.evidence?.length && <SavedEvidenceComparison key={JSON.stringify([library.databaseDir, library.projectId, item.id])}
      state={state} library={library} source={{ container: "question", id: item.id }} question={item.text} evidence={item.evidence}
      preferredTableId={preferredTableId} onOpen={onOpenComparison} />}
    {item.followedSearches?.map(({ id }) => {
      const watch = state.data?.watches?.find((w) => w.id === id);
      if (!watch) return null;
      return <div key={id} className="space-y-1 border-t border-line/30 py-1">
        <p>关联规则 · {watch.request.query} · {watch.enabled ? `每 ${watch.days} 天` : "规则已暂停"}</p>
        {onOpenWatch && <button type="button" className="secondary-action" onClick={() => onOpenWatch(id)}>查看补查规则</button>}
        <button type="button" className="secondary-action" onClick={() => {
          void state.update((current) => ({ ...current, reportQuestions: current.reportQuestions?.map((q) => q.id === item.id
            ? { ...q, followedSearches: q.followedSearches?.filter((search) => search.id !== id) } : q) })).catch((failure) => setError(String(failure)));
        }}>解除问题与规则的关联</button>
      </div>;
    })}
    {members.map(({ paper, hits, adopted, pending: toReview }) => {
      const seedWork = adopted && candidateCitationSeed(paper);
      const decide = (decision: "adopted" | "dismissed" | "remove") => {
        const ids = new Set(hits.map((hit) => hit.runId));
        void state.update((current) => decideQuestionHits(current, item.id, paper.id, ids, decision)).catch((failure) => setError(String(failure)));
      };
      return <div key={paper.id} className="space-y-1 border-t border-line/30 py-2" data-question-material={paper.id}>
        <strong>{paper.title}</strong><p className="text-xs text-ink/60">{[adopted ? "已采用" : toReview ? "规则命中，待筛" : "本问题已略过", paper.doi && `DOI ${paper.doi}`, paper.access].filter(Boolean).join(" · ")}</p>
        {candidateLocalIds(paper).map((id, index, ids) => <div className="space-y-1" key={id}>
          <button type="button" className="secondary-action" disabled={!!loading} title={id} onClick={() => void openPaper(id, paper, adopted)}>
            {loading === id ? "正在读取文献…" : `打开文献取证${ids.length > 1 ? ` · 本地记录 ${index + 1}` : ""}`}</button>
          {adopted && <QuestionPaperEvidence key={JSON.stringify([library.databaseDir, library.projectId, item.id, paper.id, id])}
            library={library} state={state} candidateId={paper.id} question={item} paperId={id} onDocument={onDocument} />}
        </div>)}
        {adopted && onReviewMaterial && !candidateLocalIds(paper).length && <SavedCandidateReview item={paper}
          onReview={(candidate, origin, signal) => onReviewMaterial(item, candidate, origin, signal)}
          onFind={prefill => onSearch(prefill.query, item, undefined, { sources: prefill.sources })} />}
        {seedWork && <button type="button" className="secondary-action" onClick={() => onSearch(paper.title, item, undefined, {
          sources: ["openalex"], seed: { work: seedWork, relation: "citing" },
        })}>以这篇论文继续补查</button>}
        {hits.map((hit) => <div key={hit.runId} className="text-sm">
          <p>{hit.request.query} · {new Date(hit.checkedAt).toLocaleString()} · {Array.from(new Set(hit.origins.map(originLabel))).join("、")}</p>
          {hit.request.openQuery && <p>开放来源检索词 · {hit.request.openQuery}</p>}
          {(hit.request.yearFrom || hit.request.yearTo) && <p>年份 · {hit.request.yearFrom ?? "不限"} 至 {hit.request.yearTo ?? "不限"}</p>}
          {hit.request.entity && <p>{hit.request.entity.kind === "author" ? "作者" : "期刊"} · {hit.request.entity.name}</p>}
          {hit.request.seed && <p>种子文献 · {hit.request.seed.work} · {seedRelationLabels[hit.request.seed.relation]}</p>}
          {hit.origins.length > 0 && <details><summary>本轮来源记录（{hit.origins.length}）</summary>
            {hit.origins.map((origin) => <p className="break-all text-xs" key={origin.key}>{originLabel(origin)} · {origin.recordId || origin.key}</p>)}</details>}
          <button type="button" className="secondary-action" title={`原检索范围 · ${hit.request.sources.map((s) => discoverySourceLabels[s]).join("、")}`}
            onClick={() => onSearch(paper.doi || paper.title, item, { discoveryId: discoveryQueryKey(hit.request), runId: hit.runId, candidateId: hit.resultId })}>
            在工作台核对命中</button>
        </div>)}
        {!adopted && <button type="button" className="secondary-action" onClick={() => decide("adopted")}>{toReview ? "采用这篇文献" : "重新采用"}</button>}
        {toReview && <button type="button" className="secondary-action" onClick={() => decide("dismissed")}>本问题略过</button>}
        {adopted && <button type="button" className="secondary-action" onClick={() => decide("remove")}>解除这篇论文的关联</button>}
      </div>;
    })}
    <QuestionEvidenceList item={item} onDocument={onDocument} onRemove={(ref) => {
      const key = comparisonAnchorKey(ref);
      void state.update((current) => ({ ...current, reportQuestions: current.reportQuestions?.map((q) => q.id === item.id
        ? { ...q, evidence: q.evidence?.filter((e) => comparisonAnchorKey(e) !== key) } : q) })).catch((failure) => setError(String(failure)));
    }} />
    {error && <p role="alert">{error}</p>}
  </details>;
}
