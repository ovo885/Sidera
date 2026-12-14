import type { SearchOptions, SearchResultPaper, SourceKind } from "../types";
import { clampYear } from "./dates";
import { isDesktopRuntime, searchCnkiPapers } from "./desktop";
import { invoke } from "@tauri-apps/api/core";
import { exactDiscoveryDoi, matchLiteratureDoi, normalizeLiteratureDoi } from "./projectLiterature";
import type { DiscoveryRequest, DiscoverySeed, RelatedWorksCoverage } from "./projectLiterature";

async function academicResponse(url: URL, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (isDesktopRuntime()) {
    const text = await invoke<string>("sidera_fetch_academic_record", { url: url.toString() });
    signal?.throwIfAborted();
    return text;
  }
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url.hostname} 返回 HTTP ${response.status}。`);
  return response.text();
}

export type { DiscoverySeed } from "./projectLiterature";

export async function fetchAcademicSourceRecords(source: SourceKind, options: SearchOptions, signal?: AbortSignal, seed?: DiscoverySeed, entity?: DiscoveryRequest["entity"]) {
  if (source === "openalex") return searchOpenAlex(options, signal, seed, entity);
  if (source === "arxiv") return searchArxiv(options, signal);
  if (source === "cnki") return searchCnki(options);
  return [] as SearchResultPaper[];
}

export async function searchOneAcademicSource(source: SourceKind, options: SearchOptions, signal?: AbortSignal, seed?: DiscoverySeed, entity?: DiscoveryRequest["entity"]) {
  const rows = await fetchAcademicSourceRecords(source, options, signal, seed, entity);
  return matchLiteratureDoi(rows, exactDiscoveryDoi({ query: options.query, seed, entity }));
}

export async function searchAcademicSources(options: SearchOptions) {
  const tasks = options.sources.map((source) => searchOneAcademicSource(source, options));
  const settled = await Promise.allSettled(tasks);
  const rows = settled.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  const failures = settled.flatMap((result) => result.status === "rejected" ? [result.reason instanceof Error ? result.reason.message : String(result.reason)] : []);
  if (rows.length === 0 && failures.length > 0) throw new Error(failures.join("；"));
  return dedupeByTitle(rows).slice(0, options.maxResults * Math.max(1, options.sources.length));
}

async function searchCnki(options: SearchOptions): Promise<SearchResultPaper[]> {
  if (!options.cnki) throw new Error("CNKI 设置缺失，请先在设置页配置 ChromeDriver。");
  const result = await searchCnkiPapers({
    query: options.query,
    maxResults: options.maxResults,
    startYear: options.startYear,
    endYear: options.endYear,
    settings: options.cnki,
  });
  if (!result.ok) {
    const debug = result.debugArtifacts.length ? ` 调试快照：${result.debugArtifacts.join("；")}` : "";
    throw new Error(`${result.message}${debug}`);
  }
  return result.papers;
}

export type OpenAlexEntity = NonNullable<DiscoveryRequest["entity"]> & { hint: string };
export async function findOpenAlexEntities(kind: "author" | "journal", query: string, signal?: AbortSignal): Promise<OpenAlexEntity[]> {
  const url = new URL(`https://api.openalex.org/${kind === "author" ? "authors" : "sources"}`);
  url.searchParams.set("search", query.trim());
  url.searchParams.set("per_page", "10");
  if (kind === "journal") url.searchParams.set("filter", "type:journal");
  const payload = JSON.parse(await academicResponse(url, signal));
  if (!Array.isArray(payload.results)) throw Error("OpenAlex 未返回有效的作者或期刊结果。");
  return payload.results.flatMap((row: { id?: string; display_name?: string; orcid?: string; issn_l?: string; host_organization_name?: string;
    last_known_institutions?: { display_name?: string }[] }) => {
    const id = row.id?.split("/").pop(), name = row.display_name?.trim();
    if (!name || !id || !(kind === "author" ? /^A\d+$/ : /^S\d+$/).test(id)) return [];
    const info = kind === "author" ? [row.orcid, row.last_known_institutions?.[0]?.display_name] : [row.issn_l, row.host_organization_name];
    return [{ kind, id, name, hint: [id, ...info.filter(Boolean)].join(" · ") }];
  });
}

type OpenAlexWork = Record<string, unknown>;

function openAlexWorkId(value: unknown) {
  return typeof value === "string" ? /^(?:https:\/\/openalex\.org\/)?(W\d+)$/i.exec(value)?.[1].toUpperCase() : undefined;
}

function openAlexYear(work: OpenAlexWork) {
  const year = work.publication_year;
  if (typeof year === "number" && Number.isInteger(year) && year >= 1 && year <= 9999) return year;
  const date = typeof work.publication_date === "string" && /^(\d{4})-\d{2}-\d{2}$/.exec(work.publication_date);
  return date ? Number(date[1]) || undefined : undefined;
}

