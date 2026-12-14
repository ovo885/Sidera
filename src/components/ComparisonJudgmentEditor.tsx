import { useLayoutEffect, useRef, useState } from "react";
import { changeJudgment, comparabilityLabels, comparisonAnchorKey, emptyJudgment, judgmentCoverage,
  comparisonConditionRows, includeJudgmentSources, judgmentDraftText, judgmentEvidence, judgmentOrigin,
  revisedCellExcerpts, selectJudgmentEvidence, type ComparisonJudgment } from "../lib/comparisonJudgments";
import { reproductionFields } from "../lib/comparisonCells";
import { comparisonMaterialLabel, fieldsForComparison, type ComparisonEvidence, type LiteratureComparison } from "../lib/projectLiterature";
import { addJudgmentParagraph, judgmentParagraphText, writingOrigin } from "../lib/relatedWriting";
import { verifyProjectExcerpts } from "../lib/verifyWritingExcerpts";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

type OpenCell = (paperId: string, field: string) => void;

function JudgmentPair({ table, refs, onCompare }: {
  table: LiteratureComparison; refs: ComparisonEvidence[]; onCompare: (pair: ComparisonEvidence[]) => void;
}) {
  const [leftKey, setLeftKey] = useState(""), [rightKey, setRightKey] = useState("");
  const left = refs.find((ref) => comparisonAnchorKey(ref) === leftKey) ?? refs[0];
  const rightOptions = refs.filter((ref) => ref.paperId !== left.paperId);
  const right = rightOptions.find((ref) => comparisonAnchorKey(ref) === rightKey) ?? rightOptions[0];
  const option = (ref: ComparisonEvidence) => <option key={comparisonAnchorKey(ref)} value={comparisonAnchorKey(ref)}>
    {table.papers.find((paper) => paper.id === ref.paperId)?.title ?? ref.paperId} · 第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}
  </option>;
  return <div className="flex flex-wrap items-end gap-2">
    {refs.length > 2 && <>
      <label className="field-label">左侧原文<select className="field-control max-w-64" value={comparisonAnchorKey(left)}
        onChange={(e) => setLeftKey(e.target.value)}>{refs.map(option)}</select></label>
      <label className="field-label">右侧原文<select className="field-control max-w-64" value={comparisonAnchorKey(right)}
        onChange={(e) => setRightKey(e.target.value)}>{rightOptions.map(option)}</select></label>
    </>}
    <button type="button" className="secondary-action" onClick={() => onCompare([left, right])}>并排核对已选原文</button>
  </div>;
}

