import type { ResearchReport } from "../types";
import { reportAbstractLinks, type AbstractExcerpt } from "./comparisonAbstracts.ts";
import { comparisonAnchorKey } from "./comparisonJudgments.ts";
import { reportAnswerOrigin } from "./reportAnswers.ts";
import { writingOrigin, type WritingEvidence } from "./relatedWriting.ts";
import { extractCitationIndices, numberedCitations, reportBodyForAudit } from "./references.ts";
import { candidateLocalIds, fieldsForComparison, hotspotCorpusAdditions, localHotspotCandidates, normalizeLiteratureDoi, watchCandidateIndex, type ComparisonCell, type ComparisonEvidence, type DiscoveryChange,
  type FollowedHotspot, type HotspotRunLocation, type LiteratureCandidate,
  type LiteratureComparison, type LiteratureWatch, type ProjectLiterature, type VersionEvidenceReview } from "./projectLiterature.ts";

export function watchRunsByLog(watches: LiteratureWatch[] | undefined, projectId: string) {
  const result = new Map<string, { watchId: string; run: LiteratureWatch["history"][number] }>();
  for (const watch of watches ?? []) {
    for (const run of watch.history) {
      const logId = run.runId.startsWith(`${projectId}:`) ? run.runId : `${projectId}:${run.runId}`;
      result.set(logId, { watchId: watch.id, run });
    }
  }
  return result;
}

type HotspotHit = { location: HotspotRunLocation; at: number; title?: string; corpus?: boolean };

export function hotspotHitsByCandidate(candidates: LiteratureCandidate[] | undefined, follows?: FollowedHotspot[]) {
  const index = new Map<string, HotspotHit[]>();
  if (!follows?.length || !candidates?.length) return index;
  const owners = localHotspotCandidates(candidates);
  for (const follow of follows) for (const run of follow.history) {
    const corpus = hotspotCorpusAdditions(run);
    for (const memberId of run.addedIds) {
      const owner = owners.get(memberId);
      if (!owner) continue;
      const hit = { location: { followId: follow.id, from: run.from, to: run.to, memberId }, at: run.at,
        title: run.newTopic?.title ?? (run.to === follow.snapshot ? follow.title : undefined), corpus: corpus?.has(memberId) };
      const hits = index.get(owner.id);
      if (hits) hits.push(hit); else index.set(owner.id, [hit]);
    }
  }
  for (const hits of index.values()) hits.sort((a, b) => b.at - a.at);
  return index;
}

export function trackedQueryHitsByCandidate(candidates: LiteratureCandidate[] | undefined, watches?: LiteratureWatch[]) {
  const hits = new Map<string, { watchId: string; runId: string; at: number; label: string }[]>();
  let candidatesById: ReturnType<typeof watchCandidateIndex> | undefined;
  for (const watch of watches ?? []) for (const run of watch.history) {
    if (!run.comparisonMatches?.length && (!run.hotspotOrigins?.length || !run.added.length)) continue;
    const lookup = candidatesById ??= watchCandidateIndex(candidates ?? []);
    const labels = new Map<string, Set<string>>();
    function addLabel(hitId: string, label: string) {
      const id = lookup.get(hitId)?.id;
      if (!id) return;
      const current = labels.get(id) ?? new Set<string>();
      current.add(label);
      labels.set(id, current);
    }
    for (const source of run.hotspotOrigins ?? []) for (const id of run.added) addLabel(id, source.title);
    for (const target of run.comparisonMatches ?? []) for (const id of target.ids) addLabel(id, `${target.question} · ${target.field}`);
    for (const [id, titles] of labels) {
      const hit = { watchId: watch.id, runId: run.runId, at: run.at, label: `${[...titles].join("、")} · 补查命中「${watch.request.query}」` };
      const previous = hits.get(id);
      if (previous) previous.push(hit); else hits.set(id, [hit]);
    }
  }
  for (const entries of hits.values()) entries.sort((a, b) => b.at - a.at);
  return hits;
}

