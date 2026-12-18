"use client";
import { analyze, valueAt, type Leg } from "@/lib/options/bs";

/** Profit/loss diagram: at expiry (solid) and today by Black-Scholes (dashed). */
export default function Payoff({ legs, spot, T, r, sigma, fmt }: { legs: Leg[]; spot: number; T: number; r: number; sigma: number; fmt: (n: number) => string }) {
  const W = 640, H = 260, P = { l: 8, r: 70, t: 10, b: 22 };
  const a = analyze(legs, spot);
  const now = a.xs.map((x) => valueAt(legs, x, T, r, sigma));
  const all = [...a.ys, ...now]; let lo = Math.min(0, ...all), hi = Math.max(0, ...all); if (hi === lo) hi = lo + 1;
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const X = (x: number) => P.l + ((x - a.xs[0]) / (a.xs[a.xs.length - 1] - a.xs[0])) * (W - P.l - P.r);
  const Y = (y: number) => P.t + ((hi - y) / (hi - lo)) * (H - P.t - P.b);
  const path = (ys: number[]) => ys.map((y, i) => `${i ? "L" : "M"}${X(a.xs[i]).toFixed(1)},${Y(y).toFixed(1)}`).join("");
  const area = (sign: 1 | -1) => `M${X(a.xs[0])},${Y(0)}` + a.ys.map((y, i) => `L${X(a.xs[i]).toFixed(1)},${Y(sign > 0 ? Math.max(0, y) : Math.min(0, y)).toFixed(1)}`).join("") + `L${X(a.xs[a.xs.length - 1])},${Y(0)}Z`;
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", direction: "ltr" }} role="img" aria-label="نمودار سود و زیان استراتژی">
      <path d={area(1)} fill="rgba(8,153,129,.18)" /><path d={area(-1)} fill="rgba(242,54,69,.18)" />
      <line x1={P.l} x2={W - P.r} y1={Y(0)} y2={Y(0)} stroke="var(--border)" />
      <line x1={X(spot)} x2={X(spot)} y1={P.t} y2={H - P.b} stroke="var(--muted)" strokeDasharray="3 3" />
      <text x={X(spot)} y={H - 6} fill="var(--muted)" fontSize="11" textAnchor="middle">{fmt(spot)}</text>
      {a.breakevens.map((b, i) => <g key={i}><circle cx={X(b)} cy={Y(0)} r="3.5" fill="var(--accent)" /><text x={X(b)} y={Y(0) - 8} fill="var(--accent)" fontSize="11" textAnchor="middle">{fmt(b)}</text></g>)}
      <path d={path(now)} fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="5 4" />
      <path d={path(a.ys)} fill="none" stroke="var(--text)" strokeWidth="2" />
      {ticks.map((t, i) => <text key={i} x={W - P.r + 6} y={Y(t) + 4} fill="var(--muted)" fontSize="11">{fmt(t)}</text>)}
    </svg>
  );
}
