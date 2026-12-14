import { useState } from "react";
import { addGroupExcerpt, addReadingExcerpt, addRevisedCellEvidence, fieldsForComparison, type LiteratureComparison, type QuestionReadingPaper } from "../lib/projectLiterature";
import type { DocumentEvidenceAnchor, DocumentReaderState, DocumentSavedEvidence } from "../lib/documentReaderContract";
import { DocumentReaderShell, type DocumentReaderShellProps } from "./DocumentReaderShell";
import { workspaceComparisonTables, type ProjectLiteratureState } from "./ProjectLiteraturePanels";

export type ComparisonReadingSession = {
  documents: { paperId: string; title: string; versionId: string; fileLabel?: string; initialEvidenceAnchor?: DocumentEvidenceAnchor }[];
  papers: LiteratureComparison["papers"];
  tableId?: string;
  field?: string;
  origin?: string;
};

export type ComparisonCellLocation = { tableId: string; field: string; paperId: string };
export type ComparisonCellReading = ComparisonCellLocation & { sourceIds: string[] };

export async function saveComparisonExcerpt(literature: ProjectLiteratureState, table: LiteratureComparison | undefined,
  field: string, projectId: string, evidence: DocumentSavedEvidence, review?: { original: DocumentEvidenceAnchor; versionId: string }) {
  if (!table || !field || evidence.status !== "active" || evidence.projectId !== projectId || !table.papers.some((p) => p.id === evidence.paperId)
    || evidence.documentVersionId !== evidence.anchor.documentVersionId || evidence.documentSha256 !== evidence.anchor.documentSha256) {
    throw Error("请重新核对当前课题、论文版本和比较字段。");
  }
  const ref = { id: evidence.id, paperId: evidence.paperId, anchor: evidence.anchor };
  if (review) {
    await literature.drafts.editFromSource(table, latest => addRevisedCellEvidence(latest, field, review.original, review.versionId, ref),
      (_, exists) => {
        if (!exists) throw Error("原比较表已移除，请重新选择比较项。");
      });
    return;
  }
  if (!literature.drafts.edit(table, (current) => addReadingExcerpt(current, field, ref))) {
    throw Error("原文已保存在证据面板，请在当前课题重新选择比较项。");
  }
  await literature.drafts.flush(table.id);
}

type SharedReaders = Pick<DocumentReaderShellProps, "databaseDir" | "projectId" | "service" | "pdfAdapter" | "translation" | "readingMarks" | "onSaveReadingMarks" | "onNotice" | "renderTableExcerpt">;
type SectionJump = NonNullable<DocumentReaderShellProps["sectionJump"]>;

export function SectionAlignment({ onJump }: { onJump: (jump: SectionJump) => void }) {
  return <label>按章节对齐<select className="field-control" value="" onChange={e => {
    if (e.target.value) onJump({ kind: e.target.value as SectionJump["kind"], nonce: Date.now() });
  }}><option value="">选择章节</option><option value="methods">方法</option><option value="experiments">实验</option>
    <option value="results">结果</option><option value="limitations">局限</option></select></label>;
}

export function QuestionReadingWorkspace({ documents, question, backLabel, onBack, onAdd, onRemember, ...reader }: SharedReaders & {
  documents: [QuestionReadingPaper, QuestionReadingPaper]; question: string; backLabel: string; onBack: () => void;
  onAdd: (doc: QuestionReadingPaper, evidence: DocumentSavedEvidence) => Promise<void>;
  onRemember: (doc: QuestionReadingPaper, position: DocumentReaderState) => void;
}) {
  const [jump, setJump] = useState<SectionJump>();
  return <section className="project-literature-dual-reader" aria-label="问题材料对读">
    <header className="project-literature-dual-reader__toolbar flex flex-wrap items-center gap-3">
      <h1>{question}</h1><SectionAlignment onJump={setJump} />
      <button type="button" className="secondary-action" onClick={onBack}>{backLabel}</button>
    </header>
    {documents.map((doc, i) => <DocumentReaderShell key={JSON.stringify([doc.paperId, doc.versionId])} {...reader}
      paperId={doc.paperId} title={doc.title} versionId={doc.versionId} initialEvidenceAnchor={doc.anchor}
      prepareNativeTextOnOpen sectionJump={jump} evidenceSheetId={`question-reading-evidence-${i}`}
      evidenceDestination={{ label: "用作问题依据", title: `保存到「${question}」`, add: evidence => onAdd(doc, evidence) }}
      onReaderStateSaved={position => onRemember(doc, position)} backLabel={backLabel} onBack={onBack} />)}
  </section>;
}

