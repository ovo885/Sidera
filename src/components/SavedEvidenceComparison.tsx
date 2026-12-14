import { useLayoutEffect, useRef, useState } from "react";
import { comparisonAnchorKey } from "../lib/comparisonJudgments";
import { addComparisonPapers, addReadingExcerpt, comparisonFields, fieldsForComparison,
  type ComparisonEvidence, type EvidenceContainer, type EvidenceGroup, type LiteratureComparison } from "../lib/projectLiterature";
import { fillFromTableExcerpt, sameTableParts, tableRoleLabels, tableRoles } from "../lib/tableExcerpt";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import { verifyProjectExcerpts } from "../lib/verifyWritingExcerpts";
import { workspaceComparisonTables, type ProjectLiteratureState } from "./ProjectLiteraturePanels";

export type OpenEvidenceComparison = (tableId: string, origin: string) => void;

export function SavedEvidenceComparison({ state, library, source, question, evidence, group, onCaptureSaved, preferredTableId, preferredField, onOpen }: {
  state: ProjectLiteratureState; library: ProjectEvidenceTarget; source: EvidenceContainer;
  question: string; evidence: ComparisonEvidence[]; group?: EvidenceGroup; onCaptureSaved?: (title: string) => void;
  preferredTableId?: string; preferredField?: string; onOpen: OpenEvidenceComparison;
}) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [individual, setIndividual] = useState(false);
  const [tableChoice, setTableChoice] = useState<string>(), [fieldChoice, setFieldChoice] = useState<string>();
  const [newQuestion, setNewQuestion] = useState<string>();
  const request = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => request.current?.abort(), [library.databaseDir, library.projectId, source.container, source.id]);

  if (!evidence.length) return null;
  const parts = group?.tableParts;
  const structured = !!parts?.value && !individual;
  const tables = workspaceComparisonTables(state);
  const suggested = tables.find((table) => table.id === preferredTableId) ?? tables.find((table) => table.question === question);
  const targetId = tableChoice ?? suggested?.id ?? "";
  const target = tables.find((table) => table.id === targetId);
  const fields = target ? fieldsForComparison(target) : [...comparisonFields];
  const initialField = preferredField ?? (structured ? "结果" : "");
  const field = fieldChoice ?? (fields.includes(initialField) ? initialField : fields[0]) ?? "";
  const entries = new Map(evidence.map((ref) => [comparisonAnchorKey(ref), ref]));
  const boundKeys = new Set(Object.values(parts ?? {}));
  const selected = [...entries].filter(([key]) => structured ? boundKeys.has(key) : checked.has(key)).map(([, ref]) => ref);
  const title = (newQuestion ?? question).trim();
  const canSubmit = selected.length > 0 && (!structured || selected.length === boundKeys.size)
    && fields.includes(field) && (targetId ? !!target : !!title);

  async function submit(groupOnly = false) {
    if (request.current || (groupOnly ? !onCaptureSaved || !group : !canSubmit || !state.drafts.ready)) return;
    const op = new AbortController();
    request.current = op;
    setBusy(true); setError("");
    try {
      const excerpts = await verifyProjectExcerpts(library.databaseDir, library.projectId, groupOnly ? evidence : selected, op.signal);
      let sourceId = source.id;
      if (onCaptureSaved && group) {
        const data = await state.update((current) => {
          op.signal.throwIfAborted();
          const groups = current.evidenceGroups ?? [];
          if (groups.some((g) => sameTableParts(g.tableParts, parts))) return current;
          return { ...current, evidenceGroups: [...groups, { ...group, evidence: excerpts }] };
        });
        op.signal.throwIfAborted();
        const saved = data.evidenceGroups?.find((g) => sameTableParts(g.tableParts, parts));
        if (!saved) throw Error("未找到已存的表格摘录，请重试。");
        sourceId = saved.id;
        if (groupOnly) { onCaptureSaved(saved.title); return; }
      }
      const seed: LiteratureComparison = target ?? { id: crypto.randomUUID(), question: title, papers: [], rows: {} };
      let firstAdded = "";
      await state.drafts.editFromSource(seed, (latest) => {
        if (!fieldsForComparison(latest).includes(field)) throw Error("所选对照字段已移除，请重新选择。");
        const columns = excerpts.map(({ paperId, title, doi }) => ({ id: paperId, title, doi }));
        let table = addComparisonPapers(latest, columns, "paper-id");
        if (structured && parts) return fillFromTableExcerpt(table, field, parts, excerpts);
        for (const ref of excerpts) {
          const next = addReadingExcerpt(table, field, ref);
          if (!firstAdded && next !== table) firstAdded = ref.paperId;
          table = next;
        }
        return table;
      }, (literature, tableExists) => {
        op.signal.throwIfAborted();
        if (tableExists !== !!target) throw Error("目标比较表已变化，请重新选择。");
        const sourceGroup = source.container === "group" ? literature?.evidenceGroups?.find((g) => g.id === sourceId) : undefined;
        const current = source.container === "group" ? sourceGroup : literature?.reportQuestions?.find((q) => q.id === sourceId);
        if (structured && !sameTableParts(sourceGroup?.tableParts, parts)) throw Error("表格摘录已更改，请重新核对表值与上下文。");
        const members = new Set(current?.evidence?.map(comparisonAnchorKey));
        if (excerpts.some((ref) => !members.has(comparisonAnchorKey(ref)))) throw Error("所选原文已移出这份材料，请重新选择。");
      });
      op.signal.throwIfAborted();
      setTableChoice(seed.id); setChecked(new Set());
      onOpen(seed.id, JSON.stringify([seed.id, firstAdded || excerpts[0].paperId, field]));
    } catch (failure) {
      if (!op.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      request.current = null;
      if (!op.signal.aborted) setBusy(false);
    }
  }

  const occupied = structured && selected.some((ref) => target?.rows[ref.paperId]?.[field]?.value.trim());
  return <div className="space-y-2"><div className="flex flex-wrap gap-2">
    {onCaptureSaved && <button type="button" className="secondary-action" disabled={busy} onClick={() => void submit(true)}>保存到课题证据组</button>}
    <button type="button" className="secondary-action" aria-expanded={open} disabled={busy}
      onClick={() => setOpen(!open)}>{parts?.value ? "用表格摘录填比较表" : "将原文加入比较表"}</button></div>
    {open && !state.drafts.ready && (state.drafts.loadError
      ? <button type="button" className="secondary-action" onClick={state.drafts.retry}>重试读取比较表</button>
      : <p role="status">正在读取比较表…</p>)}
    {open && state.drafts.ready && <form aria-label="从已存原文填比较表" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <fieldset className="space-y-2" disabled={busy}>
        <div className="flex flex-wrap items-end gap-2">
          <label className="field-label">目标比较表<select className="field-control" value={targetId} onChange={(e) => {
            setTableChoice(e.target.value); setFieldChoice(undefined); setError("");
          }}>
            <option value="">新建比较表</option>
            {targetId && !target && <option value={targetId} disabled>比较表已移出</option>}
            {tables.map((table) => <option key={table.id} value={table.id}>
              {table.question.trim() || table.papers[0]?.title || "未命名比较表"}（{table.papers.length} 篇）</option>)}
          </select></label>
          {!targetId && <label className="field-label">比较问题<input className="field-control" value={newQuestion ?? question}
            onChange={(e) => setNewQuestion(e.target.value)} required /></label>}
          <label className="field-label">对照字段<select className="field-control" value={field} onChange={(e) => setFieldChoice(e.target.value)}>
            {!fields.includes(field) && <option disabled value={field}>请选择字段</option>}
            {fields.map((name) => <option key={name} value={name}>{name}</option>)}
          </select></label>
        </div>
        {parts?.value && !onCaptureSaved && <label className="flex items-center gap-2">
          <input type="checkbox" checked={!individual} onChange={(e) => setIndividual(!e.target.checked)} />按表值、单位和上下文填写
        </label>}
        {structured && parts ? <>
          {!onCaptureSaved && <ul className="space-y-1 text-sm">{tableRoles.map((role) => {
            const key = parts[role], ref = key && entries.get(key);
            return key && <li key={role}><strong>{tableRoleLabels[role]}</strong> · {ref ? `第 ${ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页 · ${ref.anchor.quote}` : "原文已移出"}</li>;
          })}</ul>}
          {occupied && <p className="text-sm">此格已有内容，将保留原表述、单位和条件，补入所选出处。</p>}
        </> : <div className="max-h-64 space-y-1 overflow-y-auto">{[...entries].map(([key, ref]) => <label key={key} className="flex items-start gap-2">
          <input type="checkbox" checked={checked.has(key)} onChange={(event) => {
            const include = event.target.checked;
            setChecked((previous) => { const next = new Set(previous); if (include) next.add(key); else next.delete(key); return next; });
          }} />
          <span className="min-w-0 break-words text-sm"><strong>{ref.title || ref.paperId} · 第 {ref.anchor.pageLabel || ref.anchor.pageIndex + 1} 页</strong>
            <span className="block">{ref.anchor.quote}</span></span>
        </label>)}</div>}
        <div className="flex flex-wrap items-center gap-2">
          <button className="secondary-action" disabled={!canSubmit}>{busy ? "正在核对原文…" : "加入比较表并打开"}</button>
          <span className="text-sm text-ink/60">已选 {new Set(selected.map((ref) => ref.paperId)).size} 篇论文的 {selected.length} 条原文</span>
        </div>
      </fieldset>
    </form>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
