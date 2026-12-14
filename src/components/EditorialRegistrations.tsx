import type { EditorialRegistration } from "../lib/projectLiterature";

export function EditorialRegistrations({ entries }: { entries?: EditorialRegistration[] }) {
  if (!entries || entries.length < 2) return null;
  return <details>
    <summary>查看各方登记日期</summary>
    <ul>{entries.map(({ source, date }) => <li key={JSON.stringify([source, date])}>{source} · {date ?? "日期未记录"}</li>)}</ul>
  </details>;
}
