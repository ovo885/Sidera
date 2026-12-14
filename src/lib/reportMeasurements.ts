import type { ResearchReport } from "../types";
import { reportAbstractLinks } from "./comparisonAbstracts.ts";
import type { ComparisonReportParagraph, LiteratureComparison, ProjectMeasurement } from "./projectLiterature";
import { comparisonReportEntries, escapeComparisonText } from "./comparisonReportText.ts";

export type ReportMeasurementChange = {
  paperId: string; title: string; field: string; line: number; before: string; after: string; standalone?: boolean;
};

export function hasProjectMeasurement(measurement?: ProjectMeasurement) {
  return !!measurement && Object.values(measurement).some((text) => text?.trim());
}

function measurementPrefix(field: string) {
  return `本课题实测 · ${escapeComparisonText(field)} · `;
}

export function measurementReportLine(field: string, measurement?: ProjectMeasurement) {
  if (!measurement || !hasProjectMeasurement(measurement)) return "";
  const parts = [measurementPrefix(field) + (escapeComparisonText(measurement.value ?? "") || "结果待填")];
  if (measurement.unit?.trim()) parts.push(`单位 ${escapeComparisonText(measurement.unit)}`);
  if (measurement.conditions?.trim()) parts.push(`条件 ${escapeComparisonText(measurement.conditions)}`);
  if (measurement.record?.trim()) parts.push(`实验记录 ${escapeComparisonText(measurement.record)}`);
  return parts.join(" · ");
}

export function measurementChangeKey(change: ReportMeasurementChange) {
  const key = [change.paperId, change.field, change.line, change.before, change.after];
  if (change.standalone) key.push("standalone");
  return JSON.stringify(key);
}

export function measurementOrigin(change: ReportMeasurementChange) {
  return `measurement-${JSON.stringify([change.paperId, change.field])}`;
}

export function reportMeasurementChanges(report: ResearchReport, table?: LiteratureComparison, entries?: ReturnType<typeof comparisonReportEntries>) {
  const snapshot = report.literatureComparison;
  if (!table || !snapshot?.citations || table.id !== snapshot.comparisonId) return [];
  const lines = report.content.split("\n").map((line) => line.replace(/\r$/, ""));
  const papers = new Map(table.papers.map((paper) => [paper.id, paper]));
  const known = new Map(table.papers.map((paper) => [paper.id, new Set<string>()]));
  const standalone = new Set(snapshot.paragraphs?.filter((item) => item.kind === "measurement").map((item) => item.line));
  const changes: ReportMeasurementChange[] = [];
  const bodyEntries = entries ?? comparisonReportEntries(report, table);
  const paperAtLine = new Map<number, string>();
  for (const entry of bodyEntries) {
    if (entry.crossPaper || !entry.paperId || !entry.field) continue;
    const paper = papers.get(entry.paperId);
    if (!paper) continue;
    known.get(paper.id)!.add(entry.field);
    paperAtLine.set(entry.line, paper.id);
    // Reports made before measurement revisions already bound each paper row to a field.
    // Its optional project measurement follows that row and has its own source label.
    const following = standalone.has(entry.line + 1) ? "" : lines[entry.line + 1] ?? "";
    if (following.startsWith("本课题实测 · ") && !following.startsWith(measurementPrefix(entry.field))) continue;
    const before = following.startsWith(measurementPrefix(entry.field)) ? following : "";
    const after = measurementReportLine(entry.field, table.rows[paper.id]?.[entry.field]?.experiment);
    if (before !== after) changes.push({ paperId: paper.id, title: paper.title, field: entry.field, line: entry.line, before, after });
  }
  for (const row of snapshot.paragraphs ?? []) {
    if (row.kind !== "measurement") continue;
    const paper = papers.get(row.paperId);
    if (!paper) continue;
    known.get(paper.id)!.add(row.field);
    paperAtLine.set(row.line, paper.id);
    const before = lines[row.line];
    if (!before?.startsWith(measurementPrefix(row.field))) continue;
    const after = measurementReportLine(row.field, table.rows[paper.id]?.[row.field]?.experiment);
    if (before !== after) changes.push({ paperId: paper.id, title: paper.title, field: row.field,
      line: row.line - 1, before, after, standalone: true });
  }
  // A first result in a new field can be added to an existing paper without adding a paper claim.
  const headings = new Map<string, string | undefined>();
  for (const paper of table.papers) {
    const heading = `### ${escapeComparisonText(paper.title)}${paper.doi ? ` · DOI ${escapeComparisonText(paper.doi)}` : ""}`;
    headings.set(heading, headings.has(heading) ? undefined : paper.id);
  }
  for (let start = 0; start < lines.length; start++) {
    if (lines[start] === "## 原文依据") break;
    if (!lines[start].startsWith("### ")) continue;
    let end = start + 1;
    const bound = new Set<string>();
    while (end < lines.length && !/^#{1,3} /u.test(lines[end])) {
      const member = paperAtLine.get(end);
      if (member) bound.add(member);
      end++;
    }
    const paperId = bound.size === 1 ? [...bound][0] : !bound.size ? headings.get(lines[start]) : undefined;
    if (paperId) {
      let line = end - 1;
      while (line > start && !lines[line].trim()) line--;
      for (const [field, cell] of Object.entries(table.rows[paperId] ?? {})) {
        if (known.get(paperId)!.has(field) || (snapshot.meetingFields && !snapshot.meetingFields.includes(field))) continue;
        const after = measurementReportLine(field, cell?.experiment);
        if (after) {
          changes.push({ paperId, title: papers.get(paperId)!.title, field, line, before: "", after, standalone: true });
          known.get(paperId)!.add(field);
        }
      }
    }
    start = end - 1;
  }
  return changes.sort((a, b) => a.line - b.line || Number(!!a.standalone) - Number(!!b.standalone)
    || Number(!!b.before) - Number(!!a.before));
}