function ConditionsTable({ table, fields, onCell }: { table: LiteratureComparison; fields: string[]; onCell: OpenCell }) {
  const rows = comparisonConditionRows(table, fields);
  const differences = rows.filter(row => row.groups.size > 1 || row.missing.length);
  const [differencesOnly, setDifferencesOnly] = useState(false);
  return <div className="space-y-2">
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={differencesOnly} onChange={event => setDifferencesOnly(event.target.checked)} />
      只看差异和缺项（{differences.length}/{rows.length}）
    </label>
    {differencesOnly && !differences.length && <p className="text-sm">当前核对项填写的文字相同。</p>}
    {differencesOnly && differences.map(row => <div key={JSON.stringify([row.field, row.part])} className="space-y-1 text-sm">
      <strong>{row.label}</strong>
      {[...row.groups].map(([value, members]) => <div key={value} className="flex flex-wrap items-baseline gap-2">
        <span className="break-words">{value}</span>
        {members.map(index => <button key={table.papers[index].id} type="button" className="text-left underline decoration-dotted underline-offset-2"
          onClick={() => onCell(table.papers[index].id, row.field)}>{table.papers[index].title}</button>)}
      </div>)}
      {row.missing.map(index => {
        const paper = table.papers[index], material = row.cells[index]?.material;
        const reason = material === "missing" ? "所读材料未提供" : material === "experiment" ? "仅有本课题实测" : "待核对";
        return <button key={paper.id} type="button" className="block text-left text-amber underline decoration-dotted underline-offset-2"
          onClick={() => onCell(paper.id, row.field)}>{paper.title} · {reason}</button>;
      })}
    </div>)}
    {!differencesOnly && <div className="overflow-x-auto"><table className="w-full border-collapse text-left text-sm" aria-label="论文条件对照">
    <thead><tr><th scope="col" className="p-2">核对项</th>
      {table.papers.map((paper) => <th scope="col" key={paper.id} className="min-w-36 p-2">{paper.title}</th>)}</tr></thead>
    <tbody>{rows.map(({ field, part, label, coverage, cells }) => <tr key={JSON.stringify([field, part])} className="border-t border-line/30">
      <th scope="row" className="p-2 align-top">{label}{coverage && <small className="block font-normal text-ink/60">{coverage}</small>}</th>
      {cells.map((cell, index) => <td key={table.papers[index].id} className="p-2 align-top">
        <button type="button" className="text-left underline decoration-dotted underline-offset-2"
          aria-label={`${table.papers[index].title} · ${label} · 打开比较项`} onClick={() => onCell(table.papers[index].id, field)}>
          {cell?.[part]?.trim() || (cell?.material === "missing" ? "所读材料未提供" : "待填写")}
        </button>
        {cell?.material && <small className="block text-ink/60">{comparisonMaterialLabel(cell)}</small>}
      </td>)}
    </tr>)}</tbody>
    </table></div>}
  </div>;
}

type WritingTarget = {
  databaseDir: string;
  projectId: string;
  drafts: ProjectLiteratureState["drafts"];
  onVerificationChange: (delta: 1 | -1) => void;
  open: (origin: string) => void;
};

function JudgmentWriting({ table, field, writing }: { table: LiteratureComparison; field: string; writing: WritingTarget }) {
  const [sectionId, setSectionId] = useState("");
  const [title, setTitle] = useState(`${field}比较`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => request.current?.abort(), [writing.databaseDir, writing.projectId, table.id, field]);

  async function write() {
    if (request.current) return;
    const operation = new AbortController();
    request.current = operation;
    setError(""); setBusy(true);
    const { signal } = operation;
    const sources = judgmentEvidence(table, field);
    const destination = { sectionId: sectionId || crypto.randomUUID(), paragraphId: crypto.randomUUID(),
      newSectionTitle: sectionId ? undefined : title.trim(), newParagraphText: judgmentParagraphText(table, field) };
    writing.onVerificationChange(1);
    try {
      const verified = await verifyProjectExcerpts(writing.databaseDir, writing.projectId, sources.selected, signal);
      await writing.drafts.editFromSource(table, latest => addJudgmentParagraph(latest, field, destination, verified, sources.evidenceFields),
        (_, exists) => {
          signal.throwIfAborted();
          if (!exists) throw Error("比较表已移出课题，请重新选择。");
        });
      if (!signal.aborted) writing.open(writingOrigin(table.id, destination.sectionId, destination.paragraphId));
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      writing.onVerificationChange(-1);
      request.current = null;
      if (!signal.aborted) setBusy(false);
    }
  }
  return <details className="space-y-2">
    <summary>将判断写入相关工作</summary>
    <fieldset className="flex flex-wrap items-end gap-2" disabled={busy}>
      <label className="field-label">写入章节<select className="field-control" value={sectionId} onChange={event => setSectionId(event.target.value)}>
        <option value="">新建章节</option>
        {table.writingSections?.map(section => <option key={section.id} value={section.id}>{section.title || "未命名章节"}</option>)}
      </select></label>
      {!sectionId && <label className="field-label">新章节标题<input className="field-control" maxLength={200} value={title}
        onChange={event => setTitle(event.target.value)} /></label>}
      <button className="secondary-action" type="button" disabled={!sectionId && !title.trim()} onClick={() => void write()}>
        {busy ? "正在核对各篇原文…" : "带引用新建段落"}</button>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </details>;
}

