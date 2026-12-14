import { useLayoutEffect, useMemo, useState } from "react";
import type { Paper, ResearchReport } from "../types";
import type { SideraDocumentVersion } from "../lib/desktop";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import type { LocalPaperMaterial } from "../lib/candidateLocalMaterials";
import type { ReadingListReturn } from "../lib/literatureReading";
import { CandidateLocalMaterials, useCandidateLocalMaterials } from "./CandidateLocalMaterials";
import { citedWritingPassages, numberedReportPassages, reportEvidencePassages } from "../lib/literatureFollowUp";
import { comparisonAnchorKey } from "../lib/comparisonJudgments";
import { rolesForTableRef, tableRoleLabels } from "../lib/tableExcerpt";
import { candidateLocalIds, candidateMaterialIdentity, comparisonCellUsed, fieldsForComparison, normalizeLiteratureDoi,
  type ComparisonEvidence, type EvidenceGroup, type LiteratureCandidate, type LiteratureComparison, type ReportQuestion } from "../lib/projectLiterature";

export function CandidateResearchUses({ item, tables, reports, groups, questions, library, restore, onReadyToRestore,
  onReadLocal, onLinkLocal, onOriginal, onGroup, onComparison, onReport }: {
  item: LiteratureCandidate; tables: LiteratureComparison[]; reports: ResearchReport[];
  groups: EvidenceGroup[]; questions: ReportQuestion[]; library?: ProjectEvidenceTarget; restore?: ReadingListReturn["usage"];
  onReadyToRestore: (usage: NonNullable<ReadingListReturn["usage"]>) => void;
  onReadLocal?: (paper: Paper, version: SideraDocumentVersion, origin: string) => void;
  onLinkLocal: (material: LocalPaperMaterial, signal: AbortSignal) => Promise<void>;
  onOriginal?: (ref: ComparisonEvidence, origin: string) => void;
  onGroup?: (id: string, origin: string, paperId?: string) => void;
  onComparison: (id: string, origin?: string) => void; onReport: (id: string, origin: string) => void;
}) {
  const [expanded, setOpen] = useState(!!restore);
  useLayoutEffect(() => { if (restore) setOpen(true); }, [restore]);
  const open = expanded || !!restore;
  const identity = useMemo(() => candidateMaterialIdentity(item), [item]);
  const ids = new Set(candidateLocalIds(item)), doi = identity?.kind === "doi" ? identity.doi : undefined;
  const discover = !!library && !!identity && !ids.size;
  const lookup = useCandidateLocalMaterials(library, discover && open ? identity : undefined, restore?.paperId);
  if (lookup.selected) ids.add(lookup.selected.id);
  // A saved DOI can still identify an archived report after its local paper has gone.
  const doiFallback = !ids.size && (!discover || (!lookup.recordPending && !lookup.rows.length && !lookup.error));
  const matches = (id: string, value?: string) => ids.has(id) || (doiFallback && !!doi && doi === normalizeLiteratureDoi(value));
  const matchesRef = (ref: ComparisonEvidence & { doi?: string }) => matches(ref.paperId, ref.doi);
  const sources = open ? [
    ...groups.map((g) => ({ kind: "group" as const, id: g.id, label: "课题证据组", title: g.title,
      parts: g.tableParts, reportId: undefined, evidence: g.evidence.filter(matchesRef) })),
    ...questions.map((q) => ({ kind: "question" as const, id: q.id, label: q.resolvedAt ? "已处理问题" : "待补问题", title: q.text,
      parts: undefined, reportId: q.reportId, evidence: (q.evidence ?? []).filter(matchesRef) })),
  ].filter((source) => source.evidence.length) : [];
  const columns = open ? tables.flatMap((table) => table.papers.filter((paper) => matches(paper.id, paper.doi)).map((paper) => {
    const fields = fieldsForComparison(table);
    return { table, paper, firstField: fields[0], used: fields.filter((field) => comparisonCellUsed(table.rows[paper.id]?.[field])) };
  })) : [];
  const writing = open ? citedWritingPassages(tables, (ref) => matches(ref.paperId, ref.doi)) : [];
  const cited = open ? reports.flatMap((report) => {
    const matched = (ref: { paperId: string; doi?: string }) => matches(ref.paperId, ref.doi);
    const linked = reportEvidencePassages(report, matched, false, matched);
    const numbered = report.literatureComparison ? [] : numberedReportPassages(report).filter((line) => line.paperIds.some((id) => ids.has(id)));
    const passages = [...linked, ...numbered];
    return passages.length ? [{ report, passages }] : [];
  }) : [];

  const pending = discover && (lookup.recordPending || lookup.filePending);
  const waitingForChoice = discover && lookup.rows.length > 1 && !lookup.selected;
  useLayoutEffect(() => {
    if (restore && !pending) onReadyToRestore(restore);
  }, [restore, pending, onReadyToRestore]);
  if (!ids.size && !identity) return null;
  return <details className="space-y-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{discover ? "查找本地全文与研究用途" : "这篇文献用在哪里"}</summary>
    {open && <>
      {discover && <CandidateLocalMaterials library={library} identity={identity} lookup={lookup} onRead={onReadLocal} onLink={onLinkLocal} />}
      {!pending && !waitingForChoice && !lookup.error && (!discover || lookup.selected) && !sources.length && !columns.length && !writing.length && !cited.length &&
        <p className="text-sm">当前课题还没有使用这篇文献的记录。</p>}
      {sources.map((source) => <details key={`${source.kind}-${source.id}`} className="space-y-2">
        <summary>{source.label} · {source.title}（本篇 {source.evidence.length} 条）</summary>
        {source.evidence.map((ref) => {
          const origin = JSON.stringify([source.kind, source.id, comparisonAnchorKey(ref)]);
          const roles = source.parts ? rolesForTableRef(source.parts, ref) : ref.tableRoles;
          const roleLabel = roles?.map((role) => tableRoleLabels[role]).join("、");
          return <div key={origin} className="space-y-1">
            <blockquote className="break-words text-sm">{ref.anchor.quote}</blockquote>
            {onOriginal && <button type="button" className="secondary-action" data-paper-use={origin}
              title={ref.anchor.documentVersionId} onClick={() => onOriginal(ref, origin)}>
              {roleLabel && `${roleLabel} · `}原文第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页
            </button>}
          </div>;
        })}
        {source.kind === "group" && onGroup && <button type="button" className="secondary-action"
          data-paper-use={JSON.stringify(["group", source.id])}
          onClick={() => onGroup(source.id, JSON.stringify(["group", source.id]), lookup.selected?.id)}>打开课题证据组</button>}
        {source.reportId && reports.some((r) => r.id === source.reportId) && <button type="button" className="secondary-action"
          onClick={() => onReport(source.reportId!, `question-${source.id}`)}>打开报告中的问题</button>}
      </details>)}
      {columns.map(({ table, paper, firstField, used }) => <div key={JSON.stringify([table.id, paper.id])} className="space-y-1">
        <p className="text-sm">比较表 · {table.question.trim() || "未命名比较表"}{ids.size > 1 && ` · ${paper.title}`}</p>
        <div className="flex flex-wrap gap-2">
          {used.map((field) => <button key={field} type="button" className="secondary-action"
            onClick={() => onComparison(table.id, JSON.stringify([table.id, paper.id, field]))}>{field}</button>)}
          {!used.length && <button type="button" className="secondary-action" onClick={() => onComparison(table.id,
            firstField ? JSON.stringify([table.id, paper.id, firstField]) : undefined)}>打开待填写的论文列</button>}
        </div>
      </div>)}
      {writing.map(({ table, title, number, text, origin }) => <div key={origin} className="space-y-1">
        <p className="text-sm">写作草稿 · {table.question || "未命名草稿"}</p>
        <button type="button" className="secondary-action text-left" onClick={() => onComparison(table.id, origin)}>
          {title || "未命名章节"} · 第 {number} 段{text.trim() && ` · ${text.trim().slice(0, 60)}`}</button>
      </div>)}
      {cited.map(({ report, passages }) => <details key={report.id} className="space-y-1">
        <summary>报告 · {report.topic} · {new Date(report.createdAt).toLocaleString()}（{passages.length} 处）</summary>
        {passages.map(({ origin, text }) => <button key={origin} type="button" className="secondary-action block text-left"
          onClick={() => onReport(report.id, origin)}>{text.trim()}</button>)}
      </details>)}
    </>}
  </details>;
}