/** Edit only the chosen measurement lines. All offsets and reviews still refer to the same paper quotes. */
export function reviseReportMeasurements(report: ResearchReport, table: LiteratureComparison, selected: ReadonlySet<string>) {
  const snapshot = report.literatureComparison;
  const changes = reportMeasurementChanges(report, table).filter((change) => selected.has(measurementChangeKey(change)));
  if (!snapshot?.citations || !changes.length || changes.length !== selected.size) {
    throw Error("所选实测值或报告已变化，请重新核对后保存。");
  }
  const lines = report.content.split("\n");
  let offset = 0;
  const starts = lines.map((line) => { const at = offset; offset += line.length + 1; return at; });
  const edits = changes.map((change) => {
    const line = lines[change.line], newline = line.endsWith("\r") ? "\r\n" : "\n";
    const at = starts[change.line] + line.replace(/\r$/, "").length;
    const before = change.before ? newline + change.before : "";
    const after = change.after ? newline + change.after : "";
    if (!report.content.startsWith(before, at)) throw Error("报告中原有的实测行无法确认，请重新打开报告。");
    return { change, at, end: at + before.length, after, delta: after.length - before.length,
      line: change.line, lineDelta: Number(!!change.after) - Number(!!change.before) };
  });
  let content = "", cursor = 0;
  for (const edit of edits) {
    content += report.content.slice(cursor, edit.at) + edit.after;
    cursor = edit.end;
  }
  content += report.content.slice(cursor);

  let editIndex = 0, shift = 0, previousEnd = 0;
  const reviews: NonNullable<typeof snapshot.claimReviews> = {};
  const citations = snapshot.citations.map((citation) => {
    const { offset, referenceIndex } = citation;
    const marker = `〔${referenceIndex + 1}〕`;
    while (editIndex < edits.length && edits[editIndex].end <= offset) shift += edits[editIndex++].delta;
    const next = offset + shift;
    if (!Number.isInteger(offset) || !snapshot.references[referenceIndex] || offset < previousEnd ||
        !report.content.startsWith(marker, offset) || !content.startsWith(marker, next) ||
        (edits[editIndex] && offset + marker.length > edits[editIndex].at)) {
      throw Error("报告的论文引用位置需要复核。");
    }
    previousEnd = offset + marker.length;
    const review = snapshot.claimReviews?.[`claim-${offset}`];
    if (review) reviews[`claim-${next}`] = review;
    return { ...citation, offset: next };
  });
  const bindings: ComparisonReportParagraph[] = snapshot.paragraphs ?? comparisonReportEntries(report, table)
    .flatMap((entry) => entry.paperId && entry.field ? [{ line: entry.line, paperId: entry.paperId, field: entry.field }] : []);
  const removed = new Set(changes.filter((c) => c.standalone && !c.after).map((c) => c.line + 1));
  const paragraphs = bindings.filter((p) => !removed.has(p.line)).map((paragraph) => ({ ...paragraph,
    line: paragraph.line + edits.reduce((sum, edit) => sum + (edit.line < paragraph.line ? edit.lineDelta : 0), 0) }));
  let lineShift = 0;
  for (const edit of edits) {
    if (edit.change.standalone && !edit.change.before) paragraphs.push({ kind: "measurement", line: edit.line + lineShift + 1,
      paperId: edit.change.paperId, field: edit.change.field });
    lineShift += edit.lineDelta;
  }
  paragraphs.sort((a, b) => a.line - b.line);
  const literatureComparison = { ...snapshot, citations, paragraphs, claimReviews: snapshot.claimReviews ? reviews : undefined };
  const oldLinks = reportAbstractLinks(report), nextLinks = reportAbstractLinks({ ...report, content, literatureComparison });
  if (nextLinks.length !== oldLinks.length) throw Error("实测行更新后摘要引用的位置不符。");
  oldLinks.forEach((old, i) => {
    if (old.referenceIndex !== nextLinks[i].referenceIndex) throw Error("实测行更新后摘要引用的顺序不符。");
    if (old.review) reviews[nextLinks[i].origin] = old.review;
  });
  return { content, measurementRevision: changes, literatureComparison };
}
