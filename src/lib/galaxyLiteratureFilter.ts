import type { App17GalaxyPayload } from "../types";
import type { LiteratureCandidate, LiteratureComparison } from "./projectLiterature";
import { candidateLocalIds, isOnReadingList } from "./projectLiterature.ts";

export type GalaxyPaperFilter = { year: string; source: string; reading: string; method: string };
export const emptyGalaxySources: ReadonlyMap<string, string> = new Map();
export function filterGalaxyLiterature(payload: App17GalaxyPayload, filter: GalaxyPaperFilter, legacySources: ReadonlyMap<string, string>,
  candidates: LiteratureCandidate[], comparisons: LiteratureComparison[]) {
  if (!filter.year && !filter.source && !filter.reading && !filter.method.trim()) return payload;
  const states = new Map<string, LiteratureCandidate>();
  if (filter.reading) for (const candidate of candidates) {
    for (const id of candidateLocalIds(candidate)) states.set(id, candidate);
  }
  const method = filter.method.trim().toLowerCase(), methods = new Set<string>();
  if (method) for (const candidate of candidates) if (candidate.methodTag?.toLowerCase().includes(method)) {
    for (const id of candidateLocalIds(candidate)) methods.add(id);
  }
  if (method) for (const comparison of comparisons) for (const [id, cells] of Object.entries(comparison.rows)) {
    if (Object.entries(cells).some(([field, cell]) => /方法|method/i.test(field) && cell?.value.toLowerCase().includes(method))) methods.add(id);
  }
  const counts = new Map<string, number>();
  const papers = payload.papers.filter((p) => {
    const candidate = states.get(p.rawPaperId) ?? states.get(p.scopedPaperId);
    const keep = (!filter.year || p.year === Number(filter.year))
      && (!filter.source || (p.source ?? legacySources.get(p.rawPaperId) ?? legacySources.get(p.scopedPaperId)) === filter.source)
      && (!filter.reading || (filter.reading === "reading-list" ? isOnReadingList(candidate) : (candidate?.reading ?? "untracked") === filter.reading))
      && (!method || methods.has(p.scopedPaperId) || methods.has(p.rawPaperId));
    if (keep) { const key = `${p.field}::${p.topicId}`; counts.set(key, (counts.get(key) ?? 0) + 1); }
    return keep;
  });
  const hotspots = payload.hotspots.flatMap((h) => {
    const count = counts.get(`${h.field}::${h.topicId}`); return count ? [{ ...h, paperCount: count }] : [];
  });
  return { ...payload, papers, hotspots, paperCount: papers.length, hotspotCount: hotspots.length, topicCount: hotspots.length,
    fields: [...new Set(hotspots.map((h) => h.field))], hotspotRecords: payload.hotspotRecords?.flatMap((h) => {
      const count = counts.get(`${h.field}::${h.topicId}`); return count ? [{ ...h, paperCount: count }] : [];
    }) };
}
