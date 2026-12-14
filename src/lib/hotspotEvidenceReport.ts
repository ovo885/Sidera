import type { Hotspot, HotspotEvidenceBundle, Paper, SourceKind } from "../types";

export function hotspotEvidenceToPapers(bundle: HotspotEvidenceBundle | null): Paper[] {
  if (!bundle) return [];
  const timestamp = evidenceGeneratedAtToIso(bundle.generatedAt);
  return bundle.representativePapers.map((paper) => ({
    id: paper.id,
    projectId: bundle.projectId,
    source: normalizeEvidenceSource(paper.source),
    title: paper.title,
    abstract: paper.abstractText,
    authors: paper.authors,
    categories: paper.categories,
    field: paper.field,
    publishedDate: paper.publishedDate,
    year: paper.year,
    url: paper.url,
    doi: paper.doi,
    createdAt: timestamp,
    updatedAt: timestamp,
  }));
}

export function formatHotspotEvidenceMarkdown(bundle: HotspotEvidenceBundle) {
  const yearLines = bundle.yearEvolution.length
    ? bundle.yearEvolution
        .slice()
        .sort((a, b) => a.year - b.year)
        .map((row) => `- ${row.year}: ${row.count} papers; keywords: ${row.keywords.slice(0, 8).join(", ") || "none"}; representative IDs: ${row.representativeIds.slice(0, 6).join(", ") || "none"}`)
        .join("\n")
    : "- No year-evolution data.";
  const sourceLines = bundle.sourceDistribution.length
    ? bundle.sourceDistribution.map((row) => `- ${row.value}: ${row.count}`).join("\n")
    : "- No source-distribution data.";
  const similarLines = bundle.similarHotspots.length
    ? bundle.similarHotspots.map((row) => `- ${row.title} (${row.field}): ${Math.round(row.score * 100)}%`).join("\n")
    : "- No similar hotspots.";
  const paperLines = bundle.representativePapers.length
    ? bundle.representativePapers
        .map((paper, index) => {
          const year = paper.year ?? paper.publishedDate?.slice(0, 4) ?? "unknown year";
          const link = paper.url || paper.doi || "";
          return `${index + 1}. ${paper.title}\n   - ID: ${paper.id}\n   - Source: ${paper.source}; year: ${year}; field: ${paper.field}${link ? `\n   - Link: ${link}` : ""}`;
        })
        .join("\n")
    : "No representative papers.";

  return [
    `# ${bundle.selectedHotspotTitle} Evidence Bundle`,
    "",
    `- Hotspot ID: ${bundle.selectedHotspotId}`,
    `- Snapshot: ${bundle.snapshotId || "未记录"}`,
    `- Project ID: ${bundle.projectId}`,
    `- Field: ${bundle.selectedHotspotField}`,
    `- Hotspot paper count: ${bundle.hotspotPaperCount}`,
    `- Trend: ${bundle.hotspotTrend}`,
    `- Confidence: ${Math.round(bundle.hotspotConfidence * 100)}%`,
    `- Keywords: ${bundle.hotspotKeywords.join(", ") || "none"}`,
    `- Generated at: ${evidenceGeneratedAtToIso(bundle.generatedAt)}`,
    `- SQLite: ${bundle.databasePath}`,
    "",
    "## Evidence Overview",
    bundle.evidenceProfileMarkdown || "No evidence overview.",
    "",
    "## Year Evolution",
    yearLines,
    "",
    "## Source Distribution",
    sourceLines,
    "",
    "## Similar Hotspots",
    similarLines,
    "",
    "## Representative Papers",
    paperLines,
    "",
    "## Missing Representative IDs",
    bundle.missingRepresentativeIds.length ? bundle.missingRepresentativeIds.map((id) => `- ${id}`).join("\n") : "- None",
  ].join("\n");
}

