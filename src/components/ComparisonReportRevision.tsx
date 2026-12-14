import { useEffect, useRef, useState } from "react";
import { getResearchRestoreRevision, reviewComparisonClaim, saveProjectLiteratureReport, saveWritingReportRevision } from "../data/researchStore";
import { comparisonEvidenceKey, comparisonReportEntries, comparisonRevisionChoices, reportEditionUpdates, reviseReportLine, revisionEvidenceField } from "../lib/comparisonReportText";
import { getDocumentPageText } from "../lib/desktop";
import { validateDocumentEvidenceText } from "../lib/documentEvidenceNavigation";
import { comparisonAnchorKey } from "../lib/comparisonJudgments";
import { reproductionFields } from "../lib/comparisonCells";
import { abstractExcerptKey, reportAbstractLinks } from "../lib/comparisonAbstracts";
import { fieldsForComparison, type ComparisonEvidence, type LiteratureComparison } from "../lib/projectLiterature";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import type { ResearchReport } from "../types";
import { verifyProjectExcerpts } from "../lib/verifyWritingExcerpts";
import type { WritingParagraph } from "../lib/relatedWriting";
import { WritingBasisDiff } from "./WritingBasisDiff";
import { ReportComparisonAdditions } from "./ReportComparisonAdditions";
import { compareQuantities, researchQuantities } from "../lib/researchQuantities";

function ParagraphQuantities({ text, evidence, onQuestion }: {
  text: string; evidence: { label: string; quote: string }[]; onQuestion?: (question: string) => void;
}) {
  // Generated comparison rows can put the unit in a separate, labelled field after the material label.
  const prose = text.replace(/(?<=\d)(?:（[^（）]{1,18}）)? · 单位 /gu, " ");
  const quantities = researchQuantities(prose);
  if (!quantities.size) return null;
  const sources = evidence.map(({ label, quote }) => ({ label, values: researchQuantities(quote) }));
  const values = compareQuantities(quantities, sources);
  const missing = values.filter(value => !value.matches.length).map(value => value.value);
  return <details className="space-y-1 text-sm">
    <summary>核对本段数值（{values.length}）{missing.length > 0 && <span className="text-amber"> · {missing.length} 项待核对</span>}</summary>
    {values.map(({ value, matches }, index) => <p key={index}>
      {value} · {matches.length ? `见${matches.join("、")}` : "请核对单位、范围和适用条件"}
    </p>)}
    {sources.filter(source => source.values.size).map(source => <p key={source.label} className="text-ink/65">
      {source.label}原文 · {[...source.values.values()].join("、")}
    </p>)}
    {!evidence.length && <p>本段还没有可核对的全文或摘要引用。</p>}
    {!!missing.length && onQuestion && <button type="button" className="secondary-action"
      onClick={() => onQuestion(`请核对本段的${missing.join("、")}，确认原文位置、单位和适用条件。`.slice(0, 1000))}>
      将数值疑问记到课题</button>}
  </details>;
}

