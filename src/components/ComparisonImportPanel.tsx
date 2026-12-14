import { useEffect, useRef, useState } from "react";
import { getImportReviewCommitReceipt, type SideraImportCommitResult, type SideraImportReviewBatch } from "../lib/desktop";
import { reviewedComparisonRows, type ComparisonImport } from "../lib/comparisonImport";
import { verifyComparisonColumns } from "../lib/discoveryComparison";
import { addDiscoveryComparisonPapers, comparisonDiscoveryKey, fieldsForComparison } from "../lib/projectLiterature";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

type ReceiptTarget = { databaseDir: string; projectId: string; batchId: string };

async function readReceipt(target: ReceiptTarget) {
  const receipt = await getImportReviewCommitReceipt(target);
  if (receipt?.projectId !== target.projectId || receipt.batchId !== target.batchId || receipt.status !== "committed") {
    throw Error("这批题录的入库记录已变更，请重新查看审查结果。");
  }
  return receipt;
}

export function ComparisonImportPanel({ databaseDir, batch, status, link, literature, onOpen }: {
  databaseDir: string; batch: SideraImportReviewBatch; status: SideraImportReviewBatch["status"]; link: ComparisonImport;
  literature: ProjectLiteratureState; onOpen: (id: string, origin: string) => void;
}) {
  const [receipt, setReceipt] = useState<SideraImportCommitResult>();
  const [omitted, setOmitted] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [attempt, setAttempt] = useState(0);
  const sequence = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const { id: batchId, projectId } = batch;
  const table = literature.drafts.rows.get(link.tableId)?.comparison ?? literature.data?.comparisons.find((t) => t.id === link.tableId);
  const hasField = table && fieldsForComparison(table).includes(link.field);
  useEffect(() => {
    const owner = ++sequence.current;
    setReceipt(undefined); setOmitted(new Set()); setError(""); setBusy(false);
    if (status === "committed") {
      void readReceipt({ databaseDir, projectId, batchId }).then((result) => {
        if (sequence.current === owner) setReceipt(result);
      }).catch((e) => { if (sequence.current === owner) setError(e instanceof Error ? e.message : String(e)); });
    }
    return () => { sequence.current++; pending.current?.abort(); };
  }, [databaseDir, projectId, batchId, status, attempt]);
  const rows = receipt ? reviewedComparisonRows(link, receipt) : [];
  const selected = rows.filter((row) => !omitted.has(row.candidateId));
  const paperCount = new Set(selected.map((row) => row.paperId)).size;

  async function addSelected() {
    if (!receipt || !table || !hasField || !paperCount || busy || status !== "committed") return;
    const owner = ++sequence.current;
    const operation = new AbortController();
    pending.current = operation;
    setBusy(true); setError("");
    try {
      const current = await readReceipt({ databaseDir, projectId, batchId });
      if (sequence.current !== owner) return;
      if (current.commitId !== receipt.commitId) throw Error("入库记录已更新，请重读后选择。");
      const verified = reviewedComparisonRows(link, current).filter((row) => !omitted.has(row.candidateId));
      const ids = [...new Set(verified.map((row) => row.paperId))];
      if (!ids.length || verified.length !== selected.length) throw Error("所选题录的入库结果已变更，请重读后选择。");
      const columns = await verifyComparisonColumns({ databaseDir, projectId }, verified.map(row => ({
        id: row.paperId, title: row.title, discoverySources: [row.discovery],
      })), operation.signal);
      if (sequence.current !== owner) return;
      await literature.drafts.editFromSource(table, latest => {
        if (!fieldsForComparison(latest).includes(link.field)) throw Error("原比较项已移出，请重新选择。");
        if (link.pendingOriginKey && !verified.every(row => latest.pendingHits?.some(p => p.runId === link.runId && p.field === link.field
          && p.hit.id === row.discovery.resultId && p.hit.origins?.some(o => o.key === link.pendingOriginKey)) ||
          latest.papers.find(p => p.id === row.paperId)?.discoverySources?.some(s => comparisonDiscoveryKey(s) === comparisonDiscoveryKey(row.discovery)))) {
          throw Error("待审文献已移出原表，请重新选择。");
        }
        return addDiscoveryComparisonPapers(latest, columns);
      }, (_, exists) => {
        operation.signal.throwIfAborted();
        if (!exists) throw Error("原比较表已移出，请重新选择。");
      });
      if (sequence.current !== owner) return;
      const saved = literature.drafts.rows.get(table.id)?.comparison;
      if (!saved || !fieldsForComparison(saved).includes(link.field) || !verified.every((row) =>
        saved.papers.find((p) => p.id === row.paperId)?.discoverySources?.some((s) => comparisonDiscoveryKey(s) === comparisonDiscoveryKey(row.discovery)))) {
        throw Error("原比较项已变更，请返回比较表核对。");
      }
      onOpen(table.id, JSON.stringify([table.id, columns[0].id, link.field]));
    } catch (e) { if (sequence.current === owner) setError(e instanceof Error ? e.message : String(e)); }
    finally { if (pending.current === operation) pending.current = null; if (sequence.current === owner) setBusy(false); }
  }

  return <section aria-label="补查题录回到比较表" className="mini-card space-y-2">
    <strong>补查比较项 · {table?.question || "原比较表"} · {link.field}</strong>
    {status === "committed" ? <>
      {!receipt && !error && <p role="status">正在读取逐条入库结果…</p>}
      {receipt && <p className="text-sm">{rows.length} 条可用于此项比较 · 本批跳过 {receipt.items.filter((item) => item.action === "skip").length} 条</p>}
      {rows.map((row) => <label key={row.candidateId} className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={!omitted.has(row.candidateId)} disabled={busy} onChange={(e) => {
          const checked = e.target.checked;
          setOmitted((old) => { const next = new Set(old); if (checked) next.delete(row.candidateId); else next.add(row.candidateId); return next; });
        }} />{row.title} · {row.action === "merge" ? "已合并" : row.action === "keep-separate" ? "已单独入库" : "已新增"}
      </label>)}
      {rows.length > 0 && (hasField ? <button type="button" className="secondary-action" disabled={!paperCount || !literature.drafts.ready || busy}
        onClick={() => void addSelected()}>将所选 {paperCount} 篇带回比较项</button> : <p>原比较表或字段已移出课题。</p>)}
    </> : <p className="text-sm">{status === "rolled-back" ? "这批题录的入库已回滚。" : status === "discarded" ? "这批审查已放弃。"
      : `本次有 ${link.rows.length} 条来源记录。提交审查后，可选择已入库论文带回该字段。`}</p>}
    {link.rows.length < batch.counts.total && <p className="text-sm">有 {batch.counts.total - link.rows.length} 条未能匹配原检索标识，可在审查记录中核对。</p>}
    {error && <p role="alert">{error} <button type="button" className="secondary-action" onClick={() => setAttempt((n) => n + 1)}>重读入库记录</button></p>}
  </section>;
}
