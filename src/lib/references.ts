import type { CountFacet, Hotspot, Paper, ReportAudit, ReportEvidenceProfile, ResearchReport } from "../types";
import { reportAnswerLayout } from "./reportAnswers.ts";
import { renderLinkedExcerpt, reportEvidenceLocations, reportHtmlEvidence, type CitationPosition } from "./reportHtmlEvidence.ts";

const requiredReportSections = ["热点概述", "代表论文", "年度趋势", "来源分布", "关键词网络", "未来方向"];

const oneLine = (value?: string) => value?.replace(/\s+/g, " ").trim() ?? "";
const paperDoi = (paper: Paper) => oneLine(paper.doi).replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "");
const paperYear = (paper: Paper) => paper.year?.toString() ?? paper.publishedDate?.match(/^\d{4}/)?.[0];
const endSentence = (value: string) => !value || /[.?!。？！…]$/.test(value) ? value : `${value}.`;

function referenceLine(index: number, paper?: Paper) {
  if (!paper) return `[${index}] 题录缺失`;
  const authors = oneLine(paper.authors);
  const doi = paperDoi(paper);
  const url = oneLine(paper.url);
  const sameDoi = doi && url.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").toLowerCase() === doi.toLowerCase();
  return [`[${index}]`, endSentence(authors), endSentence(oneLine(paper.title)), `${paper.source}, ${paperYear(paper) ?? "未知年份"}.`,
    doi && `DOI ${doi}`, !sameDoi && url].filter(Boolean).join(" ");
}

export function buildReferenceSection(papers: Paper[], citedIndices?: number[]) {
  const selected =
    citedIndices && citedIndices.length > 0
      ? citedIndices.filter((index) => index >= 1 && index <= papers.length)
      : papers.map((_, index) => index + 1);

  if (selected.length === 0) return "## 参考文献\n暂无可用参考文献。";

  return ["## 参考文献", ...selected.map(index => referenceLine(index, papers[index - 1]))].join("\n");
}

export function literatureBibliography(papers: Paper[], format: "ris" | "bib") {
  const authors = (paper: Paper) => oneLine(paper.authors)
    .split(/\s+and\s+|[;；]/i).map((name) => name.trim()).filter(Boolean);
  const tex = (value: string) => value.replace(/[\\{}%#&_~^$]/g, (character) => {
    if (character === "\\") return "\\textbackslash{}";
    if (character === "~") return "\\textasciitilde{}";
    if (character === "^") return "\\textasciicircum{}";
    return `\\${character}`;
  });
  return papers.map((paper, index) => {
    const title = oneLine(paper.title);
    const doi = paperDoi(paper), year = paperYear(paper), url = oneLine(paper.url);
    const names = authors(paper);
    if (format === "ris") return ["TY  - GEN", `TI  - ${title}`, ...names.map((author) => `AU  - ${author}`),
      ...(year ? [`PY  - ${year}`] : []), ...(doi ? [`DO  - ${doi}`] : []), ...(url ? [`UR  - ${url}`] : []), "ER  - "].join("\r\n");
    const fields = [`title = {${tex(title)}}`, ...(names.length ? [`author = {${names.map(tex).join(" and ")}}`] : []),
      ...(year ? [`year = {${year}}`] : []), ...(doi ? [`doi = {${tex(doi)}}`] : []), ...(url ? [`url = {${tex(url)}}`] : [])];
    return `@misc{sidera${index + 1},\n  ${fields.join(",\n  ")}\n}`;
  }).join(format === "ris" ? "\r\n\r\n" : "\n\n") + "\n";
}

export function* reportLines(text: string) {
  let fence = "";
  for (const match of text.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    if (!match[0]) break;
    const line = match[1];
    const delimiter = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (delimiter) {
      if (!fence) fence = delimiter;
      else if (delimiter.startsWith(fence) && line.trim() === delimiter) fence = "";
    }
    yield { text: line, offset: match.index, code: Boolean(fence || delimiter), fenceOpen: !!fence };
  }
}

