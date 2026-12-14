import { useEffect, useRef, useState } from "react";
import { getPaperDocumentSnapshot } from "../lib/desktop";
import { loadProjectReadingFile } from "../lib/projectReadingFile";
import { adoptedForQuestion, candidateLocalIds, type LiteratureCandidate, type QuestionReadingPaper,
  type ReportQuestion, type ReportQuestionDocument } from "../lib/projectLiterature";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

type Option = { key: string; materialId: string; paperId: string; title: string; label: string };

export function QuestionPaperPairPicker({ question, materials, library, state, onOpen }: {
  question: ReportQuestion; materials: LiteratureCandidate[]; library: ProjectEvidenceTarget; state: ProjectLiteratureState;
  onOpen: (target: ReportQuestionDocument) => void;
}) {
  const [leftKey, setLeftKey] = useState(""), [rightKey, setRightKey] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const latestMaterials = useRef(materials);
  latestMaterials.current = materials;
  useEffect(() => () => request.current?.abort(), [library.databaseDir, library.projectId, question.id]);
  const options = materials.filter(item => adoptedForQuestion(item, question.id)).flatMap(item =>
    candidateLocalIds(item).map((paperId, i, ids): Option => ({ key: JSON.stringify([item.id, paperId]), materialId: item.id,
      paperId, title: item.title, label: ids.length > 1 ? `${item.title} · 本地记录 ${i + 1}` : item.title })));
  const left = options.find(option => option.key === leftKey) ?? options[0];
  const others = left ? options.filter(option => option.materialId !== left.materialId && option.paperId !== left.paperId) : [];
  const right = others.find(option => option.key === rightKey) ?? others[0];
  if (!left || !right) return null;

  async function prepare(option: Option, signal: AbortSignal): Promise<QuestionReadingPaper> {
    const ref = question.evidence?.filter(e => e.paperId === option.paperId).at(-1);
    const source = { title: option.title, paperId: option.paperId, materialId: option.materialId };
    if (ref) {
      const files = await getPaperDocumentSnapshot({ ...library, paperId: option.paperId });
      signal.throwIfAborted();
      const version = files.versions.find(v => v.id === ref.anchor.documentVersionId && v.sha256 === ref.anchor.documentSha256);
      if (files.projectId !== library.projectId || files.paperId !== option.paperId || !version) {
        throw Error(`《${option.title}》的已引版本无法核对，请先打开这篇材料的原页。`);
      }
      return { ...source, versionId: version.id, anchor: ref.anchor };
    }
    const version = await loadProjectReadingFile(library, option.paperId, state, { resume: true, signal });
    if (!version) throw Error(`《${option.title}》还缺少全文，请在这篇材料下点“打开文献取证”取得 PDF。`);
    return { ...source, versionId: version.id };
  }

  async function openPair() {
    if (request.current) return;
    const operation = new AbortController();
    request.current = operation; setBusy(true); setError("");
    try {
      const [first, second] = await Promise.all([prepare(left, operation.signal), prepare(right, operation.signal)]);
      operation.signal.throwIfAborted();
      for (const selected of [first, second]) {
        const matches = latestMaterials.current.filter(p => (p.id === selected.materialId || p.aliases?.includes(selected.materialId))
          && adoptedForQuestion(p, question.id) && candidateLocalIds(p).includes(selected.paperId));
        if (matches.length !== 1) throw Error("采用的材料或本地题录已变化，请重新选择两篇论文。");
      }
      onOpen({ ...first, questionId: question.id, companion: second });
    } catch (failure) {
      if (!operation.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (request.current === operation) request.current = null;
      if (!operation.signal.aborted) setBusy(false);
    }
  }

  return <details className="space-y-2"><summary>对读已采用的论文</summary>
    <fieldset disabled={busy} className="flex flex-wrap items-end gap-2">
      <label className="field-label">左侧论文<select className="field-control max-w-64" value={left.key}
        onChange={e => { setLeftKey(e.target.value); setError(""); }}>
        {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
      <label className="field-label">右侧论文<select className="field-control max-w-64" value={right.key}
        onChange={e => { setRightKey(e.target.value); setError(""); }}>
        {others.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}</select></label>
      <button type="button" className="secondary-action" onClick={() => void openPair()}>{busy ? "正在读取两篇全文…" : "并排精读并回答问题"}</button>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </details>;
}
