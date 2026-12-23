"use client";
// Our own dialogs instead of the browser's prompt / confirm / alert. Call from any handler:
//   const name = await askText("نام پرتفوی:", "پرتفوی من");   // null when cancelled
//   if (await askYes("این معامله حذف شود؟")) …
//   await tell("نماد معتبری در فایل پیدا نشد");
// <Dialogs /> is mounted once in the root layout; questions asked together are shown one after another.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/components/icons";
import Select from "@/components/ui/Select";
import { okLabel } from "@/components/ui/dialogText";

export type AskOpts = { title?: string; note?: string; ok?: string; cancel?: string; placeholder?: string; /** hide what is typed */ secret?: boolean; multiline?: boolean; max?: number; /** choose one instead of typing */ options?: [string, string][]; /** an empty answer is fine */ empty?: boolean; ltr?: boolean; /** a value to copy, not to edit */ copy?: boolean; danger?: boolean };
type Job = { id: number; kind: "text" | "yes" | "tell"; msg: string; init: string; o: AskOpts; done: (v: string | null) => void };
let jobs: Job[] = []; let seq = 0; const subs = new Set<() => void>(); const EMPTY: Job[] = [];
const push = (kind: Job["kind"], msg: string, init: string, o: AskOpts) => new Promise<string | null>((done) => { jobs = [...jobs, { id: ++seq, kind, msg, init, o, done }]; subs.forEach((f) => f()); });
export const askText = (msg: string, init: string | null | undefined = "", o: AskOpts = {}) => push("text", msg, init ?? "", o);
export const askYes = (msg: string, o: AskOpts = {}) => push("yes", msg, "", o).then((v) => v != null);
export const tell = (msg: string, o: AskOpts = {}) => push("tell", msg, "", o).then(() => {});

export default function Dialogs() {
  const list = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => jobs, () => EMPTY);
  const j = list[0]; return j ? <Box key={j.id} j={j} /> : null;
}
function Box({ j }: { j: Job }) {
  const { kind, o } = j; const [v, setV] = useState(j.init); const [copied, setCopied] = useState(false); const id = useId(); const box = useRef<HTMLFormElement>(null); const from = useRef<Element | null>(null);
  const end = (r: string | null) => { jobs = jobs.filter((x) => x !== j); subs.forEach((f) => f()); (from.current as HTMLElement | null)?.focus?.({ preventScroll: true }); j.done(r); };
  useEffect(() => { from.current = document.activeElement; const f = box.current?.querySelector<HTMLInputElement>(".dlg-in") ?? box.current?.querySelector<HTMLElement>(".dlg-ok"); f?.focus({ preventScroll: true }); if (f && "select" in f) (f as HTMLInputElement).select(); }, []);
  const msg = j.msg.replace(/[:：]\s*$/, ""); const label = kind === "yes" ? okLabel(msg) : null; const danger = o.danger ?? label?.danger ?? false;
  const blocked = kind === "text" && !o.empty && !o.copy && !v.trim();
  const submit = async () => {
    if (blocked) return; if (!o.copy) return end(v);
    try { await navigator.clipboard.writeText(v); setCopied(true); setTimeout(() => end(v), 700); } catch { box.current?.querySelector<HTMLInputElement>(".dlg-in")?.select(); }
  };
  const field = { className: "dlg-in", value: v, "aria-labelledby": id, placeholder: o.placeholder, maxLength: o.max, readOnly: o.copy, dir: o.ltr || o.secret || o.copy ? "ltr" as const : "auto" as const };
  return <div className="modal-bg dlg-bg" onPointerDown={(e) => { if (e.target === e.currentTarget) end(null); }}>
    <form ref={box} className="dlg" role={kind === "text" ? "dialog" : "alertdialog"} aria-modal="true" aria-labelledby={id} dir="rtl" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); void submit(); }}
      onKeyDown={(e) => { // keys stay here: the chart listens to Delete, Escape and its shortcuts on the window
        e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); end(null); }
        if (e.key === "Tab") { const f = [...box.current!.querySelectorAll<HTMLElement>("input,textarea,button:not(:disabled):not([tabindex='-1'])")]; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } } }}>
      {o.title && <b className="dlg-t">{o.title}</b>}
      <p id={id} className={o.title || kind !== "text" ? "dlg-m" : "dlg-t"}>{msg}</p>
      {kind === "text" && (o.options ? <Select className="inp" value={v} onChange={(e) => setV(e.target.value)} aria-label={msg}>{o.options.map(([k, fa]) => <option key={k} value={k}>{fa}</option>)}</Select>
        : o.multiline ? <textarea {...field} rows={3} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit(); } }} />
        : <input {...field} type={o.secret ? "password" : "text"} autoComplete={o.secret ? "current-password" : "off"} onChange={(e) => setV(e.target.value)} />)}
      {(o.note || (o.max && v.length > o.max * 0.6)) && <div className="dlg-n"><span>{o.note}</span>{o.max && v.length > o.max * 0.6 && <span>{v.length.toLocaleString("fa-IR")} از {o.max.toLocaleString("fa-IR")}</span>}</div>}
      <div className="dlg-b"><button type="submit" className={`btn dlg-ok ${danger ? "dlg-danger" : "primary-b"}`} disabled={blocked}>{copied ? <><Icon n="check" size={14} /> کپی شد</> : o.ok ?? label?.ok ?? (o.copy ? "کپی" : kind === "tell" ? "باشه" : "تأیید")}</button>
        {kind !== "tell" && <button type="button" className="btn" onClick={() => end(null)}>{o.cancel ?? (o.copy ? "بستن" : "انصراف")}</button>}</div>
    </form></div>;
}
