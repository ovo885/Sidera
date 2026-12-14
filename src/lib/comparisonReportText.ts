import type { ResearchReport } from "../types";
import type { ComparisonEvidence, ComparisonReportParagraph, LiteratureComparison } from "./projectLiterature";
import { abstractExcerptKey, abstractMarker, abstractSourceText, reportAbstractLinks, validAbstractExcerpt, type AbstractExcerpt } from "./comparisonAbstracts.ts";
import { comparisonMaterialLabel, hasComparisonMaterial, reproductionFields, tableEvidencePrefix, type ComparisonCell } from "./comparisonCells.ts";
import { comparabilityLabels, comparisonAnchorKey, judgmentCoverage, judgmentEvidence, revisedCellExcerpts, type ComparisonJudgment } from "./comparisonJudgments.ts";
import { proposalGapCoverage, proposalGapLabels, type ProposalGap } from "./proposalGaps.ts";
import { writingAttribution, writingBasisChanges, writingCoverage, writingGroupTitles, writingParagraphSource,
  writingSourceChanges, type WritingParagraph } from "./relatedWriting.ts";

type ReportSnapshot = NonNullable<ResearchReport["literatureComparison"]>;
type Reference = ReportSnapshot["references"][number];
type WritingBinding = Extract<ComparisonReportParagraph, { kind: "writing" }>;

export const escapeComparisonText = (value: string) =>
  value.replace(/[\\`*_{}[\]<>#|]/g, "\\$&").replace(/\s+/g, " ").trim();

export function comparisonCellReportText(field: string, cell?: ComparisonCell) {
  const value = escapeComparisonText(cell?.value ?? "");
  const label = hasComparisonMaterial(cell) ? comparisonMaterialLabel(cell) : "论文内容待核对";
  let text = `${escapeComparisonText(field)}：${value || label}${value && cell?.material ? `（${label}）` : ""}`;
  if (cell?.unit?.trim()) text += ` · 单位 ${escapeComparisonText(cell.unit)}`;
  if (cell?.conditions?.trim()) text += ` · 条件 ${escapeComparisonText(cell.conditions)}`;
  return text;
}

export function comparisonJudgmentText(field: string, entry: ComparisonJudgment) {
  return `${escapeComparisonText(field)} · ${comparabilityLabels[entry.assessment]}：${escapeComparisonText(entry.text) || "理由待补"}`;
}

export function proposalGapText(gap: ProposalGap, table: LiteratureComparison, format = escapeComparisonText) {
  const scope = format(gap.scope) || `本表纳入的 ${table.papers.length} 篇文献`;
  const action = gap.nextStep.trim() ? ` · 下一步 ${format(gap.nextStep)}` : "";
  return `${proposalGapLabels[gap.kind]} · ${format(gap.field)}：${format(gap.question)} · 核查范围 ${scope}${action}`;
}

export function comparisonSourceSection(references: Reference[], includeRoles = true, abstracts: AbstractExcerpt[] = []) {
  const lines = references.map((ref, i) => {
    const doi = ref.doi ? ` · DOI ${escapeComparisonText(ref.doi)}` : "";
    const page = escapeComparisonText(ref.anchor.pageLabel || String(ref.anchor.pageIndex + 1));
    return `- 〔${i + 1}〕${escapeComparisonText(ref.title)}${doi} · ${includeRoles ? tableEvidencePrefix(ref) : ""}第 ${page} 页 · 版本 \`${ref.anchor.documentVersionId}\` — ${escapeComparisonText(ref.anchor.quote)}`;
  });
  for (const [i, ref] of abstracts.entries()) lines.push(`- ${abstractMarker(i + 1)}${abstractSourceText(ref, escapeComparisonText)}`);
  return lines.length ? `\n\n## 原文依据\n\n${lines.join("\n")}` : "";
}

export function comparisonEvidenceKey(ref: ComparisonEvidence) {
  return JSON.stringify([ref.paperId, ref.id, ref.anchor.documentVersionId, ref.anchor.documentSha256, ref.anchor.id, ref.anchor.quoteSha256]);
}

export function revisionEvidenceField(entry: { crossPaper: boolean; paperId?: string; gapId?: string; field?: string; evidenceFields?: Record<string, string> }, ref: ComparisonEvidence) {
  if (entry.crossPaper) return entry.evidenceFields?.[comparisonAnchorKey(ref)] ?? entry.field;
  return entry.gapId || entry.paperId === ref.paperId ? entry.field : undefined;
}

