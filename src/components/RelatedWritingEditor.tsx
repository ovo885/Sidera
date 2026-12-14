import { useLayoutEffect, useRef, useState } from "react";
import { comparisonAnchorKey, judgmentOrigin } from "../lib/comparisonJudgments";
import { verifyProjectExcerpts, verifyWritingExcerpts } from "../lib/verifyWritingExcerpts";
import type { ComparisonEvidence, EvidenceGroup, LiteratureComparison, ProjectLiterature } from "../lib/projectLiterature";
import { addCellWritingEvidence, citeSavedWritingExcerpt, moveWritingItem, newWritingParagraph, newWritingSection, writingExcerptChoices, writingOrigin,
  describeSnapshot, replaceWritingEdition, reviewWritingSources, writingEditionChoices, writingSourceChanges, writingParagraphSource, type WritingCellSource,
  type WritingExcerptChoice, type WritingParagraph, type WritingSection } from "../lib/relatedWriting";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { SavedExcerptPicker, type SavedExcerptSearch } from "./SavedExcerptPicker";

export type WritingSearchReturn = { origin: string; search: SavedExcerptSearch };
type WritingScope = "groups" | "table" | "saved";

type Props = {
  literature: ProjectLiterature;
  table: LiteratureComparison; groups: EvidenceGroup[]; databaseDir: string; projectId: string;
  drafts: ProjectLiteratureState["drafts"];
  restoreSearch?: WritingSearchReturn;
  onOriginal: (ref: ComparisonEvidence, title: string, origin: string, search?: SavedExcerptSearch) => void;
  onSourceCell: (source: WritingCellSource) => void;
  onFocus: (origin: string) => void;
  onVerificationChange: (delta: 1 | -1) => void;
};

