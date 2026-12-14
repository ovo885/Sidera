import { includeDiscoveryHits, literatureOriginAccess, projectCandidateLookup, savedDiscoveryView,
  type LiteratureCandidate, type LiteratureDiscovery, type LiteratureOrigin, type ProjectLiterature } from "./projectLiterature.ts";

export type Screening = LiteratureCandidate["screening"];
export type DiscoveryFilter = {
  status: "" | Screening | "review" | "new" | "selected";
  material: "" | "local" | "entry" | "abstract" | "metadata" | "login" | "downloaded" | "online";
  text: string;
};
export const emptyDiscoveryFilter: DiscoveryFilter = { status: "", material: "", text: "" };

export function discoveryOriginAccess(origin: LiteratureOrigin, projectRow?: LiteratureCandidate) {
  const recorded = projectRow?.origins?.find(saved => saved.key === origin.key && saved.onlineReading);
  return literatureOriginAccess(recorded ?? origin);
}

function discoveryMaterial(item: LiteratureCandidate, projectRow?: LiteratureCandidate) {
  const origins = [...(item.origins ?? []), ...(projectRow?.origins ?? [])];
  const access = new Set(origins.map(origin => discoveryOriginAccess(origin, projectRow)));
  if (!item.origins?.length) access.add(item.access);
  if (projectRow && !projectRow.origins?.length) access.add(projectRow.access);
  if (origins.some(origin => origin.localFullTexts?.length) || access.has("本地已有全文")) return "local";
  if (access.has("已下载待关联")) return "downloaded";
  if (access.has("有全文入口") || access.has("来源标记可获取全文") ||
    origins.some(origin => origin.fullTextUrl && discoveryOriginAccess(origin, projectRow) !== "官网仅在线阅读")) return "entry";
  if (access.has("官网仅在线阅读")) return "online";
  if (access.has("需机构登录")) return "login";
  if (item.abstract?.trim() || projectRow?.abstract?.trim()) return "abstract";
  return "metadata";
}

export function matchesDiscoveryFilter(filter: DiscoveryFilter, item: LiteratureCandidate, projectRow: LiteratureCandidate | undefined,
  selected: ReadonlySet<string>, newIds: ReadonlySet<string>) {
  const status = projectRow?.needsScreeningReview ? "review" : projectRow?.screening ?? "pending";
  if (filter.status === "new" && !newIds.has(item.id)) return false;
  if (filter.status === "selected" && !selected.has(item.id)) return false;
  if (filter.status && filter.status !== "new" && filter.status !== "selected" && filter.status !== status) return false;
  if (filter.material && discoveryMaterial(item, projectRow) !== filter.material) return false;
  if (!filter.text.trim()) return true;
  const text = [item.title, item.authors, item.doi, item.abstract, projectRow?.title, projectRow?.authors,
    projectRow?.doi, projectRow?.abstract, projectRow?.reason].join(" ").normalize("NFKC").toLowerCase();
  return filter.text.trim().normalize("NFKC").toLowerCase().split(/\s+/u).every(term => text.includes(term));
}

export function hasScreeningDecision(item: LiteratureCandidate) {
  return item.screening !== "pending" || !!item.reason.trim();
}

export function updateScreening(item: LiteratureCandidate, patch: Partial<Pick<LiteratureCandidate, "screening" | "reason">>) {
  const screening = patch.screening ?? item.screening;
  const reason = patch.reason ?? item.reason;
  const next = { ...item, screening, reason, needsScreeningReview: patch.screening ? undefined : item.needsScreeningReview };
  if (item.needsScreeningReview || !hasScreeningDecision(item) || (item.screening === screening && item.reason === reason)) return next;
  const history = item.decisionHistory ?? [];
  if (history.some(old => old.screening === item.screening && old.reason === item.reason)) return next;
  return { ...next, decisionHistory: [...history, { screening: item.screening, reason: item.reason }] };
}

export function screenDiscoveryHits(current: ProjectLiterature, run: LiteratureDiscovery, selected: ReadonlySet<string>,
  decision: Screening, reason: string, at: number, expected: (hit: LiteratureCandidate) => LiteratureCandidate | undefined) {
  const record = current.discoveries?.find(saved => saved.id === run.id);
  if (record?.runId !== run.runId) throw Error("检索结果已更新，请打开最新一轮再筛选。");
  const hits = savedDiscoveryView(record).results.filter(row => selected.has(row.id));
  if (!hits.length || hits.length !== selected.size) throw Error("命中记录有变化，请重新勾选。");
  const updated = includeDiscoveryHits(current, record, selected, at);
  const lookup = projectCandidateLookup(updated.candidates);
  const targets = new Set<LiteratureCandidate>();
  for (const hit of hits) {
    const row = lookup(hit);
    if (!row || targets.has(row) || row.needsScreeningReview) throw Error("有合并记录需要单独核对，请从课题清单处理。");
    const before = expected(hit);
    if (row.screening !== (before?.screening ?? "pending") || row.reason !== (before?.reason ?? "") || before?.needsScreeningReview) {
      throw Error("筛选决定已变化，请核对当前状态并重新选择。");
    }
    if (hits.length > 1 && hasScreeningDecision(row)) throw Error("批量筛选只处理尚无决定和理由的文献。请单独修改已有决定。");
    targets.add(row);
  }
  return { ...updated, candidates: updated.candidates.map(row => targets.has(row)
    ? updateScreening(row, { screening: decision, reason }) : row) };
}