export function weeklyCandidates(data: ProjectLiterature, now: Date, hotspotIndex = hotspotHitsByCandidate(data.candidates, data.followedHotspots),
  queryIndex = trackedQueryHitsByCandidate(data.candidates, data.watches)) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7);
  // Older shortlists have no insertion date. Only dated additions from saved
  // tracking runs can place one of those records in a particular week.
  const historical = new Map<string, number>();
  for (const watch of data.watches ?? []) for (const run of watch.history) {
    for (const id of run.added) historical.set(id, Math.min(run.at, historical.get(id) ?? run.at));
  }
  return data.candidates.flatMap((item) => {
    const added = item.addedAtMs ?? Math.min(...[item.id, ...(item.aliases ?? [])].map((id) => historical.get(id) ?? Infinity));
    const hits = (hotspotIndex.get(item.id) ?? []).filter((hit) => hit.at >= start.getTime() && hit.at <= now.getTime());
    const queries = (queryIndex.get(item.id) ?? []).filter((hit) => hit.at >= start.getTime() && hit.at <= now.getTime());
    const at = Math.max(added >= start.getTime() && added <= now.getTime() ? added : -Infinity, hits[0]?.at ?? -Infinity, queries[0]?.at ?? -Infinity);
    return Number.isFinite(at) ? [{ item, at, hits, queries }] : [];
  }).sort((a, b) => b.at - a.at);
}

export function comparisonGapReason(cell?: ComparisonCell) {
  if (!cell) return "";
  if (cell.material === "missing") return "所读材料未提供";
  if (!cell.evidence.length && cell.material === "full-text") return "全文依据待绑定";
  return !cell.material && cell.value.trim() && !cell.evidence.length ? "待核对材料来源" : "";
}

export function comparisonGaps(tables: LiteratureComparison[]) {
  return tables.flatMap((table) => table.papers.flatMap((paper) => fieldsForComparison(table).flatMap((field) => {
    const reason = comparisonGapReason(table.rows[paper.id]?.[field]);
    return reason ? [{ table, paper, field, reason }] : [];
  })));
}

export function reportClaimLinks(report: ResearchReport) {
  const snapshot = report.literatureComparison;
  if (!snapshot) return [];
  const endOfBody = report.content.indexOf("\n## 原文依据");
  return (snapshot.citations ?? []).flatMap(({ offset, referenceIndex }) => {
    const reference = snapshot.references[referenceIndex];
    if (!reference || !Number.isInteger(offset) || offset < 0 || (endOfBody >= 0 && offset >= endOfBody)
        || !report.content.startsWith(`〔${referenceIndex + 1}〕`, offset)) return [];
    const start = report.content.lastIndexOf("\n", offset) + 1;
    const end = report.content.indexOf("\n", offset);
    const text = report.content.slice(start, end < 0 ? undefined : end).replace(/^- /u, "").trim();
    const origin = `claim-${offset}`;
    return [{ report, text, start, origin, checkOrigin: `check-${offset}`, referenceIndex, reference, review: snapshot.claimReviews?.[origin] }];
  });
}

export function reportCitationAudit(report: ResearchReport, papers: { id: string }[]) {
  const snapshot = report.literatureComparison;
  const appendix = report.questionAppendix;
  const links = reportClaimLinks(report);
  const abstractLinks = reportAbstractLinks(report);
  const bodyIds = appendix?.bodyPaperIds ?? report.paperIds ?? [];
  const numbered = snapshot ? [] : extractCitationIndices(reportBodyForAudit(report.content));
  if (!snapshot && !appendix && !numbered.length) return undefined;
  const appendixRefs = appendix?.answers.flatMap((answer) => answer.evidence) ?? [];
  const citedPaperIds = [...new Set([...links.map((link) => link.reference.paperId), ...abstractLinks.map(link => link.reference.paperId),
    ...numbered.filter((n) => n > 0 && n <= bodyIds.length).map((n) => bodyIds[n - 1]), ...appendixRefs.map((ref) => ref.paperId)])];
  const paperIds = new Set(papers.map((p) => p.id));
  const used = new Set(links.map((link) => link.referenceIndex));
  const unused = (snapshot?.references ?? []).flatMap((ref, i) => used.has(i) ? [] : [{ index: i, ref }]);
  const verifiedOffsets = Array.isArray(snapshot?.citations);
  const expectedAbstracts = snapshot?.paragraphs?.reduce((n, row) => n + (("abstractIndices" in row && row.abstractIndices?.length) || 0), 0) ?? 0;
  const invalid = (snapshot?.citations?.length ?? 0) - links.length + expectedAbstracts - abstractLinks.length + numbered.filter((n) => n < 1 || n > bodyIds.length).length;
  return { links, abstractLinks, citedPaperIds, unused, verifiedOffsets, citedOnly: verifiedOffsets || !!appendix || numbered.length > 0, numberedCount: numbered.length,
    appendixCount: appendixRefs.length, invalid, missingPapers: citedPaperIds.filter((id) => !paperIds.has(id)) };
}

