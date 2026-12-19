"use client";
// Small multi-line SVG chart for return curves (percent). No library, theme colors from CSS variables.
import { useState } from "react";

export type Series = { key: string; fa: string; pts: { t: number; v: number }[]; color: string; bold?: boolean };
export const PALETTE = ["var(--accent)", "#f59e0b", "#10b981", "#ef4444", "#8b5cf6", "#06b6d4", "#94a3b8"];

export default function Lines({ series, height = 240, unit = "٪", fmt }: { series: Series[]; height?: number; unit?: string; fmt: (n: number) => string }) {
  const [hide, setHide] = useState<Set<string>>(new Set()); const [hover, setHover] = useState<number | null>(null);
  const vis = series.filter((s) => !hide.has(s.key) && s.pts.length > 1);
  const all = vis.flatMap((s) => s.pts); if (!all.length) return <p className="muted">داده‌ی کافی نیست.</p>;
  const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
  let lo = Math.min(0, ...all.map((p) => p.v)), hi = Math.max(0, ...all.map((p) => p.v)); if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const W = 800, H = height, P = 6;
  const x = (t: number) => P + ((t - t0) / Math.max(1, t1 - t0)) * (W - 2 * P);
  const y = (v: number) => P + (1 - (v - lo) / (hi - lo)) * (H - 2 * P);
  const near = (s: Series, t: number) => s.pts.reduce((b, p) => (Math.abs(p.t - t) < Math.abs(b.t - t) ? p : b), s.pts[0]);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height, direction: "ltr" }} preserveAspectRatio="none"
        onMouseMove={(e) => { const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); setHover(t0 + ((e.clientX - r.left) / r.width) * (t1 - t0)); }} onMouseLeave={() => setHover(null)}>
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--border)" strokeDasharray="4 4" />
        {vis.map((s) => <polyline key={s.key} fill="none" stroke={s.color} strokeWidth={s.bold ? 2.5 : 1.4} vectorEffect="non-scaling-stroke" points={s.pts.map((p) => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ")} />)}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="var(--muted)" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />}
      </svg>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", fontSize: 12, marginTop: 6 }}>
        {hover != null && <span className="muted">{new Date(hover * 1000).toLocaleDateString("fa-IR")}</span>}
        {series.map((s) => <button key={s.key} onClick={() => { const n = new Set(hide); if (n.has(s.key)) n.delete(s.key); else n.add(s.key); setHide(n); }} style={{ opacity: hide.has(s.key) ? 0.4 : 1, display: "inline-flex", gap: 4, alignItems: "center" }}>
          <span style={{ width: 10, height: 3, background: s.color, display: "inline-block" }} />{s.fa}{s.pts.length ? `: ${fmt(hover != null ? near(s, hover).v : s.pts[s.pts.length - 1].v)}${unit}` : ""}</button>)}
      </div>
    </div>
  );
}
