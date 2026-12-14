import { candidateFromSource, normalizeLiteratureDoi, type DiscoveryBatch, type EditorialNotice, type EditorialRegistration } from "./projectLiterature.ts";

type Update = { DOI?: string; type?: string; source?: string; updated?: { "date-time"?: string } };
type NoticeWork = { DOI?: string; title?: string[]; "update-to"?: Update[] };

export function editorialNoticeBatch(target: { doi: string; title: string }, message: { items?: NoticeWork[]; "total-results"?: number }): DiscoveryBatch {
  const doi = normalizeLiteratureDoi(target.doi);
  if (!doi || !Array.isArray(message?.items)) throw Error("更新来源未返回有效的 DOI 记录。");
  const unique = new Map<string, Pick<EditorialNotice, "doi" | "kind" | "title"> & { registrations: EditorialRegistration[] }>();
  for (const work of message.items) {
    const noticeDoi = normalizeLiteratureDoi(work.DOI);
    if (!noticeDoi || noticeDoi === doi) continue;
    for (const edge of work["update-to"] ?? []) {
      if (normalizeLiteratureDoi(edge.DOI) !== doi) continue;
      const kind = edge.type === "retraction" ? "retraction" :
        ["correction", "erratum", "corrigendum"].includes(edge.type ?? "") ? "correction" : undefined;
      if (!kind) continue;
      const source = edge.source === "publisher" ? "Crossref · 出版社登记" :
        edge.source === "retraction-watch" ? "Crossref · Retraction Watch" : `Crossref${edge.source ? ` · ${edge.source}` : ""}`;
      const date = edge.updated?.["date-time"]?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];
      const key = `${kind}:${noticeDoi}`;
      let notice = unique.get(key);
      if (!notice) {
        notice = { kind, doi: noticeDoi, title: work.title?.[0]?.trim() || noticeDoi, registrations: [] };
        unique.set(key, notice);
      }
      if (!notice.registrations.some((entry) => entry.source === source && entry.date === date)) {
        notice.registrations.push({ source, date });
      }
    }
  }
  const notices: EditorialNotice[] = [...unique.values()].map((notice) => {
    const sources = new Set(notice.registrations.map((entry) => entry.source));
    const dates = [...new Set(notice.registrations.flatMap((entry) => entry.date ? [entry.date] : []))];
    return { ...notice, source: [...sources].join(" / "), date: dates.length === 1 ? dates[0] : undefined, dateConflict: dates.length > 1 };
  });
  const access = "仅有题录";
  const partial = (message["total-results"] ?? 0) > message.items.length;
  const row = candidateFromSource({ id: `doi:${doi}`, doi, title: target.title, sources: ["Crossref"], access,
    origins: [{ key: `crossref-updates:${doi}`, kind: "open", source: "Crossref", recordId: doi, url: `https://doi.org/${doi}`, access,
      editorialNotices: notices }] });
  return { source: "crossref", status: partial ? "partial" : "complete", rows: [row],
    message: `核对 ${message.items.length} 条更新记录，匹配 ${notices.length} 条更正或撤稿通知${partial ? "，仅覆盖本次返回的记录" : ""}` };
}

export async function findEditorialNotices(target: { doi: string; title: string }, signal: AbortSignal) {
  const doi = normalizeLiteratureDoi(target.doi);
  if (!doi) throw Error("请先核对论文 DOI。");
  const url = new URL("https://api.crossref.org/works");
  url.searchParams.set("filter", `updates:${doi}`);
  url.searchParams.set("rows", "50"); url.searchParams.set("select", "DOI,title,update-to");
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer",
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]) });
  if (!response.ok) throw Error(`Crossref 返回 HTTP ${response.status}，可重试本次核对。`);
  return editorialNoticeBatch(target, (await response.json()).message);
}
