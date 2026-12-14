import { useState } from "react";
import { screeningLabels, type LiteratureCandidate } from "../lib/projectLiterature";
import { hasScreeningDecision, type Screening } from "../lib/discoveryScreening";

export function ScreenDiscoveryHits({ hits, disabled, onSave }: {
  hits: Array<{ hit: LiteratureCandidate; projectRow?: LiteratureCandidate }>;
  disabled: boolean;
  onSave: (screening: Screening, reason: string) => Promise<void>;
}) {
  const single = hits.length === 1 ? hits[0].projectRow : undefined;
  const [decision, setDecision] = useState<Screening>(single?.screening ?? "included");
  const [reason, setReason] = useState(single?.reason ?? "");
  const conflicts = hits.filter(({ projectRow }) => projectRow?.needsScreeningReview);
  const decided = hits.filter(({ projectRow }) => projectRow && hasScreeningDecision(projectRow));
  const protectedRows = hits.length > 1 && decided.length > 0;
  return <details className="space-y-2 text-sm" aria-label="筛选勾选文献">
    <summary className="cursor-pointer">记录筛选决定（{hits.length} 篇）</summary>
    <ul className="max-h-36 space-y-1 overflow-y-auto">
      {hits.map(({ hit, projectRow }) => <li key={hit.id}>
        {hit.title} · {projectRow?.needsScreeningReview ? "合并待核对" : screeningLabels[projectRow?.screening ?? "pending"]}
        {projectRow?.reason && ` · ${projectRow.reason}`}
      </li>)}
    </ul>
    {conflicts.length ? <p>有 {conflicts.length} 篇的合并决定待核对，请在课题清单中逐篇处理。</p>
      : protectedRows ? <p>其中 {decided.length} 篇已有决定或理由。请单独勾选以修改，或只选择尚未筛选的论文。</p> :
      <form onSubmit={event => { event.preventDefault(); void onSave(decision, reason.trim()); }}>
        <fieldset disabled={disabled} className="flex flex-wrap items-end gap-2">
          <label className="field-label">筛选决定<select className="field-control" value={decision}
            onChange={event => setDecision(event.target.value as Screening)}>
            {Object.entries(screeningLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
          </select></label>
          <label className="field-label grow">筛选理由<input className="field-control w-full" maxLength={500}
            placeholder={hits.length > 1 ? "对所选文献共同适用的理由" : "与当前研究问题的关系"} value={reason} onChange={event => setReason(event.target.value)} /></label>
          <button type="submit" className="secondary-action">保存筛选决定</button>
        </fieldset>
      </form>}
  </details>;
}
