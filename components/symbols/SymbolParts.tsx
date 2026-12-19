"use client";
import { useEffect, useState } from "react";
import type { Candle } from "@/lib/market/types";

const RANGES = [{ k: "1D", fa: "۱ روز", tf: "15m", n: 96 }, { k: "5D", fa: "۵ روز", tf: "1h", n: 120 }, { k: "1M", fa: "۱ ماه", tf: "4h", n: 180 }, { k: "3M", fa: "۳ ماه", tf: "1D", n: 92 },
  { k: "6M", fa: "۶ ماه", tf: "1D", n: 183 }, { k: "1Y", fa: "۱ سال", tf: "1D", n: 365 }, { k: "5Y", fa: "۵ سال", tf: "1W", n: 261 }, { k: "ALL", fa: "همه", tf: "1W", n: 1000 }] as const;
const nf = (n: number, d = 2) => n.toLocaleString("fa-IR", { maximumFractionDigits: d });

/** Area chart with range buttons and a hover read-out (overview tab). */
export function SymbolChart({ symbol, eod, decimals }: { symbol: string; eod: boolean; decimals: number }) {
  const ranges = RANGES.filter((r) => !eod || r.tf === "1D" || r.tf === "1W");
  const [range, setRange] = useState<string>(eod ? "1Y" : "1M"); const [c, setC] = useState<Candle[] | null>(null); const [hov, setHov] = useState<number | null>(null);
  useEffect(() => {
    const r = ranges.find((x) => x.k === range)!; setC(null);
    fetch(`/api/candles?symbol=${symbol}&tf=${r.tf}&limit=${r.n}`).then((x) => x.json()).then((j) => setC(j.candles ?? [])).catch(() => setC([]));
  }, [range, symbol]); // eslint-disable-line react-hooks/exhaustive-deps
  const W = 900, H = 320, pad = 8;
  const body = (() => {
    if (!c) return <p className="muted sc-msg">…</p>; if (c.length < 2) return <p className="muted sc-msg">دیتایی برای این بازه نیست</p>;
    const hi = Math.max(...c.map((k) => k.c)), lo = Math.min(...c.map((k) => k.c)), span = hi - lo || 1;
    const x = (i: number) => pad + (i / (c.length - 1)) * (W - 2 * pad), y = (v: number) => pad + (1 - (v - lo) / span) * (H - 2 * pad);
    const up = c[c.length - 1].c >= c[0].c; const col = up ? "var(--up)" : "var(--down)";
    const line = c.map((k, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(k.c).toFixed(1)}`).join("");
    const h = hov != null ? c[hov] : null;
    return <>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" onMouseLeave={() => setHov(null)}
        onMouseMove={(e) => { const b = (e.currentTarget as SVGSVGElement).getBoundingClientRect(); const rel = (e.clientX - b.left) / b.width; setHov(Math.max(0, Math.min(c.length - 1, Math.round(rel * (c.length - 1))))); }}>
        <defs><linearGradient id="scg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={up ? "#089981" : "#f23645"} stopOpacity=".28" /><stop offset="1" stopColor={up ? "#089981" : "#f23645"} stopOpacity="0" /></linearGradient></defs>
        <line x1={0} x2={W} y1={y(c[0].c)} y2={y(c[0].c)} stroke="var(--muted)" strokeDasharray="2 4" strokeWidth={1} />
        <path d={`${line}L${x(c.length - 1)},${H}L${x(0)},${H}Z`} fill="url(#scg)" /><path d={line} fill="none" stroke={col} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        {hov != null && <><line x1={x(hov)} x2={x(hov)} y1={0} y2={H} stroke="var(--muted)" strokeWidth={1} vectorEffect="non-scaling-stroke" /><circle cx={x(hov)} cy={y(c[hov].c)} r={4} fill={col} /></>}
      </svg>
      <div className="sc-read">{h ? <><b>{nf(h.c, decimals)}</b><span className="muted">{new Date(h.t * 1000).toLocaleString("fa-IR", { dateStyle: "medium", ...(range === "1D" || range === "5D" ? { timeStyle: "short" } : {}) })}</span></>
        : <span className={up ? "up" : "down"} dir="ltr">{up ? "+" : ""}{nf(((c[c.length - 1].c - c[0].c) / c[0].c) * 100)}٪ <span className="muted">در این بازه</span></span>}</div>
    </>;
  })();
  return <div className="sc">
    <div className="sc-ranges">{ranges.map((r) => <button key={r.k} className={range === r.k ? "on" : ""} onClick={() => setRange(r.k)}>{r.fa}</button>)}</div>
    <div className="sc-body">{body}</div>
  </div>;
}

export function WatchBtn({ symbol }: { symbol: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { fetch("/api/watchlist").then((r) => r.json()).then((j) => setOn((Array.isArray(j) ? j : []).includes(symbol))).catch(() => setOn(false)); }, [symbol]);
  const toggle = async () => {
    const j = await fetch("/api/watchlist").then((r) => r.json()); const list: string[] = Array.isArray(j) ? j : [];
    const next = list.includes(symbol) ? list.filter((s) => s !== symbol) : [...list, symbol];
    const r = await fetch("/api/watchlist", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ symbols: next }) });
    if (r.status === 401) { location.href = `/login?next=/symbols/${symbol}`; return; } if (r.ok) setOn(next.includes(symbol));
  };
  return <button className={`btn ${on ? "" : "primary-b"}`} onClick={toggle} disabled={on === null}>{on ? "✓ در واچ‌لیست" : "+ واچ‌لیست"}</button>;
}

/** Half-circle gauge for the indicator summary; score in [-1, 1]. */
export function Gauge({ score, label, title, size = 260 }: { score: number; label: string; title?: string; size?: number }) {
  const segs = [["نزولی قوی", "#f23645"], ["نزولی", "#f7525f"], ["خنثی", "#787b86"], ["صعودی", "#22ab94"], ["صعودی قوی", "#089981"]];
  const r = 100, cx = 120, cy = 112; const ang = (s: number) => Math.PI * (1 - (s + 1) / 2);
  const pt = (a: number, rr = r) => [cx + rr * Math.cos(a), cy - rr * Math.sin(a)];
  const a = ang(Math.max(-1, Math.min(1, score))); const [nx, ny] = pt(a, 78);
  const col = score > 0.1 ? "var(--up)" : score < -0.1 ? "var(--down)" : "var(--muted)";
  return <div className="gauge" style={{ width: size }}>
    {title && <div className="gauge-t">{title}</div>}
    <svg viewBox="0 0 240 130" width="100%">
      {segs.map(([nm, c], i) => { const a1 = Math.PI * (1 - i / 5) - 0.02, a0 = Math.PI * (1 - (i + 1) / 5) + 0.02; const [x1, y1] = pt(a1), [x0, y0] = pt(a0);
        return <path key={nm} d={`M${x1},${y1} A${r},${r} 0 0 1 ${x0},${y0}`} stroke={c} strokeWidth={label === nm ? 10 : 5} fill="none" strokeLinecap="round" opacity={label === nm ? 1 : 0.45} />; })}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--strong)" strokeWidth={3} strokeLinecap="round" /><circle cx={cx} cy={cy} r={6} fill="var(--strong)" />
      <text x={20} y={128} fontSize={9} fill="var(--muted)" textAnchor="middle">نزولی قوی</text><text x={220} y={128} fontSize={9} fill="var(--muted)" textAnchor="middle">صعودی قوی</text>
    </svg>
    <div className="gauge-l" style={{ color: col }}>{label}</div>
  </div>;
}
