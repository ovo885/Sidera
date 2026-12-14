import { useMemo, useRef, useState, type ReactNode } from "react";
import type { Paper, ResearchReport } from "../types";
import { comparisonReport, type LiteratureComparison } from "../lib/projectLiterature";
import { numberedReportPassages } from "../lib/literatureFollowUp";
import { tableEvidencePrefix } from "../lib/comparisonCells";
import { abstractMarker, reportAbstractLinks } from "../lib/comparisonAbstracts";
import { BrowsePaperReading } from "./BrowsePaperReading";

export function NumberedReportContent({ report, papers, loading, onQuestion, onEdit }: {
  report: ResearchReport; papers: Paper[]; loading: boolean;
  onEdit?: (offset: number) => void;
  onQuestion?: (line: number, excerpt: string) => void;
}) {
  const passages = useMemo(() => numberedReportPassages(report), [report]);
  const byId = useMemo(() => new Map(papers.map(paper => [paper.id, paper])), [papers]);
  const [active, setActive] = useState<number>();
  const trigger = useRef<HTMLButtonElement>(null);
  function closeSource() {
    trigger.current?.focus();
    setActive(undefined);
  }
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const { start, text, origin, citations } of passages) {
    parts.push(report.content.slice(cursor, start));
    const line: ReactNode[] = [];
    let pos = start;
    for (const { offset, marker, paperId } of citations) {
      const title = byId.get(paperId)?.title;
      const expanded = active === offset;
      line.push(report.content.slice(pos, offset), <button key={offset} type="button" className="report-citation"
        ref={expanded ? trigger : undefined} aria-expanded={expanded} data-report-origin={`numbered-cite-${offset}`}
        title={title} aria-label={`查看引文 ${marker}${title ? ` · ${title}` : ""}`}
        onClick={() => setActive(expanded ? undefined : offset)}>{marker}</button>);
      pos = offset + marker.length;
    }
    cursor = start + text.length;
    line.push(report.content.slice(pos, cursor));
    const selected = citations.find(c => c.offset === active);
    const paper = selected && byId.get(selected.paperId);
    parts.push(<span key={origin} tabIndex={-1} data-report-origin={origin} className="focus:bg-amber/15">{line}</span>);
    if (selected) parts.push(<span key={`source-${selected.offset}`} role="region" aria-label={`引文 ${selected.marker} 的题录`}
      className="my-2 block space-y-2 whitespace-normal rounded-lg border border-line/40 px-4 py-3 text-sm leading-6"
      onKeyDown={event => { if (event.key === "Escape") closeSource(); }}>
      {loading ? <span role="status">正在读取题录…</span> : paper ? <>
        <strong className="block text-ink">{selected.marker} {paper.title}</strong>
        <span className="block text-ink/65">{[paper.authors, paper.year ?? paper.publishedDate?.slice(0, 4), paper.source,
          paper.doi && `DOI ${paper.doi}`].filter(Boolean).join(" · ")}</span>
        {paper.abstract && paper.abstract !== "暂无摘要" && <span className="block max-h-52 overflow-y-auto">
          <strong>本地题录摘要　</strong>{paper.abstract}</span>}
        <BrowsePaperReading list={`report-${report.id}-${selected.offset}`} paperId={paper.id} title={paper.title} />
      </> : <span>当前课题缺少 {selected.marker} 的绑定题录。</span>}
      <span className="flex flex-wrap gap-2">
        {onEdit && <button type="button" className="secondary-action" onClick={() => onEdit(selected.offset)}>修订这段</button>}
        {onQuestion && <button type="button" className="secondary-action" onClick={() =>
          onQuestion(report.content.slice(0, start).split("\n").length - 1, text)}>记下这段的待补问题</button>}
        <button type="button" className="secondary-action" onClick={closeSource}>收起题录</button>
      </span>
    </span>);
  }
  parts.push(report.content.slice(cursor));
  return <pre className="report-reader-content">{parts}</pre>;
}

export function ComparisonReportContent({ report, source, onOpen, onOpenAbstract }: {
  report: ResearchReport;
  source?: LiteratureComparison;
  onOpen: (referenceIndex: number, origin: string) => void;
  onOpenAbstract: (index: number) => void;
}) {
  const snapshot = report.literatureComparison;
  const citations = useMemo(() => {
    if (!snapshot) return [];
    if (snapshot.citations) return snapshot.citations;
    // Older briefs stored the text and frozen references without marker positions.
    if (!source || source.id !== snapshot.comparisonId) return [];
    const generated = comparisonReport(source);
    if (generated.content !== report.content || generated.references.length !== snapshot.references.length) return [];
    return generated.references.every((item, index) => {
      const saved = snapshot.references[index];
      return item.id === saved.id && item.paperId === saved.paperId
        && item.anchor.id === saved.anchor.id && item.anchor.documentVersionId === saved.anchor.documentVersionId
        && item.anchor.documentSha256 === saved.anchor.documentSha256 && item.anchor.quoteSha256 === saved.anchor.quoteSha256;
    }) ? generated.citations : [];
  }, [report.content, snapshot, source]);

  const parts: ReactNode[] = [];
  let cursor = 0;
  const markers = [...citations.map(c => ({ ...c, abstract: false })), ...reportAbstractLinks(report).map(c => ({ ...c, abstract: true }))]
    .sort((a, b) => a.offset - b.offset);
  for (const { offset, referenceIndex, abstract } of markers) {
    if (abstract) {
      const marker = abstractMarker(referenceIndex + 1), origin = `abstract-claim-${offset}`;
      if (offset < cursor) continue;
      parts.push(report.content.slice(cursor, offset), <button key={origin} type="button" className="report-citation" data-report-origin={origin}
        aria-label={`摘要依据 ${referenceIndex + 1}，${snapshot!.abstractReferences![referenceIndex].title}`} onClick={() => onOpenAbstract(referenceIndex)}>{marker}</button>);
      cursor = offset + marker.length;
      continue;
    }
    const item = snapshot?.references[referenceIndex];
    const marker = `〔${referenceIndex + 1}〕`;
    if (!item || !Number.isInteger(referenceIndex) || !Number.isInteger(offset)
      || offset < cursor || !report.content.startsWith(marker, offset)) continue;
    const origin = `claim-${offset}`;
    const citationTitle = `${tableEvidencePrefix(item)}${item.title}，第 ${item.anchor.pageLabel || item.anchor.pageIndex + 1} 页`;
    parts.push(report.content.slice(cursor, offset), <button key={origin} type="button" className="report-citation"
      data-report-origin={origin} title={citationTitle} aria-label={`原文依据 ${referenceIndex + 1}，${citationTitle}`}
      onClick={() => onOpen(referenceIndex, origin)}>{marker}</button>);
    cursor = offset + marker.length;
  }
  parts.push(report.content.slice(cursor));
  return <pre className="report-reader-content">{parts}</pre>;
}
