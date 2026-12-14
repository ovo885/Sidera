import React from "react";
import { createRoot } from "react-dom/client";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import * as pdfjs from "pdfjs-dist/build/pdf.mjs";
import { useProjectLiterature } from "../../src/components/ProjectLiteraturePanels";
import { LiteratureDiscoveryPanel } from "../../src/components/LiteratureDiscoveryPanel";
import { LiteratureTrackingPanel, useLiteratureTracking } from "../../src/components/LiteratureTrackingPanel";
import { LocalPdfFolderPanel } from "../../src/components/LocalPdfFolderPanel";
import { DocumentTranslationPanel } from "../../src/components/DocumentTranslationPanel";
import { prepareTranslationPage } from "../../src/lib/documentTranslationSource";
import { GalaxyLiteratureList } from "../../src/components/GalaxyLiteratureList";
import { validateStagedPdfWithBundledPdfJs } from "../../src/lib/documentPdfJsAdapter";
import { discoverLiterature, discoveryServices } from "../../src/lib/literatureDiscovery";
import { changeProjectLiterature, createProject, getProjectLiterature } from "../../src/data/researchStore";
import { discoveryQueryKey, saveDiscovery, settleLiteratureWatch } from "../../src/lib/projectLiterature";
import { indexPdfCatalog, matchLocalPdf } from "../../src/lib/localPdfMatching";
import { createProcessingJobs, processDocument, processingRange } from "../../src/lib/documentProcessing";
import prismaRecords from "./whu-prisma-records.json";

const { id: projectId } = await createProject("Workbench fixture");
const prismaDoi = prismaRecords[0].doi;
const institutionRecords = prismaRecords.map((row, i) => ({ ...row, id: `receipt-${i}`, providerRecordId: `record-${i}`,
  sourceDatabase: "EBSCOhost Academic Search Complete", connectorIds: ["whu"], producerVersions: ["test-version"], authors: [] }));
let institutionState = { lifecycle: [] }, returnedRecords = institutionRecords;
const libraryKey = "audit-library", settings = { databaseDir: "audit-library", provider: "fixture" };
const doi = "10.1234/alpha", local = { projectId, id: "paper-local", source: "local", title: "Alpha local title", doi,
  authors: "Jane Doe", field: "Fixture", abstract: "A local abstract", year: 2024 };
const work = (id, title, doi) => ({ id: `https://openalex.org/${id}`, display_name: title, doi: `https://doi.org/${doi}`,
  publication_year: 2024, authorships: [{ author: { display_name: "Jane Doe" } }], publication_date: "2024-05-11" });
