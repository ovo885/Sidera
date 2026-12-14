import type { ComparisonEvidence, EvidenceGroup, LiteratureComparison } from "./projectLiterature";
import { comparabilityLabels, comparisonAnchorKey, judgmentEvidence, revisedCellExcerpts } from "./comparisonJudgments.ts";
import { materialLabels, type ComparisonCell } from "./comparisonCells.ts";

export type WritingCellSnapshot = { value: string; unit: string; conditions: string; material: ComparisonCell["material"] };
export type WritingCellSource = { tableId: string; paperId: string; field: string; snapshot?: WritingCellSnapshot };
type OrganizedSource = { groupId: string; groupTitle: string; comparisonCell?: never; savedEvidence?: never }
  | { comparisonCell: WritingCellSource; groupId?: never; groupTitle?: never; savedEvidence?: never };
export type SavedWritingSource = { id: string; label?: string; noteText?: string };
type WritingSource = OrganizedSource | { savedEvidence: SavedWritingSource; groupId?: never; groupTitle?: never; comparisonCell?: never };
export type WritingExcerpt = ComparisonEvidence & { title: string; doi?: string };
export type WritingEvidence = WritingExcerpt & WritingSource;
export type WritingAttribution = { anchorKey: string } & WritingSource;
export type WritingParagraph = { id: string; text: string; evidence: WritingEvidence[];
  retainedEditions?: string[];
  judgment?: { field: string; text: string; sourceKeys: string[] } };
export type WritingSection = { id: string; title: string; groupIds: string[]; paragraphs: WritingParagraph[] };

export function describeSnapshot(snapshot: WritingCellSnapshot) {
  return [[snapshot.value, snapshot.unit].filter(Boolean).join(" "), snapshot.conditions, materialLabels[snapshot.material]].filter(Boolean).join(" · ") || "待填写";
}

export type WritingBasis = { attributions: WritingAttribution[]; judgment?: WritingParagraph["judgment"] };

export function writingBasisChanges(previous: WritingBasis, next: WritingBasis) {
  const oldSources = new Map(previous.attributions?.map(ref => [ref.anchorKey, ref]));
  const newSources = new Map(next.attributions?.map(ref => [ref.anchorKey, ref]));
  const keys = new Set([...oldSources.keys(), ...newSources.keys()]);
  const cells = [];
  for (const key of keys) {
    const before = oldSources.get(key)?.comparisonCell;
    const after = newSources.get(key)?.comparisonCell;
    if (before?.field === after?.field && before?.paperId === after?.paperId &&
      before?.snapshot?.value === after?.snapshot?.value && before?.snapshot?.unit === after?.snapshot?.unit &&
      before?.snapshot?.conditions === after?.snapshot?.conditions && before?.snapshot?.material === after?.snapshot?.material) continue;
    cells.push({ key, before, after });
  }
  const judgment = previous.judgment?.text !== next.judgment?.text || previous.judgment?.field !== next.judgment?.field ||
    JSON.stringify(previous.judgment?.sourceKeys) !== JSON.stringify(next.judgment?.sourceKeys)
    ? { before: previous.judgment, after: next.judgment } : undefined;
  return { cells, judgment };
}

export function describeWritingCell(cell?: WritingCellSource) {
  if (!cell) return "未关联比较项";
  return `${cell.field} · ${cell.snapshot ? describeSnapshot(cell.snapshot) : "当时未记录比较值"}`;
}

export function writingAttribution(ref: WritingEvidence): WritingAttribution {
  const anchorKey = comparisonAnchorKey(ref);
  if (ref.savedEvidence) return { anchorKey, savedEvidence: ref.savedEvidence };
  return ref.comparisonCell ? { anchorKey, comparisonCell: ref.comparisonCell }
    : { anchorKey, groupId: ref.groupId, groupTitle: ref.groupTitle };
}

export function writingGroupTitles(sources: WritingSource[]) {
  return [...new Set(sources.flatMap((source) => source.groupTitle ? [source.groupTitle] : []))];
}

export type WritingExcerptChoice = { key: string; ref: ComparisonEvidence; title: string; source: OrganizedSource };

