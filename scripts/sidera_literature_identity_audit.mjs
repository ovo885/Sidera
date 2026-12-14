import assert from "node:assert/strict";
import { addComparisonAbstract, comparisonAbstractSources, localAbstractSource, reportAbstractLinks } from "../src/lib/comparisonAbstracts.ts";
import { changedLiteratureUses, comparisonGaps, reportCitationAudit, reportClaimLinks, weeklyCandidates } from "../src/lib/literatureFollowUp.ts";
import { comparisonReportEntries, comparisonRevisionChoices, pendingEditionReportUpdates, reviseReportLine } from "../src/lib/comparisonReportText.ts";
import { comparisonAnchorKey } from "../src/lib/comparisonJudgments.ts";
import { appendComparisonItems, reportComparisonAdditions } from "../src/lib/reportComparisonAdditions.ts";
import { replaceWritingEdition, writingEditionChoices } from "../src/lib/relatedWriting.ts";
import { pendingWritingReportUpdates, reviseWritingFromDraft } from "../src/lib/writingReportRevision.ts";
import { editorialNoticeBatch } from "../src/lib/editorialNotices.ts";
import { comparisonSuggestions, applyComparisonSuggestion } from "../src/lib/comparisonSuggestions.ts";
import { filterGalaxyLiterature } from "../src/lib/galaxyLiteratureFilter.ts";
import { addDiscoveryComparisonPapers, addHotspotPapersToReadingList, addRevisedCellEvidence, advanceFollowedHotspot, assembleDiscovery, candidateFromSource, candidateLocalIds, clearOnlineReading, comparisonCsv, comparisonReport, comparisonSourceFromHit, emptyProjectLiterature, followHotspotSearch, hotspotCorpusAdditions, institutionCandidateId, institutionLiteratureRecord, linkReviewedLiterature,
  followComparisonSearch, normalizeLiteratureDoi, recordLiteratureSearch, recordLocalLiterature, repairLiteratureCandidates, saveDiscovery, savedDiscoveryView, setHotspotFollowActive, settleLiteratureWatch, translationPagesComplete, upsertLiteratureCandidate } from "../src/lib/projectLiterature.ts";
import prismaRecords from "./fixtures/whu-prisma-records.json" with { type: "json" };

assert.equal(translationPagesComplete([2, 3], new Set([2, 3]), 0), true);
assert.equal(translationPagesComplete([2, 3], new Set([2, 4]), 0), false);
assert.equal(translationPagesComplete([2, 3], new Set([2, 3]), 1), false);
assert.equal(translationPagesComplete([], new Set(), 0), false);

const doi = "10.1234/fixture(foo)";
const paper = { id: "local-1", title: "Original local title", doi, source: "arxiv", abstract: "Methods", field: "test" };
const online = { id: "returned-id", title: "Same work", doi: `https://DX.doi.org/${doi.toUpperCase()}`,
  sourceDatabase: "Fixture Library", connectorIds: ["whu-fixture"], authors: ["Author"], year: 2024,
  providerRecordId: "record-2", abstractText: "Abstract", fullTextStatus: "available" };
const checkedReading = { checkedAt: 100, route: { path: "/primo-explore/fulldisplay", parameters: { docid: "record-2", context: "L", vid: "fixture" } } };
const checkedSource = institutionLiteratureRecord(online, "search-a", checkedReading);
const onlineOnly = upsertLiteratureCandidate([], checkedSource);
const rechecked = upsertLiteratureCandidate(onlineOnly, institutionLiteratureRecord(online, "search-b"));
assert.equal(rechecked[0].access, "官网仅在线阅读");
assert.equal(rechecked[0].reading, "unread");
assert.deepEqual(rechecked[0].origins[0].onlineReading, checkedReading);
const otherSource = institutionLiteratureRecord({ ...online, sourceDatabase: "Other provider" });
const mixedAccess = upsertLiteratureCandidate(rechecked, otherSource);
assert.equal(mixedAccess[0].access, "来源标记可获取全文");
assert.equal(mixedAccess[0].origins.find((o) => o.source === "Other provider").onlineReading, undefined);
const withPdf = recordLocalLiterature({ ...emptyProjectLiterature(), candidates: rechecked }, paper, true);
assert.equal(withPdf.candidates[0].access, "本地已有全文");
const clearedReading = clearOnlineReading({ ...emptyProjectLiterature(), candidates: rechecked }, rechecked[0].id, checkedSource.origins[0].key);
assert.equal(clearedReading.candidates[0].access, "来源标记可获取全文");
assert.equal(clearedReading.candidates[0].origins[0].onlineReading, undefined);
assert.deepEqual(rechecked[0].origins[0].onlineReading, checkedReading);
const addOnline = (state, row = online) => ({ ...state, candidates: upsertLiteratureCandidate(state.candidates, institutionLiteratureRecord(row), "query-id") });
const addLocal = (state) => recordLocalLiterature(state, paper, true);
const key = `doi:${doi}`;
for (const result of [addOnline(addLocal(emptyProjectLiterature())), addLocal(addOnline(emptyProjectLiterature()))]) {
  assert.equal(result.candidates.length, 1);
  const [row] = result.candidates;
  assert.equal(row.id, key); assert.equal(row.title, paper.title); assert.equal(row.paperId, paper.id);
  assert.equal(row.access, "本地已有全文"); assert.deepEqual([...row.sources].sort(), ["Fixture Library", "arxiv", "whu-fixture"]);
  assert.deepEqual(row.matchedSearchIds, ["query-id"]); assert.equal(row.origins.length, 2);
}
const local = { ...addLocal(emptyProjectLiterature()).candidates[0], id: `paper:${paper.id}`,
  screening: "included", reason: "实验设计", reading: "partial", origins: undefined };
const external = { ...addOnline(emptyProjectLiterature()).candidates[0], screening: "excluded", reason: "不同数据", origins: undefined };
const older = { ...emptyProjectLiterature(), candidateSchema: undefined, candidates: [external, local],
  recentReading: { paperId: "local-1", versionId: "pdf-v1", page: 11 },
  comparisons: [{ id: "preserve", rows: { "local-1": { 方法: { evidence: [{ id: "frozen", anchor: { documentVersionId: "pdf-v1" } }] } } } }],
  searches: [{ id: "query-id", newCount: 2, candidateIds: [local.id, key], newCandidateIds: [local.id, key] }] };