const checks = [], queryLog = [], reviewInputs = [], imports = [], released = [], attached = [];
const check = (condition, message) => { if (!condition) throw Error(message); };
const until = async (fn, description) => {
  for (let n = 0; n < 300; n++) { const value = await fn(); if (value) return value; await new Promise((r) => setTimeout(r, 15)); }
  throw Error(`Waiting for ${description}: ${document.body.innerText.slice(-1700)}`);
};
const button = (text, scope = document) => [...scope.querySelectorAll("button")].find((b) => b.textContent.trim() === text);
const checkbox = (label) => [...document.querySelectorAll("label")].find((e) => e.textContent.trim() === label)?.querySelector("input");
const setValue = (el, value) => {
  const prototype = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(prototype, "value").set.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
};
const root = createRoot(document.getElementById("root"));
const folder = "fixture-directory", files = ["alpha.pdf", "alpha-copy.pdf", "untitled.pdf", "broken.pdf"];
const tokens = new Map();
let changed = false, fixed = false, newHit = false, loadCount = 0, reviews = 0;
const translatedCalls = [];
const firstPageText = "📄 Page 1 • 𝛼值";
const recognizedPages = [];
const readFixturePage = async (n) => {
  if (n === 2 && !recognizedPages.includes(n)) throw Error("SIDERA_DOCUMENT_OCR_SOURCE_NOT_READY");
  return { documentVersionId: "v", documentSha256: "fixture-hash", sourceKind: n === 2 ? "ocr" : "native",
    pageIndex: n - 1, text: n === 1 ? firstPageText : `Page ${n}`, textSha256: `text-${n}`, spans: [] };
};
const prepareFixturePage = (n, options) => prepareTranslationPage({
  ...options, sha256: "fixture-hash", target: { projectId, paperId: "paper-local", versionId: "v", pageIndex: n - 1 },
  session: { renderPagePng: async ({ pageNumber }) => ({ blob: new Blob([String(pageNumber)]) }) },
  service: {
    loadPageText: ({ pageIndex }) => readFixturePage(pageIndex + 1),
    loadSourcePreference: async () => ({ preference: "auto" }),
    loadOcrCapability: async () => ({ installed: true }),
    startOcr: async ({ pageIndex, png }) => {
      recognizedPages.push(Number(await png.text()));
      return { jobId: "sample-scan", documentVersionId: "v", pageIndex, state: "ready" };
    },
    loadOcrSnapshot: async () => { throw Error("Completed OCR should not be queued again"); },
  },
});
const failTranslationOnce = new Set(["Page 2", "𝛼值", "Page"]);
const listRequests = [];
let releaseFirstPage, failSecondPage = true, openedGalaxyPaper;
let delayedWatch;
const realFetch = window.fetch.bind(window);
window.fetch = async (input, options) => {
  const url = new URL(input instanceof Request ? input.url : input, location.href);
  if (url.hostname !== "api.crossref.org") return realFetch(input, options);
  check(url.searchParams.get("filter") === `updates:${doi}`, "notice lookup uses the chosen original DOI");
  return Response.json({ message: { "total-results": 1, items: [{ DOI: "10.9999/fixture-erratum", title: ["Fixture correction"],
    "update-to": [{ DOI: doi, type: "correction", source: "publisher", updated: { "date-time": "2020-02-01T10:00:00Z" } },
      { DOI: doi, type: "correction", source: "retraction-watch", updated: { "date-time": "2020-02-02T10:00:00Z" } }] }] } });
};
mockWindows("main"); window.isTauri = true;
mockIPC(async (cmd, args) => {
  if (cmd === "get_papers_by_ids") {
    if (args.ids[0]?.startsWith("scale-")) listRequests.push(args.ids);
    if (args.ids[0] === "scale-0") await new Promise((resolve) => { releaseFirstPage = resolve; });
    if (args.ids[0] === "scale-30" && failSecondPage) { failSecondPage = false; throw Error("fixture list read failure"); }
    return args.ids.filter((id) => !["scale-59", "p:scale-59", "scale-31"].includes(id))
      .map((id) => ({ id, title: `Paper ${id}`, source: "local", field: "测试" }));
  }
  if (cmd === "ai_chat") {
    if (args.input.mode === "keyword") return { content: "小样本学习 | few-shot learning\n少样本分类 | few-shot classification" };
    const original = args.input.messages.at(-1).content;
    translatedCalls.push(original);
    if (failTranslationOnce.delete(original)) throw Error("fixture transient translation failure");
    return { content: `译文 ${original}`, retryCount: 0, elapsedMs: 4 };
  }
  if (cmd === "query_paper_library") return { rows: [local], total: 1, limit: 40, offset: 0 };
  if (cmd === "sidera_research_search_snapshot") return institutionState;
  if (cmd === "sidera_research_search_start") {
    const { query, clientRequestId } = args.input;
    check(query === prismaDoi, "the institution receives a normalized DOI");
    const taskId = `receipt-${clientRequestId}`;
    institutionState = { lifecycle: [{ taskId, clientRequestId }], displayedSnapshot: {
      taskId, epoch: 3, status: "partial", message: "部分来源已返回", candidates: returnedRecords,
    } };
    return institutionState;
  }
  if (cmd === "sidera_document_paper_snapshot") return { projectId, paperId: local.id, versions: [] };
  if (cmd === "sidera_fetch_academic_record") {
    const url = new URL(args.url); queryLog.push(url);
    if (delayedWatch && url.searchParams.get("search") === delayedWatch.query) {
      const gate = delayedWatch;
      delayedWatch = undefined;
      gate.started.resolve();
      await gate.release.promise;
    }
    if (url.hostname === "export.arxiv.org") throw new Error("fixture arXiv 429");
    if (url.pathname === "/authors") return JSON.stringify({ results: [
      { id: "https://openalex.org/A123", display_name: "Alex Example", orcid: "fixture-first" },
      { id: "https://openalex.org/A456", display_name: "Alex Example", orcid: "fixture-second" },
    ] });
    if (url.pathname === "/sources") return JSON.stringify({ results: [{ id: "https://openalex.org/S77", display_name: "Test Journal", issn_l: "1234-5678" }] });
    if (url.pathname.startsWith("/works/")) return JSON.stringify({ id: "https://openalex.org/W100" });
    const results = [work("W100", "Alpha source title", doi), work("W101", "Beta result", "10.1234/beta")];
    if (newHit) results.push(work("W102", "Gamma result", "10.1234/gamma"));
    return JSON.stringify({ results });
  }
  if (cmd === "sidera_import_review_open_academic") {
    reviewInputs.push(args);
    const id = `batch-${reviewInputs.length}`;
    return { id, projectId, status: "active", candidates: args.records.map((record, index) => ({
      ...record, batchId: id, id: `candidate-${index}`, sourceDatabase: record.source, provenance: { resultId: record.id },
    })) };
  }
  if (cmd === "plugin:dialog|open") return folder;
  if (cmd === "sidera_pdf_folder_list") return { paths: files, unreadable: [] };
  if (cmd === "sidera_pdf_matching_catalog") return { papers: [local, { id: "beta", title: "Beta journal", doi: "10.1234/beta" }], fingerprints: [] };
  if (cmd === "sidera_pdf_preview_file") {
    tokens.set(args.token, args.filePath);
    const sha = args.filePath.startsWith("alpha") ? "a" : args.filePath === "untitled.pdf" ? (changed ? "c" : "b") : "d";
    return { sha256: sha.repeat(64), byteSize: 1500, contentUri: `sidera-document://localhost/version/${args.token}` };
  }
  if (cmd === "sidera_pdf_release_preview") { released.push(args.token); tokens.delete(args.token); return; }
  if (cmd === "sidera_document_import_local") {
    imports.push(args.input);
    if (args.input.filePath === "untitled.pdf" && !changed) { changed = true; throw new Error("SIDERA_DOCUMENT_DOWNLOAD_FILE_CHANGED"); }
    return { paperId: args.input.paperId, projectId, versions: [{ id: `v-${args.input.paperId}`, sha256: args.input.expectedSha256 }] };
  }
  throw Error(`Unexpected fixture command ${cmd}`);
}, { shouldMockEvents: true });
const notice = () => {};
let reviewContext;
function Discovery() {
  const state = useProjectLiterature(projectId, libraryKey, true, notice);
  return state.data ? <LiteratureDiscoveryPanel projectId={projectId} settings={{...settings, apiCredentialConfigured: true, manualApiKey:""}} literature={state}
    onReview={(_batch, _link, context) => { reviews++; reviewContext = context; }} onOpenLocal={notice} onInstitution={notice} /> : null;
}
function Tracking() {
  const state = useProjectLiterature(projectId, libraryKey, true, notice);
  const runner = useLiteratureTracking(state, libraryKey, projectId);
  return state.data && <LiteratureTrackingPanel state={state} runner={runner} onSearch={notice} />;
}
const report = (result) => fetch("/result", { method: "POST", body: JSON.stringify(result) });
let locatedExcerpt;
function GalaxyListFixture({ points }) {
  const [page, changePage] = React.useState(0);
  const literature = useProjectLiterature(projectId, libraryKey, true, notice);
  return <GalaxyLiteratureList points={points} databaseDir={libraryKey} projectId={projectId} page={page} changePage={changePage}
    literature={literature} openReadingList={notice} picked={[]} togglePaper={notice} compare={notice} openPaper={(p) => { openedGalaxyPaper = p.id; }} />;
}
function Bilingual({ selectedAnchor, persistJobs = true } = {}) {
  const state = useProjectLiterature(projectId, libraryKey, true, notice);
  const config = { projectId, settings: { ...settings, model: "fixture-model", apiCredentialConfigured: true, manualApiKey: "" },
    jobs: persistJobs ? state.data?.translationJobs : undefined, saved: state.data?.translations ?? {},
    save: (page) => state.update((cur) => ({ ...cur, translations: { ...cur.translations,
      v: [...(cur.translations?.v ?? []).filter((x) => x.page !== page.page || x.selectionId !== page.selectionId),page] } })),
    saveJob: persistJobs ? (job) => state.update((cur) => ({ ...cur, translationJobs: [job,...(cur.translationJobs ?? []).filter((x) => x.id !== job.id)] })) : undefined };
  return state.data && <DocumentTranslationPanel open onOpenChange={notice} paperId="paper-local" title="translation sample"
    versionId="v" page={1} pageCount={2} config={config} onGoToPage={notice} selectedAnchor={selectedAnchor}
    onOriginal={async (source, start, text) => { locatedExcerpt = { page: source.pageIndex + 1, start, text }; }}
    preparePage={prepareFixturePage} loadPage={readFixturePage} />;
}
try {
  root.render(<Discovery />);
  const input = await until(() => checkbox("研究问题、题名或 DOI"), "discovery in workbench");
  setValue(input, "如何用少量标注学习");
  await until(() => !button("将研究问题发给 fixture 生成中英文检索词和同义词")?.disabled, "keyword generation");
  button("将研究问题发给 fixture 生成中英文检索词和同义词").click();
  (await until(() => button("使用这组检索词"), "bilingual suggestions")).click();
  const openTerms = document.querySelector('input[placeholder="默认沿用上方检索内容"]');
  await until(() => input.value === "小样本学习" && openTerms.value === "few-shot learning", "apply query pair");
  check(!queryLog.length, "choosing a synonym does not submit a query");
  button("恢复原检索词").click();
  await until(() => input.value === "如何用少量标注学习" && openTerms.value === "", "restore original terms");
  setValue(input, "Alpha");
  checkbox("OpenAlex").click();
  button("检索所选来源").click();
  await until(() => document.querySelectorAll("article").length === 2 && document.body.textContent.includes("arXiv 429"), "merged results and source failure");
  const alpha = [...document.querySelectorAll("article")].find((e) => e.textContent.includes("Alpha local title"));
  check(alpha.textContent.includes("openalex") && alpha.textContent.includes("local"), "both source records visible");
  alpha.querySelector("input").click();
  await until(() => button("OpenAlex 送审（1）"), "open review enabled");
  button("OpenAlex 送审（1）").click();
  await until(() => reviews === 1, "review callback");
  check(reviewInputs[0].records[0].title === "Alpha source title" && reviewInputs[0].records[0].providerRecordId === "openalex:W100", "send original provider record to review");
  check((await getProjectLiterature(projectId, libraryKey)).candidates.length === 0, "review is independent of shortlist selection");
  button("保存 1 篇到课题清单").click();
  await until(async () => (await getProjectLiterature(projectId, libraryKey)).candidates.length === 1, "saved result");
  const resultFilter = await until(() => document.querySelector('input[placeholder="题名、作者、DOI、摘要或筛选理由"]'), "result filter");
  setValue(resultFilter, doi);
  await until(() => document.querySelectorAll("article").length === 1 && button("只选当前未筛文献（1）"), "filter merged DOI");
  button("只选当前未筛文献（1）").click();
  const screening = await until(() => document.querySelector('details[aria-label="筛选勾选文献"]'), "screen without leaving search");
  screening.open = true;
  setValue(screening.querySelector("select"), "deferred");
  setValue(screening.querySelector("input"), "先查实验方案");
  button("保存筛选决定", screening).click();
  await until(async () => (await getProjectLiterature(projectId, libraryKey)).candidates[0]?.reason === "先查实验方案", "persistent reason");
  root.render(null); await until(() => !document.querySelector("form"), "unmount");
  root.render(<Discovery />); await until(() => button("按原条件重查"), "persisted query");
  newHit = true; button("按原条件重查").click();
  await until(async () => (await getProjectLiterature(projectId, libraryKey)).discoveries[0].newIds.includes("doi:10.1234/gamma"), "rerun and new hits");
  check(queryLog.some((url) => url.hostname === "api.openalex.org" && url.searchParams.get("search") === "Alpha"), "actual query encoder");
  const decision = (await getProjectLiterature(projectId, libraryKey)).candidates.find(c => c.doi === doi);
  check(decision.screening === "deferred" && decision.reason === "先查实验方案" && decision.origins.length >= 2, "re-query preserves screening and both records");
  const beta = await until(() => [...document.querySelectorAll("article")].find(row => row.textContent.includes("Beta result")), "one online record");
  button("保存本篇并审查 OpenAlex 题录", beta).click();
  await until(() => reviews === 2, "send one hit directly from the card");
  const stored = await getProjectLiterature(projectId, libraryKey);
  const savedBeta = stored.candidates.find(c => c.doi === "10.1234/beta");
  check(stored.readingListImports["batch-2"].candidateId === savedBeta.id && savedBeta.screening === "pending" &&
    reviewContext.hitByCandidate.get("candidate-0") === savedBeta.id && reviewInputs[1].records.length === 1, "single review keeps exact return hit without screening it");
  checks.push("跨来源检索页面合并 DOI、显示部分失败、保留原来源送审、重开清单和重查增量");
  const entityPanel = [...document.querySelectorAll("details")].find((d) => d.querySelector("summary")?.textContent === "按作者或期刊查找");
  entityPanel.open = true;
  for (const [kind, name, id, field] of [["author", "Alex Example", "A456", "author.id"], ["journal", "Test Journal", "S77", "primary_location.source.id"]]) {
    setValue(entityPanel.querySelector("select"), kind);
    setValue(entityPanel.querySelector("input"), name);
    button("查找匹配记录", entityPanel).click();
    (await until(() => [...entityPanel.querySelectorAll("button")].find((b) => b.textContent.includes(id)), "entity identity")).click();
    await until(() => queryLog.some((url) => url.searchParams.get("filter")?.includes(`${field}:${id}`)) &&
      [...document.querySelectorAll('[aria-label="跨来源检索"] > p')].some((p) => p.textContent.includes(id) && p.textContent.includes(kind === "author" ? "作者作品" : "期刊论文")), "works for selected entity");
    (await until(() => { const save = button("保存检索条件"); return save && !save.disabled ? save : null; }, "save retrieved entity works")).click();
    await until(async () => (await getProjectLiterature(projectId, libraryKey)).discoveries.some((d) => d.request.entity?.id === id), "entity persisted for tracking");
  }
  checks.push("同名作者选择、期刊唯一 ID、按字段查作品及跟踪条件保存");
  const noticePaper = [...document.querySelectorAll("article")].find((el) => el.textContent.includes("Alpha source title"));
  button("核对更正与撤稿", noticePaper).click();
  await until(() => document.body.innerText.includes("Fixture correction") && button("核对通知原文"), "original paper linked to editorial notice");
  const registrations = [...document.querySelectorAll("details")].find((el) => el.querySelector("summary")?.textContent === "查看各方登记日期");
  registrations.open = true;
  check(registrations.innerText.includes("出版社登记 · 2020-02-01") && registrations.innerText.includes("Retraction Watch · 2020-02-02"), "each registration retains its own date");
  (await until(() => { const save = button("保存检索条件"); return save && !save.disabled ? save : null; }, "save update lookup")).click();
  await until(async () => (await getProjectLiterature(projectId, libraryKey)).discoveries.some((d) => d.request.noticesFor?.doi === doi), "DOI watch survives reopen");
  checks.push("原论文核对 Crossref 通知、展开各方登记日期并保存跟踪规则的检索条件");

  // Reopen a DOI query with zero verified hits, then rerun it twice after the exact record becomes available.
  button("返回文献检索").click();
  setValue(checkbox("研究问题、题名或 DOI"), `https://doi.org/${prismaDoi.toUpperCase()}`);
  checkbox("本地文献库").click(); checkbox("arXiv").click(); checkbox("武大图书馆").click();
  const unverifiedRecord = { ...institutionRecords[0], doi: null };
  returnedRecords = [...institutionRecords.slice(1), unverifiedRecord];
  button("检索所选来源").click();
  await until(() => document.body.textContent.includes("来源返回 3 条，DOI 相符 0 条") && !document.querySelector("article"), "unrelated and unverifiable DOI records excluded");
  button("保存检索条件").click();
  await until(async () => (await getProjectLiterature(projectId, libraryKey)).discoveries[0].batches[0].doiReturnedCount === 3, "coverage persisted");
  root.render(<Tracking />);
  (await until(() => button("确认跟踪此检索"), "saved watch")).click();
  await until(() => button("立即补查"), "watch created");
  returnedRecords = institutionRecords;
  const getWatch = async () => (await getProjectLiterature(projectId, libraryKey)).watches[0];
  for (const size of [1, 2]) {
    button("立即补查").click();
    await until(async () => (await getWatch()).history.length === size && button("立即补查"), "DOI watch completed");
  }
  const data = await getProjectLiterature(projectId, libraryKey);
  const [again, firstMatch] = data.watches[0].history;
  check(again.outcome === "partial" && firstMatch.added.join() === `doi:${prismaDoi}` && !again.added.length, "only the exact DOI enters the watch queue once");
  check(again.message.includes("来源返回 3 条，DOI 相符 1 条") && data.discoveries[0].results.length === 1, "watch receipt records verified and source counts");
  check(data.candidates.some((row) => row.doi === prismaDoi) && !data.candidates.some((row) => prismaRecords.slice(1).some((other) => other.doi === row.doi)), "unrelated DOIs never enter the shortlist");
  root.render(<Discovery />);
  (await until(() => button(data.discoveries[0].request.query), "select saved DOI search")).click();
  await until(() => document.querySelector("article strong")?.textContent === prismaRecords[0].title, "reopened exact DOI result");
  check(document.querySelectorAll("article").length === 1 && document.body.textContent.includes("部分来源已返回"), "one selectable result and the source coverage note after reopening");
  checks.push("回放武大三条真实题录，混合大小写的 DOI 链接精确查找、零命中存档、周期重查只入队一次，保留馆方覆盖说明");

  button("查引用它的论文").click();
  await until(() => queryLog.some((url) => url.searchParams.get("filter")?.includes("cites:W100")) && document.querySelectorAll("article").length > 1, "citation query includes other DOIs");
  const beforeRepeat = queryLog.length;
  button("检索所选来源").click();
  await until(() => queryLog.length > beforeRepeat && queryLog.at(-1).searchParams.get("filter")?.includes("cites:W100"), "editing years or repeating the form retains the seed relation");
  checks.push("种子论文的引文允许其他 DOI，重复提交保留种子和引文方向");

  const restartQuery = { query: "Alpha after restart", sources: ["local"] };
  const overdue = Date.now() - 86400000;
  const baseline = await changeProjectLiterature(projectId, libraryKey, (current) => {
    const next = saveDiscovery(current, restartQuery, [], "prior-launch", overdue);
    const rule = { id: next.discoveries[0].id, request: restartQuery, days: 7, enabled: true, nextAt: overdue,
      lease: { id: "previous-process", expires: overdue }, history: [] };
    return { ...next, watches: [...next.watches, rule] };
  });
  const restartId = baseline.discoveries[0].id;
  root.render(<Tracking />);
  const recovered = await until(async () => {
    const data = await getProjectLiterature(projectId, libraryKey);
    return data.watches.find((watch) => watch.id === restartId)?.history.length ? data : null;
  }, "overdue watch recovered after reopening");
  const recoveredRule = recovered.watches.find((watch) => watch.id === restartId);
  check(recoveredRule.history[0].added.join() === `doi:${doi}` && !recoveredRule.lease && recoveredRule.nextAt > Date.now(), "expired lease replaced, new schedule persisted");
  check(recovered.candidates.filter((row) => row.matchedSearchIds.includes(restartId)).length === 1, "recovered rule links one candidate");
  check(settleLiteratureWatch(recovered, restartId, "previous-process", Date.now(), [], true) === recovered, "late completion from the closed process cannot overwrite the new run");
  window.dispatchEvent(new Event("online"));
  await new Promise((resolve) => setTimeout(resolve, 120));
  check((await getProjectLiterature(projectId, libraryKey)).watches.find((watch) => watch.id === restartId).history.length === 1, "online event cannot duplicate a completed catch-up");
  checks.push("重开课题后自动接手到期补查，过期任务的迟到回执和重复联网事件都不会再次入队");

  async function addDueWatch(request) {
    const id = discoveryQueryKey(request);
    await changeProjectLiterature(projectId, libraryKey, (current) => {
      const next = saveDiscovery(current, request, [], `baseline-${id}`, overdue);
      return { ...next, watches: [...(next.watches ?? []), { id, request, days: 7, enabled: true, nextAt: overdue, history: [] }] };
    });
    return id;
  }
  const readWatch = async (id) => (await getProjectLiterature(projectId, libraryKey)).watches.find((rule) => rule.id === id);
  const watchQueries = (query) => queryLog.filter((url) => url.searchParams.get("search") === query).length;
  let connected = false;
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => connected });
  function setConnection(online) {
    connected = online;
    window.dispatchEvent(new Event(online ? "online" : "offline"));
  }
  root.render(null); await until(() => !document.querySelector('[aria-label="课题跟踪"]'), "leave tracking");
  const remoteQuery = { query: "Offline external only", sources: ["openalex"] };
  const mixedQuery = { query: "Offline mixed rule", sources: ["local", "openalex"] };
  const remoteId = await addDueWatch(remoteQuery), mixedId = await addDueWatch(mixedQuery);
  root.render(<Tracking />);
  await until(async () => (await readWatch(mixedId)).waitingForNetwork === true, "offline local progress");
  const offline = await readWatch(mixedId), remote = await readWatch(remoteId);
  check(offline.history.length === 1 && offline.history[0].outcome === "partial"
    && offline.history[0].added.join() === `doi:${doi}` && offline.history[0].message.includes("OpenAlex · 等待联网补查"), "local hit committed with pending external coverage");
  check(offline.nextAt === overdue && remote.nextAt === overdue && !remote.history.length
    && !watchQueries(mixedQuery.query) && !watchQueries(remoteQuery.query), "offline time does not consume either schedule or contact external providers");
  check(document.body.textContent.includes("联网后补查在线来源"), "overview explains the pending network work");
  root.render(null); await until(() => !document.querySelector('[aria-label="课题跟踪"]'), "close offline workspace");
  root.render(<Tracking />); await until(() => document.body.textContent.includes(mixedQuery.query), "reopen offline workspace");
  await new Promise((resolve) => setTimeout(resolve, 650));
  check((await readWatch(mixedId)).history.length === 1 && !watchQueries(remoteQuery.query), "reopening offline does not replay the completed local pass");
  setConnection(true);
  await until(async () => (await readWatch(remoteId)).history.length === 1, "online-only overdue rule recovered");
  window.dispatchEvent(new Event("online"));
  await until(async () => (await readWatch(mixedId)).history.length === 2, "mixed rule recovered");
  const restored = await readWatch(mixedId);
  check(restored.history[0].outcome === "done" && !restored.history[0].added.includes(`doi:${doi}`)
    && restored.history[0].added.includes("doi:10.1234/beta") && !restored.waitingForNetwork && restored.nextAt > Date.now(), "reconnect adds only newly seen works and restores the normal schedule");
  check(watchQueries(remoteQuery.query) === 1 && watchQueries(mixedQuery.query) === 1, "both remote queries execute once");
  checks.push("离线时本地结果先入队，远程检索保留到期时间，重开课题后联网补查，重复命中只存一次");

  root.render(null); await until(() => !document.querySelector('[aria-label="课题跟踪"]'), "leave before network interruption");
  const dropQuery = { query: "Disconnect in flight", sources: ["openalex"] }, dropId = await addDueWatch(dropQuery);
  const gate = { query: dropQuery.query, started: Promise.withResolvers(), release: Promise.withResolvers() };
  delayedWatch = gate;
  root.render(<Tracking />); await gate.started.promise;
  setConnection(false); gate.release.resolve();
  await until(async () => (await readWatch(dropId)).waitingForNetwork, "interrupted external lookup remains due");
  const interruptedWatch = await readWatch(dropId);
  check(interruptedWatch.nextAt === overdue && !interruptedWatch.history.length && !interruptedWatch.lease, "interruption cannot be recorded as a user cancellation or success");
  setConnection(true);
  await until(async () => (await readWatch(dropId)).history.length === 1, "reconnect after in-flight loss");
  check((await readWatch(dropId)).history[0].outcome === "done" && watchQueries(dropQuery.query) === 2, "only the retried request produced an accepted result");
  delete navigator.onLine;
  checks.push("远程检索中途断线后丢弃迟到回执，重新联网后只记一次成功");

  const request = { sources: ["whu"], query: "library test" };
  const snapshot = (taskId) => ({ taskId, epoch: 2, status: "complete", candidates: [], message: taskId });
  const cancelled = [];
  let client, delay = false;
  const services = { ...discoveryServices, start: async (input) => {
    check(input.filters.recordKinds.join() === "journal-article,conference-paper,thesis" && !input.filters.fullTextOnly,
      "institution search must send supported publication types before it can reach authentication");
    client = input.clientRequestId;
    return { lifecycle: [], activeAttempt: { taskId: "owned", clientRequestId: client, message: "waiting" }, displayedSnapshot: snapshot("stale") };
  }, inspect: async (id) => id ? { lifecycle: [], displayedSnapshot: snapshot("owned") } : { lifecycle: [], displayedSnapshot: snapshot("stale") },
    cancel: async (id) => { cancelled.push(id); } };
  const controller = new AbortController();
  const received = await discoverLiterature(request, { projectId }, controller.signal, notice, notice, services);
  check(received[0].message === "owned" && cancelled.length === 0, "stale snapshot never displayed as new result");
  const abort = new AbortController();
  await discoverLiterature(request, { projectId }, abort.signal, notice, () => { delay = true; abort.abort(); }, services).catch(() => {});
  check(delay && cancelled.join(",") === "owned", "only owned institution search cancelled");
  checks.push("机构旧快照隔离和精确取消");

  const catalog = indexPdfCatalog({ papers: [local, { ...local, id: "twin", title: "Other title", doi: "10.1234/other" }], fingerprints: [] });
  const fileMeta = (title, doi, authors = "Jane Doe") => ({ title, doi, authors, firstPageText: title || "", pageCount: 4 });
  check(matchLocalPdf(catalog, "x.pdf", "x", fileMeta("Other title", doi)).status === "conflict", "contradicting title and DOI");
  check(matchLocalPdf(catalog, "x.pdf", "x", fileMeta("Alpha local title", doi, "Alan Ross")).status === "conflict", "inconsistent authors");
  check(matchLocalPdf(catalog, "Alpha local title.pdf", "x", fileMeta("", null)).status === "ambiguous", "filename suggestion requires decision");
  check(matchLocalPdf(catalog, "x.pdf", "x", fileMeta("Alpha local title", null)).status === "exact", "title without DOI");
  const wrapped = { ...fileMeta("Alpha local title", doi), firstPageText: "Alpha local title\nDOI: 10.1234/al\npha\nPublished: 2024" };
  check(matchLocalPdf(catalog, "wrapped.pdf", "x", wrapped).status === "exact", "wrapped DOI corroborated by PDF metadata");
  check(matchLocalPdf(catalog, "two.pdf", "x", { ...wrapped, firstPageText: "Alpha local title\n10.1234/alpha\n10.1234/other" }).status === "conflict", "two real DOI records still need review");
  checks.push("比对 DOI、首页题名和作者，区分无 DOI、文件名线索及题录冲突");
  pdfjs.GlobalWorkerOptions.workerSrc = "/worker.mjs";
  const pdfAdapter = { getDocument: (options) => pdfjs.getDocument({ ...options, url: "/sample.pdf" }) };
  async function validate(uri, size, signal) {
    const name = tokens.get(uri.split("/").at(-1)); if (name === "broken.pdf" && !fixed) throw Error("fixture damaged file");
    const parsed = await validateStagedPdfWithBundledPdfJs(pdfAdapter, uri, size, signal);
    check(parsed.pageCount === 4 && parsed.firstPageText.trim(), "actual bundled four-page PDF parsed");
    loadCount++;
    return name.startsWith("alpha") ? { ...parsed, ...fileMeta("Alpha local title", doi) } : fileMeta("Unlisted title", null);
  }
  let fileReview;
  root.render(<LocalPdfFolderPanel databaseDir={settings.databaseDir} projectId={projectId} validatePdf={validate}
    onAttached={(id) => attached.push(id)} onReview={(path, targetId) => { fileReview = { path, targetId }; }}
    onRead={notice} onReadTogether={notice} onRestored={notice} />);
  await until(() => button("选择 PDF 目录"), "folder picker");
  button("选择 PDF 目录").click();
  await until(() => button("重新识别失败文件（1）") && !button("停止识别"), "per-file previews");
  check(released.length === 4 && !tokens.size && !imports.length, "all preview resources released without writes");
  const row = (name) => [...document.querySelectorAll("article")].find((r) => r.querySelector("strong")?.textContent === name);
  check(row(files[1]).innerText.includes("内容相同"), "duplicate in same directory shown");
  button("确认关联此文件", row(files[0])).click();
  await until(() => row(files[0]).innerText.includes("已确认关联") && !button("处理完当前文件后停止"), "first confirmed attachment");
  check(button("该题录已关联相同文件", row(files[1]))?.disabled, "duplicate target cannot be attached twice");
  button("查看首页与版本设置", row(files[1])).click();
  check(fileReview?.path === files[1] && fileReview.targetId === local.id, "existing file opens review for its own path and paper");
  const chooseBeta = async () => {
    const r = row(files[2]); setValue(r.querySelector("input[type=search]"), "Beta");
    const option = await until(() => r.querySelector('option[value="beta"]'), "manual target result");
    setValue(option.parentElement, "beta"); await until(() => !button("确认关联此文件", r).disabled, "manual target picked");
    button("确认关联此文件", r).click();
  };
  await chooseBeta(); await until(() => row(files[2]).textContent.includes("内容已变更"), "changed file blocked");
  button("重新识别此文件", row(files[2])).click();
  await until(() => row(files[2]).querySelector("input[type=search]") && !button("停止识别"), "new fingerprint reread");
  await chooseBeta();
  await until(() => attached.includes("beta"), "new fingerprint explicitly confirmed");
  check(imports.at(-1).expectedSha256 === "c".repeat(64) && attached.join(",") === `${local.id},beta`, "exact target and new bytes");
  fixed = true; button("重新识别失败文件（1）").click();
  await until(() => !row(files[3]).querySelector('[role="alert"]') && !button("停止识别"), "failed file retry");
  check(loadCount === 5 && !tokens.size, "single-file retries preserve other previews");
  checks.push("PDF.js 真正解析四页样本、目录重复、手工匹配、预览指纹变化后重新确认、逐项重试和释放预览");
  root.render(<Bilingual />);
  const range = await until(() => [...document.querySelectorAll("select")].find((el) => [...el.options].some((o) => o.value === "all")), "translation range");
  button("在本机预览第 1 页原文").click();
  await until(() => document.body.textContent.includes("第 1 页 · PDF 原生文字"), "native preview");
  check(!translatedCalls.length && !recognizedPages.length, "native preview stays local");
  setValue(range, "all"); button("确认发送并翻译").click();
  const failedJob = await until(async () => (await getProjectLiterature(projectId, libraryKey)).translationJobs?.find((job) => job.status === "failed"), "durable partial translation");
  check(failedJob.finished.join() === "1" && failedJob.failed[0].page === 2, "failed page and completed pages persisted independently");
  root.render(null); await until(() => !button("确认发送并翻译"), "leave translation");
  root.render(<Bilingual />); (await until(() => button("只重试失败页"), "failed pages after remount")).click();
  const completed = await until(async () => (await getProjectLiterature(projectId, libraryKey)).translationJobs?.find((j) => j.id === failedJob.id && j.status === "completed"), "resume original translation job");
  check(completed.finished.join() === "1,2" && translatedCalls.join() === `${firstPageText},Page 2,Page 2`, "successful pages are never resent");
  check(completed.recognizeScans && completed.ocrPages.join() === "2" && recognizedPages.join() === "2", "retries reuse the scanned page");
  checks.push("原生文字预览、扫描页按需 OCR、重开后仅重试失败页并复用 OCR，模拟模型调用");
  const search = await until(() => document.querySelector('details[aria-label="双语检索"]'), "saved bilingual search");
  search.open = true;
  const query = search.querySelector('input[type="search"]');
  setValue(query, "译文 page 2");
  button("查找译段", search).click();
  await until(() => search.querySelector("mark")?.textContent === "译文 Page 2", "case-insensitive match in translation");
  button("定位到原页", search).click();
  await until(() => locatedExcerpt?.page === 2 && locatedExcerpt.text === "Page 2", "translated match opens its source");
  setValue(query, "pAge");
  setValue(search.querySelector("select"), "original");
  button("查找译段", search).click();
  await until(() => search.textContent.includes("第 1/2 段"), "both source pages");
  button("下一处", search).click();
  await until(() => search.textContent.includes("第 2/2 段") && search.querySelectorAll("mark").length === 1, "advance to second original");
  check(translatedCalls.length === 3 && recognizedPages.length === 1, "search reuses saved bilingual text");
  search.open = false;
  checks.push("从已存译文检索并回原页、切换原文范围及跨页定位，复用本地译文");
  const start = firstPageText.indexOf("𝛼值");
  const anchor = { id: "selection-1", documentVersionId: "v", documentSha256: "fixture-hash", pageIndex: 0,
    sourceKind: "native", startOffsetUtf16: start, endOffsetUtf16: firstPageText.length, quote: "𝛼值" };
  root.render(<Bilingual selectedAnchor={anchor} />);
  await until(() => document.body.textContent.includes("选中的 2 个字符"), "exact selected translation scope");
  button("确认发送并翻译").click();
  const failedSelection = await until(async () => (await getProjectLiterature(projectId, libraryKey)).translationJobs
    .find((j) => j.selection?.id === anchor.id && j.status === "failed"), "selection failure is persisted");
  root.render(null); await until(() => !button("确认发送并翻译"), "leave failed selection");
  root.render(<Bilingual />); (await until(() => button("重试原选段"), "original selection after remount")).click();
  await until(async () => (await getProjectLiterature(projectId, libraryKey)).translations.v.some((t) => t.selectionId === anchor.id), "selection saved");
  await until(async () => (await getProjectLiterature(projectId, libraryKey)).translationJobs
    .some((j) => j.id === failedSelection.id && j.status === "completed"), "same selection job completed");
  const both = (await getProjectLiterature(projectId, libraryKey)).translations.v.filter((t) => t.page === 1);
  check(both.length === 2 && translatedCalls.slice(-2).join() === "𝛼值,𝛼值", "selection retry preserves the full-page translation and model scope");
  const segment = await until(() => [...document.querySelectorAll("summary")].find((el) => el.textContent === "第 1 页选段译文")?.parentElement, "saved segment");
  segment.open = true; segment.querySelector("button").click();
  await until(() => locatedExcerpt?.page === 1 && locatedExcerpt.start === start && locatedExcerpt.text === "𝛼值", "UTF-16 offset returns to original");
  checks.push("选段与整页译文并存，重开后只重发原选段，数学字符按 UTF-16 偏移回到原文");
  const localStart = firstPageText.indexOf("Page");
  const localAnchor = { ...anchor, id: "selection-2", startOffsetUtf16: localStart, endOffsetUtf16: localStart + 4, quote: "Page" };
  root.render(<Bilingual persistJobs={false} selectedAnchor={localAnchor} />);
  await until(() => document.body.textContent.includes("选中的 4 个字符"), "transient selection scope");
  button("确认发送并翻译").click();
  await until(() => button("重试原选段"), "transient selection failure");
  root.render(<Bilingual persistJobs={false} selectedAnchor={anchor} />);
  await until(() => document.body.textContent.includes("选中的 2 个字符"), "new active selection");
  button("重试原选段").click();
  await until(async () => (await getProjectLiterature(projectId, libraryKey)).translations.v.some((t) => t.selectionId === localAnchor.id), "transient retry saved original selection");
  check(translatedCalls.slice(-2).join() === "Page,Page", "active selection change cannot widen or redirect a retry");
  const requestCount = translatedCalls.length;
  root.render(<Bilingual persistJobs={false} selectedAnchor={{ ...localAnchor, id: "stale-selection", startOffsetUtf16: 0 }} />);
  await until(() => document.body.textContent.includes("选中的 4 个字符") && !button("确认发送并翻译").disabled, "stale selection preview");
  button("确认发送并翻译").click();
  await until(() => document.body.textContent.includes("所选原文与当前版本或页内位置不符"), "mismatched offsets rejected");
  check(translatedCalls.length === requestCount, "stale excerpts never reach the model");
  checks.push("无任务存储时换选区后仍重试原选段，页内位置失效时阻止发送");
  const batchPages = [], batchStates = [], batchReads = [];
  const batchConfig = { projectId, settings: { ...settings, model: "fixture-model" }, saved: {},
    save: async page => { batchPages.push(page); }, saveJob: async job => { batchStates.push(job); } };
  const batchFiles = [1, 2].map(n => ({ paperId: `batch-paper-${n}`, title: `Article ${n}`, versionId: `batch-v${n}`,
    sha256: `file-${n}`, label: `article-${n}.pdf`, pageCount: n + 1 }));
  const batchTools = { service: {
    loadManifest: async target => ({ ...target, documentVersionId: target.versionId, parseState: "ready",
      versions: [{ id: target.versionId, sha256: batchFiles.find(f => f.versionId === target.versionId).sha256 }] }),
    loadPageText: async target => {
      const name = `${target.versionId} page ${target.pageIndex+1}`; batchReads.push(name);
      return { documentVersionId: target.versionId, pageIndex: target.pageIndex, sourceKind: "native", text: name, textSha256: name,
        spans: [], documentSha256: batchFiles.find(f => f.versionId === target.versionId).sha256 };
    },
  } };
  const planned = createProcessingJobs(batchFiles, batchConfig, 2, 3, false, true);
  const methods = { id: "a", title: "2. Methods", first: 2, last: 2 };
  const outlined = { ...batchFiles[0], sections: [methods] };
  const sectionPlan = processingRange(outlined, 1, undefined, "methods");
  const individual = processingRange(batchFiles[1], 1, undefined, "methods", { mode: "custom", first: "2", last: "3" });
  const twoRanges = createProcessingJobs([{ ...outlined, range: sectionPlan }, { ...batchFiles[1], range: individual }], batchConfig, 1, undefined, false, true);
  check(twoRanges[0].rangeLabel === methods.title && twoRanges[0].pages.join() === "2" && twoRanges[1].pages.join() === "2,3" &&
    typeof processingRange(outlined, 1, undefined, "limitations") === "string" &&
    typeof processingRange({ ...outlined, sections: [methods, { ...methods, id: "b", first: 1 }] }, 1, undefined, "methods") === "string",
    "chapter and page overrides keep exact ranges and skip ambiguous matches");
  failTranslationOnce.add("batch-v2 page 2");
  for (const job of planned) await processDocument(job, batchConfig, batchTools, { controller: new AbortController() }, false, notice);
  const partial = batchStates.at(-1);
  check(planned.length === 2 && partial.finished.join() === "3" && partial.failed[0].page === 2, "separate page ranges and progress per PDF");
  await processDocument(partial, batchConfig, batchTools, { controller: new AbortController() }, true, notice);
  check(batchStates.at(-1).status === "completed" && batchPages.length === 3 &&
    batchReads.join() === "batch-v1 page 2,batch-v2 page 2,batch-v2 page 3,batch-v2 page 2", "batch retry only one page of one file");
  checks.push("多篇 PDF 各自截取有效页段，保留成功页，批量重试时只处理出错文件中的失败页");
  const points = Array.from({ length: 100000 }, (_, i) => ({ rawPaperId: `scale-${i}`, scopedPaperId: `p:scale-${i}`, field: "测试", topicId: 1 }));
  root.render(<GalaxyListFixture points={points} />);
  await until(() => releaseFirstPage && document.body.textContent.includes("100000 篇文献"), "100K galaxy list");
  button("下一页").click();
  (await until(() => button("重读本页"), "page-level failure")).click();
  await until(() => document.body.textContent.includes("Paper scale-30"), "second page read");
  releaseFirstPage(); await new Promise((resolve) => setTimeout(resolve, 60));
  check(!document.body.textContent.includes("Paper scale-0") && document.body.textContent.includes("scale-59（题录不可用）"), "late page isolated and missing record explicit");
  check(document.body.textContent.includes("Paper p:scale-31"), "scoped record recovered when the raw ID is absent");
  button("打开文献").click();
  const pageIds = offset => points.slice(offset, offset + 30).flatMap(p => [p.rawPaperId, p.scopedPaperId]);
  check(openedGalaxyPaper === "scale-30" && JSON.stringify(listRequests) === JSON.stringify([pageIds(0),pageIds(30),pageIds(30)]),
    "100K list resolves only visible page IDs and opens the original record");
  checks.push("十万条星图列表每次仅读取当页 30 条，支持失败重读，迟到旧页和缺失记录不串入当前页");
  await report({ checks });
} catch (failure) { await report({ error: failure.stack || String(failure) }); }