async function readOpenAlexPage(url: URL, signal?: AbortSignal): Promise<OpenAlexWork[]> {
  const payload = JSON.parse(await academicResponse(url, signal));
  if (!Array.isArray(payload?.results)) throw new Error("OpenAlex 未返回可核对的结果列表。");
  return payload.results.filter((row: unknown): row is OpenAlexWork => !!row && typeof row === "object");
}

async function openAlexSeed(seed: DiscoverySeed, signal?: AbortSignal) {
  const workDoi = normalizeLiteratureDoi(seed.work);
  if (!workDoi && !/^W\d+$/i.test(seed.work)) throw Error("种子论文缺少可核对的 DOI 或 OpenAlex ID。");
  const key = workDoi ? `https://doi.org/${workDoi.split("/").map(encodeURIComponent).join("/")}` : seed.work.toUpperCase();
  const record: OpenAlexWork = workDoi || seed.relation === "related"
    ? JSON.parse(await academicResponse(new URL(`https://api.openalex.org/works/${key}`), signal)) : { id: key };
  const id = openAlexWorkId(record?.id);
  if (!id || (!workDoi && id !== key) || (workDoi && seed.relation === "related"
    && (typeof record.doi !== "string" || normalizeLiteratureDoi(record.doi) !== workDoi))) {
    throw Error("OpenAlex 返回的种子题录与所选论文不符。");
  }
  return { record, id };
}

export async function fetchRelatedOpenAlexWorks(options: SearchOptions, work: string, signal?: AbortSignal) {
  const { record: seed, id: seedId } = await openAlexSeed({ work, relation: "related" }, signal);
  if (!Array.isArray(seed.related_works)) throw Error("OpenAlex 的种子题录缺少关联论文清单。");
  const seedDoi = typeof seed.doi === "string" ? normalizeLiteratureDoi(seed.doi) : undefined;
  const listed = seed.related_works.map(openAlexWorkId);
  if (listed.length && !listed.some(Boolean)) throw Error("OpenAlex 列出的关联作品标识无法识别。");
  const ids = [...new Set(listed.filter((id): id is string => !!id))];
  const matches: OpenAlexWork[] = [];
  const limit = Math.min(50, options.maxResults);
  const coverage: RelatedWorksCoverage = { listed: ids.length, checked: 0, unavailable: 0,
    invalidIds: listed.filter(id => !id).length, outsideYears: 0, samePaper: 0, eligible: 0 };
  // Classify the returned dates locally so that an omitted work is distinct from a year-filtered work.
  for (let index = 0; index < ids.length && matches.length < limit; index += 50) {
    const group = ids.slice(index, index + 50), url = new URL("https://api.openalex.org/works");
    url.searchParams.set("filter", `openalex_id:${group.join("|")}`);
    url.searchParams.set("per_page", String(group.length));
    const records = await readOpenAlexPage(url, signal);
    const byId = new Map(records.map((work) => [openAlexWorkId(work.id), work]));
    coverage.checked += group.length;
    for (const id of group) {
      const work = byId.get(id);
      const year = work && openAlexYear(work);
      if (id === seedId || (seedDoi && typeof work?.doi === "string" && normalizeLiteratureDoi(work.doi) === seedDoi)) {
        coverage.samePaper++;
      } else if (!work || typeof work.display_name !== "string" || !work.display_name.trim() || year === undefined) {
        coverage.unavailable++;
      } else if (year < options.startYear || year > options.endYear) {
        coverage.outsideYears++;
      } else {
        matches.push(work);
      }
    }
  }
  coverage.eligible = matches.length;
  return { papers: openAlexPapers(matches.slice(0, limit), options.query), coverage };
}

async function searchOpenAlex(options: SearchOptions, signal?: AbortSignal, seed?: DiscoverySeed, entity?: DiscoveryRequest["entity"]): Promise<SearchResultPaper[]> {
  const url = new URL("https://api.openalex.org/works");
  const filters = [`from_publication_date:${options.startYear}-01-01`, `to_publication_date:${options.endYear}-12-31`];
  const doi = normalizeLiteratureDoi(options.query);
  if (entity) {
    if (!(entity.kind === "author" ? /^A\d+$/ : /^S\d+$/).test(entity.id)) throw Error("作者或期刊标识无效。");
    filters.push(`${entity.kind === "author" ? "author.id" : "primary_location.source.id"}:${entity.id}`);
  } else if (seed) {
    if (seed.relation === "related") return (await fetchRelatedOpenAlexWorks(options, seed.work, signal)).papers;
    const { id } = await openAlexSeed(seed, signal);
    filters.push(`${seed.relation === "citing" ? "cites" : "cited_by"}:${id}`);
  } else if (doi) filters.push(`doi:https://doi.org/${doi}`);
  else url.searchParams.set("search", options.query);
  url.searchParams.set("filter", filters.join(","));
  url.searchParams.set("per_page", String(Math.min(50, options.maxResults)));
  url.searchParams.set("sort", entity ? "publication_date:desc" : "cited_by_count:desc");
  return openAlexPapers(await readOpenAlexPage(url, signal), options.query);
}

