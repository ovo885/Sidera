import { useState } from "react";
import { comparisonAnchorKey, judgmentEvidence, selectFieldEvidence } from "../lib/comparisonJudgments";
import { fieldsForComparison, type ComparisonEvidence, type LiteratureComparison } from "../lib/projectLiterature";
import { proposalGapCoverage, proposalGapLabels, proposalGapOrigin, type ProposalGap } from "../lib/proposalGaps";

type Props = {
  table: LiteratureComparison; edit: (change: (table: LiteratureComparison) => LiteratureComparison) => void;
  onOriginal: (ref: ComparisonEvidence, title: string, origin: string) => void;
  onSearch?: (gap: ProposalGap, origin: string) => void;
  onCompare?: (gap: ProposalGap, evidence: ComparisonEvidence[], origin: string) => void;
};

function GapItem({ gap, table, edit, onOriginal, onSearch, onCompare }: Props & { gap: ProposalGap }) {
  const [open, setOpen] = useState(false);
  const origin = proposalGapOrigin(table.id, gap.id);
  const sources = open ? judgmentEvidence(table, gap.field, gap.evidence) : undefined;
  const selection = new Set(gap.evidence.map(comparisonAnchorKey));
  function update(change: (item: ProposalGap, latest: LiteratureComparison) => ProposalGap) {
    edit((latest) => ({ ...latest, proposalGaps: latest.proposalGaps?.map((item) => item.id === gap.id ? change(item, latest) : item) }));
  }
  return <details className="space-y-2 border-t border-line/30 py-2" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary data-comparison-origin={origin} data-proposal-gap={gap.id}>{proposalGapLabels[gap.kind]} · {gap.question || "待填写问题"}</summary>
    {sources && <>
      <div className="flex flex-wrap gap-2">
        <label className="field-label">缺口类型<select className="field-control" value={gap.kind} onChange={(e) => {
          const kind = e.target.value as ProposalGap["kind"]; update((item) => ({ ...item, kind }));
        }}>{Object.entries(proposalGapLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="field-label">关联比较字段<select className="field-control" value={gap.field} onChange={(e) => {
          const field = e.target.value; update((item) => ({ ...item, field }));
        }}>{fieldsForComparison(table).map((field) => <option key={field}>{field}</option>)}</select></label>
      </div>
      {([["question", "研究问题"], ["scope", "核查范围"], ["nextStep", "下一步工作"]] as const).map(([key, label]) =>
        <label key={key} className="field-label">{label}<input className="field-control w-full" value={gap[key]}
          placeholder={key === "scope" ? `本表纳入的 ${table.papers.length} 篇文献` : undefined}
          onChange={(e) => { const value = e.target.value; update((item) => ({ ...item, [key]: value })); }} /></label>)}
      <fieldset className="space-y-1"><legend>选入开题综述的原文</legend>
        {[...sources.available].map(([key, ref]) => {
          const title = table.papers.find((paper) => paper.id === ref.paperId)?.title ?? ref.paperId;
          return <div key={key} className="flex flex-wrap items-center gap-2">
            <label><input type="checkbox" checked={selection.has(key)} onChange={(e) => {
              const checked = e.target.checked;
              update((item, latest) => ({ ...item, evidence: selectFieldEvidence(latest, item.field, item.evidence, ref, checked) }));
            }} /> {title} · 第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}</label>
            <button type="button" className="secondary-action" onClick={() => onOriginal(ref, title, origin)}>查看原文</button>
          </div>;
        })}
        <p className="text-sm text-ink/60">{proposalGapCoverage(gap.kind, sources.paperCount)}</p>
        {sources.detached.length > 0 && <button type="button" className="secondary-action" onClick={() => update((item, latest) => ({
          ...item, evidence: judgmentEvidence(latest, item.field, item.evidence).selected,
        }))}>清除已移出字段的 {sources.detached.length} 条依据</button>}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        {onSearch && <button type="button" className="secondary-action" disabled={!gap.question.trim()} onClick={() => onSearch(gap, origin)}>按这个问题补查</button>}
        {onCompare && table.papers.length >= 2 && <button type="button" className="secondary-action" onClick={() => onCompare(gap, sources.selected, origin)}>对读核对依据</button>}
        <button type="button" className="secondary-action" onClick={() => edit((latest) => ({ ...latest,
          proposalGaps: latest.proposalGaps?.filter((item) => item.id !== gap.id) }))}>移出开题清单</button>
      </div>
    </>}
  </details>;
}

export function ProposalGapsEditor(props: Props) {
  const { table, edit } = props;
  const fields = fieldsForComparison(table);
  const [question, setQuestion] = useState(""), [kind, setKind] = useState<ProposalGap["kind"]>("coverage");
  const [selectedField, setSelectedField] = useState("");
  const field = fields.includes(selectedField) ? selectedField : fields[0];
  return <details className="space-y-2 border-t border-line/40 py-2">
    <summary>开题研究缺口（{table.proposalGaps?.length ?? 0}）</summary>
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
      e.preventDefault();
      if (!question.trim() || !field) return;
      const gap: ProposalGap = { id: crypto.randomUUID(), kind, field, question: question.trim(), scope: "", nextStep: "", evidence: [] };
      edit((latest) => ({ ...latest, proposalGaps: [...(latest.proposalGaps ?? []), gap] })); setQuestion("");
    }}>
      <label className="field-label">新增研究问题<input className="field-control" value={question} onChange={(e) => setQuestion(e.target.value)} /></label>
      <label className="field-label">问题类型<select className="field-control" value={kind} onChange={(e) => setKind(e.target.value as ProposalGap["kind"])}>
        {Object.entries(proposalGapLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label className="field-label">比较字段<select className="field-control" value={field ?? ""} onChange={(e) => setSelectedField(e.target.value)}>
        {fields.map((name) => <option key={name}>{name}</option>)}</select></label>
      <button type="submit" className="secondary-action" disabled={!question.trim() || !field}>加入开题清单</button>
    </form>
    {table.proposalGaps?.map((gap) => <GapItem key={gap.id} {...props} gap={gap} />)}
  </details>;
}
