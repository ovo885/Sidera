import { useEffect, useRef, useState } from "react";
import { getImportReviewCommitReceipt, getPaperDocumentSnapshot, getPapersByIds, type SideraImportReviewBatch } from "../lib/desktop";
import type { Paper } from "../types";

type ReviewedRecord = { id: string; paperId: string; sourceId: string; commitId: string };

async function committedMaterials(databaseDir: string, projectId: string, batchId: string) {
  const receipt = await getImportReviewCommitReceipt({ databaseDir, projectId, batchId });
  if (!receipt || receipt.projectId !== projectId || receipt.batchId !== batchId || receipt.status !== "committed") {
    throw Error("这批题录的提交状态已变化，请重新打开审查批次。");
  }
  return receipt.items.flatMap(item => {
    if (item.action === "skip" || !item.paperId || !item.sourceRecordId) return [];
    return [{ id: item.candidateId, paperId: item.paperId, sourceId: item.sourceRecordId, commitId: receipt.commitId }];
  });
}

export function ReviewedMaterialPanel({ databaseDir, batch, onOpen, disabled }: {
  databaseDir: string; batch: SideraImportReviewBatch; disabled: boolean;
  onOpen: (paper: Paper, sourceId: string, candidateId: string) => void;
}) {
  const { projectId, id: batchId, batchVersion } = batch;
  const [committed, setCommitted] = useState<ReviewedRecord[]>([]);
  const [choice, setChoice] = useState(""), [error, setError] = useState("");
  const [busy, setBusy] = useState(false), [attempt, setAttempt] = useState(0);
  const owner = useRef(0);
  useEffect(() => {
    const operation = ++owner.current;
    setCommitted([]); setError(""); setBusy(false);
    void committedMaterials(databaseDir, projectId, batchId).then(rows => {
      if (operation === owner.current) setCommitted(rows);
    }).catch(failure => {
      if (operation === owner.current) setError(failure instanceof Error ? failure.message : String(failure));
    });
    return () => { owner.current++; };
  }, [databaseDir, projectId, batchId, batchVersion, attempt]);
  const candidates = new Map(batch.candidates.map(row => [row.id, row]));
  const records = committed.flatMap(item => {
    const row = candidates.get(item.id);
    return row?.batchId === batchId ? [{ ...item, title: row.title }] : [];
  });
  const selected = records.find(row => row.id === choice) ?? records[0];
  async function open() {
    if (!selected || busy || disabled) return;
    const operation = ++owner.current;
    setBusy(true); setError("");
    try {
      const { paperId, sourceId } = selected;
      const [rows, papers, snapshot] = await Promise.all([
        committedMaterials(databaseDir, projectId, batchId), getPapersByIds(databaseDir, projectId, [paperId]),
        getPaperDocumentSnapshot({ databaseDir, projectId, paperId }),
      ]);
      if (operation !== owner.current) return;
      const paper = papers.find(item => item.projectId === projectId && item.id === paperId);
      if (!paper || snapshot.projectId !== projectId || snapshot.paperId !== paperId || !snapshot.sources.some(source => source.id === sourceId) ||
        !rows.some(row => row.id === selected.id && row.commitId === selected.commitId && row.paperId === paperId && row.sourceId === sourceId)) {
        throw Error("入库题录与当前全文来源不一致，请重读入库记录。");
      }
      onOpen(paper, sourceId, selected.id);
    } catch (failure) {
      if (operation === owner.current) setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (operation === owner.current) setBusy(false);
    }
  }
  if (!selected && !error) return null;
  return <fieldset disabled={disabled || busy} className="flex flex-wrap items-end gap-2 py-2" aria-label="从已入库题录获取全文">
    {records.length > 1 && <label className="field-label min-w-0 grow">已入库的文献
      <select className="field-control w-full" value={selected.id} onChange={e => setChoice(e.target.value)}>
        {records.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}
      </select>
    </label>}
    {records.length === 1 && <span className="text-sm">已入库 · {selected.title}</span>}
    {selected && <button type="button" className="primary-action" onClick={() => void open()}>{busy ? "正在核对来源…" : "获取或阅读全文"}</button>}
    {error && <p role="alert">{error} <button type="button" className="secondary-action" onClick={() => setAttempt(value => value + 1)}>重读入库记录</button></p>}
  </fieldset>;
}
