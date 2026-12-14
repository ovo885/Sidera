import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getPapersByIds } from "../lib/desktop";
import { loadReadingListPapers } from "../lib/projectReadingFile";
import { addLocalPapersToReadingList } from "../lib/projectLiterature";
import type { App17GalaxyPaperPoint, Paper } from "../types";
import { BrowsePaperReading, useBrowseReadingReturn } from "./BrowsePaperReading";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

const pageSize = 30;

export function GalaxyLiteratureList({ points, databaseDir, projectId, literature, page, changePage, picked, togglePaper, compare, openPaper, savePaper, openReadingList }: {
  points: App17GalaxyPaperPoint[];
  databaseDir?: string;
  projectId: string;
  literature: ProjectLiteratureState;
  page: number;
  changePage: (page: number) => void;
  picked: string[];
  togglePaper: (id: string) => void;
  compare: (readNow: boolean) => void;
  openPaper: (paper: Pick<Paper, "id" | "title" | "field">) => void;
  savePaper?: (id: string) => void;
  openReadingList: (candidateId: string) => void;
}) {
  const pageCount = Math.ceil(points.length / pageSize);
  const currentPage = Math.min(page, Math.max(pageCount - 1, 0));
  const visible = useMemo(() => points.slice(currentPage * pageSize, (currentPage + 1) * pageSize), [points, currentPage]);
  const [loaded, setLoaded] = useState<{ visible: typeof visible; rows: Map<string, Paper>; error?: string }>();
  const [retry, setRetry] = useState(0);
  const readingReturn = useBrowseReadingReturn("galaxy-list");
  const [missingOrigin, setMissingOrigin] = useState<{ points: typeof points; title: string }>();
  const returnNotice = missingOrigin?.points === points ? `《${missingOrigin.title}》已不在当前筛选结果中。` : "";
  const notice = useRef<HTMLParagraphElement>(null);
  const saving = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ message: string; candidateId?: string }>();
  const [saveError, setSaveError] = useState("");
  useLayoutEffect(() => () => saving.current?.abort(), [databaseDir, projectId]);

  async function queuePicked() {
    if (saving.current || !literature.data || !picked.length) return;
    const request = new AbortController();
    saving.current = request;
    setBusy(true); setReceipt(undefined); setSaveError("");
    try {
      const records = await loadReadingListPapers(databaseDir, projectId, picked, request.signal);
      let result: typeof receipt;
      await literature.update((current) => {
        request.signal.throwIfAborted();
        const { data, receipt } = addLocalPapersToReadingList(current, records);
        result = receipt;
        return data;
      });
      if (!request.signal.aborted) setReceipt(result);
    } catch (failure) {
      if (!request.signal.aborted) setSaveError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      saving.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    let live = true;
    const ids = [...new Set(visible.flatMap((p) => [p.rawPaperId, p.scopedPaperId]))];
    getPapersByIds(databaseDir, projectId, ids).then((rows) => {
      if (live) setLoaded({ visible, rows: new Map(rows.map((row) => [row.id, row])) });
    }).catch((error) => {
      if (live) setLoaded({ visible, rows: new Map(), error: String(error) });
    });
    return () => { live = false; };
  }, [databaseDir, projectId, visible, retry]);

  const result = loaded?.visible === visible ? loaded : undefined;
  useLayoutEffect(() => {
    if (!readingReturn) return;
    const { origin } = readingReturn;
    const index = points.findIndex((point) => point.rawPaperId === origin.paperId || point.scopedPaperId === origin.paperId);
    if (index >= 0 && Math.floor(index / pageSize) !== currentPage) {
      changePage(Math.floor(index / pageSize));
    } else if (index < 0 || (result && !result.error && !result.rows.has(origin.paperId))) {
      setMissingOrigin({ points, title: origin.title });
      readingReturn.restored();
    }
  }, [readingReturn, result, points, currentPage, changePage]);
  useLayoutEffect(() => {
    if (returnNotice) notice.current?.focus();
  }, [returnNotice]);
  return <section className="absolute inset-0 z-10 overflow-auto bg-surface p-4" aria-label="星图文献列表">
    {returnNotice && <p ref={notice} tabIndex={-1} role="status">{returnNotice}</p>}
    <div className="flex flex-wrap items-center gap-3"><strong>{points.length} 篇文献</strong>
      <button type="button" className="secondary-action" disabled={!literature.data || !picked.length || busy} onClick={() => void queuePicked()}>
        {busy ? "正在加入待读…" : `加入课题待读（${picked.length}）`}</button>
      <button type="button" className="primary-action" disabled={picked.length < 2 || busy} onClick={() => compare(true)}>并排精读（{picked.length}）</button>
      <button type="button" className="secondary-action" disabled={picked.length < 2 || busy} onClick={() => compare(false)}>送去批量分析（{picked.length}）</button></div>
    {receipt && <div className="flex flex-wrap items-center gap-2"><span role="status">{receipt.message}</span>
      {receipt.candidateId && <button type="button" className="secondary-action" onClick={() => openReadingList(receipt.candidateId!)}>查看课题待读</button>}</div>}
    {saveError && <p role="alert">{saveError}</p>}
    {visible.length > 0 && !result && <p role="status">正在读取本页题录…</p>}
    {result?.error && <p role="alert">读取本页题录失败。{result.error}
      <button className="secondary-action" onClick={() => { setLoaded(undefined); setRetry((n) => n + 1); }}>重读本页</button></p>}
    {result && !result.error && visible.map((p) => {
      const record = result.rows.get(p.rawPaperId) ?? result.rows.get(p.scopedPaperId);
      return <div key={p.rawPaperId} className="flex flex-wrap items-center gap-2 border-b border-line/30 py-2">
        <label><input type="checkbox" disabled={!record || busy} checked={Boolean(record && picked.includes(record.id))}
          onChange={() => { if (record) { setReceipt(undefined); setSaveError(""); togglePaper(record.id); } }} /> {record?.title ?? `${p.rawPaperId}（题录不可用）`}</label>
        <span>{[p.field, p.year, record?.source ?? p.source].filter(Boolean).join(" · ")}</span>
        {record && <BrowsePaperReading list="galaxy-list" paperId={record.id} title={record.title} />}
        {record && <button className="secondary-action" onClick={() => openPaper(record)}>打开文献</button>}
        {record && savePaper && <button className="secondary-action" onClick={() => savePaper(record.id)}>加入课题清单</button>}
      </div>;
    })}
    {pageCount > 1 && <div className="flex gap-2">
      <button disabled={currentPage === 0} onClick={() => changePage(currentPage - 1)}>上一页</button>
      <span>{currentPage + 1} / {pageCount}</span>
      <button disabled={currentPage + 1 >= pageCount} onClick={() => changePage(currentPage + 1)}>下一页</button>
    </div>}
  </section>;
}
