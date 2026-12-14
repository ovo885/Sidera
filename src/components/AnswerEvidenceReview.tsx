import { useMemo, useState } from "react";
import { answerEvidenceReview } from "../lib/answerEvidenceReview";
import type { SideraAnswerEntityReference, SideraAssistantMessage } from "../lib/sideraFocus";
import "./AnswerEvidenceReview.css";

type Reference = SideraAnswerEntityReference;

export function AnswerEvidenceReview({ message, onDocument, onAbstract, onSave, destination }: {
  message: SideraAssistantMessage;
  onDocument?: (ref: Reference) => void; onAbstract?: (ref: Reference) => void;
  onSave?: (ref: Reference, useDestination: boolean) => Promise<boolean>; destination?: string;
}) {
  const rows = useMemo(() => answerEvidenceReview(message), [message]);
  const [saving, setSaving] = useState<number>();
  const [notice, setNotice] = useState<{ index: number; text: string }>();
  if (!rows.length) return null;
  const differences = new Set(rows.flatMap(row => row.claims.filter(claim => claim.missing.length).map(claim => claim.text)));
  async function save(ref: Reference, index: number, useDestination: boolean) {
    if (!onSave || saving !== undefined) return;
    setSaving(index); setNotice(undefined);
    try {
      const saved = await onSave(ref, useDestination);
      setNotice({ index, text: saved ? useDestination ? "已用于当前研究问题或比较项" : "原文已保存到课题证据" : "请稍后重试" });
    } catch (error) {
      setNotice({ index, text: error instanceof Error ? error.message : String(error) });
    } finally { setSaving(undefined); }
  }
  return <details className="answer-evidence-review">
    <summary>核对回答与原文（{rows.length}）{differences.size > 0 && <span> · {differences.size} 句数值待核对</span>}</summary>
    {rows.map(({ index, reference, label, text, values, claims }) => {
      const document = reference.kind === "document-anchor";
      const open = document ? onDocument : onAbstract;
      return <section key={index}>
        <strong>[{index}] {label}</strong>
        {claims.map((claim, i) => <div key={i}>
          <p>回答 · {claim.text}</p>
          {claim.matched.length > 0 && <p>本条原文中找到 · {claim.matched.join("、")}</p>}
          {claim.partial && <p className="answer-evidence-review__difference">本句还有引用缺少可核对的原文。</p>}
          {claim.missing.length > 0 && <p className="answer-evidence-review__difference">
            请核对数值、单位和范围 · {claim.missing.join("、")}
          </p>}
        </div>)}
        <blockquote>{text}</blockquote>
        {values.size > 0 && <p>原文数值 · {[...values.values()].join("、")}</p>}
        <div className="answer-evidence-review__actions">
          {open && <button type="button" onClick={() => open(reference)}>{document ? "打开原页" : "核对馆藏摘要"}</button>}
          {onSave && document && <button type="button" disabled={saving !== undefined}
            onClick={() => void save(reference, index, false)}>{saving === index ? "正在核对…" : "保存引用原文"}</button>}
          {onSave && document && destination && <button type="button" disabled={saving !== undefined}
            onClick={() => void save(reference, index, true)}>{destination}</button>}
        </div>
        {notice?.index === index && <p role="status">{notice.text}</p>}
      </section>;
    })}
  </details>;
}