const fixed = repairLiteratureCandidates(older);
assert.equal(fixed.candidates.length, 1); assert.equal(fixed.candidates[0].needsScreeningReview, true);
assert.equal(fixed.candidates[0].screening, "pending"); assert.equal(fixed.candidates[0].reading, "partial");
assert.deepEqual(fixed.candidates[0].decisionHistory.map((d) => d.reason).sort(), ["不同数据", "实验设计"].sort());
assert.deepEqual(fixed.searches[0].newCandidateIds, [key]); assert.equal(fixed.searches[0].newCount, 1);
assert.equal(fixed.comparisons, older.comparisons); assert.equal(fixed.recentReading, older.recentReading);
assert.equal(repairLiteratureCandidates(fixed), fixed);
const resolved = { ...fixed, candidates: [{ ...fixed.candidates[0], screening: "included", reason: "复核后纳入", needsScreeningReview: undefined }] };
const resaved = addOnline(resolved).candidates[0];
assert.equal(resaved.screening, "included"); assert.equal(resaved.reason, "复核后纳入"); assert.ok(!resaved.needsScreeningReview);
assert.equal(candidateLocalIds(recordLocalLiterature(fixed, { ...paper, id: "second-local" }).candidates[0]).length, 2);
const noDoi = addOnline(emptyProjectLiterature(), { ...online, doi: undefined });
assert.deepEqual(candidateLocalIds(linkReviewedLiterature(noDoi, [{ ...online, doi, paperId: paper.id }]).candidates[0]), [paper.id]);
assert.equal(addOnline(noDoi).candidates.length, 1);
assert.equal(addOnline(addOnline(emptyProjectLiterature()), { ...online, doi: "10.1234/different" }).candidates.length, 2);
assert.equal(addOnline(noDoi, { ...online, doi: undefined, providerRecordId: "other" }).candidates.length, 2);
assert.equal(linkReviewedLiterature(emptyProjectLiterature(), [{ doi, paperId: "untracked" }]).candidates.length, 0);
for (const value of ["N/A", "", "doi: pending", "10.12/x", "10.1234/", "10.1234/foo bar"]) assert.equal(normalizeLiteratureDoi(value), undefined);
assert.equal(normalizeLiteratureDoi(" DOI: " + doi.toUpperCase() + ". "), doi);
const snap = { request: { query: "design", filters: {recordKinds: [], fullTextOnly: false}, resultLimit: 40, connectorIds: ["fixture"] },
  status: "complete", finishedAtMs: 1, candidates: [{ ...online, doi: null }] };
const first = recordLiteratureSearch(noDoi, snap, true);
const second = recordLiteratureSearch(first, { ...snap, finishedAtMs: 2, candidates: [online] });
assert.deepEqual(second.searches[0].candidateIds, [institutionCandidateId(online)]); assert.equal(second.searches[0].newCount, 0);
const third = recordLiteratureSearch(second, { ...snap, finishedAtMs: 3, candidates: [online, { ...online, doi: "10.5555/independent", providerRecordId: "new" }] });
assert.deepEqual(third.searches[0].newCandidateIds, ["doi:10.5555/independent"]);
const request = { sources: ["whu"], query: "saved query" };
{
  const field = "实验条件", run = { runId: "intake", checkedAt: 1, request };
  const hit = candidateFromSource(institutionLiteratureRecord(online));
  const pending = { ...run, field, hit };
  const table = addDiscoveryComparisonPapers({ id: "intake-table", question: "Methods", papers: [], rows: {} }, [], [pending]);
  const source = { ...comparisonSourceFromHit({ ...run, runId: "repeat" }, hit, field), localMaterial: "abstract" };
  const column = { id: paper.id, title: paper.title, doi, discoverySources: [source] };
  const existingColumn = { ...table, papers: [column] };
  assert.equal(addDiscoveryComparisonPapers(existingColumn, []).pendingHits.length, 1);
  assert.equal(addDiscoveryComparisonPapers(existingColumn, [column], [pending]).pendingHits.length, 1);
  const conflict = addDiscoveryComparisonPapers(table, [{ ...column, doi: "10.5555/unrelated" }]);
  assert.equal(conflict.pendingHits.length, 1);
  const resolved = addDiscoveryComparisonPapers(table, [column]);
  assert.equal(resolved.pendingHits, undefined);
  assert.deepEqual(resolved.papers[0].discoverySources.map(s => s.runId), ["repeat", "intake"]);
  assert.equal(addDiscoveryComparisonPapers(resolved, [column]), resolved);
  const sibling = { id: "with-data", title: "Other study" };
  const comparison = { ...resolved, papers: [...resolved.papers, sibling], rows: { [sibling.id]: { [field]: { value: "Pilot", material: "note", evidence: [] } } } };
  const first = comparisonReport(comparison, "meeting", [field]);
  const report = { content: first.content, literatureComparison: { ...first, comparisonId: comparison.id, purpose: "meeting" } };
  const original = comparisonReportEntries(report, comparison).find(p => p.paperId === paper.id && p.field === field);
  assert.ok(original.text.includes("本地仅有摘要"));
  assert.equal(original.comparisonText, undefined);
  assert.equal(first.references.length, 0);
  assert.deepEqual(first.paperIds, [paper.id, sibling.id]);
  assert.deepEqual(reportCitationAudit({ ...report, paperIds: first.paperIds }, comparison.papers).citedPaperIds, []);
  const updated = { ...comparison, rows: { ...comparison.rows, [paper.id]: { [field]: { value: "Protocol A", material: "abstract", evidence: [] } } } };
  const entry = comparisonReportEntries(report, updated).find(p => p.line === original.line);
  assert.ok(entry.comparisonText.includes("Protocol A"));
  const revised = reviseReportLine(report, entry.line, entry.comparisonText, new Map(), { table: updated, evidence: [] });
  assert.ok(revised.content.includes("Protocol A") && !revised.content.includes("选入时本地仅有摘要"));
  assert.ok(first.content.includes("本地仅有摘要") && first.content.includes("Pilot"));
}
const discovery = (doi, run, previous) => assembleDiscovery(request, [{ source: "whu", status: "complete",
  rows: [candidateFromSource(institutionLiteratureRecord({ ...online, doi }))] }], String(run), run, previous);
const initial = discovery(null, 1);
const enriched = discovery(doi, 2, initial);
assert.deepEqual(enriched.newIds, []);
const emptyRun = assembleDiscovery(request, [{ source: "whu", status: "complete", rows: [] }], "3", 3, enriched);
const reassigned = discovery("10.1234/another", 4, emptyRun);
assert.deepEqual(reassigned.newIds, ["doi:10.1234/another"]);
assert.deepEqual(discovery(doi, 5, reassigned).newIds, []);