function editableParagraphText(text: string, coverage?: string) {
  const suffix = coverage && `（${coverage}）`;
  return suffix && text.endsWith(suffix) ? text.slice(0, -suffix.length) : text;
}

function writingUpdate(table: LiteratureComparison, binding: WritingBinding, passage: WritingParagraph,
  cited: Reference[], text: string) {
  const pending = writingSourceChanges(table, passage);
  const evidence = new Map(passage.evidence.map(ref => [comparisonAnchorKey(ref), ref]));
  const originals = new Set(cited.map(comparisonAnchorKey));
  const added = [...evidence.values()].filter(ref => !originals.has(comparisonAnchorKey(ref)));
  const removed = cited.filter(ref => !evidence.has(comparisonAnchorKey(ref)));
  const changes = writingBasisChanges(binding, { attributions: passage.evidence.map(writingAttribution), judgment: passage.judgment });
  const sourceText = escapeComparisonText(passage.text);
  const wordingChanged = sourceText !== (binding.sourceText ?? text) && sourceText !== text;
  if (!pending.changed && !changes.cells.length && !changes.judgment && !added.length && !removed.length && !wordingChanged) return;
  const missingBaseline = passage.evidence.some(ref => ref.comparisonCell && !ref.comparisonCell.snapshot);
  return { ...changes, pending, passage, added, removed, sourceText, missingBaseline };
}