export function writingExcerptChoices(table: LiteratureComparison, groups: EvidenceGroup[], section: WritingSection,
  paragraph: WritingParagraph, scope: "groups" | "table", query: string) {
  const selected = new Set(paragraph.evidence.map(comparisonAnchorKey));
  const terms = query.trim().normalize("NFKC").toLocaleLowerCase().split(/\s+/u).filter(Boolean);
  const options = new Map<string, WritingExcerptChoice>();
  function offer(ref: ComparisonEvidence, title: string, source: OrganizedSource) {
    const anchorKey = comparisonAnchorKey(ref);
    if (selected.has(anchorKey) || !ref.anchor.quote.trim()) return;
    const key = source.comparisonCell ? JSON.stringify([source.comparisonCell.field, anchorKey]) : anchorKey;
    const location = source.comparisonCell?.field ?? source.groupTitle;
    const text = `${location} ${title} ${ref.anchor.quote}`.normalize("NFKC").toLocaleLowerCase();
    if (!options.has(key) && terms.every((term) => text.includes(term))) options.set(key, { key, ref, title, source });
  }
  if (scope === "groups") {
    for (const group of groups.filter((g) => section.groupIds.includes(g.id))) {
      for (const ref of group.evidence) offer(ref, ref.title || ref.paperId, { groupId: group.id, groupTitle: group.title });
    }
  } else {
    for (const paper of table.papers) {
      for (const [field, cell] of Object.entries(table.rows[paper.id] ?? {})) {
        for (const ref of cell?.evidence ?? []) {
          if (ref.paperId === paper.id) offer(ref, paper.title, { comparisonCell: { tableId: table.id, paperId: paper.id, field } });
        }
      }
    }
  }
  return [...options.values()];
}

export type CellWritingDestination = {
  sectionId: string; paragraphId: string; newSectionTitle?: string; newParagraphText?: string;
};

/** A draft edit can be replayed against another window's newer copy of the table. */
export function addCellWritingEvidence(table: LiteratureComparison, source: WritingCellSource,
  destination: CellWritingDestination, excerpts: WritingExcerpt[]): LiteratureComparison {
  const cell = table.rows[source.paperId]?.[source.field];
  if (table.id !== source.tableId || !cell || !excerpts.length || !table.papers.some((paper) => paper.id === source.paperId)) return table;
  const bound = new Set(cell.evidence.map(comparisonAnchorKey));
  if (excerpts.some((ref) => ref.paperId !== source.paperId || !bound.has(comparisonAnchorKey(ref)))) return table;

  const sections = table.writingSections ?? [];
  const existingSection = sections.find((section) => section.id === destination.sectionId);
  if (!existingSection && !destination.newSectionTitle?.trim()) return table;
  const section = existingSection ?? { id: destination.sectionId, title: destination.newSectionTitle!.trim(), groupIds: [], paragraphs: [] };
  const existingParagraph = section.paragraphs.find((row) => row.id === destination.paragraphId);
  if (!existingParagraph && destination.newParagraphText === undefined) return table;
  const paragraph = existingParagraph ?? { id: destination.paragraphId, text: destination.newParagraphText!, evidence: [] };
  const seen = new Set(paragraph.evidence.map(comparisonAnchorKey));
  const additions: WritingEvidence[] = [];
  for (const excerpt of excerpts) {
    const key = comparisonAnchorKey(excerpt);
    if (!seen.has(key)) {
      additions.push({ ...excerpt, comparisonCell: { ...source, snapshot: cellSnapshot(table, source) } });
      seen.add(key);
    }
  }
  if (!additions.length) return table;
  const next = { ...paragraph, evidence: [...paragraph.evidence, ...additions] };
  const updated = { ...section, paragraphs: existingParagraph
    ? section.paragraphs.map((row) => row.id === next.id ? next : row) : [...section.paragraphs, next] };
  return { ...table, writingSections: existingSection
    ? sections.map((item) => item.id === updated.id ? updated : item) : [...sections, updated] };
}

export function newWritingParagraph(): WritingParagraph {
  return { id: crypto.randomUUID(), text: "", evidence: [] };
}

export function judgmentParagraphText(table: LiteratureComparison, field: string) {
  const entry = table.judgments?.[field];
  if (!entry?.text.trim()) return "";
  const assessment = entry.assessment ? `（${comparabilityLabels[entry.assessment]}）` : "";
  return `${field}${assessment}：${entry.text.trim()}`;
}