{
  const request = { query: "Same work", sources: ["local", "whu"] };
  const localRow = recordLocalLiterature(emptyProjectLiterature(), { ...paper, doi: undefined }, true).candidates[0];
  const remote = candidateFromSource(institutionLiteratureRecord({ ...online, doi: null }));
  const confirmed = { ...remote, origins: remote.origins.map(o => ({ ...o, matchedLocalPaperId: paper.id })) };
  const combine = rows => assembleDiscovery(request, [
    { source: "whu", status: "complete", rows },
    { source: "local", status: "complete", rows: [localRow] },
  ], "combined", 1);
  assert.equal(combine([remote]).results.length, 2);
  const same = combine([confirmed]);
  assert.deepEqual(same.batches.map(b => b.count), [1, 1]);
  assert.equal(same.results.length, 1);
  assert.equal(same.results[0].id, localRow.id);
  assert.ok(same.results[0].aliases.includes(remote.id));
  assert.deepEqual(same.results[0].origins.map(o => o.kind).sort(), ["institution", "local"]);
  assert.equal(combine([{ ...confirmed, doi }]).results[0].id, `doi:${doi}`);
  const conflict = combine([{ ...confirmed, doi }, { ...confirmed, doi: "10.5555/another" }]);
  assert.deepEqual(new Set(conflict.results.map(r => r.id)), new Set([localRow.id, `doi:${doi}`, "doi:10.5555/another"]));
}

{
  const doi = prismaRecords[0].doi, key = `doi:${doi}`;
  const request = { query: `HTTPS://DX.DOI.ORG/${doi.toUpperCase()}`, sources: ["whu", "openalex"] };
  const records = prismaRecords.map((row, index) => ({ ...online, ...row, providerRecordId: `prisma-${index}` }));
  const raw = [...records, { ...records[0], providerRecordId: "no-doi", doi: null }];
  const rows = raw.map((record) => candidateFromSource(institutionLiteratureRecord(record, "receipt")));
  const openRow = candidateFromSource({ id: "openalex:prisma", doi: `doi: ${doi.toUpperCase()}.`, title: records[0].title,
    sources: ["openalex"], access: "有摘要", origins: [{ key: "openalex:prisma", kind: "open", source: "openalex", access: "有摘要" }] });
  const batches = [{ source: "whu", status: "partial", message: "馆方覆盖说明", rows },
    { source: "openalex", status: "complete", rows: [openRow] }];
  const candidates = saveDiscovery(emptyProjectLiterature(), request, batches, "verify", 10, rows.map((row) => row.id)).candidates;
  assert.deepEqual(candidates.map((row) => row.id), [key]);
  assert.deepEqual(candidates[0].origins.map((origin) => origin.kind).sort(), ["institution", "open"]);
  const exact = assembleDiscovery(request, batches, "exact", 2);
  assert.deepEqual(exact.batches.map((b) => [b.doiReturnedCount, b.count]), [[4, 1], [1, 1]]);
  assert.equal(exact.batches[0].message, "馆方覆盖说明");
  const legacy = { ...exact, results: rows, newIds: rows.map((r) => r.id), seenIds: rows.slice(1).map((r) => r.id),
    batches: [{ source: "whu", status: "partial", count: 4 }] };
  assert.deepEqual(savedDiscoveryView(legacy).results.map((r) => r.id), [key]);
  assert.deepEqual(savedDiscoveryView(legacy).newIds, [key]);
  assert.equal(legacy.results.length, 4);
  assert.deepEqual(assembleDiscovery(request, batches, "later", 3, legacy).newIds, [key]);
  assert.deepEqual(assembleDiscovery(request, batches, "repeat", 4, exact).newIds, []);
  for (const relation of ["references", "citing"]) {
    const seed = { ...request, seed: { work: doi, relation } };
    assert.equal(assembleDiscovery(seed, batches, relation, 5).results.length, 4);
  }
  const snapshot = { ...snap, request: { ...snap.request, query: request.query }, candidates: raw.slice(1) };
  const initial = recordLiteratureSearch(emptyProjectLiterature(), snapshot, true);
  assert.deepEqual(initial.searches[0].candidateIds, []);
  const found = recordLiteratureSearch(initial, { ...snapshot, finishedAtMs: 2, candidates: raw });
  assert.equal(found.searches[0].doiReturnedCount, 4);
  assert.deepEqual(found.searches[0].newCandidateIds, [key]);
  assert.equal(recordLiteratureSearch(found, { ...snapshot, finishedAtMs: 3, candidates: raw }).searches[0].newCount, 0);
  console.log("PASS exact DOI verification before merging or selecting, historical counts and source receipts, repeat watches and seed relation queries");
}
const points = { papers: [{ rawPaperId: "local-1", scopedPaperId: "p:local-1", year: 2024, field: "Science", topicId: 3 },
  { rawPaperId: "other", scopedPaperId: "p:other", year: 2023, field: "Science", topicId: 4 }],
  hotspots: [{ id: "x", field: "Science", topicId: 3 }, { id: "y", field: "Science", topicId: 4 }] };
const galaxyCatalog = new Map([["local-1", "arxiv"], ["p:local-1", "local"], ["other", "local"]]);
const filtered = filterGalaxyLiterature(points, { year: "2024", source: "arxiv", reading: "partial", method: "protocol" },
  galaxyCatalog, [{ ...addLocal(emptyProjectLiterature()).candidates[0], reading: "partial", methodTag: "Protocol A" }], []);
assert.deepEqual(filtered.papers, [points.papers[0]]);
assert.deepEqual(filtered.hotspots.map((topic) => [topic.id, topic.paperCount]), [["x",1]]);
const currentPoints = { ...points, papers: points.papers.map((p) => ({ ...p, source: "openalex" })),
  hotspotRecords: points.hotspots.map((h) => ({ ...h, paperCount: 12 })) };
const currentSubset = filterGalaxyLiterature(currentPoints, { year: "2024", source: "openalex", reading: "", method: "" }, galaxyCatalog, [], []);
assert.equal(currentSubset.paperCount, 1);
assert.deepEqual(currentSubset.hotspotRecords.map((h) => [h.id, h.paperCount]), [["x", 1]]);
assert.equal(currentPoints.hotspotRecords[0].paperCount, 12);
console.log("PASS galaxy source filters on current and legacy snapshots, exact paper IDs and matching hotspot counts");
console.log("PASS literature candidate identity, migration, screening decisions, exact references, review import, source identity changes, incremental search");

const monday = new Date(2026, 10, 30, 0, 0, 0);
const friday = new Date(2026, 11, 4, 14);
const source = institutionLiteratureRecord(online);
const week = upsertLiteratureCandidate([], source, "saved", monday.getTime());
const refreshed = upsertLiteratureCandidate(week, source, "rechecked", friday.getTime());
const undated = { ...week[0], id: "legacy", addedAtMs: undefined };
const weekState = { ...emptyProjectLiterature(), candidates: [...refreshed, undated, { ...undated, id: "legacy-tracked" },
  { ...undated, id: "previous", addedAtMs: monday.getTime() - 1 }],
  watches: [{ history: [{ at: friday.getTime(), added: ["legacy-tracked"] }] }] };
