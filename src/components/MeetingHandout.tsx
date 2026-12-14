import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ResearchReport } from "../types";
import { meetingHandoutEntries, meetingHandoutHtml } from "../lib/meetingHandout";

const pxPerMm = 96 / 25.4;
const minSize = 10;
const defaultSize = 11.5;

export function MeetingHandout({ report, ready, onExport }: {
  report: ResearchReport; ready: boolean; onExport: (html: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const entries = useMemo(() => open ? meetingHandoutEntries(report) : [], [open, report]);
  const [selection, setSelection] = useState<Set<number>>();
  const selected = useMemo(() => entries.filter(row => !row.unverified && (!selection || selection.has(row.offset))), [entries, selection]);
  const [measured, setMeasured] = useState<{ html: string; size: number; fits: boolean }>();
  const [saving, setSaving] = useState(false);
  const preview = useRef<HTMLIFrameElement>(null);
  const html = useMemo(() => selected.length ? meetingHandoutHtml(report, selected, defaultSize) : "", [report, selected]);
  const result = measured?.html === html ? measured : undefined;

  useLayoutEffect(() => {
    const frame = preview.current;
    const area = frame?.parentElement;
    if (!frame || !area) return;
    const observer = new ResizeObserver(() => {
      frame.style.transform = `scale(${area.clientWidth / (210 * pxPerMm)})`;
    });
    observer.observe(area);
    return () => observer.disconnect();
  }, [html]);

  async function measure(frame: HTMLIFrameElement) {
    const page = frame.contentDocument;
    if (!page) return;
    await page.fonts.ready;
    const main = page.querySelector("main");
    if (!main || frame !== preview.current || frame.contentDocument !== page || frame.srcdoc !== html) return;
    // Keep a small allowance for print rounding. Never clip an excerpt to meet the page limit.
    const fits = () => main.scrollHeight <= 263 * pxPerMm && main.scrollWidth <= main.clientWidth + 1;
    let size = defaultSize;
    while (!fits() && size > minSize) {
      size -= 0.5;
      page.body.style.fontSize = `${size}pt`;
    }
    setMeasured({ html, size, fits: fits() });
  }
  async function save() {
    if (!ready || !result?.fits || saving) return;
    setSaving(true);
    try { await onExport(meetingHandoutHtml(report, selected, result.size)); }
    finally { setSaving(false); }
  }

  return <details className="mt-4 space-y-3 border-t border-line/40 py-2" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold">一页组会简报</summary>
    {open && (!entries.length ? <p>这份报告还没有可选的比较项或会后答复。</p> : <>
      <div className="flex flex-wrap items-center gap-2">
        <span>{selected.length} / {entries.length} 项</span>
        <button type="button" className="secondary-action" onClick={() => setSelection(undefined)}>全选</button>
        <button type="button" className="secondary-action" onClick={() => setSelection(new Set())}>清空选择</button>
      </div>
      <div className="max-h-60 space-y-2 overflow-y-auto">
        {entries.map(row => <label className="flex items-start gap-2 text-sm leading-6" key={row.offset}>
          <input type="checkbox" className="mt-1" disabled={row.unverified} checked={!row.unverified && (!selection || selection.has(row.offset))}
            onChange={e => {
              const next = new Set(selected.map(item => item.offset));
              if (e.target.checked) next.add(row.offset);
              else next.delete(row.offset);
              setSelection(next);
            }} />
          <span className="min-w-0 break-words"><strong>{row.heading}</strong> · {row.statement}
            {row.unverified && <span className="text-amber">　请先核对原文编号</span>}</span>
        </label>)}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span role="status" className="text-sm">{!html ? "请勾选本次要讲的内容。" : !result ? "正在排版…" :
          result.fits ? `A4 一页 · 正文 ${result.size} 磅` : "超过一页，请减少勾选项或导出完整报告。"}</span>
        <button type="button" className="primary-action" disabled={!ready || !result?.fits || saving}
          onClick={() => void save()}>{saving ? "正在导出…" : "导出一页 PDF"}</button>
      </div>
      {report.reviewStatus !== "approved" && <p className="text-sm">可先预览，报告复核后即可导出。</p>}
      {html && <div className="relative mx-auto w-full max-w-[680px] overflow-hidden rounded-md bg-white" style={{ aspectRatio: "210 / 297" }}>
        <iframe key={selected.map(item => item.offset).join("-")} title="一页组会简报预览" ref={preview} sandbox="allow-same-origin" srcDoc={html}
          className="absolute left-0 top-0 origin-top-left border-0" style={{ width: "210mm", height: "297mm", maxWidth: "none" }}
          onLoad={e => void measure(e.currentTarget)} />
      </div>}
    </>)}
  </details>;
}
