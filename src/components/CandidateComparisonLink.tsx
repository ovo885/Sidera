import { useEffect, useRef, useState } from "react";
import { getPapersByIds } from "../lib/desktop";
import { addComparisonPapers, addDiscoveryComparisonPapers, candidateLocalIds, fieldsForComparison, matchingComparisonPaper, normalizeLiteratureDoi,
  type ComparisonDiscoverySource, type ComparisonPaper, type LiteratureCandidate, type LiteratureComparison } from "../lib/projectLiterature";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

export function CandidateComparisonLink({ item, tables, drafts, library, onOpen, onSearch, discovery }: {
  item: LiteratureCandidate; tables: LiteratureComparison[]; drafts: ProjectLiteratureState["drafts"];
  library: { databaseDir: string; projectId: string };
  onOpen: (id: string, origin?: string) => void; onSearch?: (query: string) => void;
  discovery?: ComparisonDiscoverySource;
}) {
  const ids = candidateLocalIds(item);
  const [chosenPaper, setChosenPaper] = useState(""), [chosenTable, setChosenTable] = useState("");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), [item.id, library.databaseDir, library.projectId]);
  const table = tables.find((entry) => entry.id === chosenTable) ?? (tables.length === 1 ? tables[0] : undefined);
  const paperId = ids.includes(chosenPaper) ? chosenPaper : ids.length === 1 ? ids[0] : "";

  async function open() {
    if (!table || !paperId || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setError("");
    try {
      const records = await getPapersByIds(library.databaseDir, library.projectId, [paperId]);
      if (controller.signal.aborted) return;
      const paper = records.find((row) => row.id === paperId && (!row.projectId || row.projectId === library.projectId));
      if (!paper) throw Error("这条本地题录已无法打开，请重新核对题录。");
      const hitDoi = normalizeLiteratureDoi(item.doi), localDoi = normalizeLiteratureDoi(paper.doi);
      if (hitDoi && localDoi && hitDoi !== localDoi) throw Error("命中与本地题录的 DOI 有差异，请先核对题录。");
      const column: ComparisonPaper = { id: paper.id, title: paper.title, doi: paper.doi,
        ...(discovery && { discoverySources: [discovery] }) };
      if (discovery || !matchingComparisonPaper(table.papers, column)) {
        const accepted = drafts.edit(table, latest => {
          if (!discovery) return addComparisonPapers(latest, [column]);
          return fieldsForComparison(latest).includes(discovery.field) ? addDiscoveryComparisonPapers(latest, [column], [], "paper-or-doi") : latest;
        });
        if (!accepted) throw Error("课题或论文库已切换，请在原课题重新选择。");
      }
      await drafts.flush(table.id);
      if (controller.signal.aborted) return;
      const saved = drafts.rows.get(table.id)?.comparison ?? table;
      if (discovery && !fieldsForComparison(saved).includes(discovery.field)) throw Error("原比较字段已变更，请返回比较表重新选择。");
      const member = matchingComparisonPaper(saved.papers, column);
      if (!member) throw Error("比较表中的文献已变更，请重新选择。");
      const field = discovery?.field ?? fieldsForComparison(saved)[0];
      onOpen(saved.id, field ? JSON.stringify([saved.id, member.id, field]) : undefined);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (request.current === controller) request.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  if (!drafts.ready || !tables.length) return null;
  if (!ids.length) return onSearch && <button className="secondary-action" onClick={() => onSearch(item.doi || item.title)}>去检索与导入核对题录</button>;
  const member = table && paperId && matchingComparisonPaper(table.papers, { id: paperId, doi: item.doi });
  const controls = <>
    <fieldset className="flex flex-wrap items-end gap-2" disabled={busy}>
      {ids.length > 1 && <label className="field-label">本地题录<select className="field-control" value={paperId} onChange={(e) => setChosenPaper(e.target.value)}>
        <option value="">选择本地记录</option>{ids.map((id) => <option value={id} key={id}>{id}</option>)}</select></label>}
      {!discovery && <label className="field-label">目标比较表<select className="field-control max-w-64" value={table?.id ?? ""} onChange={(e) => setChosenTable(e.target.value)}>
        <option value="">选择比较表</option>{tables.map((record) => <option key={record.id} value={record.id}>
          {record.question.trim() || `未命名 · ${record.papers[0]?.title ?? "比较表"}`}
        </option>)}</select></label>}
      <button type="button" className="secondary-action" disabled={!table || !paperId}
        onClick={() => void open()}>{discovery ? `用于「${discovery.field}」比较` : member ? "打开表中这篇论文" : "加入并打开比较表"}</button>
    </fieldset>
    {error && <p role="alert">{error}</p>}
  </>;
  return discovery ? controls : <details className="space-y-2"><summary>用于已有比较表</summary>{controls}</details>;
}