export function buildOfflineHotspotReport(hotspot: Hotspot, bundle: HotspotEvidenceBundle, papers: Paper[]) {
  if (bundle.selectedHotspotId !== hotspot.id || (hotspot.projectId && bundle.projectId !== hotspot.projectId) ||
    (bundle.snapshotId && hotspot.snapshotId && bundle.snapshotId !== hotspot.snapshotId)) {
    throw Error("当前热点和所选证据来自不同快照或课题，请重新打开热点。");
  }
  const safe = (text: string) => text.replace(/\s+/g, " ").trim().replace(/[\\[\]`]/g, "\\$&");
  const indices = new Map(papers.map((paper, i) => [paper.id, i + 1]));
  const years = bundle.yearEvolution.slice().sort((a, b) => a.year - b.year);
  const annual = years.map(row => {
    const refs = [...new Set(row.representativeIds)].flatMap(id => indices.has(id) ? [`[${indices.get(id)}]`] : []);
    const keywords = row.keywords.slice(0, 4).map(safe).join("、");
    return `- ${row.year} 年 · ${row.count} 篇${keywords ? ` · ${keywords}` : ""}${refs.length ? ` · 代表论文 ${refs.join("")}` : ""}`;
  });
  const scope = bundle.snapshotId || hotspot.snapshotId;
  const sources = bundle.sourceDistribution.length ? bundle.sourceDistribution :
    countBy(papers, paper => paper.source).map(([value, count]) => ({ value, count }));
  const keywords = [...new Set([...bundle.hotspotKeywords, ...hotspot.keywords])].slice(0, 16).map(safe);
  const yearCount = years.reduce((sum, row) => sum + row.count, 0);
  const missingYears = Math.max(0, bundle.hotspotPaperCount - yearCount);
  const representatives = papers.map((paper, i) => {
    const abstract = paper.abstract?.trim();
    const excerpt = abstract && abstract !== "暂无摘要" ? `摘要节选　${safe(abstract.slice(0, 200))}${abstract.length > 200 ? "…" : ""}` : "仅有题录";
    return `- [${i + 1}] ${safe(paper.title)} · ${paper.year ?? paper.publishedDate?.slice(0, 4) ?? "年份待核"} · ${paper.source}\n${excerpt}`;
  });
  const latest = years.at(-1), previous = years.at(-2);
  const followUp = [];
  if (missingYears) followUp.push(`有 ${missingYears} 篇未计入年度分布，补查发表时间后再比较各年篇数。`);
  if (bundle.missingRepresentativeIds.length) followUp.push(`有 ${bundle.missingRepresentativeIds.length} 篇代表论文缺少可用题录，需回到原库核对。`);
  if (bundle.similarHotspots[0]) followUp.push(`可对照相近主题「${safe(bundle.similarHotspots[0].title)}」的成员，查看两组文献的研究问题与方法有何差异。`);
  if (!followUp.length) followUp.push("下一轮可沿代表论文追查引文，比较两次快照中新增和转入本主题的具体文献。");

  return [
    `# ${safe(hotspot.title)} · 热点报告`, "",
    "## Evidence Overview · 证据概览", "",
    `- 本课题的「${safe(hotspot.title)}」共 ${bundle.hotspotPaperCount} 篇，报告选入 ${papers.length} 篇代表论文。`,
    `- 快照 ${scope ? safe(scope) : "未记录"} · 题录读取时间 ${evidenceGeneratedAtToIso(bundle.generatedAt)}`,
    `- 研究方向　${safe(hotspot.field)} · 热点记录 ${safe(hotspot.id)}`, "",
    "## Hotspot Overview · 热点概述", "",
    hotspot.summary ? safe(hotspot.summary) : `本主题所含文献主要涉及${keywords.slice(0, 5).join("、") || safe(hotspot.field)}。`, "",
    "## Representative Papers · 代表论文", "", representatives.join("\n\n") || "当前没有可用的代表论文。", "",
    "## Year Trend · 年度趋势", "",
    ...(latest && previous ? [`课题内最近两个有记录的年份分别收录 ${previous.year} 年 ${previous.count} 篇和 ${latest.year} 年 ${latest.count} 篇。`, ""] : []),
    annual.join("\n") || "快照缺少年度分布。", "",
    "## Source Distribution · 来源分布", "",
    `${bundle.sourceDistribution.length ? "当前主题的快照统计" : "仅按所选代表论文统计"}　${sources.map(row => `${safe(row.value)} ${row.count} 篇`).join("、") || "暂无记录"}。`, "",
    "## Keyword Network · 关键词网络", "",
    `主题关键词　${keywords.join("、") || "暂无记录"}。`,
    ...bundle.similarHotspots.slice(0, 5).map(item => `- 相近主题「${safe(item.title)}」 · 相似度 ${Math.round(item.score * 100)}%`), "",
    "## Future Directions · 未来方向与待补材料", "", ...followUp.map(item => `- ${item}`), "",
    "## References", "",
    ...papers.map((paper, i) => `[${i + 1}] ${[paper.authors, paper.title, paper.source, paper.year ?? paper.publishedDate?.slice(0, 4),
      paper.doi && `DOI ${paper.doi}`, paper.url].filter(Boolean).join(" · ").replace(/\s+/g, " ")}`),
  ].join("\n");
}

function evidenceGeneratedAtToIso(value: string) {
  const unixMs = value.match(/^unix-ms:(\d+)$/)?.[1];
  const date = new Date(unixMs ? Number(unixMs) : value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : "未记录";
}

function normalizeEvidenceSource(value: string): SourceKind {
  const normalized = value.trim().toLowerCase();
  return normalized === "arxiv" || normalized === "openalex" || normalized === "cnki" || normalized === "institution" ? normalized : "local";
}

function countBy<T>(rows: T[], getKey: (row: T) => string) {
  const counts = new Map<string, number>();
  rows.forEach((row) => {
    const key = getKey(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
}