function openAlexPapers(results: OpenAlexWork[], query: string): SearchResultPaper[] {
  return results.flatMap((item) => {
    const rawId = openAlexWorkId(item.id);
    if (!rawId || typeof item.display_name !== "string" || !item.display_name.trim()) return [];
    const year = openAlexYear(item);
    return [{
      id: `openalex:${rawId}`,
      source: "openalex" as SourceKind,
      title: String(item.display_name).slice(0, 500),
      abstract: reconstructOpenAlexAbstract(item.abstract_inverted_index as Record<string, number[]> | undefined),
      authors: Array.isArray(item.authorships)
        ? item.authorships
            .map((entry) => (entry as { author?: { display_name?: string } }).author?.display_name)
            .filter(Boolean)
            .join(", ")
        : "",
      categories: Array.isArray(item.concepts)
        ? item.concepts
            .slice(0, 5)
            .map((entry) => (entry as { display_name?: string }).display_name)
            .filter(Boolean)
            .join(", ")
        : "",
      field: inferField(query),
      publishedDate: typeof item.publication_date === "string" ? item.publication_date : year?.toString(),
      year,
      url: String(item.doi || `https://openalex.org/${rawId}`),
      doi: String(item.doi || ""),
      openFullTextUrl: (item.best_oa_location as {pdf_url?: string} | null)?.pdf_url || undefined,
      retracted: typeof item.is_retracted === "boolean" ? item.is_retracted : undefined,
      publicationVersion: (item.primary_location as {version?: string} | null)?.version || undefined,
    }];
  });
}

async function searchArxiv(options: SearchOptions, signal?: AbortSignal): Promise<SearchResultPaper[]> {
  const url = new URL("https://export.arxiv.org/api/query");
  const doi = normalizeLiteratureDoi(options.query);
  url.searchParams.set("search_query", `(${doi ? `all:"${doi.replace(/"/g, "")}"` : `all:${options.query}`}) AND submittedDate:[${options.startYear}01010000 TO ${options.endYear}12312359]`);
  url.searchParams.set("start", "0");
  url.searchParams.set("max_results", String(Math.min(50, options.maxResults)));
  url.searchParams.set("sortBy", "submittedDate");
  url.searchParams.set("sortOrder", "descending");

  const xml = await academicResponse(url, signal);
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.documentElement.localName !== "feed" || doc.querySelector("parsererror")) throw new Error("arXiv 未返回有效的 Atom 数据。");
  return Array.from(doc.querySelectorAll("entry")).flatMap((entry) => {
    const id = text(entry, "id");
    const published = text(entry, "published");
    const year = clampYear(published.slice(0, 4));
    if (/arxiv\.org\/api\/errors\//i.test(id)) throw new Error(text(entry, "summary").trim() || "arXiv 检索式无效。");
    if (!/^https?:\/\/arxiv\.org\/abs\/\S+$/i.test(id) || !text(entry, "title").trim()) return [];
    const fullText = [...entry.getElementsByTagNameNS("*", "link")].find((link) => link.getAttribute("type") === "application/pdf" || link.getAttribute("title") === "pdf");
    return {
      id: `arxiv:${id.split("/abs/").pop()}`,
      sourceVersion: id.match(/v(\d+)$/)?.[0],
      source: "arxiv" as SourceKind,
      title: text(entry, "title").replace(/\s+/g, " ").trim(),
      abstract: text(entry, "summary").replace(/\s+/g, " ").trim(),
      authors: Array.from(entry.querySelectorAll("author name")).map((node) => node.textContent ?? "").join(", "),
      categories: Array.from(entry.querySelectorAll("category")).map((node) => node.getAttribute("term") ?? "").join(", "),
      field: inferField(options.query),
      publishedDate: published,
      year,
      url: id,
      doi: entry.getElementsByTagNameNS("*", "doi")[0]?.textContent?.trim() ?? "",
      openFullTextUrl: fullText?.getAttribute("href") || undefined,
    };
  });
}

function reconstructOpenAlexAbstract(index?: Record<string, number[]>) {
  if (!index) return "";
  const words: Array<string | undefined> = [];
  for (const [word, positions] of Object.entries(index)) {
    for (const position of positions) words[position] = word;
  }
  return words.filter(Boolean).join(" ").slice(0, 3000);
}

function text(parent: Element, selector: string) {
  return parent.querySelector(selector)?.textContent ?? "";
}

function inferField(query: string) {
  const value = query.toLowerCase();
  if (/protein|biology|gene|cell|蛋白|生物|基因|细胞/.test(value)) return "Computational Biology";
  if (/quantum|量子/.test(value)) return "Quantum Physics";
  if (/geometry|moduli|algebraic|几何|模空间|代数/.test(value)) return "Algebraic Geometry";
  if (/medical|imaging|diagnosis|医学|影像|诊断/.test(value)) return "Medical Imaging";
  return "Artificial Intelligence";
}

function dedupeByTitle(rows: SearchResultPaper[]) {
  const seen = new Set<string>();
  const output: SearchResultPaper[] = [];
  for (const row of rows) {
    const key = row.title.toLowerCase().replace(/\s+/g, " ").trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    output.push(row);
  }
  return output;
}
