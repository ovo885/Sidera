import type { ResearchReport } from "../types";
import { escapeHtml, reportBodyForAudit, reportInlineText, reportLines } from "./references.ts";
import { reportAnswerLayout } from "./reportAnswers.ts";
import { reportEvidenceLocations } from "./reportHtmlEvidence.ts";
import { abstractSourceLabel } from "./comparisonAbstracts.ts";

type Source = { marker: string; text: string };
export type HandoutEntry = {
  offset: number; heading: string; statement: string; sources: Source[]; unverified: boolean;
};

export function meetingHandoutEntries(report: ResearchReport) {
  const body = reportBodyForAudit(report.content);
  const layout = reportAnswerLayout(report, body);
  const sources = reportEvidenceLocations(report, body, layout);
  const byClaim = new Map<number, Source>();
  for (const [key, { marker, offset, claims }] of sources) {
    const end = layout.text.indexOf("\n", offset);
    const abstract = key.startsWith("abstract-") ? report.literatureComparison?.abstractReferences?.[Number(key.slice(9)) - 1] : undefined;
    const text = abstract
      ? [abstract.title, abstract.doi && `DOI ${abstract.doi}`, `${abstractSourceLabel(abstract)}摘要`,
          new Date(abstract.checkedAt).toISOString().slice(0, 10)].filter(Boolean).join(" · ") + ` — ${abstract.quote}`
      : reportInlineText(layout.text.slice(offset + marker.length, end < 0 ? undefined : end).trim());
    for (const claim of claims) byClaim.set(claim.offset, { marker, text });
  }
  const entries: HandoutEntry[] = [];
  let heading = "", appendix = false, answerPending = false;
  for (const { text, offset } of reportLines(layout.text)) {
    if (text.trimEnd() === "## 原文依据") break;
    if (text.startsWith("## ")) {
      heading = reportInlineText(text.slice(3));
      appendix = heading === "会后补查";
      answerPending = false;
      continue;
    }
    if (text.startsWith("### ")) {
      heading = reportInlineText(text.slice(4).split(" · DOI ")[0]);
      answerPending = appendix;
      continue;
    }
    if (!text.trim() || (appendix ? !answerPending : !text.startsWith("- "))) continue;
    answerPending = false;
    const refs: Source[] = [];
    let unverified = false;
    for (const match of text.matchAll(/〔(?:\d+|摘\d+|补\d+\.\d+)〕/g)) {
      const source = byClaim.get(offset + match.index);
      if (source) refs.push(source);
      else unverified = true;
    }
    entries.push({ offset, heading, statement: reportInlineText(text.replace(/^- /, "")), sources: refs, unverified });
  }
  return entries;
}

export function meetingHandoutHtml(report: ResearchReport, entries: HandoutEntry[], fontSize: number) {
  const sources = new Map<string, string>();
  let previous = "";
  const statements = entries.map(entry => {
    for (const source of entry.sources) sources.set(source.marker, source.text);
    const title = previous === entry.heading ? "" : `<h2>${escapeHtml(entry.heading)}</h2>`;
    previous = entry.heading;
    const note = !entry.sources.length ? `<span class="note">未附原文</span>` : "";
    return `${title}<p>${escapeHtml(entry.statement)}${note}</p>`;
  }).join("\n");
  const references = [...sources].map(([marker, text]) => {
    const source = escapeHtml(text).replace(/版本 (version-[\w-]{1,48})(?=\s|$)/g, '<span class="version">版本 $1</span>');
    return `<p><b>${escapeHtml(marker)}</b> ${source}</p>`;
  }).join("\n");
  const topic = escapeHtml(report.topic);
  const question = reportInlineText(report.content.match(/^# (.+)$/m)?.[1]?.trim() ?? "");
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><title>${topic}</title>
<style>
  @page{size:A4;margin:15mm}
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:white;color:#16263a}
  body{font-family:"Microsoft YaHei","Segoe UI",sans-serif;font-size:${fontSize}pt;line-height:1.48}
  main{width:178mm;margin:0 auto;display:flow-root;overflow-wrap:anywhere}
  header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1.4pt solid #155b64;
    padding-bottom:2.2mm;font-weight:600;color:#155b64}
  time{font-size:9pt;color:#455769;font-weight:400}
  h1{font-size:1.6em;line-height:1.35;margin:4mm 0 2mm}
  h2{font-size:1.06em;line-height:1.4;margin:3mm 0 1mm;color:#105862}
  p{margin:1.4mm 0}
  .note{margin-left:2mm;font-size:.88em;color:#875018}
  footer{margin-top:4mm;border-top:1px solid #bac9cf;color:#35485b;font-size:.92em}
  footer b{color:#105862}.version{display:inline-block;max-width:100%;overflow-wrap:anywhere}
  @media screen{body{padding:15mm 0}}
</style>
</head>
<body><main>
<header><span>组会简报</span><time>报告日期 ${escapeHtml(report.createdAt.slice(0, 10))}</time></header>
<h1>${topic}</h1>
${question && !report.topic.includes(question) ? `<p>${escapeHtml(question)}</p>` : ""}
${statements}
${references ? `<footer><h2>原文依据</h2>${references}</footer>` : ""}
</main></body></html>`;
}
