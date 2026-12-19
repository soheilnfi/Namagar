"use client";
/** Small labelled bar chart for a handful of values (e.g. monthly sales). Negative values go below the axis. */
export default function Bars({ data, fmt }: { data: { label: string; v: number }[]; fmt: (n: number) => string }) {
  const W = 480, H = 200, P = { t: 18, b: 22, x: 8 };
  const hi = Math.max(0, ...data.map((d) => d.v)), lo = Math.min(0, ...data.map((d) => d.v)); const span = hi - lo || 1;
  const Y = (v: number) => P.t + ((hi - v) / span) * (H - P.t - P.b);
  const bw = (W - 2 * P.x) / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label="نمودار ستونی">
      <line x1={P.x} x2={W - P.x} y1={Y(0)} y2={Y(0)} stroke="var(--border)" />
      {data.map((d, i) => {
        const x = W - P.x - (i + 1) * bw + bw * 0.18; const w = bw * 0.64; // right-to-left: oldest on the right
        const y = Math.min(Y(d.v), Y(0)); const h = Math.max(1, Math.abs(Y(d.v) - Y(0)));
        return <g key={i}>
          <rect x={x} y={y} width={w} height={h} rx="2" fill={d.v >= 0 ? "#089981" : "#f23645"} opacity={i === data.length - 1 ? 1 : 0.7} />
          <text x={x + w / 2} y={y - 4} fontSize="11" fill="var(--text)" textAnchor="middle">{fmt(d.v)}</text>
          <text x={x + w / 2} y={H - 6} fontSize="11" fill="var(--muted)" textAnchor="middle">{d.label}</text>
        </g>;
      })}
    </svg>
  );
}
