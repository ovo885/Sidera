import type { ResearchReport } from "../types";
import { abstractExcerptKey, abstractMarker, reportAbstractLinks, validAbstractExcerpt } from "./comparisonAbstracts.ts";
import { comparisonAnchorKey } from "./comparisonJudgments.ts";
import { comparisonCellReportText, comparisonEvidenceKey, comparisonReportEntries, comparisonSourceSection, escapeComparisonText } from "./comparisonReportText.ts";
import { fieldsForComparison, type ComparisonEvidence, type LiteratureComparison } from "./projectLiterature.ts";

const itemKey = (paperId: string, field: string) => JSON.stringify([paperId, field]);

export function reportComparisonAdditions(report: ResearchReport, table?: LiteratureComparison) {
  const snapshot = report.literatureComparison;
  if (!snapshot?.citations || !table || snapshot.comparisonId !== table.id || snapshot.purpose === "related" ||
    snapshot.paragraphs?.some(row => row.kind === "writing")) return [];
  const covered = new Set<string>();
  if (snapshot.paragraphs) {
    for (const row of snapshot.paragraphs) {
      if (row.paperId && row.kind !== "measurement") covered.add(itemKey(row.paperId, row.field));
    }
  } else {
    for (const row of comparisonReportEntries(report, table)) {
      if (row.paperId && row.field) covered.add(itemKey(row.paperId, row.field));
    }
  }
  const fields = fieldsForComparison(table).filter(field => !snapshot.meetingFields || snapshot.meetingFields.includes(field));
  return table.papers.flatMap(paper => fields.flatMap(field => {
    const key = itemKey(paper.id, field);
    const cell = table.rows[paper.id]?.[field];
    if (!cell || covered.has(key) || cell.material === "missing" || cell.material === "experiment") return [];
    const evidence = cell.evidence.filter(ref => ref.paperId === paper.id && ref.anchor.quote.trim());
    const abstracts = cell.abstractExcerpts ?? [];
    if (!evidence.length && !abstracts.length) return [];
    const text = comparisonCellReportText(field, cell);
    const selection = JSON.stringify([key, paper.title, paper.doi, text, evidence.map(comparisonEvidenceKey), abstracts.map(abstractExcerptKey)]);
    return [{ key, selection, paper, field, text, evidence, abstracts, origin: `add-comparison-${key}` }];
  }));
}

export function availableReportAdditions(reports: ResearchReport[], tables: LiteratureComparison[]) {
  const parents = new Set(reports.map(report => report.parentReportId));
  const byId = new Map(tables.map(table => [table.id, table]));
  return reports.flatMap(report => {
    const snapshot = report.literatureComparison;
    if (parents.has(report.id) || !snapshot) return [];
    const items = reportComparisonAdditions(report, byId.get(snapshot.comparisonId));
    return items.length ? [{ report, items }] : [];
  });
}

