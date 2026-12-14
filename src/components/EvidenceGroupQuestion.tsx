import { useState } from "react";
import type { EvidenceGroup } from "../lib/projectLiterature";

type Props = { groups: EvidenceGroup[]; onAsk: (group: EvidenceGroup) => void };

export function EvidenceGroupQuestion({ groups, onAsk }: Props) {
  const [id, setId] = useState("");
  const available = groups.filter(item => item.evidence.length);
  const group = available.find(item => item.id === id) ?? available[0];
  if (!group) return null;
  return <details className="my-2 space-y-2">
    <summary className="cursor-pointer font-semibold">用证据组提问</summary>
    {available.length > 1 && <label className="field-label">选择证据组
      <select className="field-control w-full" value={group.id} onChange={event => setId(event.target.value)}>
        {available.map(item => <option key={item.id} value={item.id}>{item.title}（{item.evidence.length}）</option>)}
      </select>
    </label>}
    <QuestionPassages key={group.id} group={group} onAsk={onAsk} />
  </details>;
}

function QuestionPassages({ group, onAsk }: { group: EvidenceGroup; onAsk: Props["onAsk"] }) {
  const [checked, setChecked] = useState(() => new Set(group.evidence.map(ref => ref.anchor.id)));
  const selected = group.evidence.filter(ref => checked.has(ref.anchor.id));
  const papers = new Set(selected.map(item => item.paperId)).size;
  const encoder = new TextEncoder();
  const bytes = selected.reduce((sum, item) => sum + encoder.encode(item.anchor.quote).length, 0);
  const tooLong = bytes > 32 * 1024;
  return <fieldset className="min-w-0 space-y-2">
    <legend className="break-words">{group.title} · 已选 {papers} 篇 {selected.length} 段</legend>
    <div className="max-h-60 space-y-1 overflow-y-auto">
      {group.evidence.map(({ paperId, title, anchor }) => <label key={anchor.id} className="flex items-start gap-2 py-1">
        <input type="checkbox" checked={checked.has(anchor.id)} onChange={event => {
          const next = new Set(checked);
          if (event.target.checked) next.add(anchor.id);
          else next.delete(anchor.id);
          setChecked(next);
        }} />
        <span className="min-w-0 break-words">{title || paperId} · 第 {anchor.pageLabel || anchor.pageIndex + 1} 页
          {anchor.sourceKind === "ocr" && " · OCR"}
          <span className="block break-all text-xs opacity-70">版本 {anchor.documentVersionId}</span>
          <span className="block text-xs opacity-80">{anchor.quote}</span>
        </span>
      </label>)}
    </div>
    {tooLong && <p role="alert">原文超过单轮 32 KB，请减少选段。</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className="secondary-action" onClick={() =>
        setChecked(selected.length === group.evidence.length ? new Set() : new Set(group.evidence.map(ref => ref.anchor.id)))}>
        {selected.length === group.evidence.length ? "清空选择" : "全选原文"}</button>
      <button type="button" className="secondary-action" disabled={!selected.length || tooLong}
        onClick={() => onAsk({ ...group, evidence: selected })}>用所选原文准备问题</button>
    </div>
  </fieldset>;
}