export function numberedReportPassages(report: ResearchReport) {
  const body = reportBodyForAudit(report.content);
  const ids = report.questionAppendix?.bodyPaperIds ?? report.paperIds;
  if (!body || report.literatureComparison || !ids?.length) return [];
  const bodyStart = report.content.indexOf(body);
  type Citation = { index: number; marker: string; offset: number; paperId: string };
  const lines = new Map<number, Citation[]>();
  for (const { index, marker, offset } of numberedCitations(body)) {
    const paperId = ids[index - 1];
    if (!paperId) continue;
    const at = bodyStart + offset;
    const start = Math.max(bodyStart, report.content.lastIndexOf("\n", at) + 1);
    const items = lines.get(start) ?? [];
    items.push({ index, marker, offset: at, paperId });
    lines.set(start, items);
  }
  return [...lines].map(([start, citations]) => {
    const end = report.content.indexOf("\n", start);
    const text = report.content.slice(start, end < 0 ? undefined : end).trimEnd();
    const paperIds = [...new Set(citations.map(c => c.paperId))];
    return { start, origin: `numbered-line-${start}`, text, paperIds, citations };
  });
}

export function reportEvidencePassages(report: ResearchReport, matches: (ref: ComparisonEvidence & { doi?: string }) => boolean,
  openReview = false, matchesAbstract?: (ref: AbstractExcerpt) => boolean) {
  const references = report.literatureComparison?.references ?? [];
  const answers = report.questionAppendix?.answers ?? [];
  const abstracts = matchesAbstract ? reportAbstractLinks(report).filter(link => matchesAbstract(link.reference)) : [];
  if (!abstracts.length && !references.some(matches) && !answers.some((answer) => answer.evidence.some(matches))) return [];
  const links = reportClaimLinks(report).filter(({ reference }) => matches(reference));
  const seenLines = new Set<number>();
  const linkedReferences = new Set(links.map((claim) => claim.referenceIndex));
  const results = links.flatMap((claim) => {
    if (seenLines.has(claim.start)) return [];
    seenLines.add(claim.start);
    return [{ report, origin: openReview ? claim.checkOrigin : claim.origin, referenceIndex: claim.referenceIndex, text: claim.text }];
  });
  for (const link of abstracts) {
    if (seenLines.has(link.start)) continue;
    seenLines.add(link.start);
    results.push({ report, origin: openReview ? link.checkOrigin : link.origin, referenceIndex: link.referenceIndex, text: link.text });
  }
  // A legacy brief can retain a verifiable source without a body marker.
  for (const [index, reference] of references.entries()) {
    if (!linkedReferences.has(index) && matches(reference)) {
      results.push({ report, origin: `source-${index}`, referenceIndex: index, text: `原文依据 ${index + 1} · ${reference.title}` });
    }
  }
  for (const answer of answers) {
    const index = answer.evidence.findIndex(matches);
    if (index >= 0) results.push({ report, origin: reportAnswerOrigin(answer.questionId, index), referenceIndex: index,
      text: `会后补查 · ${answer.question} · ${answer.answer}` });
  }
  return results;
}

export function citedWritingPassages(tables: LiteratureComparison[], matches: (ref: WritingEvidence) => boolean) {
  return tables.flatMap((table) => (table.writingSections ?? []).flatMap((section) => section.paragraphs.flatMap((paragraph, index) => {
    const refs = paragraph.evidence.filter(matches);
    return refs.length ? [{ table, title: section.title, text: paragraph.text, number: index + 1, refs,
      origin: writingOrigin(table.id, section.id, paragraph.id) }] : [];
  })));
}