function ParagraphEditor({ table, drafts, paragraph, section, groups, literature, databaseDir, projectId, update, onOriginal, onSourceCell, onFocus, onVerificationChange, origin, restoreSearch }: {
  literature: ProjectLiterature;
  paragraph: WritingParagraph; section: WritingSection; groups: EvidenceGroup[]; databaseDir: string; projectId: string; origin: string;
  table: LiteratureComparison; drafts: Props["drafts"];
  update: (change: (section: WritingSection) => WritingSection) => void; onOriginal: Props["onOriginal"]; onVerificationChange: Props["onVerificationChange"];
  onSourceCell: Props["onSourceCell"];
  onFocus: Props["onFocus"];
  restoreSearch?: SavedExcerptSearch;
}) {
  const [query, setQuery] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [choosing, setChoosing] = useState(!!restoreSearch);
  const [chosenScope, setChosenScope] = useState<WritingScope | undefined>(restoreSearch ? "saved" : undefined);
  const [usingSaved, setUsingSaved] = useState(false);
  const changes = writingSourceChanges(table, paragraph);
  const untracked = paragraph.evidence.some(ref => ref.comparisonCell && !ref.comparisonCell.snapshot);
  const [reviewError, setReviewError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => pending.current?.abort(), [projectId, databaseDir, paragraph.id]);
  function edit(change: (row: WritingParagraph, latest: WritingSection) => WritingParagraph) {
    update((latest) => ({ ...latest, paragraphs: latest.paragraphs.map((row) => row.id === paragraph.id ? change(row, latest) : row) }));
  }
  const scope = chosenScope ?? (section.groupIds.length ? "groups" : table.papers.length ? "table" : "saved");
  const options = choosing && scope !== "saved" ? writingExcerptChoices(table, groups, section, paragraph, scope, query) : [];
  async function review(adoptText: boolean) {
    if (pending.current || usingSaved) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true); setReviewError("");
    onVerificationChange(1);
    try {
      if (paragraph.evidence.length) await verifyProjectExcerpts(databaseDir, projectId, paragraph.evidence, controller.signal);
      await drafts.editFromSource(table, latest => reviewWritingSources(latest, section.id, paragraph.id, paragraph, changes, adoptText),
        (_, exists) => {
          controller.signal.throwIfAborted();
          if (!exists) throw Error("写作草稿已移出当前课题。");
        });
    } catch (failure) {
      if (!controller.signal.aborted) setReviewError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      onVerificationChange(-1);
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function add({ ref, source }: WritingExcerptChoice, replace?: WritingParagraph["evidence"][number]) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller; setBusy(true); setError("");
    onVerificationChange(1);
    const complete = () => onVerificationChange(-1);
    controller.signal.addEventListener("abort", complete, { once: true });
    try {
      const [excerpt] = await verifyWritingExcerpts(databaseDir, projectId, ref.paperId, [ref], controller.signal);
      controller.signal.throwIfAborted();
      const cell = source.comparisonCell;
      if (replace) {
        await drafts.editFromSource(table, latest => replaceWritingEdition(latest, section.id, paragraph, replace, excerpt),
          (_, exists) => {
            controller.signal.throwIfAborted();
            if (!exists) throw Error("写作草稿已移出当前课题。");
          });
      } else if (cell) {
        const destination = { sectionId: section.id, paragraphId: paragraph.id };
        if (!drafts.edit(table, (latest) => addCellWritingEvidence(latest, cell, destination, [excerpt]))) {
          throw Error("请重新打开当前课题的写作段落。");
        }
      } else {
        const evidence = { ...excerpt, ...source };
        edit((row, latest) => latest.groupIds.includes(source.groupId) && !row.evidence.some((item) => comparisonAnchorKey(item) === comparisonAnchorKey(ref))
          ? { ...row, evidence: [...row.evidence, evidence] } : row);
      }
      await drafts.flush(table.id);
      controller.signal.throwIfAborted();
      const saved = writingParagraphSource(drafts.rows.get(table.id)?.comparison, section.id, paragraph.id);
      if (!saved?.evidence.some((item) => comparisonAnchorKey(item) === comparisonAnchorKey(ref))) {
        throw Error("原文来源或写作段落已变化，请重新选取。");
      }
    } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure)); }
    finally {
      pending.current = null;
      controller.signal.removeEventListener("abort", complete);
      if (!controller.signal.aborted) { complete(); setBusy(false); }
    }
  }
  return <div className="space-y-2 border-t border-line/30 py-2">
    <label className="field-label">句子或段落<textarea className="field-control w-full" rows={2} value={paragraph.text}
      data-comparison-origin={origin} data-writing-section={section.id}
      onChange={(e) => { const text = e.target.value; edit((row) => ({ ...row, text })); }} /></label>
    {changes.changed && <section className="space-y-2 border-l-2 border-amber pl-3 text-sm" aria-label="写作依据变化">
      <strong>本段依据待核对</strong>
      {changes.cells.map(({ ref, before, after, source, detached }) => <div key={comparisonAnchorKey(ref)} className="space-y-1">
        <button type="button" className="secondary-action" onClick={() => onSourceCell(source)}>{ref.title} · {source.field}</button>
        {before && <p>上次记录 · {describeSnapshot(before)}</p>}
        <p>当前记录 · {after ? describeSnapshot(after) : "原比较项已移除"}</p>
        {detached && <p>原格已移除此引用。可从下方打开原页，核对后恢复原格引用或移除本段引用。</p>}
      </div>)}
      {changes.judgment && <div className="space-y-1">
        <p>上次判断 · {changes.judgment.text}</p>
        <p>当前判断 · {changes.judgment.latest || "已移除"}</p>
        {changes.judgment.sourcesChanged && <p>判断采用的原文已变化，请核对下方的本段引用。</p>}
        {table.judgments?.[changes.judgment.field] && <button type="button" className="secondary-action"
          onClick={() => onFocus(judgmentOrigin(table.id, changes.judgment!.field))}>打开跨论文判断</button>}
      </div>}
      {!changes.cells.some(item => item.detached) && <fieldset className="flex flex-wrap gap-2" disabled={busy || usingSaved}>
        <button type="button" className="secondary-action" onClick={() => void review(false)}>已核对，保留本段</button>
        {changes.judgment?.latest && !changes.judgment.sourcesChanged && changes.judgment.latest !== paragraph.text &&
          <button type="button" className="secondary-action" onClick={() => void review(true)}>用当前判断替换本段文字</button>}
      </fieldset>}
    </section>}
    {untracked && !changes.changed && <button type="button" className="secondary-action" disabled={busy || usingSaved}
      onClick={() => void review(false)}>核对原文并记录当前比较值</button>}
    {reviewError && <p role="alert">{reviewError}</p>}
    {error && <p role="alert">{error}</p>}
    {writingEditionChoices(table, paragraph).map(({ original, source, ref, key }) => {
      const choice = { key, ref, title: original.title, source: { comparisonCell: source } };
      return <fieldset key={key} className="space-y-1 border-l-2 border-amber pl-3 text-sm" disabled={busy || usingSaved}>
        <legend>{original.title} · {source.field}有新版补证</legend>
        <p>原第 {original.anchor.pageLabel || original.anchor.pageIndex + 1} 页 · {original.anchor.quote}</p>
        <p>新第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}</p>
        <button type="button" className="secondary-action" onClick={() => onOriginal(ref, original.title, origin)}>核对新版原页</button>
        <button type="button" className="secondary-action" onClick={() => void add(choice, original)}>本段改引新版</button>
        <button type="button" className="secondary-action" onClick={() => void add(choice)}>同时引用两版</button>
        <button type="button" className="secondary-action" onClick={() => edit(row => ({ ...row,
          retainedEditions: [...new Set([...(row.retainedEditions ?? []), key])] }))}>已核对，保留原引用</button>
      </fieldset>;
    })}
    {paragraph.evidence.map((ref) => <div key={comparisonAnchorKey(ref)} className="flex flex-wrap items-center gap-2">
      <button type="button" className="secondary-action" onClick={() => onOriginal(ref, ref.title, origin)}>
        {ref.title} · 原文第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页</button>
      {ref.comparisonCell
        ? <button type="button" className="secondary-action" onClick={() => onSourceCell(ref.comparisonCell!)}>比较项 · {ref.comparisonCell.field}</button>
        : <span className="text-sm">{ref.savedEvidence ? `课题已存摘录${ref.savedEvidence.label ? ` · ${ref.savedEvidence.label}` : ""}` : ref.groupTitle}</span>}
      <span className="text-sm">{ref.anchor.quote}</span>
      {ref.savedEvidence?.noteText && <small className="text-ink/60">引用时的用途 · {ref.savedEvidence.noteText}</small>}
      <button type="button" className="secondary-action" onClick={() => edit((row) => ({ ...row,
        evidence: row.evidence.filter((item) => comparisonAnchorKey(item) !== comparisonAnchorKey(ref)) }))}>移除本段引用</button>
    </div>)}
    <details className="space-y-2" open={choosing} onToggle={(e) => setChoosing(e.currentTarget.open)}><summary>为这段选择原文（已选 {paragraph.evidence.length} 条）</summary>
      <label className="field-label">查找范围<select className="field-control" value={scope} disabled={busy || usingSaved}
        onChange={(e) => { setChosenScope(e.target.value as WritingScope); setError(""); }}>
        <option value="groups">本节证据组</option><option value="table">本表已绑定的原文</option><option value="saved">课题已存摘录</option>
      </select></label>
      {choosing && scope === "saved" && <SavedExcerptPicker literature={literature} library={{ databaseDir, projectId }} autoLoad restoreSearch={restoreSearch}
        used={paragraph.evidence} actionLabel="引用到这段" usedLabel="本段已引用" onActivity={(activity, active) => {
          if (activity === "cite") { setUsingSaved(active); onVerificationChange(active ? 1 : -1); }
        }} onOriginal={(ref, search) => onOriginal(ref, ref.title, origin, search)}
        onUse={(ref, detail, signal) => drafts.editFromSource(table, (latest) => citeSavedWritingExcerpt(latest, section.id, paragraph.id, ref, {
          id: detail.id, label: detail.label || undefined, noteText: detail.noteText || undefined,
        }), (_, exists) => {
          signal.throwIfAborted();
          if (!exists) throw Error("写作草稿已移出当前课题，请重新选择。");
        })} />}
      {scope !== "saved" && <label className="field-label">按题名、来源或原句筛选<input className="field-control" value={query} onChange={(e) => setQuery(e.target.value)} /></label>}
      {options.map((choice) => <div key={choice.key} className="space-y-1">
        <p className="text-sm">{choice.source.comparisonCell?.field ?? choice.source.groupTitle} · {choice.title} · 第 {choice.ref.anchor.pageLabel || choice.ref.anchor.pageIndex + 1} 页</p>
        <blockquote>{choice.ref.anchor.quote}</blockquote>
        <button type="button" className="secondary-action" disabled={busy} onClick={() => void add(choice)}>引用到这段</button>
        <button type="button" className="secondary-action" disabled={busy} onClick={() => onOriginal(choice.ref, choice.title, origin)}>查看原页</button>
      </div>)}
      {choosing && scope !== "saved" && !options.length && <p className="text-sm">{scope === "groups" && !section.groupIds.length
        ? "可为本节选择证据组，或到「课题已存摘录」按用途查找。" : "没有匹配的待选原文。"}</p>}
    </details>
    <button type="button" className="secondary-action" onClick={() => update((latest) => ({ ...latest,
      paragraphs: latest.paragraphs.filter((row) => row.id !== paragraph.id) }))}>移出本段</button>
    {section.paragraphs.length > 1 && ([-1, 1] as const).map((step) => <button key={step} type="button" className="secondary-action"
      disabled={(step < 0 ? section.paragraphs[0] : section.paragraphs.at(-1))?.id === paragraph.id} onClick={() => update((latest) => ({
        ...latest, paragraphs: moveWritingItem(latest.paragraphs, paragraph.id, step) }))}>{step < 0 ? "上移本段" : "下移本段"}</button>)}
  </div>;
}