export function addJudgmentParagraph(table: LiteratureComparison, field: string, destination: CellWritingDestination,
  excerpts: WritingExcerpt[], originalFields: Record<string, string>): LiteratureComparison {
  const sources = judgmentEvidence(table, field);
  const verified = new Map(excerpts.map(ref => [comparisonAnchorKey(ref), ref]));
  if (!destination.newParagraphText || judgmentParagraphText(table, field) !== destination.newParagraphText ||
    sources.paperCount < 2 || sources.detached.length || sources.selected.length !== verified.size ||
    sources.selected.some(ref => {
      const key = comparisonAnchorKey(ref);
      return !verified.has(key) || originalFields[key] !== sources.evidenceFields[key];
    })) {
    throw Error("判断或引用已变化，请核对后再写入。");
  }
  const section = table.writingSections?.find(item => item.id === destination.sectionId);
  if (!section && !destination.newSectionTitle?.trim()) throw Error("目标章节已移出草稿，请重新选择。");
  const evidence: WritingEvidence[] = sources.selected.map(ref => {
    const key = comparisonAnchorKey(ref);
    const source = { tableId: table.id, paperId: ref.paperId, field: sources.evidenceFields[key] ?? field };
    return { ...verified.get(key)!, comparisonCell: { ...source, snapshot: cellSnapshot(table, source) } };
  });
  const paragraph = { id: destination.paragraphId, text: destination.newParagraphText, evidence,
    judgment: { field, text: destination.newParagraphText, sourceKeys: judgmentSourceKeys(table, field) } };
  const sections = table.writingSections ?? [];
  if (!section) return { ...table, writingSections: [...sections, {
    id: destination.sectionId, title: destination.newSectionTitle!.trim(), groupIds: [], paragraphs: [paragraph],
  }] };
  if (section.paragraphs.some(row => row.id === paragraph.id)) return table;
  return { ...table, writingSections: sections.map(item => item === section
    ? { ...item, paragraphs: [...item.paragraphs, paragraph] } : item) };
}

function cellSnapshot(table: LiteratureComparison, source: WritingCellSource): WritingCellSnapshot | undefined {
  if (table.id !== source.tableId || !table.papers.some(paper => paper.id === source.paperId)) return;
  const cell = table.rows[source.paperId]?.[source.field];
  if (cell) return { value: cell.value.trim(), unit: cell.unit?.trim() ?? "", conditions: cell.conditions?.trim() ?? "", material: cell.material };
}

function judgmentSourceKeys(table: LiteratureComparison, field: string) {
  const sources = judgmentEvidence(table, field);
  return sources.selected.map(ref => {
    const key = comparisonAnchorKey(ref);
    return JSON.stringify([key, sources.evidenceFields[key] ?? field]);
  }).sort();
}

export function writingSourceChanges(table: LiteratureComparison, paragraph: WritingParagraph) {
  const cells = paragraph.evidence.flatMap(ref => {
    const source = ref.comparisonCell;
    if (!source) return [];
    const after = cellSnapshot(table, source);
    const attached = !!after && source.paperId === ref.paperId && table.rows[source.paperId]?.[source.field]?.evidence
      .some(item => comparisonAnchorKey(item) === comparisonAnchorKey(ref));
    const before = source.snapshot;
    const changed = before && after && (before.value !== after.value || before.unit !== after.unit ||
      before.conditions !== after.conditions || before.material !== after.material);
    return attached && !changed ? [] : [{ ref, source, before, after, detached: !attached }];
  });
  const saved = paragraph.judgment;
  const text = saved && judgmentParagraphText(table, saved.field);
  const sourcesChanged = !!saved && JSON.stringify(saved.sourceKeys) !== JSON.stringify(judgmentSourceKeys(table, saved.field));
  const judgment = saved && (saved.text !== text || sourcesChanged) ? { ...saved, latest: text, sourcesChanged,
    currentKeys: judgmentSourceKeys(table, saved.field) } : undefined;
  return { cells, judgment, changed: cells.length > 0 || !!judgment };
}

export function writingEditionChoices(table: LiteratureComparison, paragraph: WritingParagraph) {
  const used = new Set(paragraph.evidence.map(comparisonAnchorKey));
  return paragraph.evidence.flatMap(original => {
    const source = original.comparisonCell;
    if (!source || source.tableId !== table.id || source.paperId !== original.paperId) return [];
    const cell = table.rows[source.paperId]?.[source.field];
    return revisedCellExcerpts(cell, original).flatMap(ref => {
      const key = JSON.stringify([source.field, comparisonAnchorKey(original), comparisonAnchorKey(ref)]);
      return used.has(comparisonAnchorKey(ref)) || paragraph.retainedEditions?.includes(key) ? [] : [{ original, source, ref, key }];
    });
  });
}

export function replaceWritingEdition(table: LiteratureComparison, sectionId: string, expected: WritingParagraph,
  original: WritingEvidence, verified: WritingExcerpt) {
  const paragraph = writingParagraphSource(table, sectionId, expected.id);
  if (!paragraph || JSON.stringify(paragraph) !== JSON.stringify(expected)) throw Error("写作段落已变化，请重新核对。");
  const choice = writingEditionChoices(table, paragraph).find(item => comparisonAnchorKey(item.original) === comparisonAnchorKey(original)
    && comparisonAnchorKey(item.ref) === comparisonAnchorKey(verified) && item.ref.anchor.quote === verified.anchor.quote);
  if (!choice) throw Error("新版摘录已变化，请重新打开比较项。");
  const snapshot = cellSnapshot(table, choice.source);
  if (!snapshot) throw Error("原比较项已移出本表。");
  const evidence = paragraph.evidence.map(ref => ref === choice.original
    ? { ...verified, comparisonCell: { ...choice.source, snapshot } } : ref);
  return { ...table, writingSections: table.writingSections!.map(section => section.id !== sectionId ? section : {
    ...section, paragraphs: section.paragraphs.map(row => row === paragraph ? { ...row, evidence } : row),
  }) };
}