assert.deepEqual(weeklyCandidates(weekState, friday).map((r) => [r.item.id, r.at]),
  [["legacy-tracked", friday.getTime()], [week[0].id, monday.getTime()]]);
assert.equal(upsertLiteratureCandidate([{ ...week[0], addedAtMs: undefined }], source)[0].addedAtMs, undefined);
const ref = { id: "e1", paperId: "p1", title: "第一篇", doi: `https://doi.org/${doi.toUpperCase()}`, anchor: { pageIndex: 1 } };
const table = { id: "t1", question: "可比吗", fields: ["方法", "规模", "备注", "基线"], papers: [{ id: "p1", title: "第一篇", doi }],
  rows: { p1: { 方法: { value: "A", material: "full-text", evidence: [ref] }, 规模: { value: "", material: "missing", evidence: [] },
    备注: { value: "patch", material: "experiment", evidence: [] }, 基线: { value: "B", material: "full-text", evidence: [] } } } };
const text = "- 方法 A〔1〕〔1〕\n- 复核〔1〕\n## 原文依据\n- 〔1〕摘要";
const markers = [...text.matchAll(/〔1〕/gu)].map((m) => ({ offset: m.index, referenceIndex: 0 }));
const report = { id: "r1", content: text, literatureComparison: { references: [ref], citations: [...markers, { offset: 0, referenceIndex: 1 }] } };
assert.deepEqual(comparisonGaps([table]).map((g) => [g.field, g.reason]), [["规模", "所读材料未提供"], ["基线", "全文依据待绑定"]]);
assert.equal(reportClaimLinks(report).length, 3);
const citationAudit = reportCitationAudit(report, [{ id: "p2" }]);
assert.deepEqual(citationAudit.citedPaperIds, ["p1"]);
assert.deepEqual(citationAudit.missingPapers, ["p1"]);
assert.equal(citationAudit.invalid, 2);
const impacted = changedLiteratureUses({ id: `doi:${doi}` }, undefined, [table], [report, { ...report, id: "old",
  literatureComparison: { references: [ref] } }]);
assert.deepEqual(impacted.cells.map((cell) => cell.field), ["方法", "基线"]);
assert.deepEqual(impacted.paragraphs.map((p) => p.origin), [`claim-${markers[0].offset}`, `claim-${markers[2].offset}`, "source-0"]);
assert.deepEqual(changedLiteratureUses({ id: "doi:10.1244/other" }, undefined, [table], [report]),
  { cells: [], paragraphs: [], excerpts: [], writing: [] });
console.log("PASS weekly shortlist dates, legacy records, evidence gaps and exact affected comparison cells and report paragraphs");