export function RelatedWritingEditor({ table, groups, literature, databaseDir, projectId, drafts, onOriginal, onSourceCell, onFocus, onVerificationChange, restoreSearch }: Props) {
  const [title, setTitle] = useState("");
  const sections = table.writingSections ?? [];
  function edit(change: (latest: LiteratureComparison) => LiteratureComparison) { drafts.edit(table, change); }
  function update(id: string, change: (section: WritingSection) => WritingSection) {
    edit((latest) => ({ ...latest, writingSections: latest.writingSections?.map((section) => section.id === id ? change(section) : section) }));
  }
  return <details className="space-y-2 border-t border-line/40 py-2">
    <summary>按章节写相关工作（{sections.length}）</summary>
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
      e.preventDefault(); if (!title.trim()) return;
      const section = newWritingSection(title.trim());
      edit((latest) => ({ ...latest, writingSections: [...(latest.writingSections ?? []), section] })); setTitle("");
    }}>
      <label className="field-label">新增章节标题<input className="field-control" value={title} onChange={(e) => setTitle(e.target.value)}
        data-comparison-origin={writingOrigin(table.id)} data-writing-section="new" /></label>
      <button type="submit" className="secondary-action" disabled={!title.trim()}>添加章节</button>
    </form>
    {sections.map((section) => {
      const origin = writingOrigin(table.id, section.id);
      return <details key={section.id} className="space-y-2 border-t border-line/40 py-2">
        <summary data-comparison-origin={origin} data-writing-section={section.id}>{section.title || "未命名章节"} · {section.paragraphs.length} 段</summary>
        <label className="field-label">章节标题<input className="field-control" value={section.title} onChange={(e) => {
          const text = e.target.value; update(section.id, (current) => ({ ...current, title: text }));
        }} /></label>
        <fieldset className="space-y-1"><legend>本节使用的证据组</legend>
          {groups.map((group) => <label className="block" key={group.id}><input type="checkbox" checked={section.groupIds.includes(group.id)}
            onChange={(e) => { const checked = e.target.checked; update(section.id, (current) => ({ ...current,
              groupIds: checked ? [...new Set([...current.groupIds, group.id])] : current.groupIds.filter((id) => id !== group.id) })); }} /> {group.title}（{group.evidence.length}）</label>)}
          {!groups.length && <p className="text-sm">在“课题证据组”中保存要写入文稿的摘录。</p>}
        </fieldset>
        {section.paragraphs.map((paragraph) => {
          const origin = writingOrigin(table.id, section.id, paragraph.id);
          return <ParagraphEditor key={paragraph.id} table={table} drafts={drafts} paragraph={paragraph} section={section} literature={literature}
            groups={groups} databaseDir={databaseDir} projectId={projectId} origin={origin} restoreSearch={restoreSearch?.origin === origin ? restoreSearch.search : undefined}
            onOriginal={onOriginal} onSourceCell={onSourceCell} onFocus={onFocus} onVerificationChange={onVerificationChange} update={(change) => update(section.id, change)} />;
        })}
        <button type="button" className="secondary-action" onClick={() => {
          const paragraph = newWritingParagraph(); update(section.id, (current) => ({ ...current, paragraphs: [...current.paragraphs, paragraph] }));
        }}>添加段落</button>
        <button type="button" className="secondary-action" onClick={() => edit((latest) => ({ ...latest,
          writingSections: latest.writingSections?.filter((item) => item.id !== section.id) }))}>移出本章</button>
        {sections.length > 1 && ([-1, 1] as const).map((step) => <button key={step} type="button" className="secondary-action"
          disabled={(step < 0 ? sections[0] : sections.at(-1))?.id === section.id} onClick={() => edit((latest) => ({
            ...latest, writingSections: moveWritingItem(latest.writingSections ?? [], section.id, step) }))}>{step < 0 ? "上移本章" : "下移本章"}</button>)}
      </details>;
    })}
  </details>;
}
