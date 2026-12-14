import type { Paper, ResearchReport } from "../types";
import { auditReport, buildReferenceSection, evaluateReportQuality, extractCitationIndices, numberedCitations, reportBodyForAudit, reportLines } from "./references.ts";

type Passage = { start: number; end: number; text: string };
export type ReportSection = Passage & { heading: string; paragraphs: Passage[] };

// Headings and blank separators stay outside editable ranges. Repeated headings are distinct.
export function numberedReportSections(report: ResearchReport) {
  const sections: ReportSection[] = [];
  if (report.literatureComparison) return sections;
  const body = reportBodyForAudit(report.content);
  const bodyStart = report.content.indexOf(body);
  let heading = "正文", paragraphs: Passage[] = [], first = -1, last = -1;
  function passage(start: number, end: number) {
    return { start, end, text: report.content.slice(start, end) };
  }
  function finishParagraph() {
    if (first >= 0) paragraphs.push(passage(first, last));
    first = -1;
  }
  function finishSection() {
    finishParagraph();
    if (paragraphs.length) sections.push({ heading, paragraphs, ...passage(paragraphs[0].start, last) });
    paragraphs = [];
  }
  for (const line of reportLines(body)) {
    const title = !line.code && /^ {0,3}#{1,6}[ \t]+(.+)$/.exec(line.text);
    if (title) {
      finishSection();
      heading = title[1].trim();
    } else if (!line.code && !line.text.trim()) {
      finishParagraph();
    } else {
      const offset = bodyStart + line.offset;
      if (first < 0) first = offset;
      last = offset + line.text.length;
    }
  }
  finishSection();
  return sections;
}

export function passageCitationChanges(original: string, edited: string) {
  const before = extractCitationIndices(original);
  const after = extractCitationIndices(edited);
  return { before, after, added: after.filter(n => !before.includes(n)), removed: before.filter(n => !after.includes(n)) };
}

// Keep every previous body number stable. Only new, still-cited papers receive permanent numbers.
export function passageAdditions(report: ResearchReport, text: string, candidates: Paper[]) {
  const ids = report.questionAppendix?.bodyPaperIds ?? report.paperIds ?? [];
  const numbers = new Map<number, number>();
  const used = new Set(extractCitationIndices(text));
  const added = candidates.filter((paper, i) => {
    const temporary = ids.length + i + 1;
    if (!used.has(temporary)) return false;
    if (ids.includes(paper.id)) throw Error("这篇论文已有正文编号，请使用已绑定的题录。");
    numbers.set(temporary, ids.length + numbers.size + 1);
    return true;
  });
  if (!added.length) return { text, added };
  if (extractCitationIndices(reportBodyForAudit(report.content)).some(n => n > ids.length)) {
    throw Error("原稿存在缺少题录的编号，请先修订原编号，再引入其他论文。");
  }
  const markers = numberedCitations(text);
  let result = "", start = 0;
  for (const { index, marker, offset } of markers) {
    const number = numbers.get(index);
    if (number === undefined) continue;
    result += text.slice(start, offset) + `[${number}]`;
    start = offset + marker.length;
  }
  return { text: result + text.slice(start), added };
}

export function reviseNumberedPassage(report: ResearchReport, range: Passage, edited: string, papers: Paper[], added: Paper[] = []) {
  const sections = numberedReportSections(report);
  const matches = (entry: Passage) => entry.start === range.start && entry.end === range.end && entry.text === range.text;
  if (!sections.some(section => matches(section) || section.paragraphs.some(matches))) {
    throw Error("原段落已变化，请重新选择要修改的范围。");
  }
  const newline = report.content.includes("\r\n") ? "\r\n" : "\n";
  const text = edited.replace(/\r\n?|\n/g, newline).replace(/^(?:[ \t]*\r?\n)+|(?:\r?\n[ \t]*)+$/g, "");
  if (!text.trim() || range.text === text) throw Error("请先修改所选正文。");
  let fenceOpen = false;
  for (const line of reportLines(text)) {
    fenceOpen = line.fenceOpen;
    if (!line.code && /^ {0,3}#{1,6}(?:[ \t]|$)/.test(line.text)) throw Error("请只填写所选范围内的正文，章节标题由原稿保留。");
  }
  if (fenceOpen) throw Error("请先补齐这段代码块的结束标记。");
  const existing = report.questionAppendix?.bodyPaperIds ?? report.paperIds ?? [];
  const ids = [...existing, ...added.map(p => p.id)];
  const changes = passageCitationChanges(range.text, text);
  if (changes.added.some(n => !ids[n - 1])) throw Error("新增引文编号没有绑定论文，请从题录中选取。");
  if (added.some((_, i) => !changes.added.includes(existing.length + i + 1))) throw Error("正文和新增题录未能对应，请重新选择。");
  let content = report.content.slice(0, range.start) + text + report.content.slice(range.end);
  const body = reportBodyForAudit(content);
  const priorBody = reportBodyForAudit(report.content);
  const priorEnd = report.content.indexOf(priorBody) + priorBody.length;
  const editedEnd = priorEnd + text.length - range.text.length;
  if (body !== content.slice(0, editedEnd).trim()) {
    throw Error("修订内容改变了文后清单的位置，请检查章节标题和代码块。");
  }
  const byId = new Map([...papers, ...added].map(p => [p.id, p]));
  const ordered = ids.flatMap(id => byId.has(id) ? [byId.get(id)!] : []);
  if (ids.length && ordered.length !== ids.length) throw Error("正文绑定的题录尚未加载完整，请核对后再保存。");
  const bodyChanges = passageCitationChanges(priorBody, body);
  if (ids.length && (bodyChanges.added.length || bodyChanges.removed.length)) {
    const end = content.indexOf(body) + body.length;
    const refs = bodyChanges.after.length ? buildReferenceSection(ordered, bodyChanges.after) : "";
    content = content.slice(0, end) + (refs ? newline + newline + refs.replaceAll("\n", newline) : "");
  }
  const appendix = report.questionAppendix;
  return { content, metrics: evaluateReportQuality(content, ordered), auditSnapshot: auditReport(content, ordered),
    paperIds: added.length ? [...new Set([...ids, ...report.paperIds])] : report.paperIds,
    questionAppendix: appendix && { ...appendix, bodyPaperIds: ids } };
}