{
  const makeRef = (paperId, version, quote, page = 1) => ({ id: `saved-${version}`, paperId, anchor: {
    id: `anchor-${version}`, documentVersionId: version, documentSha256: `hash-${version}`, quoteSha256: `quote-${version}`,
    quote, pageIndex: page - 1, pageLabel: String(page) } });
  const earlier = makeRef("alpha", "v1", "100 under protocol A", 2);
  const corrected = makeRef("alpha", "v2", "96 under protocol A", 3);
  const second = makeRef("beta", "b1", "40 under protocol B", 3);
  const cell = (value, evidence) => ({ value, evidence, material: "full-text" });
  const source = { id: "two-editions", question: "条件差异", fields: ["实验条件", "第二处"],
    papers: [{ id: "alpha", title: "Alpha", doi }, { id: "beta", title: "Beta" }],
    rows: { alpha: { 实验条件: cell("100", [earlier]), 第二处: cell("同一原句", [earlier]) }, beta: { 实验条件: cell("40", [second]) } } };
  const generated = comparisonReport(source);
  const reviews = Object.fromEntries(generated.citations.map(({ offset }) => [`claim-${offset}`, { note: `review-${offset}`, support: "supported", location: true }]));
  const original = { content: generated.content, literatureComparison: { ...generated, comparisonId: source.id, claimReviews: reviews } };
  const frozen = structuredClone(original);
  const [alpha, repeated, beta] = generated.citations;
  const line = original.content.slice(0, alpha.offset).split("\n").length - 1;
  const newTable = { ...source, rows: { ...source.rows, alpha: { 实验条件: cell("96", [corrected]), 第二处: cell("同一原句", [earlier]) } } };
  assert.deepEqual(comparisonRevisionChoices(newTable, earlier).map((choice) => choice.evidence.id), [corrected.id]);
  const revised = reviseReportLine(original, line, "实验条件：96；原笔记写有〔1〕", new Map([[alpha.offset, corrected]]));
  const links = reportClaimLinks(revised);
  assert.deepEqual(links.map((link) => link.reference.anchor.documentVersionId), ["v2", "v1", "b1"]);
  assert.equal(links[0].review, undefined);
  assert.equal(links[1].review.note, reviews[`claim-${repeated.offset}`].note);
  assert.equal(links[2].review.note, reviews[`claim-${beta.offset}`].note);
  assert.equal(links[0].text.endsWith("原笔记写有〔1〕〔3〕"), true);
  assert.deepEqual(original, frozen);
  assert.match(revised.content, /版本 `v2` — 96 under protocol A/);
  const otherLine = revised.content.slice(0, links[1].start).split("\n").length - 1;
  const both = reviseReportLine(revised, otherLine, "本段也已核对", new Map([[revised.literatureComparison.citations[1].offset, corrected]]));
  assert.deepEqual(reportClaimLinks(both).map((link) => link.reference.anchor.documentVersionId), ["v2", "v2", "b1"]);
  assert.equal(both.literatureComparison.references.length, 2);
  assert.doesNotMatch(both.content, /版本 `v1`/);
  assert.throws(() => reviseReportLine(original, line, "错误", new Map([[alpha.offset, second]])), /本段所引论文/);
  assert.throws(() => reviseReportLine(original, line, "错误", new Map([[repeated.offset, corrected]])), /本段所引论文/);
  assert.throws(() => reviseReportLine({ ...original, content: original.content + "\n手记" }, line, "修订", new Map([[alpha.offset, corrected]])), /自定义内容/);
  const request = { query: "Alpha", sources: ["local"] };
  const localBatch = (versions) => [{ source: "local", status: "complete", rows: [candidateFromSource({ id: "paper:alpha", paperId: "alpha", doi, title: "Alpha",
    access: "本地已有全文", sources: ["local"], origins: [{ key: "paper:alpha", kind: "local", recordId: "alpha", source: "local", access: "本地已有全文",
      localFullTexts: versions?.map((id) => ({ id, label: `${id}.pdf` })) }] })] }];
  const baseline = assembleDiscovery(request, localBatch(["v1"]), "before", 1);
  const temporarilyUnavailable = assembleDiscovery(request, localBatch(undefined), "partial", 2, baseline);
  const after = assembleDiscovery(request, localBatch(["v2", "v1"]), "after", 3, temporarilyUnavailable);
  assert.equal(after.changes.length, 1);
  assert.deepEqual(after.changes[0].previousVersionIds, ["v1"]);
  assert.equal(after.changes[0].documentVersionId, "v2");
  assert.equal(after.changes[0].paperId, "alpha");
  assert.equal(assembleDiscovery(request, localBatch(["v1", "v2"]), "again", 4, after).changes.length, 0);
  const uses = changedLiteratureUses(after.changes[0], undefined, [newTable], [revised, both]);
  assert.deepEqual(uses.cells.map((c) => c.field), ["第二处"]);
  assert.deepEqual(uses.cells[0].originals, [earlier]);
  const supplemented = addRevisedCellEvidence(source, "实验条件", earlier.anchor, "v2", corrected);
  assert.deepEqual(supplemented.rows.alpha.实验条件, { ...cell("100", [earlier, corrected]),
    editionLinks: [{ original: comparisonAnchorKey(earlier), revised: comparisonAnchorKey(corrected) }] });
  assert.equal(supplemented.rows.alpha.第二处, source.rows.alpha.第二处);
  assert.equal(addRevisedCellEvidence(supplemented, "实验条件", earlier.anchor, "v2", corrected), supplemented);
  const recheck = changedLiteratureUses(after.changes[0], undefined, [supplemented], []);
  assert.deepEqual(recheck.cells.map(c => c.revised), [[corrected], []]);
  assert.throws(() => addRevisedCellEvidence(newTable, "实验条件", earlier.anchor, "v2", corrected), /原引用/);
  assert.throws(() => addRevisedCellEvidence(source, "实验条件", earlier.anchor, "v2", earlier), /新增全文/);
  const otherPaper = { ...after.changes[0], paperId: "duplicate", id: `doi:${doi}` };
  assert.equal(changedLiteratureUses(otherPaper, undefined, [source], []).cells.flatMap(c => c.originals).length, 0);
  const brief = { ...original, id: "first-brief" };
  const pending = pendingEditionReportUpdates([brief], [supplemented]);
  assert.deepEqual(pending.map(item => [item.line, item.choices[0].offset]), [[line, alpha.offset]]);
  const kept = { ...brief, literatureComparison: { ...brief.literatureComparison, claimReviews: {
    [`claim-${alpha.offset}`]: { retainedAgainst: [comparisonAnchorKey(corrected)] } } } };
  assert.equal(pendingEditionReportUpdates([kept], [supplemented]).length, 0);
  const replacement = reviseReportLine(brief, line, pending[0].text, new Map([[alpha.offset, corrected]]), { table: supplemented, evidence: [] });
  assert.equal(pendingEditionReportUpdates([brief, { ...replacement, id: "next-brief", parentReportId: brief.id }], [supplemented]).length, 0);
  const study = { id: "gamma", title: "Gamma", abstract: "Includes public test data." };
  const excerpt = { ...localAbstractSource(study, 88), start: 0, end: study.abstract.length, quote: study.abstract };
  const third = makeRef("gamma", "g1", "70 in protocol C", 4);
  const extended = { ...source, papers: [...source.papers, study], rows: { ...source.rows,
    gamma: { 实验条件: { ...cell("70", [third]), abstractExcerpts: [excerpt] }, 第二处: cell("复用同一证据", [third]) } } };
  const baseReport = { ...brief, paperIds: ["alpha", "beta"] };
  const options = reportComparisonAdditions(baseReport, extended);
  assert.deepEqual(options.map(item => item.field), ["实验条件", "第二处"]);
  const selection = new Set([options[0].selection]);
  assert.throws(() => appendComparisonItems(baseReport, extended, selection, []), /原文位置/);
  const added = { ...baseReport, ...appendComparisonItems(baseReport, extended, selection, [third]) };
  assert.deepEqual(added.literatureComparison.citations.slice(0, 3), generated.citations);
  assert.deepEqual(added.literatureComparison.claimReviews, reviews);
  assert.equal(reportAbstractLinks(added)[0].reference.quote, study.abstract);
  assert.equal(reportClaimLinks(added).at(-1).reference.anchor.pageIndex, 3);
  assert.equal(reportComparisonAdditions(added, extended).length, 1);
  assert.deepEqual(added.paperIds, ["alpha", "beta", "gamma"]);
  const another = appendComparisonItems(added, extended, new Set([options[1].selection]), [third]);
  assert.equal(another.literatureComparison.references.length, added.literatureComparison.references.length);
  assert.equal(reportComparisonAdditions({ ...added, ...another }, extended).length, 0);
  assert.equal(reportComparisonAdditions({ ...baseReport, literatureComparison: { ...baseReport.literatureComparison,
    meetingFields: ["第二处"] } }, extended).length, 1);
  assert.throws(() => reviseReportLine(brief, otherLine, "错格", new Map([[repeated.offset, corrected]]),
    { table: supplemented, evidence: [] }), /比较项/);
  assert.deepEqual(uses.paragraphs.map((p) => p.origin), [links[1].checkOrigin]);
  const cited = (ref, value) => ({ ...ref, title: "Alpha", comparisonCell: { tableId: source.id, paperId: "alpha", field: "实验条件",
    snapshot: { value, material: "full-text", conditions: "", unit: "" } } });
  const passage = { id: "first", text: "各组单独报告", evidence: [cited(earlier, "100")] };
  const other = { ...passage, id: "other", evidence: [{ ...earlier, title: "Alpha", groupId: "g", groupTitle: "其他条件" }] };
  const writingTable = (base, first) => ({ ...base, writingSections: [{ id: "intro", title: "结果", groupIds: [], paragraphs: [first, other] }] });
  const doc = writingTable(supplemented, passage);
  assert.equal(writingEditionChoices(doc, other).length, 0);
  const updatedPassage = replaceWritingEdition(doc, "intro", passage, passage.evidence[0], { ...corrected, title: "Alpha" });
  assert.deepEqual(updatedPassage.writingSections[0].paragraphs.map(p => p.evidence[0].anchor.documentVersionId), ["v2", "v1"]);
  assert.equal(updatedPassage.writingSections[0].paragraphs[0].text, passage.text);
  const written = comparisonReport(writingTable(source, passage), "related");
  const parent = { id: "parent", content: written.content, literatureComparison: { ...written, comparisonId: source.id,
    claimReviews: Object.fromEntries(written.citations.map(c => [`claim-${c.offset}`, { support: "supported" }])) } };
  const before = structuredClone(parent);
  const savedLine = written.paragraphs[0].line;
  const stale = writingTable(newTable, passage);
  assert.equal(comparisonReportEntries(parent, stale)[0].writingUpdate.pending.changed, true);
  assert.throws(() => reviseWritingFromDraft(parent, stale, savedLine, passage.text, passage, passage.evidence), /重新打开/);
  const valueOnly = { ...passage, evidence: [cited(earlier, "96")] };
  const amended = writingTable({ ...source, rows: { ...source.rows, alpha: { 实验条件: cell("96", [earlier]) } } }, valueOnly);
  assert.equal(pendingWritingReportUpdates([parent], [amended]).length, 1);
  const sync = reviseWritingFromDraft(parent, amended, savedLine, passage.text, valueOnly, valueOnly.evidence);
  assert.equal(sync.content, parent.content);
  assert.equal(sync.literatureComparison.paragraphs[0].attributions[0].comparisonCell.snapshot.value, "96");
  assert.equal(sync.literatureComparison.claimReviews[`claim-${written.citations[0].offset}`], undefined);
  assert.equal(sync.literatureComparison.claimReviews[`claim-${written.citations[1].offset}`].support, "supported");
  assert.equal(pendingWritingReportUpdates([parent, { ...sync, id: "child", parentReportId: parent.id }], [amended]).length, 0);
  const changed = { ...passage, text: "按新数据分别报告", evidence: [cited(corrected, "96")] };
  const revisedTable = writingTable(newTable, changed);
  const replaced = reviseWritingFromDraft(parent, revisedTable, savedLine, "保留报告措辞", changed, changed.evidence);
  assert.deepEqual(reportClaimLinks(replaced).map(item => item.reference.anchor.documentVersionId), ["v2", "v1"]);
  assert.equal(comparisonReportEntries(replaced, revisedTable)[0].writingUpdate, undefined);
  assert.deepEqual(parent, before);
  console.log("PASS local file version tracking, scoped claim revisions, shared references, immutable parent and review preservation");
}
const subscribed = { id: "hotspot:watch", snapshot: "s1", topic: "x", title: "旧主题", history: [] };
const previous = { ...emptyProjectLiterature(), followedHotspots: [subscribed] };
const movements = [{ id: paper.id, change: "added", corpus: false }, { id: "other", change: "removed", corpus: true }];
const update = (current) => advanceFollowedHotspot(current, subscribed, "s2", "y", "后续主题", movements, [paper], 1234);
const advanced = update(previous);
assert.equal(advanced.candidates.length, 1);
assert.equal(advanced.candidates[0].screening, "pending");
assert.equal(advanced.candidates[0].hotspotMatches[subscribed.id], "后续主题");
assert.deepEqual(advanced.followedHotspots[0].history[0], { from: "s1", to: "s2", oldTopic: { id: "x", title: "旧主题" },
  newTopic: { id: "y", title: "后续主题" }, addedIds: [paper.id], removed: 1, corpusAdded: 0, at: 1234 });
