import { useEffect, useMemo, useRef, useState } from "react";
import "./agentProjectEvidence.css";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { institutionEvidenceSnapshot, institutionOwnerMatches, type InstitutionAbstractEvidence,
  type InstitutionConversationScope } from "../lib/agentInstitution";
import { openSideraResearchResult, type SideraNormalizedCandidateDraft, type SideraResearchSearchSnapshot,
  type SideraResearchSearchState } from "../lib/sideraInstitution";
import { candidateFromSource, institutionLiteratureRecord, isOnReadingList, projectCandidateLookup,
  readingLabels, saveInstitutionSelection, screeningLabels } from "../lib/projectLiterature";
import type { ProjectLiteratureState } from "./ProjectLiteraturePanels";

type Props = {
  scope: InstitutionConversationScope | null; active: boolean;
  evidence?: InstitutionAbstractEvidence | null; onClearEvidence: () => void;
  onUseSource: () => void; onShowConversation: () => void;
  onAcquire: (snapshot: SideraResearchSearchSnapshot, candidate: SideraNormalizedCandidateDraft, evidenceId?: string, reviewIds?: string[]) => void;
  literature?: Pick<ProjectLiteratureState, "data" | "update">;
  onOpenCandidate?: (id: string) => void;
};

/** A result browser, not a second search input or assistant. */
export function AgentInstitutionResources(props: Props) {
  const [state, setState] = useState<SideraResearchSearchState | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [selected, setSelected] = useState("");
  const scopeKey = JSON.stringify(props.scope);
  const currentScopeKey = useRef(scopeKey); currentScopeKey.current = scopeKey;
  const operation = useRef(0);
  useEffect(() => { operation.current++; setBusy(""); setError(""); }, [scopeKey, props.active, props.evidence?.id]);
  useEffect(() => {
    setState(null); setSelected(""); setError(""); setBusy("");
    if (!props.scope || !props.active) return;
    const scope = props.scope;
    let alive = true; let receivedLive = false; let unlisten: (() => void) | undefined;
    void listen<SideraResearchSearchState>("sidera-research-search", ({ payload }) => {
      if (alive && institutionOwnerMatches(payload.owner, scope)) { receivedLive = true; setState(payload); }
    }).then(async (off) => {
      if (!alive) { off(); return; }
      unlisten = off;
      const next = await invoke<SideraResearchSearchState>("sidera_agent_institution_snapshot", { input: scope });
      if (alive && !receivedLive) setState(next);
    }).catch((reason) => { if (alive) setError(String(reason)); });
    return () => { alive = false; unlisten?.(); };
  }, [scopeKey, props.active]);

  const historical = props.evidence;
  const failure = historical || state?.activeAttempt ? null : state?.lastFailure;
  const snapshot = historical ? institutionEvidenceSnapshot(historical) : state?.activeAttempt ?? state?.displayedSnapshot ?? state?.lastFailure?.terminalSnapshot;
  const resultKey = JSON.stringify([scopeKey, snapshot?.taskId, snapshot?.epoch, historical?.id]);
  const [choice, setChoice] = useState<{ key: string; ids: string[] }>();
  const [receipt, setReceipt] = useState<{ key: string; message: string; candidateId?: string }>();
  const saved = props.literature?.data?.candidates;
  const lookup = useMemo(() => projectCandidateLookup(saved ?? []), [saved]);
  const final = snapshot && (snapshot.status === "complete" || snapshot.status === "partial");
  const picks = snapshot?.candidates.filter(item => choice?.key === resultKey && choice.ids.includes(item.id)) ?? [];
  const selectedIds = picks.map(item => item.id);
  const currentResult = useRef(resultKey);
  currentResult.current = resultKey;
  async function saveSelection(readingList: boolean) {
    const { scope, literature } = props;
    if (!scope || !literature?.data || !snapshot || !final || !picks.length || busy) return;
    const nonce = ++operation.current;
    setBusy("saving"); setError(""); setReceipt(undefined);
    try {
      let result: { message: string; candidateId?: string } | undefined;
      await literature.update(current => {
        if (currentResult.current !== resultKey || operation.current !== nonce) throw Error("当前对话或检索结果已切换，请重新勾选。");
        const next = saveInstitutionSelection(current, snapshot, selectedIds,
          { readingList, conversationId: scope.conversationId, evidenceId: historical?.id });
        result = next.receipt;
        return next.data;
      });
      if (result && operation.current === nonce) {
        setReceipt({ key: resultKey, ...result }); setChoice(undefined);
      }
    } catch (reason) {
      if (nonce === operation.current) setError(reason instanceof Error ? reason.message : String(reason));
    } finally { if (nonce === operation.current) setBusy(""); }
  }
  const openRecord = async (candidate: SideraNormalizedCandidateDraft) => {
    if (!props.scope || !snapshot) return;
    const frozenScope = props.scope; const frozenKey = scopeKey; const nonce = ++operation.current;
    setBusy(candidate.id); setError("");
    try {
      await openSideraResearchResult({ candidateId: candidate.id, searchId: snapshot.taskId,
        owner: frozenScope, evidenceId: historical?.id, target: "record" });
      // Opening is only navigation, not verification of paper identity/access.
    } catch (reason) { if (frozenKey === currentScopeKey.current && nonce === operation.current) setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { if (frozenKey === currentScopeKey.current && nonce === operation.current) setBusy(""); }
  };
  return <section className="agent-project-evidence" aria-label="武大在线摘要资源">
    <header><h2>武大在线资源 · 题录／摘要</h2>
      <p>在主对话输入问题，勾选结果加入待读或送审。</p>
      <div className="agent-project-evidence__actions">
        <button onClick={props.onUseSource}>用于下一轮问题</button>
        <button onClick={props.onShowConversation}>返回对话</button>
        {historical && <button onClick={props.onClearEvidence}>返回本次检索</button>}
      </div>
    </header>
    <div className="agent-project-evidence__list">
    {historical && <p role="status">历史引用摘要 · 采集于 {new Date(historical.capturedAtMs).toLocaleString()}；不是刚刚重新检索，不代表全文。</p>}
    {error && <p role="alert">{error}</p>}
    {failure && <p role={failure.status === "failed" ? "alert" : "status"}>{failure.message}；此前结果保留，不会自动重新发送。</p>}
    {snapshot ? <>
      <p role="status">{snapshot.message} · {snapshot.candidates.length} 条候选 · 已扫描 {snapshot.truth.pagesScanned} 页
        {snapshot.status === "partial" ? " · 部分结果" : ""}
        {snapshot.status === "awaiting-user-auth" ? " · 请在官方窗口手动登录，随后继续同一任务；无需重新发送。" : ""}</p>
      {snapshot.status === "partial" && snapshot.sourceReports?.filter((report) => report.message !== snapshot.message && report.status !== "complete")
        .map((report) => <p className="agent-project-evidence__note" key={report.sourceId}>{report.message}</p>)}
      {receipt?.key === resultKey && <div className="agent-project-evidence__actions">
        <span role="status">{receipt.message}</span>
        {receipt.candidateId && props.onOpenCandidate && <button onClick={() => props.onOpenCandidate!(receipt.candidateId!)}>查看课题条目</button>}
      </div>}
      {final && picks.length > 0 && <div className="agent-project-evidence__actions sticky top-0 z-10 bg-surface py-2">
        <span>已选 {picks.length} 篇</span>
        <button disabled={!!busy || !saved} onClick={() => void saveSelection(true)}>加入课题待读</button>
        <button disabled={!!busy || !saved} onClick={() => void saveSelection(false)}>保存待筛</button>
        <button disabled={!!busy || !props.scope} onClick={() => props.onAcquire(snapshot, picks[0], historical?.id, selectedIds)}>送入题录审查</button>
        <button disabled={!!busy} onClick={() => setChoice(undefined)}>清空选择</button>
      </div>}
      {snapshot.candidates.map((candidate) => {
        const record = institutionLiteratureRecord(candidate);
        const tracked = lookup(candidateFromSource(record));
        return <article key={candidate.id}>
        <h3>{candidate.title}</h3>
        <p className="agent-project-evidence__source">{candidate.authors.join("; ")} · {candidate.year ?? "年份未提供"} · {candidate.sourceDatabase}</p>
        {candidate.doi && <p>DOI {candidate.doi}</p>}
        <p>{record.access}{tracked && ` · ${tracked.needsScreeningReview ? "筛选待裁定" : isOnReadingList(tracked)
          ? "已加入待读" : `${screeningLabels[tracked.screening]} · ${readingLabels[tracked.reading]}`}`}</p>
        <div className="agent-project-evidence__actions">
        {final && props.scope && <button type="button" disabled={!!busy} aria-pressed={selectedIds.includes(candidate.id)}
          aria-label={`选择《${candidate.title}》`} onClick={() => {
            const ids = selectedIds.includes(candidate.id) ? selectedIds.filter(id => id !== candidate.id) : [...selectedIds, candidate.id];
            setChoice({ key: resultKey, ids }); setReceipt(undefined);
          }}>{selectedIds.includes(candidate.id) ? "已选中" : "选择本篇"}</button>}
        {candidate.abstractText?.trim() && !historical && <button aria-expanded={selected === candidate.id}
          onClick={() => setSelected(selected === candidate.id ? "" : candidate.id)}>查看摘要</button>}
        {tracked && props.onOpenCandidate && <button onClick={() => props.onOpenCandidate!(tracked.id)}>查看课题条目</button>}
        <button disabled={Boolean(busy) || !props.scope} onClick={() => void openRecord(candidate)}>核对原始记录</button>
        <button disabled={!final || Boolean(busy) || !candidate.detailLocator || !props.scope}
          onClick={() => props.onAcquire(snapshot, candidate, historical?.id)}>获取单篇全文</button>
        </div>
        {!candidate.detailLocator && <p>原始记录暂无法定位，摘要仍可查看。</p>}
        {(selected === candidate.id || historical) && <p style={{ whiteSpace: "pre-wrap" }}>{candidate.abstractText || "未提供摘要。"}</p>}
      </article>; })}
    </> : <p>选择武大在线范围后，在主输入框手动发送检索问题。已有登录可由同一机构浏览器复用。</p>}
    </div>
  </section>;
}
