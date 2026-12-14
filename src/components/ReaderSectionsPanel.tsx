import { useEffect, useRef, useState } from "react";
import { readingPageCoverage, readSections, type ReadingMarks, type ReadingSection } from "../lib/documentSections";
import { WorkbenchSideSheet } from "./WorkbenchSideSheet";

export function ReaderSectionsPanel({ open, onClose, page, total, outline, marks, change, jump }: {
  open: boolean; onClose: (open: boolean) => void; page: number; total: number; outline: ReadingSection[];
  marks: ReadingMarks; change?: (update: (marks: ReadingMarks) => ReadingMarks) => Promise<void>; jump: (page: number) => void;
}) {
  const [name, setName] = useState(""), [first, setFirst] = useState(""), [last, setLast] = useState("");
  const [error, setError] = useState(""), [saving, setSaving] = useState(false);
  const [markRead, setMarkRead] = useState(false);
  const linked = useRef("");
  const coverage = open && (marks.read.length || marks.completed) ? readingPageCoverage(total, readSections(marks, outline), Boolean(marks.completed), marks.read.length) : undefined;
  useEffect(() => {
    if (!open) { linked.current = ""; return; }
    if (!change || !marks.read.length) return;
    const sections = readSections(marks, outline);
    if (marks.progress?.total && sections.length === marks.progress.sections.length) return;
    const key = JSON.stringify([marks.read, sections.map((item) => item.id), total]);
    if (key === linked.current) return;
    linked.current = key;
    void change((current) => current).catch((failure) => setError(failure instanceof Error ? failure.message : String(failure)));
  }, [open, change, marks, outline, total]);
  const start = first ? Number(first) : page, end = last ? Number(last) : start;
  const valid = name.trim() && Number.isInteger(start) && Number.isInteger(end) && start >= 1 && end >= start && end <= total;
  async function edit(update: (current: ReadingMarks) => ReadingMarks) {
    if (!change || saving) return false;
    setSaving(true); setError("");
    try { await change(update); return true; }
    catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); return false; }
    finally { setSaving(false); }
  }
  function section(entry: ReadingSection, personal: boolean) {
    return <li key={entry.id} className="flex flex-wrap items-center gap-2 py-1" style={{ paddingInlineStart: `${Math.min(entry.depth ?? 0, 4) * 0.65}rem` }}>
      <button className="secondary-action" onClick={() => jump(entry.first)}>{entry.title} · {entry.first === entry.last ? `第 ${entry.first} 页` : `第 ${entry.first}–${entry.last} 页`}</button>
      {change && <label><input type="checkbox" checked={marks.read.includes(entry.id)} disabled={saving} onChange={(e) => {
        const checked = e.target.checked;
        void edit((old) => ({ ...old, read: checked ? [...new Set([...old.read, entry.id])] : old.read.filter((id) => id !== entry.id) }));
      }} /> 已读</label>}
      {personal && <button disabled={saving} aria-label={`移除书签 ${entry.title}`}
        onClick={() => void edit((old) => ({ ...old, bookmarks: old.bookmarks.filter((item) => item.id !== entry.id), read: old.read.filter((id) => id !== entry.id) }))}>移除</button>}
    </li>;
  }
  return <WorkbenchSideSheet open={open} onOpenChange={onClose} title="目录与书签" description="章节和自定义页段均对应当前 PDF 版本。">
    {coverage && <div className="flex flex-wrap items-center gap-2">
      <span>已读 {coverage.count} / {coverage.total} 页</span>
      {coverage.firstUnmarked !== undefined && <button type="button" className="secondary-action"
        onClick={() => jump(coverage.firstUnmarked!)}>打开未标记的第 {coverage.firstUnmarked} 页</button>}
    </div>}
    {change && <label className="flex items-center gap-2">
      <input type="checkbox" checked={Boolean(marks.completed)} disabled={saving} onChange={(e) => {
        const completed = e.target.checked;
        void edit((old) => ({ ...old, completed }));
      }} /> 此版本已完成精读
    </label>}
    {outline.length ? <ol>{outline.map((entry) => section(entry, false))}</ol> : <p>此 PDF 未提供可跳转的目录。可按页码保存章节或书签。</p>}
    {marks.bookmarks.length > 0 && <><h3>我的书签</h3><ul>{marks.bookmarks.map((entry) => section(entry, true))}</ul></>}
    {change && <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => {
      event.preventDefault(); if (!valid) return;
      const bookmark = { id: crypto.randomUUID(), title: name.trim(), first: start, last: end };
      void edit((old) => ({ ...old, bookmarks: [...old.bookmarks, bookmark],
        read: markRead ? [...old.read, bookmark.id] : old.read })).then((saved) => {
        if (saved) { setName(""); setFirst(""); setLast(""); setMarkRead(false); }
      });
    }}>
      <label className="field-label">书签或章节名称<input className="field-control" value={name} maxLength={160} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field-label">首页<input className="field-control w-20" type="number" min={1} max={total} placeholder={String(page)} value={first} onChange={(e) => setFirst(e.target.value)} /></label>
      <label className="field-label">末页<input className="field-control w-20" type="number" min={start} max={total} placeholder={String(start)} value={last} onChange={(e) => setLast(e.target.value)} /></label>
      <label><input type="checkbox" checked={markRead} disabled={saving} onChange={(event) => setMarkRead(event.target.checked)} /> 同时记为已读页段</label>
      <button className="primary-action" disabled={!valid || saving}>保存书签</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </WorkbenchSideSheet>;
}