export function changedLiteratureUses(change: DiscoveryChange, tracked: LiteratureCandidate | undefined,
  tables: LiteratureComparison[], reports: ResearchReport[], workspace?: Pick<ProjectLiterature, "evidenceGroups" | "reportQuestions">) {
  const ids = new Set(tracked ? candidateLocalIds(tracked) : []);
  if (change.paperId) ids.add(change.paperId);
  if (change.id.startsWith("paper:")) ids.add(change.id.slice(6));
  const doi = normalizeLiteratureDoi(tracked?.doi ?? change.id);
  const matches = (id: string, value?: string) => ids.has(id) || Boolean(doi && normalizeLiteratureDoi(value) === doi);
  const previous = change.previousVersionIds && new Set(change.previousVersionIds);
  const matchesVersion = (version: string) => !previous || previous.has(version);
  const affected = (ref: ComparisonEvidence & { doi?: string }) => matches(ref.paperId, ref.doi) && matchesVersion(ref.anchor.documentVersionId);
  const affectedAbstract = (ref: AbstractExcerpt) => matches(ref.paperId, ref.doi);
  const cells = tables.flatMap((table) => table.papers.filter((paper) => matches(paper.id, paper.doi)).flatMap((paper) =>
    fieldsForComparison(table).flatMap((field) => {
      const cell = table.rows[paper.id]?.[field];
      if (!cell || !(cell.evidence.length || cell.abstractExcerpts?.length || cell.material === "abstract" || cell.material === "full-text")) return [];
      if (previous && cell.evidence.length && !cell.abstractExcerpts?.some(affectedAbstract) && !cell.evidence.some((ref) => matchesVersion(ref.anchor.documentVersionId))) return [];
      const originals = new Map<string, ComparisonEvidence>();
      const revised = new Map<string, ComparisonEvidence>();
      if (change.kind === "version" && change.paperId === paper.id && change.documentVersionId) {
        for (const ref of cell.evidence) {
          const { documentVersionId, documentSha256, quote } = ref.anchor;
          if (ref.paperId !== paper.id || !documentVersionId || !documentSha256 || !quote?.trim()) continue;
          if (documentVersionId === change.documentVersionId) revised.set(comparisonAnchorKey(ref), ref);
          else if (matchesVersion(documentVersionId)) originals.set(comparisonAnchorKey(ref), ref);
        }
      }
      return [{ table, paper, field, cell, originals: [...originals.values()], revised: [...revised.values()] }];
    })));
  const paragraphs = reports.flatMap((report) => reportEvidencePassages(report, affected, !!change.documentVersionId, affectedAbstract));
  const excerpts = [
    ...(workspace?.evidenceGroups ?? []).flatMap((group) => group.evidence.filter(affected).map((ref) => ({
      container: "group" as const, id: group.id, title: group.title, ref,
    }))),
    ...(workspace?.reportQuestions ?? []).flatMap((question) => (question.evidence ?? []).filter(affected).map((ref) => ({
      container: "question" as const, id: question.id, title: question.text, ref,
    }))),
  ];
  const writing = citedWritingPassages(tables, affected);
  return { cells, paragraphs, excerpts, writing };
}

export function trackingExcerptOrigin(watchId: string, runId: string, change: DiscoveryChange,
  item: { container: "group" | "question"; id: string; ref: ComparisonEvidence }) {
  return JSON.stringify([watchId, runId, change.id, change.kind, change.documentVersionId ?? change.url ?? change.detail,
    item.container, item.id, comparisonAnchorKey(item.ref)]);
}

export function pendingVersionReviews(data: ProjectLiterature, completed = false) {
  const groups = new Map(data.evidenceGroups?.map((group) => [group.id, group]));
  const questions = new Map(data.reportQuestions?.map((question) => [question.id, question]));
  return Object.entries(data.versionEvidenceReviews ?? {}).flatMap(([key, review]) => {
    const resolved = Boolean(review.resolution && !review.resolution.reopenedAt);
    if (review.decision !== "revise" || resolved !== completed) return [];
    const record = review.container === "group" ? groups.get(review.id) : questions.get(review.id);
    const ref = record?.evidence?.find((entry) => comparisonAnchorKey(entry) === comparisonAnchorKey(review.ref));
    if (!record || !ref) return [];
    return [{ key, review, ref, title: "title" in record ? record.title : record.text, paperTitle: ref.title || ref.paperId }];
  }).sort((a, b) => completed ? b.review.resolution!.at - a.review.resolution!.at : b.review.reviewedAt - a.review.reviewedAt);
}

export function reportsForVersionReview(review: VersionEvidenceReview, reports: ResearchReport[]) {
  const versions = new Set([review.ref.anchor.documentVersionId, review.revisedVersionId]);
  const matches = (ref: ComparisonEvidence) => ref.paperId === review.ref.paperId && versions.has(ref.anchor.documentVersionId);
  const usesEvidence = (report: ResearchReport) => reportClaimLinks(report).some((claim) => matches(claim.reference))
    || report.questionAppendix?.answers.some((answer) => (review.container === "question" && answer.questionId === review.id)
      || answer.evidence.some(matches));
  const matchingIds = new Set(reports.filter(usesEvidence).map((r) => r.id));
  return reports.filter((report) => report.parentReportId && (matchingIds.has(report.id) || matchingIds.has(report.parentReportId)));
}