// Append just before the bibliography to preserve offsets of previously reviewed paragraphs and question anchors.
export function appendComparisonItems(report: ResearchReport, table: LiteratureComparison,
  selected: ReadonlySet<string>, verified: ComparisonEvidence[]) {
  const snapshot = report.literatureComparison;
  const rows = reportComparisonAdditions(report, table).filter(row => selected.has(row.selection));
  if (!snapshot?.citations || !rows.length || rows.length !== selected.size) throw Error("要补入的比较项已变化，请重新勾选。");
  const sourceAt = report.content.indexOf("\n\n## 原文依据\n");
  const appendix = sourceAt === -1 ? "" : report.content.slice(sourceAt);
  if (appendix !== comparisonSourceSection(snapshot.references, true, snapshot.abstractReferences) &&
    appendix !== comparisonSourceSection(snapshot.references, false, snapshot.abstractReferences)) {
    throw Error("原报告含有手写的依据清单，请在比较表生成新稿后补充。");
  }
  let content = sourceAt === -1 ? report.content : report.content.slice(0, sourceAt);
  const citations = [...snapshot.citations], references = [...snapshot.references];
  const abstracts = [...(snapshot.abstractReferences ?? [])];
  const paragraphs = snapshot.paragraphs ? [...snapshot.paragraphs] : comparisonReportEntries(report, table)
    .flatMap(row => row.paperId && row.field ? [{ line: row.line, field: row.field, paperId: row.paperId }] : []);
  const verifiedByKey = new Map(verified.map(ref => [comparisonEvidenceKey(ref), ref]));
  const refNumbers = new Map(references.map((ref, index) => [comparisonAnchorKey(ref), index]));
  const abstractNumbers = new Map(abstracts.map((ref, index) => [abstractExcerptKey(ref), index]));
  let line = content.split("\n").length - 1;
  function append(...lines: string[]) {
    content += "\n" + lines.join("\n");
    line += lines.length;
  }
  if (!content.includes("\n## 补充文献与比较项\n")) append("", "## 补充文献与比较项");
  let lastPaper: string | undefined;
  for (const { paper, field, text, evidence, abstracts: excerpts } of rows) {
    if (lastPaper !== paper.id) {
      append("", `### ${escapeComparisonText(paper.title)}${paper.doi ? ` · DOI ${escapeComparisonText(paper.doi)}` : ""}`, "");
      lastPaper = paper.id;
    }
    append(`- ${text}`);
    const cited = new Set<number>();
    for (const ref of evidence) {
      const checked = verifiedByKey.get(comparisonEvidenceKey(ref));
      if (!checked || checked.anchor.quote !== ref.anchor.quote || checked.anchor.pageIndex !== ref.anchor.pageIndex) {
        throw Error(`请核对《${paper.title}》的「${field}」原文位置。`);
      }
      const key = comparisonAnchorKey(ref);
      const index = refNumbers.get(key) ?? references.length;
      if (index === references.length) {
        refNumbers.set(key, index);
        references.push({ ...ref, anchor: checked.anchor, title: paper.title, doi: paper.doi });
      }
      if (cited.has(index)) continue;
      cited.add(index);
      citations.push({ offset: content.length, referenceIndex: index });
      content += `〔${index + 1}〕`;
    }
    const abstractIndices = new Set<number>();
    for (const ref of excerpts) {
      if (ref.paperId !== paper.id || !validAbstractExcerpt(ref)) throw Error(`请核对《${paper.title}》的「${field}」摘要原句。`);
      const key = abstractExcerptKey(ref);
      const index = abstractNumbers.get(key) ?? abstracts.length;
      if (index === abstracts.length) { abstractNumbers.set(key, index); abstracts.push(ref); }
      abstractIndices.add(index);
    }
    for (const index of abstractIndices) content += abstractMarker(index + 1);
    paragraphs.push({ line, paperId: paper.id, field, sourceText: text, ...(abstractIndices.size && { abstractIndices: [...abstractIndices] }) });
  }
  const literatureComparison = { ...snapshot, paragraphs, citations, references, abstractReferences: abstracts.length ? abstracts : undefined };
  content += comparisonSourceSection(references, true, abstracts);
  const expected = paragraphs.reduce((n, row) => n + (("abstractIndices" in row && row.abstractIndices?.length) || 0), 0);
  if (reportAbstractLinks({ ...report, content, literatureComparison }).length !== expected ||
    citations.some(({ offset, referenceIndex }) => !references[referenceIndex] || !content.startsWith(`〔${referenceIndex + 1}〕`, offset))) {
    throw Error("正文引用与原文位置不一致，请检查原报告。");
  }
  const previous = report.questionAppendix, added = rows.map(row => row.paper.id);
  const bodyPaperIds = [...new Set([...(previous?.bodyPaperIds ?? report.paperIds), ...added])];
  return { content, literatureComparison, questionAppendix: previous && { ...previous, bodyPaperIds },
    paperIds: [...new Set([...report.paperIds, ...added])] };
}
