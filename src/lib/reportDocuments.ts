import { strToU8, zipSync } from "fflate";
import type { Paper, ResearchReport } from "../types";
import { reportExportLayout, reportInlineText, reportToHtml } from "./references";
import { evidenceReturnLabel, renderLinkedExcerpt, type EvidenceLocation, type LinkedMarker } from "./reportHtmlEvidence";

const xml = (text: string) => text.replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, "")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const word = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const rels = "http://schemas.openxmlformats.org/package/2006/relationships";
const heading = (level: number, size: number) => `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="Heading ${level}"/>
  <w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="${level-1}"/></w:pPr>
  <w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`;

function wordText(value: string) {
  return value ? `<w:r><w:t xml:space="preserve">${xml(value)}</w:t></w:r>` : "";
}

function wordLink(target: number, label: string) {
  return `<w:hyperlink w:anchor="Sidera${target}"><w:r><w:rPr><w:color w:val="24529B"/><w:u w:val="single"/></w:rPr><w:t>${xml(label)}</w:t></w:r></w:hyperlink>`;
}

function bookmark(position: number, runs: string) {
  return `<w:bookmarkStart w:id="${position}" w:name="Sidera${position}"/>${runs}<w:bookmarkEnd w:id="${position}"/>`;
}

function wordEvidence(sources: Map<string, EvidenceLocation>) {
  const tokens = new Map<number, LinkedMarker>();
  for (const { offset, marker, claims } of sources.values()) {
    const returns = claims.map((claim, index) => {
      tokens.set(claim.offset, { marker: claim.marker, inline: bookmark(claim.offset, wordLink(offset, claim.marker)) });
      return wordText("  ") + wordLink(claim.offset, evidenceReturnLabel(claims.length, index));
    });
    tokens.set(offset, { marker, inline: bookmark(offset, wordText(marker)), afterLine: returns.join("") });
  }
  return tokens;
}

function wordParagraph(runs: string, level = 0) {
  const style = level ? `<w:pPr><w:pStyle w:val="Heading${level}"/></w:pPr>` : "";
  return `<w:p>${style}${runs}</w:p>`;
}

export function reportToDocx(report: ResearchReport, papers: Paper[]) {
  const layout = reportExportLayout(report, papers);
  const tokens = wordEvidence(layout.sources);
  const paragraphs: string[] = [];
  if (!/^#[ \t]/.test(layout.text)) paragraphs.push(wordParagraph(wordText(report.topic), 1));
  // Keep original UTF-16 offsets until the markers have been replaced, including Windows newlines.
  for (const match of layout.text.matchAll(/([^\r\n]*)(?:\r\n?|\n|$)/g)) {
    if (!match[1].trim()) continue;
    const line = match[1];
    const title = /^(#{1,3})[ \t]+/.exec(line);
    const prefix = title?.[0] ?? (line.startsWith("- ") ? "- " : "");
    const start = match.index + prefix.length;
    const format = start >= layout.referenceStart ? wordText : (part: string) => wordText(reportInlineText(part));
    const runs = renderLinkedExcerpt(line.slice(prefix.length), start, tokens, format);
    paragraphs.push(wordParagraph((prefix === "- " ? wordText("• ") : "") + runs, title?.[1].length));
  }
  const types = `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
  return zipSync({
    "[Content_Types].xml": strToU8(types),
    "_rels/.rels": strToU8(`<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/_rels/document.xml.rels": strToU8(`<Relationships xmlns="${rels}"><Relationship Id="rId1" Type="${office}/styles" Target="styles.xml"/></Relationships>`),
    "word/styles.xml": strToU8(`<w:styles xmlns:w="${word}"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>
      <w:pPr><w:spacing w:after="100" w:line="300" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="宋体"/><w:sz w:val="22"/></w:rPr></w:style>
      ${heading(1, 36)}${heading(2, 29)}${heading(3, 25)}</w:styles>`),
    "word/document.xml": strToU8(`<w:document xmlns:w="${word}"><w:body>${paragraphs.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`),
  });
}

export function reportPrintHtml(report: ResearchReport, papers: Paper[]) {
  const styles = `<style>@media print{
    @page{size:A4;margin:16mm}
    body{background:white;font-size:11pt;line-height:1.45}
    main{max-width:none;padding:0}
    h1,h2,h3{break-after:avoid}h1{font-size:19pt;margin:3mm 0}h2{font-size:14pt;margin:5mm 0 2mm}
    h3{font-size:12pt;margin:3mm 0 1mm}p,.refs li{font-size:10.5pt;margin:1.6mm 0;overflow-wrap:anywhere}
    .meta{font-size:9pt;padding:1.5mm 0;border:0;margin:0 0 2mm}.meta,.toc{break-inside:avoid}
    ${report.literatureComparison ? ".toc{display:none}" : ""}a{color:inherit}
  }</style>`;
  return reportToHtml(report, papers).replace("</head>", `${styles}</head>`);
}

export async function printReportPdf(report: ResearchReport, papers: Paper[]) {
  const frame = document.createElement("iframe");
  frame.setAttribute("title", "报告打印视图");
  frame.style.cssText = "position:fixed;left:-10000px;width:800px;height:1050px;border:0";
  const ready = new Promise<void>((resolve, reject) => { frame.onload = () => resolve(); frame.onerror = () => reject(Error("报告打印视图载入失败。")); });
  frame.srcdoc = reportPrintHtml(report, papers);
  document.body.appendChild(frame);
  try {
    await ready; await frame.contentDocument?.fonts.ready;
    const view = frame.contentWindow;
    if (!view) throw Error("无法打开系统打印窗口。");
    view.addEventListener("afterprint", () => frame.remove(), { once: true }); view.focus(); view.print();
  } catch (e) { frame.remove(); throw e; }
}
