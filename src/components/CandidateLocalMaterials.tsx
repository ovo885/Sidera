import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Paper } from "../types";
import { documentRoleLabels, documentVersionKindLabels, paperReadingVersions, type SideraDocumentVersion } from "../lib/desktop";
import { findCandidateRecords, readCandidateMaterial, type LocalMaterialRecord, type LocalPaperMaterial } from "../lib/candidateLocalMaterials";
import type { CandidateMaterialIdentity } from "../lib/projectLiterature";
import type { ProjectEvidenceTarget } from "../lib/projectSavedEvidence";

type Lookup<T> = { key: string; value?: T; error?: string };
const message = (error: unknown) => error instanceof Error ? error.message : String(error);

export function useCandidateLocalMaterials(library: ProjectEvidenceTarget | undefined, identity: CandidateMaterialIdentity | undefined, returnPaperId?: string) {
  const databaseDir = library?.databaseDir, projectId = library?.projectId;
  const [attempt, setAttempt] = useState(0);
  const [records, setRecords] = useState<Lookup<LocalMaterialRecord[]>>();
  const [material, setMaterial] = useState<Lookup<LocalPaperMaterial>>();
  const [choice, setChoice] = useState<{ source: string; id: string }>();
  const source = JSON.stringify([databaseDir, projectId, identity]);
  const key = JSON.stringify([source, attempt]);
  useEffect(() => {
    if (!databaseDir || !projectId || !identity) return;
    const request = new AbortController();
    setRecords(undefined);
    void findCandidateRecords({ databaseDir, projectId }, identity, request.signal)
      .then((value) => { if (!request.signal.aborted) setRecords({ key, value }); })
      .catch((error) => { if (!request.signal.aborted) setRecords({ key, error: message(error) }); });
    return () => request.abort();
  }, [databaseDir, projectId, identity, key]);
  const result = records?.key === key ? records : undefined;
  const rows = result?.value ?? [];
  const selected = rows.length === 1 ? rows[0] : rows.find(({ paper }) => paper.id === (choice?.source === source ? choice.id : returnPaperId));
  const id = selected?.paper.id, fileKey = JSON.stringify([key, id]);
  useLayoutEffect(() => {
    if (returnPaperId && id === returnPaperId) setChoice((prior) => prior?.source === source && prior.id === id ? prior : { source, id });
  }, [returnPaperId, id, source]);
  useEffect(() => {
    if (!databaseDir || !projectId || !identity || !selected) return;
    const request = new AbortController();
    setMaterial(undefined);
    void readCandidateMaterial({ databaseDir, projectId }, identity, selected, request.signal)
      .then((value) => { if (!request.signal.aborted) setMaterial({ key: fileKey, value }); })
      .catch((error) => { if (!request.signal.aborted) setMaterial({ key: fileKey, error: message(error) }); });
    return () => request.abort();
  }, [databaseDir, projectId, identity, selected, fileKey]);
  const fileResult = material?.key === fileKey ? material : undefined;
  return { rows, selected: selected?.paper, material: fileResult?.value, recordPending: !!library && !!identity && !result,
    filePending: !!id && !fileResult, error: result?.error ?? fileResult?.error,
    select: (id: string) => setChoice({ source, id }), retry: () => setAttempt((n) => n + 1) };
}