export function ComparisonJudgmentEditor({ table, field, edit, onOriginal, onCell, onCompare, writing }: {
  table: LiteratureComparison; field: string;
  edit: (change: (latest: LiteratureComparison) => LiteratureComparison) => void;
  onOriginal: (ref: ComparisonEvidence, title: string, origin: string) => void;
  onCell: OpenCell; onCompare?: (refs: ComparisonEvidence[], origin: string) => void;
  writing: WritingTarget;
}) {
  const [open, setOpen] = useState(false);
  const entry = table.judgments?.[field] ?? emptyJudgment;
  const origin = judgmentOrigin(table.id, field);
  const sources = open ? judgmentEvidence(table, field) : undefined;
  const protocolFields = open ? fieldsForComparison(table).filter(name => name !== field &&
    reproductionFields.includes(name) && !sources?.byField.has(name)) : [];
  const draft = sources && sources.paperCount > 1 ? judgmentDraftText(table, field) : "";
  const selected = new Set(entry.evidence.map(comparisonAnchorKey));
  function update(change: (previous: ComparisonJudgment, latest: LiteratureComparison) => ComparisonJudgment) {
    edit((latest) => changeJudgment(latest, field, change));
  }
  function includeField(name: string, checked: boolean) {
    update((previous, latest) => {
      if (!fieldsForComparison(latest).includes(name) || (!checked && Object.values(previous.evidenceFields ?? {}).includes(name))) return previous;
      const chosen = new Set(previous.contextFields);
      if (checked) chosen.add(name); else chosen.delete(name);
      return { ...previous, contextFields: [...chosen] };
    });
  }
  function choose(sourceField: string, ref: ComparisonEvidence, checked: boolean) {
    update((previous, latest) => selectJudgmentEvidence(latest, field, sourceField, previous, ref, checked));
  }
  return <details className="space-y-2 border-b border-line/30 pb-2" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer text-sm" data-comparison-origin={origin} aria-label={`${field}的跨论文判断`}>
      {entry.assessment || entry.text ? `跨论文判断 · ${comparabilityLabels[entry.assessment]}` : "写跨论文判断"}
    </summary>
    {sources && <div className="space-y-3 rounded border border-line/40 p-3">
      <fieldset className="flex flex-wrap gap-2"><legend>同时核对的字段</legend>
        {protocolFields.length > 0 && <button type="button" className="secondary-action" onClick={() => update((previous, latest) => {
          const fields = fieldsForComparison(latest);
          return { ...previous, contextFields: [...new Set([...(previous.contextFields ?? []), ...protocolFields.filter(name => fields.includes(name))])] };
        })}>加入常用实验条件</button>}
        {fieldsForComparison(table).filter((name) => name !== field).map((name) => {
          const inUse = Object.values(entry.evidenceFields ?? {}).includes(name);
          return <label key={name} title={inUse ? "此判断已采用该字段的原文，可先取消引用。" : undefined}>
            <input type="checkbox" checked={sources.byField.has(name)} disabled={inUse}
              onChange={(e) => includeField(name, e.target.checked)} /> {name}</label>;
        })}
      </fieldset>
      <ConditionsTable table={table} fields={[...sources.byField.keys()]} onCell={onCell} />
      <label className="field-label">可比性<select aria-label={`${field}的可比性`} className="field-control" value={entry.assessment}
        onChange={(e) => { const assessment = e.target.value as ComparisonJudgment["assessment"]; update((old) => ({ ...old, assessment })); }}>
        {Object.entries(comparabilityLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
      </select></label>
      <label className="field-label">综合判断与适用条件<textarea className="field-control w-full" rows={2} value={entry.text}
        onChange={(e) => { const text = e.target.value; update((old) => ({ ...old, text })); }} /></label>
      <fieldset className="space-y-2"><legend>选入这条判断的原文</legend>
        {[...sources.byField].map(([name, refs]) => <div className="border-t border-line/30 pt-2" key={name}>
          <strong>{name}</strong>
          {[...refs.keys()].some(key => !selected.has(key)) && <button type="button" className="secondary-action ml-2"
            onClick={() => update((previous, latest) => includeJudgmentSources(latest, field, name, previous))}>选入本项原文</button>}
          {[...refs].map(([key, ref]) => {
            const paperTitle = table.papers.find((paper) => paper.id === ref.paperId)?.title ?? ref.paperId;
            const chosenField = selected.has(key) ? entry.evidenceFields?.[key] ?? field : undefined;
            const cell = table.rows[ref.paperId]?.[name];
            const alternatives = chosenField === name ? revisedCellExcerpts(cell, ref).filter(next => !selected.has(comparisonAnchorKey(next))) : [];
            return <div className="flex flex-wrap items-center gap-2" key={key}>
              <label title={chosenField && chosenField !== name ? `已选用「${chosenField}」中的同一原文` : undefined}>
                <input type="checkbox" checked={chosenField === name} disabled={!!chosenField && chosenField !== name}
                  onChange={(e) => choose(name, ref, e.target.checked)} /> {paperTitle} · {cell?.editionLinks?.some(link => link.revised === key) && "新版补证 · "}第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}</label>
              <button type="button" className="secondary-action" onClick={() => onOriginal(ref, paperTitle, origin)}>查看原文</button>
              {alternatives.map(next => <button type="button" className="secondary-action" key={comparisonAnchorKey(next)}
                title={next.anchor.quote} onClick={() => update((previous, latest) => {
                  const current = latest.rows[ref.paperId]?.[name];
                  if (!previous.evidence.some(item => comparisonAnchorKey(item) === key) || (previous.evidenceFields?.[key] ?? field) !== name ||
                    !revisedCellExcerpts(current, ref).some(item => comparisonAnchorKey(item) === comparisonAnchorKey(next))) return previous;
                  const added = selectJudgmentEvidence(latest, field, name, previous, next, true);
                  return added === previous ? previous : selectJudgmentEvidence(latest, field, name, added, ref, false);
                })}>改引新版第 {next.anchor.pageLabel || next.anchor.pageIndex + 1} 页</button>)}
            </div>;
          })}
          {!refs.size && <p className="text-xs text-ink/60">此字段尚无原文证据。</p>}
        </div>)}
      </fieldset>
      {sources.detached.map((ref) => <div className="flex flex-wrap items-center gap-2" key={comparisonAnchorKey(ref)}>
        <span>已从该字段移除 · {table.papers.find((paper) => paper.id === ref.paperId)?.title || ref.title || ref.paperId} · 第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}</span>
        <button type="button" className="secondary-action" onClick={() => choose(entry.evidenceFields?.[comparisonAnchorKey(ref)] ?? field, ref, false)}>清除这项选择</button>
      </div>)}
      <p role="status" className="text-xs text-ink/60">{judgmentCoverage(sources.paperCount, sources.detached.length)}</p>
      {onCompare && sources.paperCount >= 2 && <JudgmentPair table={table} refs={sources.selected} onCompare={(pair) => onCompare(pair, origin)} />}
      {draft && <details className="space-y-2">
        <summary>按已选全文依据整理对照</summary>
        <p className="whitespace-pre-wrap break-words text-sm">{draft}</p>
        <button type="button" className="secondary-action" disabled={entry.text.includes(draft)} onClick={() => update((previous, latest) => {
          if (previous.text.includes(draft) || judgmentDraftText(latest, field) !== draft) return previous;
          return { ...previous, text: [previous.text.trimEnd(), draft].filter(Boolean).join("\n") };
        })}>{entry.text.trim() ? "追加到判断" : "填入判断"}</button>
      </details>}
      {sources.paperCount >= 2 && !sources.detached.length && entry.text.trim() &&
        <JudgmentWriting table={table} field={field} writing={writing} />}
    </div>}
  </details>;
}
