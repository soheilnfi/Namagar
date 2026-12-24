"use client";
// Small time-series chart for pages (lines and signed bars on one scale, own-range axis, hover read-out).
// No library; colours from the theme. Drawn left-to-right like every chart on the site.
import { useState } from "react";

export type TSeries = { key: string; fa: string; color: string; pts: { t: number; v: number }[]; bars?: boolean; bold?: boolean };
export default function TimeChart({ series, height = 180, fmt, when, baseline, unit = "" }: {
  series: TSeries[]; height?: number; fmt: (n: number) => string; when: (t: number) => string; /** a level drawn across (0 for signed values, 1 for ratios) */ baseline?: number; unit?: string;
}) {
  const [hide, setHide] = useState<Set<string>>(new Set()); const [hover, setHover] = useState<number | null>(null);
  const vis = series.filter((s) => !hide.has(s.key) && s.pts.length > 1);
  const all = vis.flatMap((s) => s.pts).filter((p) => Number.isFinite(p.v));
  if (series.every((s) => s.pts.length < 2)) return <p className="muted" style={{ fontSize: 12.5 }}>داده‌ی کافی نیست.</p>;
  const none = !all.length; if (none) all.push({ t: 0, v: 0 }, { t: 1, v: 1 }); // every series hidden from the legend: keep the frame and the legend so they can be shown again
  const t0 = Math.min(...all.map((p) => p.t)), t1 = Math.max(...all.map((p) => p.t));
  let lo = Math.min(...all.map((p) => p.v)), hi = Math.max(...all.map((p) => p.v));
  if (baseline != null) { lo = Math.min(lo, baseline); hi = Math.max(hi, baseline); }
  if (!(hi - lo > 1e-12)) { hi += Math.abs(hi) * 0.01 || 1; lo -= Math.abs(lo) * 0.01 || 1; }
  const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
  const W = 800, H = height;
  const x = (t: number) => ((t - t0) / Math.max(1, t1 - t0)) * W, y = (v: number) => (1 - (v - lo) / (hi - lo)) * H;
  const near = (s: TSeries, t: number) => s.pts.reduce((b, p) => (Math.abs(p.t - t) < Math.abs(b.t - t) ? p : b), s.pts[0]);
  const zero = y(baseline ?? Math.max(lo, Math.min(hi, 0)));
  return (
    <div className="tchart">
      <div style={{ position: "relative" }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height, direction: "ltr", display: "block" }} preserveAspectRatio="none" role="img" aria-label={series.map((s) => s.fa).join("، ")}
          onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(t0 + ((e.clientX - r.left) / r.width) * (t1 - t0)); }} onMouseLeave={() => setHover(null)}>
          {baseline != null && <line x1={0} x2={W} y1={y(baseline)} y2={y(baseline)} stroke="var(--border)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />}
          {vis.filter((s) => s.bars).map((s) => { const bw = Math.max(1, (W / s.pts.length) * 0.7); return <g key={s.key}>{s.pts.map((p, i) => Number.isFinite(p.v) && <rect key={i} x={x(p.t) - bw / 2} y={Math.min(y(p.v), zero)} width={bw} height={Math.max(0.5, Math.abs(y(p.v) - zero))} fill={s.color} opacity={0.75} />)}</g>; })}
          {vis.filter((s) => !s.bars).map((s) => <polyline key={s.key} fill="none" stroke={s.color} strokeWidth={s.bold ? 2.2 : 1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" points={s.pts.filter((p) => Number.isFinite(p.v)).map((p) => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ")} />)}
          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="var(--muted)" strokeWidth={0.6} vectorEffect="non-scaling-stroke" />}
        </svg>
        <span className="tchart-ax" style={{ top: 2 }}>{fmt(hi - pad)}{unit}</span><span className="tchart-ax" style={{ bottom: 2 }}>{fmt(lo + pad)}{unit}</span>
      </div>
      <div className="tchart-leg">
        <span className="muted">{when(hover ?? t1)}</span>
        {series.map((s) => <button key={s.key} onClick={() => { const n = new Set(hide); if (n.has(s.key)) n.delete(s.key); else n.add(s.key); setHide(n); }} style={{ opacity: hide.has(s.key) ? 0.4 : 1 }} aria-pressed={!hide.has(s.key)}>
          <i style={{ background: s.color }} />{s.fa}{s.pts.length ? <b className="ltr">{fmt(hover != null ? near(s, hover).v : s.pts[s.pts.length - 1].v)}{unit}</b> : null}</button>)}
      </div>
    </div>
  );
}