export function pendingWritingReviews(table: LiteratureComparison) {
  return (table.writingSections ?? []).flatMap(section => section.paragraphs.flatMap((paragraph, index) => {
    const changes = writingSourceChanges(table, paragraph);
    const editions = writingEditionChoices(table, paragraph).length;
    if (!changes.changed && !editions) return [];
    return [{ tableId: table.id, question: table.question, section: section.title, number: index + 1, text: paragraph.text,
      origin: writingOrigin(table.id, section.id, paragraph.id), editions }];
  }));
}

export function reviewWritingSources(table: LiteratureComparison, sectionId: string, paragraphId: string,
  original: WritingParagraph, previous: ReturnType<typeof writingSourceChanges>, adoptText: boolean): LiteratureComparison {
  const paragraph = writingParagraphSource(table, sectionId, paragraphId);
  if (!paragraph || JSON.stringify(paragraph) !== JSON.stringify(original) ||
    JSON.stringify(writingSourceChanges(table, paragraph)) !== JSON.stringify(previous)) {
    throw Error("写作段落或比较项刚刚发生变化，请重新核对。");
  }
  if (previous.cells.some(item => item.detached)) throw Error("请先移除失效的引用，或在原比较格恢复同一条证据。");
  const judgment = paragraph.judgment;
  const latest = judgment && judgmentParagraphText(table, judgment.field);
  if (adoptText && (!latest || previous.judgment?.sourcesChanged || !judgment ||
    !judgmentEvidence(table, judgment.field).selected.every(source =>
      paragraph.evidence.some(candidate => comparisonAnchorKey(candidate) === comparisonAnchorKey(source))))) {
    throw Error("请先核对判断的新旧引文，保留需要的原句。");
  }
  const evidence = paragraph.evidence.map(ref => ref.comparisonCell ? { ...ref,
    comparisonCell: { ...ref.comparisonCell, snapshot: cellSnapshot(table, ref.comparisonCell) } } : ref);
  const next = { ...paragraph, evidence, text: adoptText ? latest! : paragraph.text,
    judgment: judgment && latest ? { field: judgment.field, text: latest, sourceKeys: judgmentSourceKeys(table, judgment.field) } : undefined };
  return { ...table, writingSections: table.writingSections!.map(section => section.id !== sectionId ? section : {
    ...section, paragraphs: section.paragraphs.map(item => item.id === paragraphId ? next : item),
  }) };
}

export function newWritingSection(title: string, groupIds: string[] = []): WritingSection {
  return { id: crypto.randomUUID(), title, groupIds, paragraphs: [newWritingParagraph()] };
}

export function writingParagraphSource(table: LiteratureComparison | undefined, sectionId: string, paragraphId: string) {
  return table?.writingSections?.find((section) => section.id === sectionId)?.paragraphs.find((paragraph) => paragraph.id === paragraphId);
}

export function citeSavedWritingExcerpt(table: LiteratureComparison, sectionId: string, paragraphId: string,
  ref: WritingExcerpt, savedEvidence: SavedWritingSource): LiteratureComparison {
  const paragraph = writingParagraphSource(table, sectionId, paragraphId);
  if (!paragraph) throw Error("原写作段落已移出草稿，请重新选择。");
  const key = comparisonAnchorKey(ref);
  if (paragraph.evidence.some((existing) => comparisonAnchorKey(existing) === key)) return table;
  return { ...table, writingSections: table.writingSections!.map((section) => section.id !== sectionId ? section : { ...section,
    paragraphs: section.paragraphs.map((row) => row.id !== paragraphId ? row : { ...row, evidence: [...row.evidence, { ...ref, savedEvidence }] }) }) };
}

export function writingCoverage(count: number) {
  return count ? `已引 ${count} 篇原文` : "此段原文依据待补";
}

export function writingOrigin(tableId: string, sectionId?: string, paragraphId?: string) {
  if (!sectionId) return JSON.stringify([tableId, "writing"]);
  return JSON.stringify(paragraphId ? [tableId, "writing", sectionId, paragraphId] : [tableId, "writing", sectionId]);
}

export function moveWritingItem<T extends { id: string }>(items: T[], id: string, delta: -1 | 1) {
  const from = items.findIndex((item) => item.id === id), to = from + delta;
  if (from < 0 || to < 0 || to >= items.length) return items;
  const next = items.slice();
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
