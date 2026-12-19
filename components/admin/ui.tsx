"use client";
import { useCallback, useEffect, useState } from "react";

export async function api<T = Record<string, unknown>>(url: string, body?: object): Promise<T> {
  const r = await fetch(url, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? `خطای ${r.status}`); return j as T;
}
export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => { if (!url) return; api<T>(url).then((d) => { setData(d); setError(null); }, (e) => setError(e.message)); }, [url]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, reload };
}
type Toast = { ok: boolean; t: string } | null;
let push: ((t: Toast) => void) | null = null;
export const toast = (ok: boolean, t: string) => push?.({ ok, t });
export function Toaster() {
  const [t, setT] = useState<Toast>(null);
  useEffect(() => { push = (x) => { setT(x); setTimeout(() => setT(null), 3500); }; return () => { push = null; }; }, []);
  return t ? <div className={`adm-toast ${t.ok ? "ok" : "err"}`}>{t.t}</div> : null;
}
/** Run an admin action, show the result, reload on success. */
export async function act(url: string, body: object, ok: string, reload?: () => void) {
  try { const r = await api(url, body); toast(true, ok); reload?.(); return r; } catch (e) { toast(false, (e as Error).message); return null; }
}
export const fa = (n: number | null | undefined, d = 0) => n == null || Number.isNaN(n) ? "—" : new Intl.NumberFormat("fa-IR", { maximumFractionDigits: d }).format(n);
export const when = (s: string | Date | null | undefined) => s ? new Date(s).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" }) : "—";
export const ago = (s: string | Date | null | undefined) => {
  if (!s) return "—"; const sec = (Date.now() - new Date(s).getTime()) / 1000;
  return sec < 90 ? "همین الان" : sec < 3600 ? `${fa(sec / 60)} دقیقه پیش` : sec < 86400 ? `${fa(sec / 3600)} ساعت پیش` : `${fa(sec / 86400)} روز پیش`;
};
export const bytes = (n: number) => n > 1e9 ? `${fa(n / 1e9, 1)} گیگ` : n > 1e6 ? `${fa(n / 1e6, 1)} مگ` : `${fa(n / 1e3)} کیلو`;

export function Tile({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "up" | "down" }) {
  return <div className="adm-tile"><div className="muted">{label}</div><b className={tone === "up" ? "pos" : tone === "down" ? "neg" : ""}>{value}</b>{sub && <small className="muted">{sub}</small>}</div>;
}
/** Minimal daily bar chart (one series). */
export function Bars({ data, fmt = (n) => fa(n) }: { data: { day: string; n: number }[]; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.n)); const w = 100 / Math.max(1, data.length);
  const [hover, setHover] = useState<number | null>(null); const h = hover == null ? data[data.length - 1] : data[hover];
  return (
    <div className="adm-bars">
      <div className="muted" style={{ fontSize: 12, minHeight: 18 }}>{h && `${new Date(h.day).toLocaleDateString("fa-IR")}: ${fmt(h.n)}`}</div>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => <rect key={d.day} x={i * w + w * 0.15} width={w * 0.7} y={40 - (d.n / max) * 38} height={Math.max(0.3, (d.n / max) * 38)} rx={0.4}
          fill={hover === i ? "var(--accent-h, var(--accent))" : "var(--accent)"} opacity={hover == null || hover === i ? 1 : 0.55} onMouseEnter={() => setHover(i)} />)}
      </svg>
    </div>
  );
}
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <label className="adm-switch"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} /><span />{label}</label>;
}
export function Num({ value, onChange, min = 0, max, step = 1, width = 100 }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; width?: number }) {
  return <input type="number" value={value} min={min} max={max} step={step} onChange={(e) => onChange(Number(e.target.value))} style={{ width }} dir="ltr" />;
}
export function Section({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return <section className="panel sec"><div className="panel-head"><h3>{title}</h3><span style={{ flex: 1 }} />{actions}</div>{children}</section>;
}
export function Err({ e }: { e: string | null }) { return e ? <div className="note err">{e}</div> : null; }