type Props = SharedReaders & {
  session: ComparisonReadingSession;
  literature: ProjectLiteratureState;
  onReturn: (tableId?: string, origin?: string) => void;
  onOpenGroup: (groupId: string) => void;
  onReturnToGalaxy?: () => void;
  returnToSource?: { label: string; open: () => void };
  renderTableExcerptForField?: (tableId: string, field: string) => DocumentReaderShellProps["renderTableExcerpt"];
};

export function ComparisonReadingWorkspace({ session, literature, onReturn, onReturnToGalaxy, returnToSource, onOpenGroup, renderTableExcerptForField, ...reader }: Props) {
  const [pair, setPair] = useState<[number, number]>([0, 1]);
  const [sectionJump, setSectionJump] = useState<DocumentReaderShellProps["sectionJump"]>();
  const [newTable] = useState<LiteratureComparison>(() => ({
    id: crypto.randomUUID(), question: literature.data?.question ?? "", papers: session.papers, rows: {},
  }));
  const [tableId, setTableId] = useState(session.tableId ?? "");
  const [fieldName, setFieldName] = useState(session.field ?? "");
  const [lastAdded, setLastAdded] = useState<{ tableId: string; paperId: string; field: string; page: string }>();
  const [excerptTarget, setExcerptTarget] = useState<"table" | "group">("table");
  const [groupId, setGroupId] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [groupMessage, setGroupMessage] = useState<{ id: string; text: string }>();
  const groups = literature.data?.evidenceGroups ?? [];
  const group = groups.find((item) => item.id === groupId);
  const tables = workspaceComparisonTables(literature).filter((item) =>
    session.documents.every((doc) => item.papers.some((paper) => paper.id === doc.paperId)));
  const selectedTable = tables.find((item) => item.id === tableId);
  const currentNewTable = tables.find((item) => item.id === newTable.id) ?? newTable;
  const table = selectedTable ?? (tableId !== newTable.id && tables.length === 1 ? tables[0] : currentNewTable);
  const fields = fieldsForComparison(table);
  const field = fields.includes(fieldName) ? fieldName : fields[0];
  const ready = Boolean(literature.data && literature.drafts.ready);
  const heading = session.documents[pair[0]].paperId === session.documents[pair[1]].paperId ? "同篇版本对读" : "两篇论文对读";

  async function add(evidence: DocumentSavedEvidence) {
    await saveComparisonExcerpt(literature, table, field, reader.projectId, evidence);
    setLastAdded({ tableId: table.id, paperId: evidence.paperId, field, page: evidence.anchor.pageLabel || String(evidence.anchor.pageIndex + 1) });
  }

  async function createGroup() {
    const title = groupTitle.trim();
    if (!literature.data || creatingGroup || !title) return;
    setCreatingGroup(true);
    try {
      const created = { id: crypto.randomUUID(), title, note: "", evidence: [] };
      await literature.update((current) => ({ ...current, evidenceGroups: [...(current.evidenceGroups ?? []), created] }));
      setGroupId(created.id); setGroupTitle("");
    } catch (failure) {
      reader.onNotice?.(failure instanceof Error ? failure.message : String(failure), "error");
    } finally { setCreatingGroup(false); }
  }

  async function addToGroup(evidence: DocumentSavedEvidence) {
    const paper = session.papers.find((item) => item.id === evidence.paperId);
    if (!group || !paper || evidence.status !== "active" || evidence.projectId !== reader.projectId
      || evidence.documentVersionId !== evidence.anchor.documentVersionId || evidence.documentSha256 !== evidence.anchor.documentSha256) {
      throw Error("请核对当前课题的证据组和原文版本。");
    }
    let inserted = false;
    await literature.update((current) => {
      const next = addGroupExcerpt(current, group.id, { id: evidence.id, paperId: paper.id, title: paper.title, anchor: evidence.anchor });
      inserted = next !== current;
      return next;
    });
    const page = evidence.anchor.pageLabel || String(evidence.anchor.pageIndex + 1);
    setGroupMessage({ id: group.id, text: `${paper.title} · 第 ${page} 页${inserted ? "已加入本组" : "已在本组"}` });
  }
  const destination: DocumentReaderShellProps["evidenceDestination"] = excerptTarget === "group"
    ? group && { label: "加入证据组", title: `将原文加入「${group.title}」`, add: addToGroup }
    : ready && field ? { label: "加入比较表", title: `将原文加入比较表的「${field}」`, add } : undefined;

  function back() {
    const origin = lastAdded?.tableId === table.id ? JSON.stringify([table.id, lastAdded.paperId, lastAdded.field])
      : session.tableId === table.id ? session.origin : undefined;
    onReturn(tables.some((item) => item.id === table.id) ? table.id : undefined, origin);
  }

  return <section className="project-literature-dual-reader" aria-label={heading}>
    <div className="project-literature-dual-reader__toolbar flex flex-wrap items-center gap-3">
      <h1>{heading}</h1>
      {returnToSource && <button type="button" className="secondary-action" onClick={returnToSource.open}>{returnToSource.label}</button>}
      {onReturnToGalaxy && <button className="secondary-action" onClick={onReturnToGalaxy}>返回科研星图</button>}
      {session.documents.length > 2 && ([0, 1] as const).map((side) => <label key={side}>{side ? "右侧文献" : "左侧文献"}
        <select className="field-control max-w-64" value={pair[side]} onChange={(e) => {
          const index = Number(e.target.value);
          setPair((previous) => side === 0 ? [index, previous[1]] : [previous[0], index]);
          setSectionJump(undefined);
        }}>{session.documents.map((p, i) => <option key={p.versionId} value={i} disabled={pair[1 - side] === i}>{p.title}{p.fileLabel && ` · ${p.fileLabel}`}</option>)}</select></label>)}
      <SectionAlignment onJump={setSectionJump} />
      {literature.data && <label>选段保存到<select className="field-control" value={excerptTarget} onChange={(e) => {
        const next = e.target.value === "group" ? "group" : "table";
        setExcerptTarget(next);
        if (next === "group" && !groupId && groups.length) setGroupId(groups[0].id);
      }}><option value="table">比较表</option><option value="group">课题证据组</option></select></label>}
      {excerptTarget === "group" && literature.data && <>
        <label>证据组<select className="field-control max-w-64" value={group?.id ?? ""} disabled={creatingGroup}
          onChange={(e) => setGroupId(e.target.value)}>
          {groups.map((item) => <option key={item.id} value={item.id}>{item.title}（{item.evidence.length}）</option>)}
          <option value="">新建证据组</option>
        </select></label>
        {group ? <button type="button" className="secondary-action" onClick={() => onOpenGroup(group.id)}>查看本组证据</button>
          : <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); void createGroup(); }}>
            <label>研究问题或用途<input className="field-control" value={groupTitle} onChange={(e) => setGroupTitle(e.target.value)} maxLength={200} /></label>
            <button className="secondary-action" disabled={!groupTitle.trim() || creatingGroup}>创建证据组</button></form>}
        {group && groupMessage?.id === group.id && <small role="status">{groupMessage.text}</small>}
      </>}
      {excerptTarget === "table" && ready && <>
        <label>比较表<select className="field-control max-w-64" value={table.id} onChange={(e) => setTableId(e.target.value)}>
          {tables.map((item) => <option key={item.id} value={item.id}>{item.question.trim() || `未命名 · ${item.papers[0]?.title}`}</option>)}
          {!tables.some((item) => item.id === newTable.id) && <option value={newTable.id}>用本次文献新建比较表</option>}
        </select></label>
        <label>对照字段<select className="field-control max-w-52" value={field ?? ""} onChange={(e) => setFieldName(e.target.value)}>
          {!fields.length && <option value="">请在比较表设置字段</option>}
          {fields.map((name) => <option key={name}>{name}</option>)}
        </select></label>
      </>}
      {literature.drafts.loadError && <button className="secondary-action" onClick={literature.drafts.retry}>重新读取比较表</button>}
      {excerptTarget === "table" && lastAdded?.tableId === table.id && <small role="status">{table.papers.find((p) => p.id === lastAdded.paperId)?.title} · 第 {lastAdded.page} 页已加入「{lastAdded.field}」</small>}
      <button type="button" className="secondary-action" onClick={back}>返回批量分析</button>
    </div>
    {pair.map((slot, side) => {
      const doc = session.documents[slot];
      return <DocumentReaderShell key={JSON.stringify([doc.paperId, doc.versionId])} {...reader} {...doc} prepareNativeTextOnOpen={Boolean(destination)} evidenceSheetId={`literature-dual-evidence-${side}`}
        sectionJump={sectionJump} evidenceDestination={destination} renderTableExcerpt={renderTableExcerptForField?.(table.id, field)}
        onBack={returnToSource?.open ?? back} backLabel={returnToSource?.label} />;
    })}
  </section>;
}
