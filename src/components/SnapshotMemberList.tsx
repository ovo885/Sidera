import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getPapersByIds } from "../lib/desktop";
import { addComparisonPapers, matchingComparisonPaper, snapshotChangeLabel, snapshotComparisonOrigin,
  type ComparisonPaper, type ComparisonSnapshotSource, type SnapshotViewFocus } from "../lib/projectLiterature";
import { workspaceComparisonTables, type ProjectLiteratureState } from "./ProjectLiteraturePanels";
import { BrowsePaperReading } from "./BrowsePaperReading";
import type { Paper } from "../types";
import { snapshotReport, type SnapshotReportScope } from "../lib/snapshotReport";
import { saveProjectLiteratureReport } from "../data/researchStore";

export type SnapshotMemberChange = { id: string; title: string | null; change: "added" | "removed"; corpus: boolean };
export type SnapshotPairScope = Pick<ComparisonSnapshotSource, "before" | "after" | "oldTopic" | "newTopic">;
const perPage = 25;

export type SnapshotReportActions = { libraryKey: string; open: (id: string, origin?: string) => void; refresh: () => Promise<void> };
export function SnapshotMemberList({ rows, scope, databaseDir, projectId, literature, focus, onPaper, onComparison, report }: {
  rows: SnapshotMemberChange[]; scope: SnapshotPairScope; databaseDir: string; projectId: string; literature?: ProjectLiteratureState;
  report?: SnapshotReportActions & SnapshotReportScope;
  focus?: SnapshotViewFocus["source"]; onPaper: (id: string) => void; onComparison?: (id: string, origin?: string) => void;
}) {
  const focusIndex = focus?.memberId ? rows.findIndex((r) => r.id === focus.memberId && r.change === focus.change && (focus.corpus === undefined || r.corpus === focus.corpus)) : -1;
  const [page, setPage] = useState(Math.floor(Math.max(0, focusIndex) / perPage));
  const [selected, setSelected] = useState<Set<string>>(new Set()), [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const restored = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = restored.current;
    if (element) { element.focus({ preventScroll: true }); element.scrollIntoView({ block: "nearest" }); }
  }, [focus]);
  useEffect(() => () => request.current?.abort(), []);
  const tables = literature?.drafts.ready && literature.data ? workspaceComparisonTables(literature) : [];
  const table = tables.find((t) => t.id === choice) ?? (tables.length === 1 ? tables[0] : undefined);

  async function add(target: "table" | "report") {
    if (!selected.size || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setError("");
    try {
      const changes = rows.filter((r) => selected.has(r.id) && r.title);
      const papers: Paper[] = [];
      for (let offset = 0; offset < changes.length; offset += 100) {
        const batch = changes.slice(offset, offset + 100);
        const records = await getPapersByIds(databaseDir, projectId, batch.map((r) => r.id));
        if (controller.signal.aborted) return;
        const byId = new Map(records.filter((p) => !p.projectId || p.projectId === projectId).map((p) => [p.id, p]));
        for (const row of batch) {
          const paper = byId.get(row.id);
          if (!paper) throw Error(`当前库已找不到「${row.title}」，请取消勾选后再加入。`);
          papers.push(paper);
        }
      }
      if (!papers.length) return;
      if (target === "report") {
        if (!report) return;
        const input = snapshotReport(report.libraryKey, report, scope, rows, papers);
        const saved = await saveProjectLiteratureReport(projectId, input);
        if (controller.signal.aborted) return;
        await report.refresh();
        if (!controller.signal.aborted) report.open(saved.id);
        return;
      }
      if (!literature || !onComparison || !table) return;
      const columns: ComparisonPaper[] = papers.map((paper, i) => ({ id: paper.id, title: paper.title, doi: paper.doi,
        snapshotSources: [{ ...scope, memberId: paper.id, change: changes[i].change, corpus: changes[i].corpus }] }));
      if (!literature.drafts.edit(table, (latest) => addComparisonPapers(latest, columns))) throw Error("课题或论文库已切换，请在原课题重新选择。");
      await literature.drafts.flush(table.id);
      if (controller.signal.aborted) return;
      const saved = literature.drafts.rows.get(table.id)?.comparison;
      const member = saved && matchingComparisonPaper(saved.papers, columns[0]);
      if (!member) throw Error("保存后未找到这篇论文，请重新打开比较表核对。");
      onComparison(table.id, snapshotComparisonOrigin({ tableId: table.id, paperId: member.id, source: columns[0].snapshotSources![0] }));
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const canCompare = Boolean(onComparison && tables.length);
  const canChoose = canCompare || !!report;
  return <section className="space-y-2" aria-label="快照成员变化">
    <p>新增 {rows.filter((row) => row.change === "added").length} 篇 · 移出 {rows.filter((row) => row.change === "removed").length} 篇</p>
    {focus?.memberId && focusIndex < 0 && <p role="status">这组快照中未找到当时记录的成员变化。</p>}
    {rows.slice(page * perPage, (page + 1) * perPage).map((row) => <div className="flex flex-wrap items-center gap-2" key={row.id}
      ref={focusIndex >= 0 && rows[focusIndex].id === row.id ? restored : undefined} tabIndex={-1} data-snapshot-member={row.id}>
      {canChoose && row.title && <input type="checkbox" aria-label={`选择${row.title}`} checked={selected.has(row.id)} disabled={busy} onChange={(event) => {
        const checked = event.target.checked;
        setSelected((previous) => { const next = new Set(previous); if (checked) next.add(row.id); else next.delete(row.id); return next; });
      }} />}
      <span>{snapshotChangeLabel(row)}</span>
      {row.title ? <button type="button" className="secondary-action" onClick={() => onPaper(row.id)}>{row.title}</button> : <span>{row.id} · 当前库缺少题录</span>}
      {row.title && <BrowsePaperReading list={JSON.stringify(["snapshot-members", scope.before, scope.after, scope.oldTopic?.id, scope.newTopic?.id, row.change, row.corpus])}
        paperId={row.id} title={row.title} />}
    </div>)}
    {rows.length > perPage && <div className="flex gap-2"><button disabled={!page} onClick={() => setPage(page - 1)}>上一页</button>
      <span>{page + 1} / {Math.ceil(rows.length / perPage)}</span><button disabled={(page + 1) * perPage >= rows.length} onClick={() => setPage(page + 1)}>下一页</button></div>}
    {canChoose && selected.size > 0 && <fieldset className="flex flex-wrap items-end gap-2" disabled={busy}>
      {report && <button type="button" className="secondary-action" onClick={() => void add("report")}>用所选 {selected.size} 篇生成变化报告</button>}
      {canCompare && <><label className="field-label">目标比较表<select className="field-control max-w-64" value={table?.id ?? ""} onChange={(e) => setChoice(e.target.value)}>
        <option value="">选择比较表</option>{tables.map((t) => <option key={t.id} value={t.id}>{t.question || `未命名 · ${t.papers[0]?.title ?? "比较表"}`}</option>)}
      </select></label>
      <button type="button" className="secondary-action" disabled={!table} onClick={() => void add("table")}>将 {selected.size} 篇加入比较表</button></>}
      <button type="button" className="secondary-action" onClick={() => setSelected(new Set())}>清除勾选</button>
    </fieldset>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