assert.equal(update(advanced), advanced);
assert.equal(recordLocalLiterature(advanced, paper, true).candidates[0].hotspotMatches[subscribed.id], "后续主题");
{
  const fresh = { ...paper, id: "local-new", doi: "10.1234/new" };
  const at = friday.getTime();
  const prior = { ...previous, candidates: advanced.candidates.map((c) => ({ ...c, addedAtMs: at - 15 * 86400000, screening: "excluded" })) };
  const mixed = advanceFollowedHotspot(prior, subscribed, "s2", "y", "后续主题", [...movements, { id: fresh.id, change: "added", corpus: true }], [paper, fresh], at);
  const run = mixed.followedHotspots[0].history[0], visit = { followId: subscribed.id, from: "s1", to: "s2" };
  assert.deepEqual(run.corpusAddedIds, [fresh.id]);
  assert.equal(hotspotCorpusAdditions({ ...run, corpusAddedIds: undefined }), undefined);
  const weekly = weeklyCandidates(mixed, friday);
  assert.deepEqual(weekly.map((h) => [h.item.paperId, h.hits[0].corpus]).sort(), [[paper.id, false], [fresh.id, true]].sort());
  const conflicting = { ...mixed, candidates: [...mixed.candidates, { ...prior.candidates[0], id: "conflicting-doi", doi: "10.9876/other" }] };
  assert.deepEqual(weeklyCandidates(conflicting, friday).map((h) => h.item.paperId), [fresh.id]);
  assert.throws(() => addHotspotPapersToReadingList(conflicting, visit, new Set([paper.id])), /不符/);
  const queued = addHotspotPapersToReadingList(mixed, visit, new Set([paper.id, fresh.id]));
  assert.equal(queued.added.length, 1); assert.equal(queued.kept, 1);
  assert.equal(queued.data.candidates.find((c) => c.paperId === paper.id).screening, "excluded");
  assert.equal(addHotspotPapersToReadingList(queued.data, visit, new Set([fresh.id])).alreadyQueued.length, 1);
  assert.throws(() => addHotspotPapersToReadingList(mixed, visit, new Set(["other"])), /不符/);
  const paused = setHotspotFollowActive(mixed, subscribed.id, false, at);
  assert.equal(advanceFollowedHotspot(paused, mixed.followedHotspots[0], "s3", "z", "下一方向", [], [], at + 1), paused);
  assert.equal(weeklyCandidates(paused, friday).length, 2);
  assert.deepEqual(setHotspotFollowActive(paused, subscribed.id, true, at + 1).followedHotspots[0].history, [run]);
}
console.log("PASS followed snapshot members keep source labels, separate corpus from topic moves and ignore replay");
{
  const at = friday.getTime(), request = { query: "sample eligibility", sources: ["openalex"] };
  const batch = { source: "openalex", status: "complete", rows: [] };
  const base = saveDiscovery(advanced, request, [batch], "direction-baseline", at);
  const id = base.discoveries[0].id, origin = { followId: subscribed.id, from: "s1", snapshot: "s2", topic: "y", title: "后续主题" };
  const linked = followHotspotSearch(base, origin, id, "direction-baseline", 30, at);
  assert.throws(() => followHotspotSearch(base, origin, id, "older-result", 30, at), /检索结果已更新/);
  assert.equal(followHotspotSearch(linked, origin, id, "direction-baseline", 1, at), linked);
  const captured = linked.watches[0].hotspotOrigins, runId = "direction-update";
  const claimed = { ...linked, watches: [{ ...linked.watches[0], hotspotOrigins: [], lease: { id: runId, expires: at + 5000 } }] };
  const external = candidateFromSource({ id: "openalex:direction", doi: "10.1234/direction", title: "New study", sources: ["openalex"], access: "有摘要" });
  const completed = settleLiteratureWatch(claimed, id, runId, at + 1, [{ ...batch, rows: [external] }], false, false, captured);
  assert.deepEqual(completed.watches[0].history[0].added, [external.id]);
  const found = weeklyCandidates(completed, new Date(at + 2)).find((hit) => hit.item.id === external.id);
  assert.equal(found.queries[0].runId, runId); assert.equal(found.queries[0].watchId, id);
  assert.equal(found.hits.length, 0); assert.equal(found.item.hotspotMatches, undefined);
  const cellOrigin = JSON.stringify([table.id, "p1", "规模"]);
  const watching = followComparisonSearch(linked, table, "规模", cellOrigin, id, "direction-baseline", 7, at);
  assert.equal(watching.watches.length, 1);
  assert.equal(watching.watches[0].days, 30);
  const manual = saveDiscovery(watching, request, [{ ...batch, rows: [external] }], "manual", at + 1);
  const later = followComparisonSearch(manual, table, "基线", "second", id, "manual", 7, at + 2);
  const check = (data, stamp) => settleLiteratureWatch({ ...data,
    watches: [{ ...data.watches[0], lease: { id: `run-${stamp}`, expires: at + 9000 } }] },
    id, `run-${stamp}`, at + stamp, [{ ...batch, rows: [external] }]);
  const updated = check(later, 3), receipt = updated.watches[0].history[0];
  assert.deepEqual(receipt.comparisonMatches.map(match => [match.origin, match.ids]), [[cellOrigin, [external.id]]]);
  assert.equal(receipt.comparisonHits[0].title, external.title);
  assert.match(weeklyCandidates(updated, new Date(at + 4)).find(row => row.item.id === external.id).queries[0].label, /规模/);
  assert.equal(check(updated, 5).watches[0].history[0].comparisonMatches, undefined);
}
const targetWork = { doi, title: "原论文本身" };
const noticesRequest = { query: targetWork.title, sources: ["crossref"], noticesFor: targetWork };
const baseline = assembleDiscovery(noticesRequest, [editorialNoticeBatch(targetWork, { items: [] })], "baseline", 1);
const correction = { DOI: "10.9999/erratum", title: ["更正公告"], "update-to": [
  { type: "erratum", DOI: `https://doi.org/${doi}`, source: "publisher", updated: { "date-time": "2020-01-01T01:00:00Z" } },
  { type: "erratum", DOI: doi, source: "registry", updated: { "date-time": "2020-01-03T01:00:00Z" } },
  { type: "correction", DOI: doi, source: "registry", updated: { "date-time": "2020-01-03T01:00:00Z" } },
  { type: "correction", DOI: doi, source: "registry" },
] };
const unrelated = { DOI: "10.9999/unrelated", title: ["RETRACTION"], "update-to": [{ type: "retraction", DOI: "10.9999/someone-else" }] };
const noticeBatch = editorialNoticeBatch(targetWork, { items: [correction, unrelated], "total-results": 4 });
assert.equal(noticeBatch.status, "partial");
assert.equal(noticeBatch.rows[0].origins[0].editorialNotices[0].dateConflict, true);
const registrations = [
  { source: "Crossref · 出版社登记", date: "2020-01-01" }, { source: "Crossref · registry", date: "2020-01-03" }, { source: "Crossref · registry", date: undefined },
];
assert.deepEqual(noticeBatch.rows[0].origins[0].editorialNotices[0].registrations, registrations);
assert.match(noticeBatch.rows[0].origins[0].editorialNotices[0].source, /出版社登记.*registry/u);
const notified = assembleDiscovery(noticesRequest, [noticeBatch], "second", 2, baseline);
assert.deepEqual(notified.newIds, []);
assert.deepEqual(notified.changes.map((c) => [c.kind, c.id, c.url]), [["correction", key, "https://doi.org/10.9999/erratum"]]);
assert.deepEqual(notified.changes[0].registrations, registrations);
assert.match(notified.changes[0].detail, /登记日期有差异/);
assert.deepEqual(assembleDiscovery(noticesRequest, [noticeBatch], "replay", 3, notified).changes, []);
console.log("PASS DOI-targeted Crossref notices, provenance, partial coverage, distinct dates and replay");
const sampleAnchor = (paperId, quote) => ({ id: paperId + quote, paperId, anchor: { documentVersionId: "vA", pageIndex: 1, quote } });
{
  const body = "🧪 repeat. A second repeat. Different methods.", p = "abstract-paper";
  const origin = (source, abstract) => ({ kind: "open", key: source, source, recordId: source + ":1", record: { title: "T", abstract }, access: "有摘要" });
  const origins = [origin("arxiv", "Another abstract."), origin("openalex", body)];
  const hit = candidateFromSource({ id: "result", title: "T", sources: ["arxiv","openalex"], access: "有摘要", abstract: body, origins });
  const receipt = comparisonSourceFromHit({ runId: "run", request: { query: "Methods", sources: ["openalex","arxiv"] }, checkedAt: 80 }, hit, "方法");
  const paper = { id: p, title: "T", discoverySources: [receipt] }, views = comparisonAbstractSources(paper);
  assert.deepEqual(views.map(r => r.abstract), ["Another abstract.", body]);
  assert.deepEqual(comparisonAbstractSources({ ...paper, discoverySources: [{ ...receipt, abstractRecords: undefined }] }), []);
  const pick = (source, quote) => ({ ...source, start: source.abstract.lastIndexOf(quote), end: source.abstract.lastIndexOf(quote) + quote.length, quote });
  const first = pick(views[1], "repeat."), second = pick(views[0], "Another");
  const empty = { id: "abstract-table", question: "Methods", papers: [paper], rows: { [p]: { 方法: { material: "", value: "笔记", evidence: [] } } } };
  const table = addComparisonAbstract(empty, "方法", first);
  assert.equal(table.rows[p].方法.value, "笔记");
  assert.equal(addComparisonAbstract(table, "方法", first), table);
  assert.throws(() => addComparisonAbstract(table, "方法", { ...first, start: first.start + 1 }));
  const generated = comparisonReport(table), initial = { content: generated.content, paperIds: [p], literatureComparison: { ...generated, comparisonId: table.id } };
  const links = reportAbstractLinks(initial);
  assert.equal(links.length, 1); assert.equal(links[0].reference.start, body.lastIndexOf("repeat."));
  const reviewed = { ...initial, literatureComparison: { ...initial.literatureComparison, claimReviews: {
    [links[0].origin]: { location: true, support: "supported", note: "original" } } } };
  const next = addComparisonAbstract(table, "方法", second);
  const mixed = { ...next, rows: { [p]: { 方法: { ...next.rows[p].方法, evidence: [sampleAnchor(p,"A page of methods")] },
    结果: { material: "full-text", value: "Result", evidence: [sampleAnchor(p,"A different page")] } } } };
  const e = comparisonReportEntries(reviewed, mixed).find(row => row.field === "方法");
  assert.deepEqual(e.additionalAbstracts.map(r => r.quote), ["Another"]);
  const updated = reviseReportLine(reviewed, e.line, e.text, new Map(), { table: mixed, evidence: e.additionalEvidence, abstractIndicesToKeep: [], abstractAdditions: e.additionalAbstracts });
  assert.deepEqual(reportAbstractLinks(updated).map(l => l.reference.source), ["arxiv"]);
  assert.equal(reportClaimLinks(updated).length, 1);
  assert.equal(reportAbstractLinks(updated)[0].review, undefined);
  assert.equal(reportAbstractLinks(reviewed)[0].review.note, "original");
  assert.ok(updated.content.includes("〔1〕〔摘1〕"));
  assert.equal(reportCitationAudit({ ...updated, paperIds: [p] },[paper]).invalid,0);
  assert.deepEqual(reportCitationAudit(initial,[paper]).citedPaperIds,[p]);
  const tracked = { id: "tracked", paperId: p, origins: [] };
  const change = { id: "tracked", kind: "version", documentVersionId: "new-file", previousVersionIds: ["other-file"] };
  const impacts = changedLiteratureUses(change, tracked, [table], [reviewed]);
  assert.deepEqual(impacts.cells.map(cell => cell.field), ["方法"]);
  assert.deepEqual(impacts.paragraphs.map(item => item.origin), [links[0].checkOrigin]);
  assert.ok(comparisonCsv(table).includes("openalex:1"));
  const all = comparisonReport(mixed), withBoth = { content: all.content, literatureComparison: { ...all, comparisonId: mixed.id } };
  const target = comparisonReportEntries(withBoth, mixed).find(row => row.field === "方法");
  const drop = reviseReportLine(withBoth, target.line, target.text, new Map(), { table: mixed, evidence: [], abstractIndicesToKeep: [] });
  assert.equal(reportAbstractLinks(drop).length, 0);
  assert.equal(reportClaimLinks(drop).length, 2);
  assert.ok(!drop.content.includes("〔摘"));

  const local = { id: p, title: "Imported paper", doi: "10.9999/local", abstract: body };
  const localTable = { ...empty, papers: [{ id: p, title: local.title, doi: local.doi }], rows: {} };
  const direct = pick(localAbstractSource(local, 90), "repeat.");
  const saved = addComparisonAbstract(localTable, "方法", direct, local);
  assert.equal(addComparisonAbstract(saved, "方法", { ...direct, checkedAt: 99 }, local), saved);
  assert.throws(() => addComparisonAbstract(localTable, "方法", direct, { ...local, abstract: `${body} Updated.` }));
  assert.throws(() => addComparisonAbstract(localTable, "方法", direct, { ...local, id: "other" }));
  assert.equal(localAbstractSource({ ...local, abstract: "暂无摘要" }, 90), undefined);
  const output = comparisonReport(saved);
  const directReport = { content: output.content, paperIds: [p], literatureComparison: { ...output, comparisonId: saved.id } };
  assert.match(output.content, /本地题录读取/);
  assert.ok(!output.content.includes("检索词"));
  assert.equal(reportAbstractLinks(directReport)[0].reference.start, body.lastIndexOf("repeat."));
  assert.deepEqual(reportCitationAudit(directReport, [local]).citedPaperIds, [p]);
}
const selection = sampleAnchor("p1", "At least 80 samples were screened. The final test used 40–50 samples under protocol B.");
const suggested = comparisonSuggestions("样本量", "p1", [selection, selection, sampleAnchor("p2", "100 samples")]);
assert.deepEqual(suggested.map((entry) => entry.value), [selection.anchor.quote, "40–50"]);
const blank = { value: "", evidence: [], material: "missing" };
const accepted = applyComparisonSuggestion(blank, suggested[1]);
assert.deepEqual([accepted.unit, accepted.conditions, accepted.evidence[0], accepted.material], ["samples", selection.anchor.quote, selection, "full-text"]);
assert.equal(applyComparisonSuggestion(accepted, suggested[0]), accepted);
const experiment = { ...blank, material: "experiment" };
assert.equal(applyComparisonSuggestion(experiment, suggested[1]), experiment);
console.log("PASS evidence-bound extraction preserves ranges, qualifications, original conditions and existing judgments");
const panelists = sampleAnchor("guideline", "The meeting had 29 participants, including review authors.");
const checklist = sampleAnchor("guideline", "The panel published a 27-item checklist.");
const materials = [panelists, checklist];
assert.deepEqual(comparisonSuggestions("患者人数", "guideline", materials), []);
assert.deepEqual(comparisonSuggestions("患者人数", "trial", [sampleAnchor("trial", "COVID-19 patients were eligible. 第29名患者已出院。")]), []);
assert.deepEqual(comparisonSuggestions("会议参与人数", "guideline", materials).map(p => [p.value, p.unit, p.evidence]), [["29", "participants", panelists]]);
assert.deepEqual(comparisonSuggestions("清单条目数", "guideline", materials).map(p => [p.value, p.unit, p.evidence]), [["27", "item", checklist]]);
const mixed = sampleAnchor("trial", "共招募 32 名患者，8 位参与者复核 4 个数据集、12 个条目。");
for (const [field, value] of [["患者人数", "32"], ["参与人数", "8"], ["数据集数量", "4"], ["条目数", "12"]]) {
  assert.deepEqual(comparisonSuggestions(field, "trial", [mixed]).map(p => p.value), [value]);
}
console.log("PASS comparison counts keep patients, meeting participants, checklist items and datasets distinct");
const sourceKey = JSON.stringify(["open", "arxiv", "arxiv:2501.00001"]);
const preprint = candidateFromSource({ id: sourceKey, title: "无 DOI 预印本", sources: ["arxiv"], access: "有全文入口",
  origins: [{ kind: "open", key: sourceKey, source: "arxiv", recordId: "arxiv:2501.00001v1", sourceVersion: "v1", access: "有全文入口" }] });
const linkedV2 = linkReviewedLiterature({ ...emptyProjectLiterature(), candidates: [preprint] }, [
  { paperId: "local-preprint", sourceDatabase: "arxiv", providerRecordId: "arxiv:2501.00001v2" }]);
assert.deepEqual(candidateLocalIds(linkedV2.candidates[0]), ["local-preprint"]);
assert.equal(linkedV2.candidates.length, 1);
console.log("PASS versioned arXiv import receipt links to the original DOI-free candidate");
