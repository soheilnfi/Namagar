"use client";
/** Implied volatility by strike for one expiry (the "smile"). Thin contracts are left out. */
export default function Smile({ calls, puts, spot, fmt }: { calls: { k: number; iv: number }[]; puts: { k: number; iv: number }[]; spot: number; fmt: (n: number) => string }) {
  const W = 480, H = 220, P = { l: 44, r: 10, t: 10, b: 24 };
  const all = [...calls, ...puts];
  if (all.length < 2) return <div className="muted" style={{ padding: 30, textAlign: "center" }}>برای این سررسید قرارداد فعال کافی نیست.</div>;
  const ks = all.map((x) => x.k), ivs = all.map((x) => x.iv);
  const k0 = Math.min(...ks, spot), k1 = Math.max(...ks, spot); const v0 = Math.min(...ivs) * 0.9, v1 = Math.max(...ivs) * 1.1;
  const X = (k: number) => P.l + ((k - k0) / (k1 - k0 || 1)) * (W - P.l - P.r);
  const Y = (v: number) => P.t + ((v1 - v) / (v1 - v0 || 1)) * (H - P.t - P.b);
  const line = (pts: { k: number; iv: number }[]) => [...pts].sort((a, b) => a.k - b.k).map((p, i) => `${i ? "L" : "M"}${X(p.k).toFixed(1)},${Y(p.iv).toFixed(1)}`).join("");
  const ticks = [v0, (v0 + v1) / 2, v1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", direction: "ltr" }} role="img" aria-label="لبخند نوسان">
      {ticks.map((t, i) => <g key={i}><line x1={P.l} x2={W - P.r} y1={Y(t)} y2={Y(t)} stroke="var(--border)" /><text x={P.l - 4} y={Y(t) + 4} fill="var(--muted)" fontSize="10" textAnchor="end">{(t * 100).toFixed(0)}%</text></g>)}
      <line x1={X(spot)} x2={X(spot)} y1={P.t} y2={H - P.b} stroke="var(--muted)" strokeDasharray="3 3" />
      <text x={X(spot)} y={H - 6} fill="var(--muted)" fontSize="10" textAnchor="middle">{fmt(spot)}</text>
      {calls.length > 1 && <path d={line(calls)} fill="none" stroke="#089981" strokeWidth="1.5" />}
      {puts.length > 1 && <path d={line(puts)} fill="none" stroke="#f23645" strokeWidth="1.5" />}
      {calls.map((c) => <circle key={"c" + c.k} cx={X(c.k)} cy={Y(c.iv)} r="3" fill="#089981" />)}
      {puts.map((c) => <circle key={"p" + c.k} cx={X(c.k)} cy={Y(c.iv)} r="3" fill="#f23645" />)}
    </svg>
  );
}