export function ComparisonReportRevision({ report, comparison: savedComparison, drafts, databaseDir, refresh, onRevision, onOpen, onOpenAbstract, onQuestion, onWritingSource, onComparisonCell, onGapSource, onJudgmentSource, onReproductionEvidence }: { report: ResearchReport;
  comparison?: LiteratureComparison; databaseDir?: string;
  drafts: ProjectLiteratureState["drafts"]; onReproductionEvidence: (paperId: string, field: string) => void;
  refresh: () => Promise<void>; onRevision: (id: string) => void; onOpen: (index: number, origin: string) => void;
  onOpenAbstract: (index: number) => void;
  onQuestion?: (line: number, excerpt: string, question?: string) => void; onWritingSource?: (sectionId: string, paragraphId: string) => void;
  onComparisonCell?: (paperId: string, field: string) => void; onGapSource?: (gapId: string) => void; onJudgmentSource?: (field: string) => void }) {
  const [choice, setChoice] = useState<number | null>(null), [edit, setEdit] = useState("");
  const [chosenSources, setChosenSources] = useState<Record<number, string>>({});
  const [additionalKeys, setAdditionalKeys] = useState<string[]>([]);
  const [syncPassage, setSyncPassage] = useState<WritingParagraph>();
  const [abstractAdditions, setAbstractAdditions] = useState<string[]>([]), [abstractRemovals, setAbstractRemovals] = useState<number[]>([]);
  const saving = useRef<AbortController | null>(null);
  useEffect(() => () => saving.current?.abort(), []);
  const [notes, setNotes] = useState<Record<string, string>>({}), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const snapshot = report.literatureComparison;
  if (!snapshot?.citations) return null;
  const comparison = drafts.rows.get(snapshot.comparisonId)?.comparison ?? savedComparison;
  const entries = comparisonReportEntries(report, comparison);
  const editions = new Map(comparison && reportEditionUpdates(report, comparison, entries).map(row => [row.line, row.choices]));
  const changedParagraphs = entries.filter(entry => entry.writingUpdate).length;
  const abstracts = reportAbstractLinks(report);
  const sourceFields = comparison && new Set(fieldsForComparison(comparison));
  const sourcePapers = new Set(comparison?.papers.map((paper) => paper.id));
  async function openChecklistItem(paperId: string, field: string) {
    if (!comparison || !drafts.ready || saving.current || !reproductionFields.includes(field)) return;
    const op = new AbortController();
    saving.current = op; setBusy(true); setError("");
    try {
      await drafts.flush(comparison.id);
      op.signal.throwIfAborted();
      const table = drafts.rows.get(comparison.id)?.comparison ?? comparison;
      if (!table.papers.some((p) => p.id === paperId)) throw Error("这篇论文已移出原比较表。");
      if (!fieldsForComparison(table).includes(field)) {
        await drafts.editFromSource(table, (latest) => {
          if (!latest.papers.some((p) => p.id === paperId)) throw Error("这篇论文已移出原比较表。");
          const fields = fieldsForComparison(latest);
          return fields.includes(field) ? latest : { ...latest, fields: [...fields, field] };
        }, (_, exists) => {
          op.signal.throwIfAborted();
          if (!exists) throw Error("这份复现清单的比较表已移出课题。");
        });
      }
      op.signal.throwIfAborted();
      onReproductionEvidence(paperId, field);
    } catch (failure) {
      if (!op.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      saving.current = null;
      if (!op.signal.aborted) setBusy(false);
    }
  }
  async function update(key: string, patch: Parameters<typeof reviewComparisonClaim>[2]) {
    setBusy(true); setError("");
    try { await reviewComparisonClaim(report.id, key, patch); await refresh(); }
    catch (failure) { setError(String(failure)); } finally { setBusy(false); }
  }
  function reviewControls(key: string, number: string, locationLabel: string) {
    const review = snapshot?.claimReviews?.[key];
    return <>
      <label><input type="checkbox" checked={!!review?.location} onChange={e => void update(key, { location: e.target.checked })} /> {locationLabel}</label>
      <label className="field-label">判断依据<select className="field-control" value={review?.support ?? "pending"}
        onChange={e => void update(key, { support: e.target.value as "pending" | "supported" | "insufficient" })}>
        <option value="pending">待复核</option><option value="supported">原文支持判断</option><option value="insufficient">原文支持不足</option></select></label>
      <input className="field-control" aria-label={`${number} 的复核说明`} value={notes[key] ?? review?.note ?? ""}
        placeholder="复核说明" onChange={e => setNotes({ ...notes, [key]: e.target.value })} />
      <button className="secondary-action" disabled={notes[key] === undefined || notes[key] === review?.note} onClick={() => void update(key, { note: notes[key] })}>保存说明</button>
    </>;
  }
  async function revise() {
    const entry = entries.find((item) => item.line === choice);
    const projectId = report.projectId;
    if (!entry || !projectId || !snapshot || saving.current) return;
    const controller = new AbortController();
    saving.current = controller;
    setBusy(true); setError("");
    try {
      const restoreRevision = getResearchRestoreRevision();
      if (comparison) await drafts.flush(snapshot.comparisonId);
      controller.signal.throwIfAborted();
      if (syncPassage) {
        if (!databaseDir || !drafts.ready || !entry.writingUpdate ||
          JSON.stringify(entry.writingUpdate.passage) !== JSON.stringify(syncPassage)) throw Error("写作段落已变化，请重新核对。");
        const verified = syncPassage.evidence.length
          ? await verifyProjectExcerpts(databaseDir, projectId, syncPassage.evidence, controller.signal) : [];
        const next = await saveWritingReportRevision(projectId, snapshot.libraryKey, report.id, entry.line,
          edit, syncPassage, verified, restoreRevision, controller.signal);
        await refresh();
        if (!controller.signal.aborted) onRevision(next.id);
        return;
      }
      const replacements = new Map<number, ComparisonEvidence>();
      const removals = new Set<number>();
      async function verify(selected?: ComparisonEvidence) {
        if (!selected || !databaseDir || !projectId) throw Error("所选证据已变化，请重新打开比较表确认。");
        controller.signal.throwIfAborted();
        const page = await getDocumentPageText({ databaseDir, projectId, paperId: selected.paperId,
          versionId: selected.anchor.documentVersionId, pageIndex: selected.anchor.pageIndex });
        const anchor = await validateDocumentEvidenceText(selected.anchor, page);
        controller.signal.throwIfAborted();
        return { ...selected, anchor };
      }
      for (const citation of entry.citations) {
        const key = chosenSources[citation.offset];
        if (!key) continue;
        if (entry.writing && key === "remove") { removals.add(citation.offset); continue; }
        const ref = snapshot.references[citation.referenceIndex];
        const selected = comparisonRevisionChoices(comparison, ref, revisionEvidenceField(entry, ref), entry.writing).find((item) => item.key === key)?.evidence;
        replacements.set(citation.offset, await verify(selected));
      }
      const evidence = [];
      const selectedKeys = new Set([...replacements.values()].map(comparisonAnchorKey));
      if (selectedKeys.size !== replacements.size) throw Error("同一处新版原文已用于替换本段另一条引用，请重新选择。");
      for (const key of additionalKeys) evidence.push(await verify(entry.additionalEvidence.find((item) => comparisonEvidenceKey(item) === key)));
      controller.signal.throwIfAborted();
      const addedAbstracts = entry.additionalAbstracts.filter(ref => abstractAdditions.includes(abstractExcerptKey(ref)));
      if (addedAbstracts.length !== abstractAdditions.length) throw Error("待补摘要引用已更改，请重新选择。");
      const changedAbstracts = !!(addedAbstracts.length || abstractRemovals.length);
      const kept = abstracts.filter(link => link.line === entry.line && !abstractRemovals.includes(link.referenceIndex)).map(link => link.referenceIndex);
      const revision = reviseReportLine(report, entry.line, edit, replacements, comparison ? { table: comparison, evidence,
        ...(changedAbstracts && { abstractIndicesToKeep: kept, abstractAdditions: addedAbstracts }) } : undefined, removals);
      const addedPaperIds = [...evidence, ...addedAbstracts].map(ref => ref.paperId);
      const appendix = report.questionAppendix;
      const bodyPaperIds = entry.writing ? [...new Set(revision.literatureComparison.citations.map((c) => revision.literatureComparison.references[c.referenceIndex].paperId))]
        : [...new Set([...(appendix?.bodyPaperIds ?? report.paperIds), ...addedPaperIds])];
      const next = await saveProjectLiteratureReport(projectId, { topic: report.topic, mode: "revised", discipline: report.discipline,
        paperIds: [...new Set([...bodyPaperIds, ...(appendix?.answers.flatMap((answer) => answer.evidence.map((ref) => ref.paperId)) ?? [])])],
        questionAppendix: appendix && { ...appendix, bodyPaperIds },
        snapshotId: report.snapshotId, metrics: report.metrics, parentReportId: report.id, ...revision },
      { parent: report, table: comparison, revision: restoreRevision, signal: controller.signal });
      await refresh();
      if (!controller.signal.aborted) onRevision(next.id);
    } catch (failure) { if (!controller.signal.aborted) setError(String(failure)); }
    finally { saving.current = null; if (!controller.signal.aborted) setBusy(false); }
  }
  return <>
    <ReportComparisonAdditions report={report} table={comparison} drafts={drafts} databaseDir={databaseDir}
      refresh={refresh} onRevision={onRevision} onComparisonCell={onComparisonCell} />
    <details className="space-y-2 border-t border-line/40 py-2"><summary>逐条复核与段落修订{changedParagraphs > 0 && ` · ${changedParagraphs} 段写作依据或文字有变化`}</summary>
    {error && <p role="alert">{error}</p>}
    {entries.map((entry) => {
      const item = entry.paperId && entry.field && sourcePapers.has(entry.paperId) ? { paperId: entry.paperId, field: entry.field } : undefined;
      const updateSource = entry.writingUpdate;
      const citedAbstracts = abstracts.filter(link => link.line === entry.line);
      const evidence = new Map<string, string>();
      for (const { referenceIndex } of entry.citations) {
        const ref = snapshot.references[referenceIndex];
        if (ref) evidence.set(`依据 ${referenceIndex + 1}`, ref.anchor.quote);
      }
      for (const link of citedAbstracts) evidence.set(`摘要依据 ${link.referenceIndex + 1}`, link.reference.quote);
      return <div key={entry.line} className="space-y-1 border-t border-line/30 py-2">
      <strong tabIndex={-1} data-report-origin={`paragraph-${entry.line}`}>{entry.text}</strong> {entry.coverage && <span className="text-xs text-ink/60">{entry.coverage}</span>} <button className="secondary-action" data-report-origin={`revise-${entry.line}`} disabled={busy} onClick={() => {
        setChoice(entry.line); setEdit(entry.text); setSyncPassage(undefined); setChosenSources({}); setAdditionalKeys([]); setAbstractAdditions([]); setAbstractRemovals([]); setError("");
      }}>修订此段</button>
      {editions.has(entry.line) && <span className="text-sm"> · 可核对新版补证</span>}
      <ParagraphQuantities text={entry.text} evidence={[...evidence].map(([label, quote]) => ({ label, quote }))}
        onQuestion={onQuestion && (question => onQuestion(entry.line, entry.text, question))} />
      {onQuestion && <button className="secondary-action" disabled={busy} onClick={() => onQuestion(entry.line, entry.text, entry.gapQuestion)}>
        {entry.gapId ? "将缺口转为课题问题" : "记下这段的待补问题"}</button>}
      {item && (entry.reproductionItem && !entry.citations.length
        ? <button type="button" className="secondary-action" disabled={busy || !drafts.ready} onClick={() => void openChecklistItem(item.paperId, item.field)}>
          {sourceFields?.has(item.field) ? "核对这项复现材料" : "添加此字段并核对原文"}</button>
        : onComparisonCell && sourceFields?.has(item.field) && <button type="button" className="secondary-action" disabled={busy}
          onClick={() => onComparisonCell(item.paperId, item.field)}>打开原比较项</button>)}
      {entry.crossPaper && entry.field && comparison?.judgments?.[entry.field] && onJudgmentSource &&
        <button type="button" className="secondary-action" disabled={busy} onClick={() => onJudgmentSource(entry.field!)}>打开原跨论文判断</button>}
      {!!entry.writing?.groupTitles.length && <p className="text-sm text-ink/60">证据组 · {entry.writing.groupTitles.join("、")}</p>}
      {entry.writing && onWritingSource && comparison?.writingSections?.some((section) => section.id === entry.writing!.sectionId
        && section.paragraphs.some((row) => row.id === entry.writing!.paragraphId)) && <button type="button" className="secondary-action"
          onClick={() => onWritingSource(entry.writing!.sectionId, entry.writing!.paragraphId)}>打开原写作段落</button>}
      {updateSource && <section aria-label="报告段落依据变化" className="space-y-2 border-l-2 border-amber pl-3 text-sm">
        <strong>{updateSource.pending.changed || updateSource.missingBaseline ? "请先在原写作段落核对比较依据" : "写作草稿有更新"}</strong>
        <WritingBasisDiff changes={updateSource} labels={["报告", "草稿"]} references={[...snapshot.references, ...updateSource.passage.evidence]} />
        {updateSource.pending.cells.map(({ ref, source, detached }) =>
          <p key={comparisonAnchorKey(ref)}>{ref.title} · {source.field} · {detached ? "原格引用已移除" : "比较值或条件待核对"}</p>)}
        {updateSource.pending.judgment && <p>当前跨论文判断 · {updateSource.pending.judgment.latest || "已移除"}</p>}
        {updateSource.added.map(ref => <p key={comparisonAnchorKey(ref)}>草稿新增 · {ref.title} · 第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}</p>)}
        {updateSource.removed.map(ref => <p key={comparisonAnchorKey(ref)}>草稿移除 · {ref.title} · 第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}</p>)}
        {!updateSource.sourceText && <p>原段落正文已清空，请在写作草稿补充正文。</p>}
      </section>}
      {entry.gapId && onGapSource && comparison?.proposalGaps?.some((gap) => gap.id === entry.gapId) && <button type="button" className="secondary-action"
        onClick={() => onGapSource(entry.gapId!)}>打开原开题问题</button>}
      {entry.citations.map(({ offset: at, referenceIndex }) => {
        const key = `claim-${at}`, ref = snapshot.references[referenceIndex];
        if (!ref) return null;
        const attribution = entry.writing?.attributions?.find((source) => source.anchorKey === comparisonAnchorKey(ref));
        const cell = entry.crossPaper && entry.field
          ? { tableId: snapshot.comparisonId, paperId: ref.paperId, field: revisionEvidenceField(entry, ref)! }
          : attribution?.comparisonCell;
        return <fieldset key={key} disabled={busy} className="flex flex-wrap items-end gap-2">
          <button className="secondary-action" data-report-origin={`check-${at}`} onClick={() => onOpen(referenceIndex, `check-${at}`)}>
            依据 {referenceIndex + 1} · {(entry.crossPaper || entry.gapId || entry.writing) && `${ref.title} · `}第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页</button>
          {attribution?.savedEvidence && <p className="text-sm">课题已存摘录{attribution.savedEvidence.label && ` · ${attribution.savedEvidence.label}`}
            {attribution.savedEvidence.noteText && <span className="block">引用时的用途 · {attribution.savedEvidence.noteText}</span>}</p>}
          {cell?.tableId === snapshot.comparisonId && cell.paperId === ref.paperId && (onComparisonCell && sourcePapers.has(cell.paperId) && sourceFields?.has(cell.field)
            ? <button type="button" className="secondary-action" onClick={() => onComparisonCell(cell.paperId, cell.field)}>原比较项 · {cell.field}</button>
            : <span className="text-sm">原比较项 · {cell.field}</span>)}
          {reviewControls(key, `依据 ${referenceIndex + 1}`, "已核对版本与位置")}
        </fieldset>;
      })}
      {citedAbstracts.map(link => <fieldset key={link.origin} disabled={busy} className="flex flex-wrap items-end gap-2">
        <button type="button" className="secondary-action" data-report-origin={link.checkOrigin} onClick={() => onOpenAbstract(link.referenceIndex)}>摘要依据 {link.referenceIndex + 1}</button>
        {reviewControls(link.origin, `摘要依据 ${link.referenceIndex + 1}`, "已核对来源与摘要原句")}
      </fieldset>)}
      {choice === entry.line && <fieldset className="space-y-2" disabled={busy}><label className="field-label">修订后的段落<textarea className="field-control w-full" value={edit} onChange={(e) => setEdit(e.target.value)} /></label>
        {editions.get(entry.line)?.map(({ offset, referenceIndex, original, ref, field }) => {
          const key = comparisonEvidenceKey(ref);
          const chosen = chosenSources[offset] === key;
          return <div key={JSON.stringify([offset, key])} className="space-y-1 border-l-2 border-amber pl-3 text-sm">
            <strong>{original.title} · {field} · 依据 {referenceIndex + 1}</strong>
            <p>原第 {original.anchor.pageLabel || original.anchor.pageIndex + 1} 页 · {original.anchor.quote}</p>
            <p>新第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}</p>
            <button type="button" className="secondary-action" aria-pressed={chosen}
              onClick={() => {
                setChosenSources(current => ({ ...current, [offset]: chosen ? "" : key }));
                setAdditionalKeys(keys => keys.filter(item => item !== key));
              }}>{chosen ? "撤销本次替换" : `用新版替换依据 ${referenceIndex + 1}`}</button>
            <button type="button" className="secondary-action" disabled={chosen || additionalKeys.includes(key)}
              onClick={() => void update(`claim-${offset}`, { retainAgainst: comparisonAnchorKey(ref) })}>已核对，保留原引用</button>
          </div>;
        })}
        {entry.comparisonText && <div><p>{entry.comparisonText}</p><button type="button" className="secondary-action"
          disabled={edit === entry.comparisonText} onClick={() => setEdit(entry.comparisonText!)}>{entry.writing ? "采用章节草稿中的表述" : entry.gapId ? "采用开题清单中的表述" : entry.paperId ? "采用比较项的新表述" : "采用比较表中的判断"}</button></div>}
        {updateSource && !updateSource.pending.changed && !updateSource.missingBaseline && updateSource.sourceText &&
          <label className="block text-sm"><input type="checkbox" checked={!!syncPassage} disabled={!drafts.ready}
            onChange={event => setSyncPassage(event.target.checked ? updateSource.passage : undefined)} /> 按草稿同步本段比较依据和全部 {updateSource.passage.evidence.length} 条引用，保留上方编辑的文字</label>}
        {!syncPassage && entry.citations.map(({ offset: at, referenceIndex }) => {
          const ref = snapshot.references[referenceIndex];
          if (!ref) return null;
          const choices = comparisonRevisionChoices(comparison, ref, revisionEvidenceField(entry, ref), entry.writing);
          if (!choices.length && !entry.writing) return null;
          const selected = choices.find((candidate) => candidate.key === chosenSources[at]);
          return <div key={at}><label className="field-label">依据 {referenceIndex + 1} · 替换引用
            <select className="field-control" value={chosenSources[at] ?? ""} onChange={(e) => {
              const next = e.target.value;
              setChosenSources({ ...chosenSources, [at]: next });
              setAdditionalKeys(keys => keys.filter(item => item !== next));
            }}>
              <option value="">保留原版本 · 第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页</option>
              {entry.writing && <option value="remove">从本段移除这条引用</option>}
              {choices.map(({ key, field, evidence }) => <option key={key} value={key}>
                {field} · 第 {evidence.anchor.pageLabel || evidence.anchor.pageIndex + 1} 页 · {evidence.anchor.quote}
              </option>)}
            </select></label>
            {selected && <p className="text-xs">所选版本 {selected.evidence.anchor.documentVersionId}</p>}
          </div>;
        })}
        {!syncPassage && entry.additionalEvidence.length > 0 && <fieldset className="space-y-1"><legend>从「{entry.field}」补充原文引用</legend>
          {entry.additionalEvidence.map((ref) => <label key={comparisonEvidenceKey(ref)} className="block">
            <input type="checkbox" disabled={Object.values(chosenSources).includes(comparisonEvidenceKey(ref))}
              checked={additionalKeys.includes(comparisonEvidenceKey(ref))} onChange={(e) => {
              const checked = e.target.checked;
              const key = comparisonEvidenceKey(ref);
              setAdditionalKeys((keys) => checked ? [...keys, key] : keys.filter((other) => other !== key));
            }} /> {(entry.crossPaper || entry.gapId || entry.writing) && `${ref.title ?? comparison?.papers.find((p) => p.id === ref.paperId)?.title ?? ref.paperId} · `}第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}
            <small className="block text-ink/60">版本 {ref.anchor.documentVersionId}</small>
          </label>)}
        </fieldset>}
        {comparison && (entry.additionalAbstracts.length > 0 || abstracts.some(link => link.line === entry.line)) && <fieldset className="space-y-1">
          <legend>本段采用的摘要原句</legend>
          {abstracts.filter(link => link.line === entry.line).map(link => <label key={link.origin} className="block">
            <input type="checkbox" checked={!abstractRemovals.includes(link.referenceIndex)} onChange={e => setAbstractRemovals(e.target.checked
              ? abstractRemovals.filter(i => i !== link.referenceIndex) : [...abstractRemovals, link.referenceIndex])} /> {link.reference.quote}</label>)}
          {entry.additionalAbstracts.map(ref => { const key = abstractExcerptKey(ref); return <label key={key} className="block">
            <input type="checkbox" checked={abstractAdditions.includes(key)} onChange={e => setAbstractAdditions(e.target.checked
              ? [...abstractAdditions, key] : abstractAdditions.filter(id => id !== key))} /> {ref.quote}
            <small className="block">{ref.source} · {ref.recordId || ref.originKey}</small></label>; })}
        </fieldset>}
        <button className="primary-action" disabled={!edit.trim() || (!!syncPassage && !updateSource) || (!syncPassage && edit.trim() === entry.text.trim() && !Object.values(chosenSources).some(Boolean)
          && !additionalKeys.length && !abstractRemovals.length && !abstractAdditions.length)} onClick={() => void revise()}>保存为新版本</button>
        <button className="secondary-action" onClick={() => setChoice(null)}>取消修订</button></fieldset>}
    </div>; })}
    </details>
  </>;
}
