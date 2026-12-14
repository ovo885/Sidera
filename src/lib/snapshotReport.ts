import type { Paper } from "../types";
import type { SnapshotMemberChange, SnapshotPairScope } from "../components/SnapshotMemberList";
import { escapeComparisonText } from "./comparisonReportText.ts";
import { buildReferenceSection, buildReportEvidenceProfile, evaluateReportQuality } from "./references.ts";
import { snapshotChangeLabel, type ComparisonSnapshotSource } from "./projectLiterature.ts";
import { topicFlows, type SnapshotTopics } from "./snapshotFlows.ts";

export type SnapshotSummary = {
  id: string; createdAt: string; algorithm: string; model: string; modelRevision: string;
  layout: string; projection: string; paperCount: number; topicCount: number; libraryRevision: number;
};
export type SnapshotReportScope = { before: SnapshotSummary; after: SnapshotSummary; topics: SnapshotTopics };

function snapshotDescription(name: string, snapshot: SnapshotSummary) {
  const date = /^\d{13}$/.test(snapshot.createdAt) ? new Date(Number(snapshot.createdAt)).toISOString() : snapshot.createdAt;
  return `- ${name} · ${escapeComparisonText(date)} · ${snapshot.paperCount} 篇论文 · ${snapshot.topicCount} 个主题 · 库修订 ${snapshot.libraryRevision} · ${escapeComparisonText(snapshot.id)}`;
}

export function snapshotReport(libraryKey: string, context: SnapshotReportScope, scope: SnapshotPairScope,
  changes: SnapshotMemberChange[], papers: Paper[]) {
  if (!papers.length || context.before.id !== scope.before || context.after.id !== scope.after || scope.before === scope.after) {
    throw Error("请从当前两份快照选择要写入报告的文献。");
  }
  const byId = new Map(changes.map(row => [row.id, row]));
  const members: ComparisonSnapshotSource[] = papers.map(paper => {
    const row = byId.get(paper.id);
    if (!row || row.title !== paper.title) throw Error("文献或快照已变化，请重新核对题名。");
    return { ...scope, memberId: row.id, change: row.change, corpus: row.corpus };
  });
  const added = changes.filter(row => row.change === "added");
  const removed = changes.filter(row => row.change === "removed");
  const incoming = added.filter(row => row.corpus).length;
  const outgoing = removed.filter(row => row.corpus).length;
  const from = scope.oldTopic?.title || "整份语料", to = scope.newTopic?.title || "整份语料";
  const topic = `热点变化 · ${from === to ? from : `${from} → ${to}`}`;
  const flows = topicFlows(context.topics);
  const flowText: string[] = [];
  if (context.topics.flows) {
    const branches = scope.oldTopic && flows.outgoing.get(scope.oldTopic.id);
    const origins = scope.newTopic && flows.incoming.get(scope.newTopic.id);
    flowText.push(`- 在两份完整快照中，${flows.splits.length} 个原主题的成员出现分流，${flows.merges.length} 个新主题接收了来自多个原主题的论文。`);
    if (branches?.length) flowText.push(`- 「${escapeComparisonText(from)}」成员的去向　` +
      branches.map(row => `${escapeComparisonText(flows.after.get(row.after)!.title)} ${row.shared} 篇`).join("、"));
    if (origins?.length) flowText.push(`- 「${escapeComparisonText(to)}」成员的来源　` +
      origins.map(row => `${escapeComparisonText(flows.before.get(row.before)!.title)} ${row.shared} 篇`).join("、"));
  }
  const profile = buildReportEvidenceProfile(papers);
  const content = [
    `# ${escapeComparisonText(topic)}`, "", "## 证据概览", "",
    snapshotDescription("起始快照", context.before), snapshotDescription("对照快照", context.after),
    `- 比较范围　${escapeComparisonText(from)} → ${escapeComparisonText(to)}`,
    `- 选入报告的 ${papers.length} 篇来自${profile.sourceCounts.map(item => ` ${item.value} ${item.count} 篇`).join("、")}。`,
    "", "## 成员变化", "",
    `所选范围增加 ${added.length} 篇，其中语料新增 ${incoming} 篇，原有论文转入 ${added.length - incoming} 篇。`,
    `所选范围移出 ${removed.length} 篇，其中离开整份语料 ${outgoing} 篇，仍在对照语料内 ${removed.length - outgoing} 篇。`,
    ...flowText, "", "## 选入的变化文献", "",
    ...papers.map((paper, i) => `- ${snapshotChangeLabel(members[i])} · ${escapeComparisonText(paper.title)} [${i + 1}]`),
    "", buildReferenceSection(papers),
  ].join("\n");
  return { topic, content, snapshotId: scope.after, paperIds: papers.map(paper => paper.id),
    snapshotComparison: { libraryKey, members }, discipline: "热点快照比较", mode: "simple" as const,
    metrics: evaluateReportQuality(content, papers), evidenceProfile: profile, reviewStatus: "needs-review" as const };
}