export function CandidateLocalMaterials({ lookup, library, identity, onRead, onLink }: {
  lookup: ReturnType<typeof useCandidateLocalMaterials>; library: ProjectEvidenceTarget; identity: CandidateMaterialIdentity;
  onRead?: (paper: Paper, version: SideraDocumentVersion, origin: string) => void;
  onLink?: (material: LocalPaperMaterial, signal: AbortSignal) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    setBusy(false); setError("");
    return () => { pending.current?.abort(); pending.current = null; };
  }, [library.databaseDir, library.projectId, identity, lookup.selected?.id]);
  const { material } = lookup;
  const matchLabel = identity.kind === "doi" ? "DOI" : "来源记录号";
  const pdfOrigin = (paperId: string, fileId: string) => JSON.stringify([identity.kind === "doi" ? "local-doi-pdf" : "local-source-pdf", paperId, fileId]);
  async function useRecord(version?: SideraDocumentVersion) {
    if (!material || pending.current) return;
    const request = new AbortController();
    pending.current = request; setBusy(true); setError("");
    try {
      const verified = await readCandidateMaterial(library, identity, material, request.signal);
      request.signal.throwIfAborted();
      if (version) {
        const file = verified.files.versions.find((v) => v.id === version.id && v.sha256 === version.sha256);
        if (!file) throw Error("这份 PDF 的版本已变化，请重新查找。");
        onRead?.(verified.paper, file, pdfOrigin(verified.paper.id, file.id));
      } else await onLink?.(verified, request.signal);
    } catch (failure) { if (!request.signal.aborted) setError(message(failure)); }
    finally { if (pending.current === request) { pending.current = null; setBusy(false); } }
  }
  const main = material && paperReadingVersions(material.files);
  const others = material?.files.versions.filter((v) => !main?.some((file) => file.id === v.id)) ?? [];
  return <section aria-label={`同${identity.kind === "doi" ? " DOI " : "来源记录号"}的本地资料`} className="space-y-2 text-sm">
    {identity.kind === "source" && <p>在线记录 · {identity.records.map((r) => `${r.source} · ${r.recordId}`).join("、")}</p>}
    {lookup.recordPending && <p role="status">正在按{matchLabel}核对本地题录…</p>}
    {!lookup.recordPending && !lookup.error && !lookup.rows.length && <p>本课题没有匹配该{matchLabel}的本地题录。</p>}
    {lookup.rows.length > 1 && <label className="field-label">匹配的本地题录<select className="field-control" value={lookup.selected?.id ?? ""} disabled={busy}
      onChange={(e) => lookup.select(e.target.value)}><option value="">请选择要核对的记录（{lookup.rows.length} 条）</option>
      {lookup.rows.map(({ paper }) => <option key={paper.id} value={paper.id}>{paper.title} · {paper.year ?? "年份待核对"} · {paper.id}</option>)}</select></label>}
    {lookup.selected && <p><strong>{lookup.selected.title}</strong>{lookup.selected.doi && ` · DOI ${lookup.selected.doi}`}</p>}
    {lookup.filePending && <p role="status">正在读取本地版本…</p>}
    {material && <div className="space-y-1">
      {!!material.matches.length && <p>本地题录依据 · {[...new Set(material.matches.map((m) => `${m.source} · ${m.recordId}`))].join("、")}</p>}
      {!material.files.versions.length && <p>本地题录尚未关联 PDF。</p>}
      {[...(main ?? []), ...others].map((v) => <div key={v.id} className="flex flex-wrap items-center gap-2">
        <span>{v.originalFileName || v.id} · {v.role ? documentRoleLabels[v.role] : documentVersionKindLabels[v.versionKind]}
          {v.id === material.files.defaultVersionId && " · 默认阅读版本"}</span>
        {onRead && <button type="button" className="secondary-action" disabled={busy}
          data-paper-use={pdfOrigin(material.paper.id, v.id)} data-paper-id={material.paper.id} data-local-version={v.id}
          onClick={() => void useRecord(v)}>阅读此 PDF</button>}
      </div>)}
      {onLink && <button type="button" className="secondary-action" disabled={busy} onClick={() => void useRecord()}>将这条本地题录关联到清单</button>}
    </div>}
    {(lookup.error || error) && <p role="alert">{lookup.error || error} <button type="button" className="secondary-action" disabled={busy}
      onClick={() => { setError(""); lookup.retry(); }}>重新查找</button></p>}
  </section>;
}

export function DiscoveryLocalMaterials({ library, identity, disabled, restore, onRestored, onRead }: {
  library: ProjectEvidenceTarget; identity: CandidateMaterialIdentity; disabled: boolean; restore?: { paperId: string; versionId: string };
  onRestored: () => void; onRead: (paper: Paper, file: SideraDocumentVersion) => void;
}) {
  const [open, setOpen] = useState(!!restore);
  const details = useRef<HTMLDetailsElement>(null);
  const lookup = useCandidateLocalMaterials(library, open || restore ? identity : undefined, restore?.paperId);
  useLayoutEffect(() => {
    if (!restore || !details.current) return;
    details.current.open = true;
    setOpen(true);
    if (lookup.recordPending || lookup.filePending) return;
    const button = details.current.querySelector<HTMLButtonElement>(
      `[data-local-version="${CSS.escape(restore.versionId)}"][data-paper-id="${CSS.escape(restore.paperId)}"]`);
    const target = button ?? details.current.querySelector("summary");
    target?.focus({ preventScroll: true }); target?.scrollIntoView({ block: "nearest" }); onRestored();
  }, [restore, lookup.recordPending, lookup.filePending, onRestored]);
  return <details ref={details} className="space-y-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{identity.kind === "doi" ? "按 DOI 查本地全文" : "按来源记录号查本地全文"}</summary>
    {(open || restore) && <fieldset disabled={disabled}>
      <CandidateLocalMaterials lookup={lookup} library={library} identity={identity} onRead={onRead} />
    </fieldset>}
  </details>;
}