export function numberedCitations(text: string) {
  const inline = /\\.|(`+).*?\1|!?\[[^\]]*\]\([^)]*\)|\[(\d+)\]/g;
  const citations: { index: number; offset: number; marker: string }[] = [];
  for (const line of reportLines(text)) {
    if (line.code || /^\s*\[\d+\]:/.test(line.text)) continue;
    // Escapes, inline code and link labels are consumed before the numbered alternative.
    for (const match of line.text.matchAll(inline)) {
      if (match[2]) citations.push({ index: Number(match[2]), offset: line.offset + match.index, marker: match[0] });
    }
  }
  return citations;
}

export function extractCitationIndices(text: string) {
  return [...new Set(numberedCitations(text).map(c => c.index))].sort((a, b) => a - b);
}

export function reportBodyForAudit(content: string) {
  for (const line of reportLines(content)) {
    if (!line.code && /^\s*#{1,4}\s*(参考文献|References)\s*$/i.test(line.text)) return content.slice(0, line.offset).trim();
  }
  return content.trim();
}

export function normalizeReportOutput(content: string, topic: string, papers: Paper[], evidenceProfile?: ReportEvidenceProfile) {
  let text = content
    .replace(/^```(?:markdown|md|text)?\s*/i, "")
    .replace(/\s*```\s*$/i, "")
    .trim();

  text = text.replace(/^(好的|当然|以下是|下面是|可以)[，。\s]*/i, "").trim();
  text = text.replace(/\n#{1,3}\s*(参考文献|References)\s*[\s\S]*$/i, "").trim();
  if (!text.startsWith("#")) text = `# ${topic} 学术综述\n\n${text}`;
  if (evidenceProfile && !/##\s*证据概览/.test(text)) {
    text = injectAfterTitle(text, buildEvidenceProfileMarkdown(evidenceProfile));
  }

  const cited = extractCitationIndices(text);
  return `${text}\n\n${buildReferenceSection(papers, cited)}`.trim();
}

export function buildReportEvidenceProfile(papers: Paper[], hotspot?: Hotspot): ReportEvidenceProfile {
  const years = papers.map((paper) => paper.year).filter((year): year is number => Number.isFinite(year));
  const yearRange = years.length > 0 ? `${Math.min(...years)}-${Math.max(...years)}` : "未知年份";
  const representativePaperIds = Array.from(new Set([
    ...(hotspot?.analysis?.evidencePaperIds ?? []),
    ...(hotspot?.evolution.flatMap((item) => item.representativeIds) ?? []),
    ...papers.slice(0, 12).map((paper) => paper.id),
  ])).filter((id) => papers.some((paper) => paper.id === id)).slice(0, 18);
  const keywordHighlights = Array.from(new Set([
    ...(hotspot?.keywords ?? []),
    ...topKeywordsFromPapers(papers, 12),
  ])).slice(0, 16);

  return {
    paperCount: papers.length,
    yearRange,
    sourceCounts: facetCounts(papers.map((paper) => paper.source)),
    fieldCounts: facetCounts(papers.map((paper) => paper.field).filter(Boolean)),
    keywordHighlights,
    representativePaperIds,
    hotspot: hotspot
      ? {
          id: hotspot.id,
          title: hotspot.title,
          field: hotspot.field,
          trend: hotspot.trend,
          confidence: hotspot.confidence ?? 0,
          summary: hotspot.summary,
          warnings: hotspot.analysis?.warnings ?? [],
        }
      : undefined,
  };
}

export function buildEvidenceProfileMarkdown(profile: ReportEvidenceProfile) {
  const sourceText = profile.sourceCounts.map((item) => `${item.value} ${item.count}`).join("；") || "暂无来源统计";
  const fieldText = profile.fieldCounts.map((item) => `${item.value} ${item.count}`).join("；") || "暂无领域统计";
  const hotspotText = profile.hotspot
    ? `\n- 关联热点：${profile.hotspot.title}；学科：${profile.hotspot.field}；趋势：${profile.hotspot.trend}；置信度：${Math.round(profile.hotspot.confidence * 100)}%。`
    : "";
  const warningText = profile.hotspot?.warnings.length ? `\n- 质量提示：${profile.hotspot.warnings.join("；")}。` : "";

  return [
    "## 证据概览",
    `- 绑定文献：${profile.paperCount} 篇；年份范围：${profile.yearRange}。`,
    `- 来源分布：${sourceText}。`,
    `- 领域分布：${fieldText}。`,
    `- 代表论文证据包：${profile.representativePaperIds.length} 篇。`,
    `- 关键词网络：${profile.keywordHighlights.slice(0, 12).join("、") || "暂无关键词"}。`,
    hotspotText.trim(),
    warningText.trim(),
  ].filter(Boolean).join("\n");
}

export function evaluateReportQuality(content: string, papers: Paper[]): ResearchReport["metrics"] {
  if (!content || papers.length === 0) {
    return { citationCoverage: 0, citationAccuracy: 0, consistencyScore: 0 };
  }

  const auditableContent = reportBodyForAudit(content);
  const cited = extractCitationIndices(auditableContent);
  const valid = cited.filter((index) => index >= 1 && index <= papers.length);
  const citationCoverage = valid.length / papers.length;
  const citationAccuracy = cited.length > 0 ? valid.length / cited.length : 0;
  const density = Math.min(((cited.length / Math.max(auditableContent.length, 1)) * 1000) / 8, 1);
  const consistencyScore = Math.min(1, citationAccuracy * 0.5 + citationCoverage * 0.3 + density * 0.2);

  return {
    citationCoverage: round4(citationCoverage),
    citationAccuracy: round4(citationAccuracy),
    consistencyScore: round4(consistencyScore),
  };
}

export function auditReport(content: string, papers: Paper[]): ReportAudit {
  const auditableContent = reportBodyForAudit(content);
  const citedIndices = extractCitationIndices(auditableContent);
  const valid = citedIndices.filter((index) => index >= 1 && index <= papers.length);
  const invalidCitationCount = citedIndices.length - valid.length;
  const uncitedPaperCount = Math.max(0, papers.length - new Set(valid).size);
  const paragraphs = auditableContent
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter((part) => part.length > 80 && !/^#{1,4}\s/.test(part) && !/\[\d+\]/.test(part))
    .slice(0, 8);
  const vagueSignals = ["显著", "重要", "巨大潜力", "广泛应用", "突破", "前景广阔"];
  const ungrounded = paragraphs.filter((paragraph) => vagueSignals.some((signal) => paragraph.includes(signal)));
  const coverage = papers.length > 0 ? valid.length / papers.length : 0;
  const missingRequiredSections = requiredReportSections.filter((section) => !auditableContent.includes(section));
  const evidenceProfilePresent = /^##\s*(?:Evidence Overview\s*·\s*)?证据概览/m.test(auditableContent);
  const riskLevel: ReportAudit["riskLevel"] =
    invalidCitationCount > 0 || paragraphs.length >= 5 || coverage < 0.25 || missingRequiredSections.length >= 3 || !evidenceProfilePresent
      ? "high"
      : paragraphs.length >= 2 || coverage < 0.5 || missingRequiredSections.length > 0
        ? "medium"
        : "low";

  return {
    citedIndices: valid,
    validCitationCount: valid.length,
    invalidCitationCount,
    uncitedPaperCount,
    unreferencedParagraphs: ungrounded.length > 0 ? ungrounded : paragraphs,
    coverageExplanation:
      papers.length === 0
        ? "报告没有绑定文献，无法评估覆盖率。"
        : `报告引用了 ${valid.length} 个有效编号，覆盖约 ${Math.round(coverage * 100)}% 的绑定文献；未覆盖 ${uncitedPaperCount} 篇。`,
    missingRequiredSections,
    evidenceProfilePresent,
    riskLevel,
  };
}

export function reportExportLayout(report: ResearchReport, papers: Paper[]) {
  const rawBody = reportBodyForAudit(report.content);
  const layout = reportAnswerLayout(report, rawBody);
  const sources = reportEvidenceLocations(report, rawBody, layout);
  const byId = new Map(papers.map(paper => [paper.id, paper]));
  const bodyIds = report.questionAppendix?.bodyPaperIds ?? report.paperIds ?? [];
  const ids = [...bodyIds];
  const bound = new Set(bodyIds);
  for (const id of report.paperIds ?? byId.keys()) {
    if (!bound.has(id)) ids.push(id);
    bound.add(id);
  }
  const claims = new Map<number, CitationPosition[]>();
  if (!report.literatureComparison) {
    for (const { index, offset, marker } of numberedCitations(rawBody)) {
      if (!byId.has(bodyIds[index - 1]) || !layout.text.startsWith(marker, offset)) continue;
      const positions = claims.get(index) ?? [];
      positions.push({ offset, marker });
      claims.set(index, positions);
    }
  }
  let text = `${layout.text}\n\n## 参考文献\n`;
  const referenceStart = text.length;
  const references = ids.map((id, i) => {
    const offset = text.length;
    const line = referenceLine(i + 1, byId.get(id));
    const positions = claims.get(i + 1);
    if (positions?.length) sources.set(`paper-${i + 1}`, { offset, marker: `[${i + 1}]`, claims: positions });
    text += `${line}\n`;
    return { line, offset };
  });
  if (!ids.length) text += "暂无可用参考文献。\n";
  return { body: layout.text, text: text.slice(0, -1), referenceStart, references, sources };
}

export function reportToHtml(report: ResearchReport, papers: Paper[]) {
  const title = report.topic || "科研报告";
  const layout = reportExportLayout(report, papers);
  const content = layout.body;
  const evidence = reportHtmlEvidence(layout.sources);
  const headings: { id: string; text: string }[] = [];
  const blocks: string[] = [];
  let paragraph: string[] = [];
  function closeParagraph() {
    if (paragraph.length) blocks.push(`<p>${paragraph.join("<br>")}</p>`);
    paragraph = [];
  }
  for (const line of reportLines(content)) {
    const text = line.text.trim();
    const offset = line.offset + line.text.length - line.text.trimStart().length;
    const heading = !line.code && /^(#{1,3})[ \t]+(.+)$/.exec(text);
    if (!text || heading) closeParagraph();
    if (!text) continue;
    if (!heading) {
      paragraph.push(renderLinkedExcerpt(text, offset, evidence, inlineMarkdown));
      continue;
    }
    const level = heading[1].length;
    const id = `section-${headings.length + 1}`;
    if (level > 1) headings.push({ id, text: reportInlineText(heading[2]) });
    const label = renderLinkedExcerpt(heading[2], offset + text.length - heading[2].length, evidence, part => escapeHtml(reportInlineText(part)));
    blocks.push(`<h${level}${level > 1 ? ` id="${id}"` : ""}>${label}</h${level}>`);
  }
  closeParagraph();
  const body = blocks.join("\n");
  const references = layout.references
    .map(({ line, offset }) => `<li>${renderLinkedExcerpt(line, offset, evidence, escapeHtml)}</li>`)
    .join("\n");

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body{margin:0;background:#f6f7fb;color:#172033;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;line-height:1.78}
    main{max-width:980px;margin:0 auto;padding:48px 28px 72px}
    h1{font-size:32px;line-height:1.25;margin:0 0 20px;color:#0e1729}
    h2{font-size:22px;margin:36px 0 12px;color:#172033;border-bottom:1px solid #d8deea;padding-bottom:8px}
    h3{font-size:18px;margin:28px 0 10px;color:#24324a}
    p{font-size:15px;margin:12px 0;color:#26364f}
    .meta,.toc{border:1px solid #d8deea;background:#fff;border-radius:8px;padding:16px 18px;margin:18px 0}
    .meta{color:#5b6b82;font-size:14px}
    .toc a{display:block;color:#3454d1;text-decoration:none;margin:6px 0}
    .refs{list-style:none;padding:0}.refs li{margin:8px 0;color:#4c5c72;overflow-wrap:anywhere}
    .evidence-citation,.evidence-returns a{color:#25489b}.evidence-returns{white-space:normal}
    [id^="evidence-"]:target,.evidence-citation:target{background:#fff0ba;outline:2px solid #9c742d}
    @media print{body{background:#fff}main{padding:24px}.toc,.meta{break-inside:avoid}.evidence-returns{display:none}.evidence-citation{color:inherit;text-decoration:none}}
  </style>
</head>
<body>
  <main>
    <div class="meta">类型：${escapeHtml(report.mode)} / 学科：${escapeHtml(report.discipline)} / 生成时间：${escapeHtml(report.createdAt)}</div>
    <nav class="toc">
      <strong>目录</strong>
      ${headings.map((heading) => `<a href="#${heading.id}">${escapeHtml(heading.text)}</a>`).join("\n")}
    </nav>
    ${body}
    <h2>参考文献</h2>
    <ol class="refs">${references || "<li>暂无可用参考文献。</li>"}</ol>
  </main>
</body>
</html>`;
}

export function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function reportInlineText(value: string) {
  return value.replace(/\\([\\`*_{}[\]<>#|])|`([^`\n]+)`/g, (_, literal: string | undefined, code: string) => literal ?? code);
}

function inlineMarkdown(value: string) {
  let html = "", cursor = 0;
  for (const match of value.matchAll(/\\([\\`*_{}[\]<>#|])|`([^`\n]+)`|\*\*(.+?)\*\*/g)) {
    html += escapeHtml(value.slice(cursor, match.index));
    if (match[1]) html += escapeHtml(match[1]);
    else if (match[2]) html += `<code>${escapeHtml(match[2])}</code>`;
    else html += `<strong>${escapeHtml(reportInlineText(match[3]))}</strong>`;
    cursor = match.index + match[0].length;
  }
  return html + escapeHtml(value.slice(cursor));
}

function injectAfterTitle(content: string, block: string) {
  const lines = content.split("\n");
  const titleIndex = lines.findIndex((line) => /^#\s+/.test(line));
  if (titleIndex < 0) return `${block}\n\n${content}`;
  const next = [...lines];
  next.splice(titleIndex + 1, 0, "", block, "");
  return next.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function facetCounts(values: string[], limit = 8): CountFacet[] {
  const counts = new Map<string, number>();
  for (const value of values) {
    const key = value.trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([value, count]) => ({ value, count }));
}

function topKeywordsFromPapers(papers: Paper[], limit: number) {
  const stopwords = new Set(["the", "and", "for", "with", "from", "this", "that", "using", "based", "paper", "papers", "study", "research", "model", "models", "method", "methods", "data", "analysis", "result", "results", "system", "systems"]);
  const counts = new Map<string, number>();
  for (const paper of papers) {
    const text = `${paper.title} ${paper.abstract} ${paper.categories ?? ""}`.toLowerCase();
    for (const token of text.match(/[\p{L}\p{N}][\p{L}\p{N}-]{2,}/gu) ?? []) {
      if (stopwords.has(token) || /^\d+$/.test(token)) continue;
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([keyword]) => keyword);
}

function round4(value: number) {
  return Math.round(value * 10000) / 10000;
}