export function comparisonReportEntries(report: ResearchReport, source?: LiteratureComparison) {
  const snapshot = report.literatureComparison;
  const entries: Array<{ line: number; text: string; paperId?: string; field?: string; reproductionItem: boolean; crossPaper: boolean; evidenceFields?: Record<string, string>; gapId?: string; gapQuestion?: string;
    writing?: WritingBinding; writingUpdate?: ReturnType<typeof writingUpdate>; coverage?: string; comparisonText?: string; sourceCellText?: string;
    citations: NonNullable<ReportSnapshot["citations"]>; additionalEvidence: ComparisonEvidence[]; additionalAbstracts: AbstractExcerpt[] }> = [];
  if (!snapshot?.citations) return entries;
  const reproduction = snapshot.purpose ? snapshot.purpose === "reproduction" : report.content.includes("\n## 逐篇复现条件\n");
  const table = source?.id === snapshot.comparisonId ? source : undefined;
  const mapped = new Map(snapshot.paragraphs?.map((paragraph) => [paragraph.line, paragraph]));
  const firstAbstractAt = new Map<number, number>();
  for (const link of reportAbstractLinks(report)) if (!firstAbstractAt.has(link.line)) firstAbstractAt.set(link.line, link.offset);
  const headings = new Map<string, string | undefined>();
  const paperIds = new Set<string>();
  for (const paper of table?.papers ?? []) {
    paperIds.add(paper.id);
    const heading = `### ${escapeComparisonText(paper.title)}${paper.doi ? ` · DOI ${escapeComparisonText(paper.doi)}` : ""}`;
    headings.set(heading, headings.has(heading) ? undefined : paper.id);
  }
  let start = 0, headingPaper: string | undefined, cursor = 0;
  for (const [line, text] of report.content.split("\n").entries()) {
    if (text === "## 原文依据") break;
    const end = start + text.length;
    if (text.startsWith("#")) headingPaper = headings.get(text);
    if (text.startsWith("- ")) {
      while (cursor < snapshot.citations.length && snapshot.citations[cursor].offset < start) cursor++;
      const first = cursor;
      while (cursor < snapshot.citations.length && snapshot.citations[cursor].offset < end) cursor++;
      const citations = snapshot.citations.slice(first, cursor);
      const markerAt = Math.min(citations[0]?.offset ?? end, firstAbstractAt.get(line) ?? end);
      const body = text.slice(2, markerAt - start);
      const binding = mapped.get(line);
      const frozenAbstracts = new Set((binding && "abstractIndices" in binding ? binding.abstractIndices ?? [] : [])
        .flatMap(i => snapshot.abstractReferences?.[i] ? [abstractExcerptKey(snapshot.abstractReferences[i])] : []));
      const crossPaper = binding?.kind === "cross-paper";
      const gapRow = binding?.kind === "proposal-gap" ? binding : undefined;
      const writing = binding?.kind === "writing" ? binding : undefined;
      const passage = writing && writingParagraphSource(table, writing.sectionId, writing.paragraphId);
      const sourceGap = gapRow && table?.proposalGaps?.find((gap) => gap.id === gapRow.gapId);
      const paperId = crossPaper || gapRow || writing ? undefined : binding?.paperId ?? headingPaper;
      const row = paperId && table?.rows[paperId];
      const matchingFields = !binding && paperId ? [...new Set([...Object.keys(row ?? {}), ...(reproduction ? reproductionFields : [])])]
        .filter((name) => body.startsWith(`${escapeComparisonText(name)}：`)) : [];
      const field = binding?.field ?? (matchingFields.length === 1 ? matchingFields[0] : undefined);
      const reproductionItem = Boolean(reproduction && paperId && field && reproductionFields.includes(field) && (!binding?.kind || binding.kind === "paper"));
      const cited = citations.map((c) => snapshot.references[c.referenceIndex]);
      const seen = new Set(cited.filter(Boolean).map(comparisonAnchorKey));
      let candidates: ComparisonEvidence[] = [];
      if (passage) candidates = passage.evidence;
      else if (sourceGap && table) candidates = judgmentEvidence(table, sourceGap.field, sourceGap.evidence).selected;
      else if (crossPaper && field && table) candidates = judgmentEvidence(table, field).selected;
      else if (row && field && cited.every((ref) => ref?.paperId === paperId)) {
        candidates = (row[field]?.evidence ?? []).filter((ref) => ref.paperId === paperId);
      }
      const additionalEvidence = candidates.filter((ref) => {
        const key = comparisonAnchorKey(ref);
        if (!ref.anchor.quote.trim() || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const coverage = crossPaper ? binding.coverage : gapRow?.coverage ?? writing?.coverage;
      const textValue = editableParagraphText(body, coverage);
      const cell = field && row && binding?.kind !== "measurement" ? row[field] : undefined;
      const additionalAbstracts = (cell?.abstractExcerpts ?? []).filter(ref => ref.paperId === paperId &&
        validAbstractExcerpt(ref) && !frozenAbstracts.has(abstractExcerptKey(ref)));
      const sourceCellText = field && (cell || (reproductionItem && paperId && paperIds.has(paperId)))
        ? comparisonCellReportText(field, cell) : undefined;
      // An older, unrevised brief still contains the generated cell text. A manually edited paragraph may not.
      const legacyChecklistItem = reproductionItem && field && !citations.length && textValue === `${escapeComparisonText(field)}：所读材料未提供`;
      const recordedCellText = binding && "sourceText" in binding ? binding.sourceText : undefined;
      const oldGeneratedText = legacyChecklistItem || (report.mode === "simple" && field && body.startsWith(`${escapeComparisonText(field)}：`));
      const originalCellText = recordedCellText ?? (oldGeneratedText ? textValue : undefined);
      const judgment = crossPaper && field ? table?.judgments?.[field] : undefined;
      const update = writing && passage && table ? writingUpdate(table, writing, passage, cited.filter(Boolean), textValue) : undefined;
      const latestText = passage?.text.trim() ? escapeComparisonText(passage.text) : sourceGap && table ? proposalGapText(sourceGap, table)
        : judgment && (judgment.assessment || judgment.text.trim()) ? comparisonJudgmentText(field!, judgment)
        : originalCellText !== undefined && originalCellText !== sourceCellText ? sourceCellText : undefined;
      entries.push({ line, text: textValue, citations, paperId, field, reproductionItem, crossPaper, evidenceFields: crossPaper ? binding.evidenceFields : undefined,
        gapId: gapRow?.gapId, gapQuestion: gapRow?.question, writing, writingUpdate: update, coverage,
        comparisonText: latestText === textValue ? undefined : latestText, sourceCellText, additionalEvidence, additionalAbstracts });
    }
    start = end + 1;
  }
  return entries;
}

export function reportEditionUpdates(report: ResearchReport, table: LiteratureComparison, entries = comparisonReportEntries(report, table)) {
  const snapshot = report.literatureComparison;
  if (!snapshot || snapshot.comparisonId !== table.id) return [];
  return entries.flatMap(entry => {
    if (entry.writing || !entry.field || !entry.citations.length) return [];
    const cited = new Set(entry.citations.flatMap(({ referenceIndex }) => {
      const ref = snapshot.references[referenceIndex];
      return ref ? [comparisonAnchorKey(ref)] : [];
    }));
    const choices = entry.citations.flatMap(({ offset, referenceIndex }) => {
      const original = snapshot.references[referenceIndex];
      if (!original || !report.content.startsWith(`〔${referenceIndex + 1}〕`, offset)) return [];
      const field = revisionEvidenceField(entry, original);
      if (!field) return [];
      const retained = snapshot.claimReviews?.[`claim-${offset}`]?.retainedAgainst;
      return revisedCellExcerpts(table.rows[original.paperId]?.[field], original)
        .filter(ref => !cited.has(comparisonAnchorKey(ref)) && !retained?.includes(comparisonAnchorKey(ref)))
        .map(ref => ({ offset, referenceIndex, field, original, ref }));
    });
    return choices.length ? [{ report, line: entry.line, text: entry.text, choices }] : [];
  });
}

export function pendingEditionReportUpdates(reports: ResearchReport[], tables: LiteratureComparison[]) {
  const superseded = new Set(reports.map(report => report.parentReportId));
  const sources = new Map(tables.filter(table => Object.values(table.rows).some(row =>
    Object.values(row).some(cell => cell?.editionLinks?.length))).map(table => [table.id, table]));
  return reports.flatMap(report => {
    const table = report.literatureComparison && sources.get(report.literatureComparison.comparisonId);
    return table && !superseded.has(report.id) ? reportEditionUpdates(report, table) : [];
  });
}

export function comparisonRevisionChoices(table: LiteratureComparison | undefined, original: ComparisonEvidence, onlyField?: string,
  writing?: { sectionId: string; paragraphId: string }) {
  const seen = new Set<string>();
  const row = table?.rows[original.paperId] ?? {};
  const cells = writing ? [["本段证据组", writingParagraphSource(table, writing.sectionId, writing.paragraphId)] as const]
    : onlyField ? [[onlyField, row[onlyField]] as const] : Object.entries(row);
  return cells.flatMap(([field, cell]) => (cell?.evidence ?? []).flatMap((evidence) => {
      const key = comparisonEvidenceKey(evidence);
      if (evidence.paperId !== original.paperId || !evidence.anchor.quote.trim() ||
        evidence.anchor.documentVersionId === original.anchor.documentVersionId ||
        evidence.anchor.documentSha256 === original.anchor.documentSha256 || seen.has(key)) return [];
      seen.add(key);
      return [{ key, field, evidence }];
    }));
}

export function reviseReportLine(report: ResearchReport, line: number, replacement: string,
  replacements: ReadonlyMap<number, ComparisonEvidence> = new Map(),
  supplement?: { table: LiteratureComparison; evidence: ComparisonEvidence[]; abstractIndicesToKeep?: readonly number[]; abstractAdditions?: AbstractExcerpt[] },
  removals: ReadonlySet<number> = new Set()) {
  const snapshot = report.literatureComparison;
  const sourceStart = report.content.indexOf("\n\n## 原文依据\n");
  const body = sourceStart < 0 ? report.content : report.content.slice(0, sourceStart);
  const appendix = report.content.slice(body.length);
  const lines = body.split("\n");
  if (!snapshot?.citations || !Number.isInteger(line) || !lines[line]?.startsWith("- ") ||
    !replacement.trim() || /[\r\n]/u.test(replacement)) throw Error("请选择一个判断并填写单段修订内容。");
  const syncAbstracts = supplement?.abstractIndicesToKeep !== undefined;
  const sourcesChanged = replacements.size > 0 || removals.size > 0 || Boolean(supplement?.evidence.length) || syncAbstracts;
  if (sourcesChanged && appendix !== comparisonSourceSection(snapshot.references, true, snapshot.abstractReferences)
    && appendix !== comparisonSourceSection(snapshot.references, false, snapshot.abstractReferences)) {
    throw Error("这份报告的依据清单含有自定义内容。请从比较表生成新稿后再调整引用。");
  }
  const start = lines.slice(0, line).reduce((size, text) => size + text.length + 1, 0);
  const end = start + lines[line].length;
  const abstractLinks = reportAbstractLinks(report);
  const abstractStart = abstractLinks.find(link => link.line === line)?.offset ?? end;
  const firstMarker = Math.min(snapshot.citations.find((c) => c.offset >= start && c.offset < end)?.offset ?? end, abstractStart);
  const binding = snapshot.paragraphs?.find((entry) => entry.line === line);
  if (removals.size && binding?.kind !== "writing") throw Error("移除引用只适用于当前写作段落。");
  const originalText = body.slice(start + 2, firstMarker).trim();
  const reviewedRow = binding?.kind === "cross-paper" || binding?.kind === "proposal-gap" || binding?.kind === "writing" ? binding : undefined;
  const textChanged = editableParagraphText(originalText, reviewedRow?.coverage) !== replacement.trim();
  let newText = replacement.trim(), coverage: string | undefined;
  const currentGap = binding?.kind === "proposal-gap" ? supplement?.table.proposalGaps?.find((gap) => gap.id === binding.gapId) : undefined;
  const adoptedGap = currentGap && supplement && newText === proposalGapText(currentGap, supplement.table) ? currentGap : undefined;
  if (reviewedRow) {
    const paperIds = new Set(snapshot.citations.filter((c) => c.offset >= start && c.offset < end && !removals.has(c.offset))
      .map((c) => snapshot.references[c.referenceIndex]?.paperId).filter(Boolean));
    supplement?.evidence.forEach((ref) => paperIds.add(ref.paperId));
    coverage = reviewedRow.kind === "writing" ? writingCoverage(paperIds.size) :
      reviewedRow.kind === "proposal-gap" ? proposalGapCoverage(adoptedGap?.kind ?? reviewedRow.category, paperIds.size) : judgmentCoverage(paperIds.size, 0);
    newText += `（${coverage}）`;
  }
  const edited = originalText !== newText ? `${body.slice(0, start)}- ${newText}${body.slice(firstMarker)}` : body;
  const delta = edited.length - body.length;

  const uses = new Map<number, Reference[]>();
  const judgmentFields = new Map<string, string>();
  function recordJudgmentField(ref: ComparisonEvidence, field: string) {
    const key = comparisonAnchorKey(ref);
    const previous = judgmentFields.get(key);
    if (previous && previous !== field) throw Error("同一条原文在本段选用了不同来源字段，请核对后重试。");
    judgmentFields.set(key, field);
  }
  let previousEnd = 0;
  let replaced = 0;
  let removed = 0;
  const removedIndices = new Set<number>();
  const targets = snapshot.citations.map(({ offset, referenceIndex }) => {
    const original = snapshot.references[referenceIndex];
    const marker = `〔${referenceIndex + 1}〕`;
    if (!original || !Number.isInteger(referenceIndex) || !Number.isInteger(offset) || offset < previousEnd || !body.startsWith(marker, offset)) {
      throw Error("正文引用与保存的依据位置不一致，请先校对引用。");
    }
    previousEnd = offset + marker.length;
    const chosen = replacements.get(offset);
    if (removals.has(offset)) {
      if (offset < start || offset >= end || chosen) throw Error("请只选择本段要移除的引用。");
      removed++; removedIndices.add(referenceIndex); return undefined;
    }
    let reference = original;
    if (chosen) {
      if (offset < start || offset >= end || chosen.paperId !== original.paperId ||
        chosen.anchor.documentVersionId === original.anchor.documentVersionId || chosen.anchor.documentSha256 === original.anchor.documentSha256) {
        throw Error("替换依据必须来自本段所引论文的另一个文件版本。");
      }
      const writingSource = binding?.kind === "writing" ? writingParagraphSource(supplement?.table, binding.sectionId, binding.paragraphId)
        ?.evidence.find((ref) => comparisonEvidenceKey(ref) === comparisonEvidenceKey(chosen)) : undefined;
      if (binding?.kind === "writing" && !writingSource) throw Error("所选替换原文已不在该写作段落中。");
      if (supplement && binding && (!binding.kind || binding.kind === "paper" || binding.kind === "proposal-gap")) {
        const table = supplement.table;
        const bound = table.id === snapshot.comparisonId && table.rows[chosen.paperId]?.[binding.field]?.evidence
          .some(ref => comparisonEvidenceKey(ref) === comparisonEvidenceKey(chosen));
        if (!bound) throw Error("替换原文已移出本段的比较项，请重新选择。");
      }
      reference = { ...chosen, title: writingSource?.title ?? original.title, doi: writingSource?.doi ?? original.doi };
      replaced++;
    }
    if (binding?.kind === "cross-paper" && offset >= start && offset < end) {
      const sourceField = binding.evidenceFields?.[comparisonAnchorKey(original)] ?? binding.field;
      if (chosen && (supplement || sourceField !== binding.field)) {
        const table = supplement?.table;
        const bound = table?.id === snapshot.comparisonId && table.rows[chosen.paperId]?.[sourceField]?.evidence.some((ref) =>
          comparisonEvidenceKey(ref) === comparisonEvidenceKey(chosen));
        if (!bound) throw Error("替换原文已移出这条判断的来源字段，请重新选择。");
      }
      recordJudgmentField(reference, sourceField);
    }
    const group = uses.get(referenceIndex);
    if (group) group.push(reference);
    else uses.set(referenceIndex, [reference]);
    return reference;
  });
  if (replaced !== replacements.size) throw Error("要替换的正文引用已不存在。");
  if (removed !== removals.size) throw Error("要移除的正文引用已不存在。");

  // Keep an old reference in its slot while another paragraph still cites it.
  // When its last use changes, reuse that slot for the replacement.
  const rebuildIndices = replacements.size > 0 || removals.size > 0;
  const references: Reference[] = rebuildIndices ? [] : [...snapshot.references];
  const indices = new Map<string, number>();
  function include(ref: Reference) {
    const key = comparisonEvidenceKey(ref);
    const existing = indices.get(key);
    if (existing !== undefined) return existing;
    const index = references.push(ref) - 1;
    indices.set(key, index);
    return index;
  }
  if (rebuildIndices) {
    for (const [i, original] of snapshot.references.entries()) {
      const group = uses.get(i);
      if (!group && removedIndices.has(i)) continue;
      include(group?.includes(original) || !group ? original : group[0]);
    }
  } else {
    references.forEach((ref, index) => indices.set(comparisonEvidenceKey(ref), index));
  }
  const markers = snapshot.citations.map((citation, i) => {
    const target = targets[i];
    return { at: citation.offset, oldMarker: `〔${citation.referenceIndex + 1}〕`,
      index: target ? (rebuildIndices ? include(target) : citation.referenceIndex) : -1 };
  });
  const entries = supplement && comparisonReportEntries(report, supplement.table);
  if (supplement?.evidence.length) {
    const entry = entries?.find((item) => item.line === line);
    if (!entry?.field && !entry?.writing) throw Error("无法确定本段对应的比较字段或写作章节。");
    const choices = new Set(entry.additionalEvidence.map(comparisonEvidenceKey));
    const used = new Set(markers.filter((marker) => marker.index >= 0 && marker.at >= start && marker.at < end)
      .map((marker) => comparisonAnchorKey(references[marker.index])));
    const additions = [];
    const passage = entry.writing && writingParagraphSource(supplement.table, entry.writing.sectionId, entry.writing.paragraphId);
    const sourceFields = entry.crossPaper && entry.field ? judgmentEvidence(supplement.table, entry.field).evidenceFields : undefined;
    for (const ref of supplement.evidence) {
      const paper = passage ? passage.evidence.find((item) => comparisonEvidenceKey(item) === comparisonEvidenceKey(ref))
        : supplement.table.papers.find((item) => item.id === ref.paperId);
      if (!paper || !choices.has(comparisonEvidenceKey(ref))) throw Error("所选原文未绑定本段对应的比较项，请重新核对。");
      const key = comparisonAnchorKey(ref);
      if (used.has(key)) continue;
      used.add(key);
      if (sourceFields && entry.field) recordJudgmentField(ref, sourceFields[key] ?? entry.field);
      additions.push({ at: abstractStart, oldMarker: "", index: include({ ...ref, title: paper.title, doi: paper.doi }) });
    }
    const next = markers.findIndex((marker) => marker.at >= abstractStart);
    markers.splice(next < 0 ? markers.length : next, 0, ...additions);
  }
  let cursor = 0;
  let content = "";
  const claimReviews: NonNullable<ReportSnapshot["claimReviews"]> = {};
  const citations: NonNullable<ReportSnapshot["citations"]> = [];
  for (const { at: oldOffset, index: referenceIndex, oldMarker } of markers) {
    const at = oldOffset >= firstMarker ? oldOffset + delta : oldOffset;
    content += edited.slice(cursor, at);
    cursor = at + oldMarker.length;
    if (referenceIndex < 0) continue;
    const offset = content.length;
    const review = oldMarker && snapshot.claimReviews?.[`claim-${oldOffset}`];
    if (review && !replacements.has(oldOffset) && !(textChanged && oldOffset >= start && oldOffset < end)) {
      claimReviews[`claim-${offset}`] = review;
    }
    content += `〔${referenceIndex + 1}〕`;
    citations.push({ referenceIndex, offset });
  }
  content += edited.slice(cursor);
  content += sourcesChanged ? comparisonSourceSection(references, true, snapshot.abstractReferences) : appendix;
  const sourceCellText = textChanged ? entries?.find((entry) => entry.line === line)?.sourceCellText : undefined;
  const legacyCellTexts = new Map<number, string>();
  for (const entry of report.mode === "simple" ? entries ?? [] : []) {
    if (entry.paperId && entry.field && entry.text.startsWith(`${escapeComparisonText(entry.field)}：`)) {
      legacyCellTexts.set(entry.line, entry.text);
    }
  }
  const paragraphs: ReportSnapshot["paragraphs"] = snapshot.paragraphs?.map((entry) => {
    if ((!entry.kind || entry.kind === "paper") && !entry.sourceText) {
      const previous = legacyCellTexts.get(entry.line);
      if (previous) entry = { ...entry, sourceText: previous };
    }
    if (entry.line !== line) return entry;
    if (sourceCellText && (!entry.kind || entry.kind === "paper")) return { ...entry, sourceText: sourceCellText };
    if (!coverage) return entry;
    if (entry.kind === "proposal-gap") return { ...entry, coverage, field: adoptedGap?.field ?? entry.field,
      category: adoptedGap?.kind ?? entry.category, question: adoptedGap?.question.trim() ?? (textChanged ? undefined : entry.question) };
    if (entry.kind === "writing") {
      const passage = writingParagraphSource(supplement?.table, entry.sectionId, entry.paragraphId);
      const attributions = markers.filter((m) => m.index >= 0 && m.at >= start && m.at <= end).flatMap((m) => {
        const key = comparisonAnchorKey(references[m.index]);
        const frozen = entry.attributions?.find((source) => source.anchorKey === key);
        if (frozen) return [frozen];
        const ref = passage?.evidence.find((item) => comparisonAnchorKey(item) === key);
        return ref ? [writingAttribution(ref)] : [];
      });
      return { ...entry, coverage, attributions, groupTitles: writingGroupTitles(attributions) };
    }
    if (entry.kind === "cross-paper") {
      const evidenceFields = Object.fromEntries([...judgmentFields].filter(([, field]) => field !== entry.field));
      return { ...entry, coverage, evidenceFields: Object.keys(evidenceFields).length ? evidenceFields : undefined };
    }
    return entry;
  }) ?? entries?.flatMap((entry) => entry.paperId && entry.field
      ? [{ line: entry.line, paperId: entry.paperId, field: entry.field,
        sourceText: (entry.line === line ? sourceCellText : undefined) ?? legacyCellTexts.get(entry.line) }] : []);
  const literatureComparison: ReportSnapshot & { citations: typeof citations; claimReviews: typeof claimReviews } = { ...snapshot, paragraphs, citations, references, claimReviews };
  if (syncAbstracts && supplement) {
    const target = paragraphs?.find(p => p.line === line);
    if (!target?.paperId || target.kind === "measurement" || supplement.table.id !== snapshot.comparisonId) throw Error("摘要引用没有对应的原比较格。");
    const available = supplement.table.rows[target.paperId]?.[target.field]?.abstractExcerpts ?? [];
    const additions = (supplement.abstractAdditions ?? []).map(ref => {
      const match = available.find(a => a.paperId === target.paperId && validAbstractExcerpt(a) && abstractExcerptKey(a) === abstractExcerptKey(ref));
      if (!match) throw Error("新增摘要原句已移出比较格，请重新选择。");
      return match;
    });
    const keep = new Set(supplement.abstractIndicesToKeep);
    if ([...keep].some(i => !target.abstractIndices?.includes(i))) throw Error("保留的摘要引用已变化，请重新核对。");
    const oldRefs = snapshot.abstractReferences ?? [];
    const nextRefs: AbstractExcerpt[] = [], byKey = new Map<string, number>();
    const bodyLines = content.split("\n\n## 原文依据\n", 1)[0].split("\n");
    const shifts: { at: number; change: number }[] = [];
    let lineStart = 0;
    const starts = bodyLines.map(s => { const at = lineStart; lineStart += s.length + 1; return at; });
    const nextParagraphs = paragraphs!.map(p => {
      if (!p.paperId || p.kind === "measurement" || (!p.abstractIndices?.length && p.line !== line)) return p;
      const originalMarkers = (p.abstractIndices ?? []).map(i => abstractMarker(i + 1)).join("");
      const bodyLine = bodyLines[p.line];
      if (!bodyLine?.startsWith("- ") || !bodyLine.endsWith(originalMarkers)) throw Error("报告中的摘要标记已变化，请核对原稿。");
      const chosen = (p.abstractIndices ?? []).filter(i => p.line !== line || keep.has(i)).map(i => oldRefs[i]);
      if (p.line === line) chosen.push(...additions);
      const indices = new Set<number>();
      for (const ref of chosen) {
        if (!ref || ref.paperId !== p.paperId || !validAbstractExcerpt(ref)) throw Error("报告中的来源摘要记录不完整。");
        const key = abstractExcerptKey(ref), index = byKey.get(key) ?? nextRefs.length;
        if (!byKey.has(key)) { byKey.set(key, index); nextRefs.push(ref); }
        indices.add(index);
      }
      const suffix = [...indices].map(i => abstractMarker(i + 1)).join("");
      const at = bodyLine.length - originalMarkers.length;
      bodyLines[p.line] = bodyLine.slice(0, at) + suffix;
      if (suffix.length !== originalMarkers.length) shifts.push({ at: starts[p.line] + bodyLine.length, change: suffix.length - originalMarkers.length });
      return { ...p, abstractIndices: indices.size ? [...indices] : undefined };
    });
    const movedReviews: typeof claimReviews = {};
    const shiftedCitations = citations.map(c => {
      const offset = c.offset + shifts.reduce((delta, edit) => edit.at <= c.offset ? delta + edit.change : delta, 0);
      const review = claimReviews[`claim-${c.offset}`];
      if (review) movedReviews[`claim-${offset}`] = review;
      return { ...c, offset };
    });
    content = bodyLines.join("\n") + comparisonSourceSection(references, true, nextRefs);
    const nextSnapshot = { ...literatureComparison, paragraphs: nextParagraphs, citations: shiftedCitations,
      abstractReferences: nextRefs.length ? nextRefs : undefined, claimReviews: movedReviews };
    const oldByKey = new Map(abstractLinks.map(link => [JSON.stringify([link.line, abstractExcerptKey(link.reference)]), link]));
    const revisedLinks = reportAbstractLinks({ ...report, content, literatureComparison: nextSnapshot });
    const boundCount = nextParagraphs.reduce((count, p) => count + (("abstractIndices" in p && p.abstractIndices?.length) || 0), 0);
    if (revisedLinks.length !== boundCount) throw Error("修订后的摘要引用未能定位，请重新核对。");
    for (const link of revisedLinks) {
      const old = oldByKey.get(JSON.stringify([link.line, abstractExcerptKey(link.reference)]));
      if (old?.review && (link.line !== line || !textChanged)) movedReviews[link.origin] = old.review;
    }
    return { content, literatureComparison: nextSnapshot };
  }
  const nextAbstractLinks = reportAbstractLinks({ ...report, content, literatureComparison });
  if (nextAbstractLinks.length !== abstractLinks.length) throw Error("修订后摘要引用与原段落不一致，请重新核对。");
  abstractLinks.forEach((old, i) => {
    const next = nextAbstractLinks[i];
    if (next.line !== old.line || next.referenceIndex !== old.referenceIndex) throw Error("摘要引用位置已变更，请重新核对。");
    if (old.review && !(old.line === line && textChanged)) claimReviews[next.origin] = old.review;
  });
  return { content, literatureComparison };
}
