import { useEffect, useRef, useState } from "react";
import { getProjects } from "../data/researchStore";
import { documentVersionKindLabels, getPaperDocumentSnapshot, queryPaperLibrary, reusePaperDocument,
  type SideraDocumentVersion, type SideraPaperDocumentSnapshot } from "../lib/desktop";
import { normalizeLiteratureDoi } from "../lib/projectLiterature";
import type { Paper, Project } from "../types";

export function ProjectDocumentReuse({ databaseDir, projectId, paper, onAttached }: {
  databaseDir?: string; projectId: string; paper: Paper; onAttached: (receipt: SideraPaperDocumentSnapshot) => void;
}) {
  const [open, setOpen] = useState(false), [projects, setProjects] = useState<Project[]>([]), [source, setSource] = useState("");
  const [query, setQuery] = useState(paper.doi || paper.title), [rows, setRows] = useState<Paper[]>([]);
  const [offset, setOffset] = useState(0), [total, setTotal] = useState(0), [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<Paper>(), [versions, setVersions] = useState<SideraDocumentVersion[]>([]);
  const [versionId, setVersionId] = useState(""), [busy, setBusy] = useState(false), [feedback, setFeedback] = useState("");
  const generation = useRef(0), mounted = useRef(true);
  const version = versions.find((row) => row.id === versionId);
  const pageSize = 15;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; generation.current++; };
  }, []);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void getProjects().then((list) => { if (live) setProjects(list.filter((p) => p.id !== projectId)); })
      .catch((e) => { if (live) setFeedback(String(e)); });
    return () => { live = false; };
  }, [open, projectId]);
  const clearChoice = () => { setSelected(undefined); setVersions([]); setVersionId(""); setFeedback(""); };
  async function search(start: number) {
    if (!source || !query.trim()) return;
    const request = ++generation.current;
    clearChoice(); setBusy(true); setRows([]); setSearched(false);
    try {
      const exactDoi = normalizeLiteratureDoi(query);
      const page = await queryPaperLibrary({ databaseDir, projectId: source, query: exactDoi ? undefined : query.trim(),
        exactDoi, limit: pageSize, offset: start, sort: "title" });
      if (request !== generation.current) return;
      setRows(page.rows.filter((p) => p.projectId === source)); setTotal(page.total); setOffset(start); setSearched(true);
    } catch (e) { if (request === generation.current) setFeedback(String(e)); }
    finally { if (request === generation.current) setBusy(false); }
  }
  async function choose(p: Paper) {
    const request = ++generation.current;
    clearChoice(); setSelected(p); setBusy(true);
    try {
      const snapshot = await getPaperDocumentSnapshot({ databaseDir, projectId: source, paperId: p.id });
      if (request !== generation.current) return;
      if (snapshot.projectId !== source || snapshot.paperId !== p.id) throw Error("返回的版本与来源题录不符。");
      setVersions(snapshot.versions);
      if (!snapshot.versions.length) setFeedback("来源题录还未关联 PDF。");
    } catch (e) { if (request === generation.current) setFeedback(String(e)); }
    finally { if (request === generation.current) setBusy(false); }
  }
  async function confirm() {
    if (!version || !selected || busy) return;
    setBusy(true); setFeedback("");
    try {
      const receipt = await reusePaperDocument(databaseDir, { projectId, paperId: paper.id, sourceProjectId: source,
        sourcePaperId: selected.id, sourceVersionId: version.id, expectedSha256: version.sha256 });
      if (!mounted.current) return;
      if (receipt.projectId !== projectId || receipt.paperId !== paper.id || !receipt.versions.some((item) => item.sha256 === version.sha256))
        throw Error("无法核对目标课题的关联回执。");
      onAttached(receipt); setVersionId(""); setFeedback(`已将 ${selected.title} 的所选版本关联至当前题录。`);
    } catch (e) { if (mounted.current) setFeedback(String(e)); }
    finally { if (mounted.current) setBusy(false); }
  }
  const sourceDoi = normalizeLiteratureDoi(selected?.doi), targetDoi = normalizeLiteratureDoi(paper.doi);
  const conflict = Boolean(sourceDoi && targetDoi && sourceDoi !== targetDoi);
  return <details className="my-3 space-y-2" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer">复用其他课题的全文</summary>
    {open && <><p className="text-sm">当前题录为《{paper.title}》。从使用同一论文库的其他课题选择已有版本。</p>
      <fieldset disabled={busy} className="space-y-2"><label className="field-label">来源课题<select className="field-control" value={source} onChange={(e) => {
        clearChoice(); setSource(e.target.value); setRows([]); setSearched(false);
      }}><option value="">选择课题</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void search(0); }}>
        <label className="field-label">来源题名或 DOI<input className="field-control" value={query} onChange={(e) => {
          clearChoice(); setRows([]); setSearched(false); setQuery(e.target.value);
        }} /></label><button className="secondary-action" disabled={!source || !query.trim()}>查找已有题录</button>
      </form>
      {searched && !rows.length && <p>在当前论文库的这个课题内未找到匹配题录。</p>}
      {rows.map((p) => <button key={p.id} className="secondary-action" aria-pressed={selected?.id === p.id} onClick={() => void choose(p)}>{p.title} · {p.doi || p.authors || p.id}</button>)}
      {searched && total > pageSize && <div className="flex gap-2"><button disabled={!offset} onClick={() => void search(offset-pageSize)}>上一页</button>
        <span>{offset+1}–{Math.min(offset+pageSize,total)} / {total}</span><button disabled={offset+pageSize>=total} onClick={() => void search(offset+pageSize)}>下一页</button></div>}
      {selected && versions.length>0 && <><label className="field-label">来源版本<select className="field-control" value={versionId} onChange={(e) => { setVersionId(e.target.value); setFeedback(""); }}>
        <option value="">选择要复用的 PDF</option>{versions.map((v) => <option key={v.id} value={v.id}>
          {v.originalFileName || "PDF"} · {documentVersionKindLabels[v.versionKind]} · {v.sha256.slice(0,12)}</option>)}</select></label>
        {version && <div><p>来源《{selected.title}》 · {selected.authors || "作者未记录"} · {selected.doi || "DOI 未记录"}</p>
          <p>目标《{paper.title}》 · {paper.authors || "作者未记录"} · {paper.doi || "DOI 未记录"}</p>
          <p className="break-all text-xs">SHA-256 {version.sha256}</p>
          {conflict ? <p role="alert">这两篇的 DOI 不同，请重新选择题录。</p> : <button className="primary-action" onClick={() => void confirm()}>确认在当前课题复用此版本</button>}</div>}
      </>}
      </fieldset>{busy && <p role="status">正在核对…</p>}{feedback && <p role="status">{feedback}</p>}
    </>}
  </details>;
}
