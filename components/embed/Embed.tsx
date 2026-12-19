// Widget building blocks (spec §16): server-rendered, no account, no cookies, refreshed by the page itself.
import type { Candle } from "@/lib/market/types";
import { brand } from "@/lib/brand";

export const theme = (v?: string) => (v === "light" ? "light" : "dark");
const SITE = process.env.PUBLIC_URL || "";
export function Frame({ t, refresh = 60, children }: { t: "light" | "dark"; refresh?: number; children: React.ReactNode }) {
  return <div className="emb">
    <meta httpEquiv="refresh" content={String(refresh)} />
    <script dangerouslySetInnerHTML={{ __html: `document.documentElement.dataset.theme=${JSON.stringify(t)}` }} />
    {children}
  </div>;
}
export const Credit = ({ symbol }: { symbol?: string }) =>
  <a className="emb-credit" href={`${SITE}${symbol ? `/chart/${encodeURIComponent(symbol)}` : "/"}`} target="_blank" rel="noopener">{brand.name}</a>;

export const nf = (n: number, d = 0) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: d, minimumFractionDigits: 0 }).format(n);
export const decOf = (n: number, d: number) => (Math.abs(n) < 10 ? Math.max(d, 4) : Math.abs(n) < 100 ? Math.max(d, 2) : d);

/** Candles or a line as plain SVG, scaled to the box. */
export function MiniChart({ candles, type, w = 600, h = 300 }: { candles: Candle[]; type: "candle" | "line" | "area"; w?: number; h?: number }) {
  if (candles.length < 2) return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" />;
  const pad = 4, axis = 56; const hi = Math.max(...candles.map((c) => (type === "candle" ? c.h : c.c))), lo = Math.min(...candles.map((c) => (type === "candle" ? c.l : c.c)));
  const span = hi - lo || 1; const cw = (w - axis - pad) / candles.length;
  const y = (v: number) => pad + (1 - (v - lo) / span) * (h - 2 * pad); const x = (i: number) => pad + i * cw + cw / 2;
  const up = candles[candles.length - 1].c >= candles[0].c;
  const line = candles.map((c, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(c.c).toFixed(1)}`).join("");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => lo + span * k);
  const d = decOf(hi, 0);
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="100%" preserveAspectRatio="none" role="img">
    {ticks.map((v) => <g key={v}><line x1={0} x2={w - axis} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth={1} />
      <text x={w - axis + 4} y={y(v) + 4} fontSize={10} fill="var(--muted)">{nf(v, d)}</text></g>)}
    {type === "candle" ? candles.map((c, i) => { const g = c.c >= c.o; const col = g ? "var(--up)" : "var(--down)";
      return <g key={c.t}><line x1={x(i)} x2={x(i)} y1={y(c.h)} y2={y(c.l)} stroke={col} /><rect x={x(i) - cw * 0.35} width={Math.max(1, cw * 0.7)} y={Math.min(y(c.o), y(c.c))} height={Math.max(1, Math.abs(y(c.o) - y(c.c)))} fill={col} /></g>; })
      : <>{type === "area" && <path d={`${line}L${x(candles.length - 1)},${h - pad}L${x(0)},${h - pad}Z`} fill={up ? "var(--up)" : "var(--down)"} opacity={0.12} />}
        <path d={line} fill="none" stroke={up ? "var(--up)" : "var(--down)"} strokeWidth={1.8} /></>}
  </svg>;
}
