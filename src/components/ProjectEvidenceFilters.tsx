import { useEffect, useRef, useState } from "react";
import { documentRoleLabels, documentVersionKindLabels, getPaperDocumentSnapshot, queryPaperLibrary, type SideraDocumentVersion } from "../lib/desktop";
import { normalizeLiteratureDoi } from "../lib/projectLiterature";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";
import type { Paper } from "../types";

export type EvidenceScope = { paperId?: string; paperTitle?: string; paperQuery?: string; versionId?: string };

function versionLabel(file: SideraDocumentVersion) {
  const role = file.role ? documentRoleLabels[file.role] : documentVersionKindLabels[file.versionKind];
  return `${file.originalFileName || file.id} · ${role || "版本待确认"} · ${file.sha256.slice(0, 8)}`;
}

export function EvidenceVersionFilter({ library, paperId, value, onChange }: {
  library: ProjectEvidenceTarget; paperId: string; value: string; onChange: (id: string) => void;
}) {
  const [files, setFiles] = useState<SideraDocumentVersion[]>([]), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setFiles([]); setFailed(false);
    void getPaperDocumentSnapshot({ ...library, paperId }).then((snapshot) => {
      if (snapshot.projectId !== library.projectId || snapshot.paperId !== paperId) throw Error("题录归属已变化");
      if (active) setFiles(snapshot.versions);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [library.databaseDir, library.projectId, paperId, retry]);
  return <>
    <label className="field-label">原文版本<select className="field-control max-w-72" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">全部版本</option>
      {value && !files.some((file) => file.id === value) && <option value={value}>{value}</option>}
      {files.map((file) => <option value={file.id} key={file.id}>{versionLabel(file)}</option>)}
    </select></label>
    {failed && <button type="button" className="secondary-action" onClick={() => setRetry((n) => n + 1)}>重试读取版本</button>}
  </>;
}

export function ProjectPaperSearch({ library, initialQuery = "", onSelect }: {
  library: ProjectEvidenceTarget; initialQuery?: string; onSelect: (paper: Paper, query: string) => void;
}) {
  const [query, setQuery] = useState(initialQuery), [papers, setPapers] = useState<Paper[]>([]);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, [library.databaseDir, library.projectId]);
  async function search() {
    const value = query.trim();
    if (!value) return;
    const sequence = ++generation.current, exactDoi = normalizeLiteratureDoi(value);
    setBusy(true); setMessage(""); setPapers([]);
    try {
      const page = await queryPaperLibrary({ ...library, query: exactDoi ? undefined : value, exactDoi, limit: 20, offset: 0, sort: "title" });
      if (sequence !== generation.current) return;
      const records = page.rows.filter((p) => p.projectId === library.projectId);
      setPapers(records);
      if (!records.length) setMessage("当前论文库没有匹配的题录。");
      else if (page.total > records.length) setMessage(`显示前 ${records.length} 篇，可输入更完整的题名或 DOI。`);
    } catch (failure) { if (sequence === generation.current) setMessage(failure instanceof Error ? failure.message : String(failure)); }
    finally { if (sequence === generation.current) setBusy(false); }
  }
  return <>
    <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void search(); }}>
      <label className="field-label">论文题名或 DOI<input className="field-control" value={query} onChange={(e) => {
        generation.current++; setBusy(false); setQuery(e.target.value); setPapers([]); setMessage("");
      }} /></label>
      <button className="secondary-action" disabled={!query.trim() || busy}>{busy ? "正在查找…" : "查找论文"}</button>
    </form>
    {papers.length > 0 && <label className="field-label">选择论文<select className="field-control max-w-full" value="" onChange={(e) => {
      const paper = papers.find((p) => p.id === e.target.value);
      if (paper) { onSelect(paper, query.trim()); setPapers([]); setMessage(""); }
    }}>
      <option value="">选择题录</option>{papers.map((p) => <option value={p.id} key={p.id}>{p.title} · {p.doi || p.id}</option>)}
    </select></label>}
    {message && <p role="status" className="text-sm">{message}</p>}
  </>;
}

export function ProjectEvidenceFilters({ library, scope, onChange }: {
  library: ProjectEvidenceTarget; scope: EvidenceScope; onChange: (scope: EvidenceScope) => void;
}) {
  return <details className="space-y-2" open={scope.paperId ? true : undefined}>
    <summary>{scope.paperId ? `证据范围 · ${scope.paperTitle || scope.paperId}${scope.versionId ? " · 指定版本" : ""}` : "限定论文和版本"}</summary>
    <ProjectPaperSearch library={library} initialQuery={scope.paperQuery}
      onSelect={(paper, query) => onChange({ paperId: paper.id, paperTitle: paper.title, paperQuery: query })} />
    {scope.paperId && <div className="flex flex-wrap items-end gap-2">
      <EvidenceVersionFilter key={scope.paperId} paperId={scope.paperId} library={library} value={scope.versionId ?? ""}
        onChange={(id) => onChange({ ...scope, versionId: id || undefined })} />
      <button type="button" className="secondary-action" onClick={() => onChange({})}>查看全部论文的摘录</button>
    </div>}
  </details>;
}
