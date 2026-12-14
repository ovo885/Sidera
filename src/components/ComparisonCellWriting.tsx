import { useLayoutEffect, useRef, useState } from "react";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { comparisonAnchorKey } from "../lib/comparisonJudgments";
import { addCellGapEvidence, proposalGapLabels, proposalGapOrigin, type ProposalGap } from "../lib/proposalGaps";
import type { ComparisonEvidence, LiteratureComparison } from "../lib/projectLiterature";
import { addCellWritingEvidence, writingOrigin, writingParagraphSource, type CellWritingDestination } from "../lib/relatedWriting";
import { verifyWritingExcerpts } from "../lib/verifyWritingExcerpts";

type Props = {
  table: LiteratureComparison; paperId: string; field: string; databaseDir: string; projectId: string;
  drafts: ProjectLiteratureState["drafts"];
  onOpenDestination: (purpose: "related" | "proposal", origin: string) => void;
  onVerificationChange: (delta: 1 | -1) => void;
};

export function ComparisonCellWriting({ table, paperId, field, databaseDir, projectId, drafts, onOpenDestination, onVerificationChange }: Props) {
  const sections = table.writingSections ?? [];
  const options = new Map((table.rows[paperId]?.[field]?.evidence ?? [])
    .filter((ref) => ref.paperId === paperId && ref.anchor.quote.trim()).map((ref) => [comparisonAnchorKey(ref), ref]));
  const [keys, setKeys] = useState(() => new Set(options.size === 1 ? options.keys() : []));
  const [sectionId, setSectionId] = useState("");
  const [paragraphId, setParagraphId] = useState("");
  const [title, setTitle] = useState(field);
  const [purpose, setPurpose] = useState<"related" | "proposal">("related");
  const [gapId, setGapId] = useState("");
  const [question, setQuestion] = useState("");
  const [kind, setKind] = useState<ProposalGap["kind"]>("coverage");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const operation = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => operation.current?.abort(), [databaseDir, projectId, table.id, paperId, field]);
  const section = sections.find((item) => item.id === sectionId);
  const paragraph = section?.paragraphs.find((row) => row.id === paragraphId);
  const eligibleGaps = (table.proposalGaps ?? []).filter((gap) => gap.field === field);
  const selected = [...options].filter(([key]) => keys.has(key)).map(([, ref]) => ref);
  if (!options.size) return null;

  async function cite(refs: ComparisonEvidence[]) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    const complete = () => onVerificationChange(-1);
    controller.signal.addEventListener("abort", complete, { once: true });
    onVerificationChange(1);
    setBusy(true);
    setError("");
    try {
      const excerpts = await verifyWritingExcerpts(databaseDir, projectId, paperId, refs, controller.signal);
      controller.signal.throwIfAborted();
      let edit: (latest: LiteratureComparison) => LiteratureComparison;
      let readEvidence: (latest?: LiteratureComparison) => ComparisonEvidence[] | undefined;
      let origin: string;
      if (purpose === "proposal") {
        const id = gapId || crypto.randomUUID();
        const newGap = gapId ? undefined : { kind, question };
        edit = (latest) => addCellGapEvidence(latest, paperId, field, id, excerpts, newGap);
        readEvidence = (latest) => latest?.proposalGaps?.find((gap) => gap.id === id && gap.field === field)?.evidence;
        origin = proposalGapOrigin(table.id, id);
      } else {
        if ((sectionId && !section) || (paragraphId && !paragraph)) throw Error("所选章节或段落已变化，请重新选择。");
        const destination: CellWritingDestination = {
          sectionId: section?.id ?? crypto.randomUUID(), paragraphId: paragraph?.id ?? crypto.randomUUID(),
          newSectionTitle: section ? undefined : title.trim(),
          newParagraphText: paragraph ? undefined : table.rows[paperId]?.[field]?.value.trim() ?? "",
        };
        edit = (latest) => addCellWritingEvidence(latest, { tableId: table.id, paperId, field }, destination, excerpts);
        readEvidence = (latest) => writingParagraphSource(latest, destination.sectionId, destination.paragraphId)?.evidence;
        origin = writingOrigin(table.id, destination.sectionId, destination.paragraphId);
      }
      if (!drafts.edit(table, edit)) throw Error("请重新打开当前课题的比较表。");
      await drafts.flush(table.id);
      controller.signal.throwIfAborted();
      const savedKeys = new Set(readEvidence(drafts.rows.get(table.id)?.comparison)?.map(comparisonAnchorKey));
      if (!excerpts.every((ref) => savedKeys.has(comparisonAnchorKey(ref)))) throw Error("原格或目标条目已变化，请重新选择原文。");
      onOpenDestination(purpose, origin);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      operation.current = null;
      controller.signal.removeEventListener("abort", complete);
      if (!controller.signal.aborted) { complete(); setBusy(false); }
    }
  }

  return <details className="space-y-2 py-2">
    <summary>用本格原文写作</summary>
    <fieldset className="space-y-2" disabled={busy}>
      <legend>选用原文</legend>
      {[...options].map(([key, ref]) => <label key={key} className="block text-sm">
        <input type="checkbox" checked={keys.has(key)} onChange={(event) => {
          const checked = event.target.checked;
          setKeys((previous) => {
            const next = new Set(previous);
            if (checked) next.add(key);
            else next.delete(key);
            return next;
          });
        }} /> 第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · {ref.anchor.quote}
      </label>)}
      <label className="field-label">原文用途<select className="field-control" value={purpose} onChange={(event) => {
        setPurpose(event.target.value as "related" | "proposal"); setError("");
      }}><option value="related">相关工作段落</option><option value="proposal">开题研究缺口</option></select></label>
      {purpose === "proposal" ? <>
        {!!eligibleGaps.length && <label className="field-label">目标问题<select className="field-control" value={gapId} onChange={(e) => setGapId(e.target.value)}>
          <option value="">新增问题</option>
          {eligibleGaps.map((gap) => <option key={gap.id} value={gap.id}>{gap.question || "待填写问题"}</option>)}
        </select></label>}
        {!gapId && <>
          <label className="field-label">研究问题<input className="field-control" value={question} onChange={(e) => setQuestion(e.target.value)} /></label>
          <label className="field-label">缺口类型<select className="field-control" value={kind} onChange={(e) => setKind(e.target.value as ProposalGap["kind"])}>
            {Object.entries(proposalGapLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select></label>
        </>}
      </> : <>
        {!!sections.length && <label className="field-label">写入章节<select className="field-control" value={sectionId} onChange={(event) => {
          setSectionId(event.target.value); setParagraphId(""); setError("");
        }}>
          <option value="">新建章节</option>
          {sections.map((item, index) => <option key={item.id} value={item.id}>{item.title || `第 ${index + 1} 章`}</option>)}
        </select></label>}
        {sectionId ? <label className="field-label">目标段落<select className="field-control" value={paragraphId}
          onChange={(event) => { setParagraphId(event.target.value); setError(""); }}>
          <option value="">新增段落</option>
          {section?.paragraphs.map((row, index) => <option key={row.id} value={row.id}>第 {index + 1} 段 · {row.text.trim().slice(0, 45) || "待撰写"}</option>)}
        </select></label> : <label className="field-label">新章节标题<input className="field-control" value={title}
          onChange={(event) => setTitle(event.target.value)} /></label>}
      </>}
      {error && <p role="alert">{error}</p>}
      <button type="button" className="secondary-action" disabled={!selected.length || (purpose === "proposal"
        ? !gapId && !question.trim() : !sectionId && !title.trim())}
        onClick={() => void cite(selected)}>{busy ? "正在核对原页…" : purpose === "proposal" ? "加入开题问题" : paragraph ? "加入所选段落" : "引用并新建段落"}</button>
    </fieldset>
  </details>;
}
