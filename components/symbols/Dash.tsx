"use client";
// Symbol overview in a dashboard style: a large glowing chart with a range pill, a dotted volume layer, high/low marks
// and a brush to zoom into part of the range; under it, compact cards with their own little charts.
import { Icon } from "@/components/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import SymbolIcon from "@/components/SymbolIcon";
import type { Candle } from "@/lib/market/types";

const RANGES = [{ k: "1D", fa: "۱ روز", tf: "15m", n: 96 }, { k: "5D", fa: "۵ روز", tf: "1h", n: 120 }, { k: "1M", fa: "۱ ماه", tf: "4h", n: 180 }, { k: "3M", fa: "۳ ماه", tf: "1D", n: 92 },
  { k: "6M", fa: "۶ ماه", tf: "1D", n: 183 }, { k: "1Y", fa: "۱ سال", tf: "1D", n: 365 }, { k: "5Y", fa: "۵ سال", tf: "1W", n: 261 }, { k: "ALL", fa: "همه", tf: "1W", n: 1000 }] as const;
const nf = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? "—" : n.toLocaleString("fa-IR", { maximumFractionDigits: d }));
const big = (n: number) => n >= 1e9 ? `${nf(n / 1e9, 1)}B` : n >= 1e6 ? `${nf(n / 1e6, 1)}M` : n >= 1e3 ? `${nf(n / 1e3, 1)}K` : nf(n, 0);
const intra = (k: string) => k === "1D" || k === "5D" || k === "1M";
const when = (t: number, k: string) => new Date(t * 1000).toLocaleString("fa-IR", intra(k) ? { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" } : { year: "numeric", month: "short", day: "numeric" });

/** Big chart. */
export function HeroChart({ symbol, eod, decimals }: { symbol: string; eod: boolean; decimals: number }) {
  const ranges = RANGES.filter((r) => !eod || r.tf === "1D" || r.tf === "1W");
  const [range, setRange] = useState<string>(eod ? "1Y" : "1M"); const [all, setAll] = useState<Candle[] | null>(null);
  const [win, setWin] = useState<[number, number]>([0, 1]); const [hov, setHov] = useState<number | null>(null); const [gen, setGen] = useState(0);
  useEffect(() => {
    const r = ranges.find((x) => x.k === range)!; setAll(null); setWin([0, 1]); setHov(null);
    fetch(`/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${r.tf}&limit=${r.n}`).then((x) => x.json()).then((j) => { setAll(j.candles ?? []); setGen((g) => g + 1); }).catch(() => setAll([]));
  }, [range, symbol]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = useMemo(() => { if (!all) return null; const n = all.length; const a = Math.floor(win[0] * (n - 1)), b = Math.ceil(win[1] * (n - 1)); return all.slice(a, Math.max(a + 2, b + 1)); }, [all, win]);
  const W = 1000, H = 300, P = 10;
  const g = useMemo(() => {
    if (!c || c.length < 2) return null;
    const hi = Math.max(...c.map((k) => k.h)), lo = Math.min(...c.map((k) => k.l)), span = hi - lo || 1; const vmax = Math.max(1, ...c.map((k) => k.v));
    const x = (i: number) => P + (i / (c.length - 1)) * (W - 2 * P), y = (v: number) => 18 + (1 - (v - lo) / span) * (H - 50);
    const line = c.map((k, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(k.c).toFixed(1)}`).join("");
    const hiI = c.findIndex((k) => k.h === hi), loI = c.findIndex((k) => k.l === lo);
    const avg = c.reduce((s, k) => s + k.c, 0) / c.length;
    return { hi, lo, x, y, line, hiI, loI, vmax, avg, up: c[c.length - 1].c >= c[0].c };
  }, [c]);
  const h = hov != null && c ? c[hov] : null;
  const col = g?.up ? "#089981" : "#f23645";
  return <section className="dh">
    <div className="dh-top">
      <div className="dh-read">{h ? <><b className="ltr">{nf(h.c, decimals)}</b><span>{when(h.t, range)}</span></>
        : c && c.length > 1 ? <><b className={g?.up ? "up" : "down"} dir="ltr">{g!.up ? "+" : ""}{nf(((c[c.length - 1].c - c[0].c) / c[0].c) * 100)}٪</b><span>در این بازه</span></> : <span>…</span>}</div>
      <div className="dh-ranges">{ranges.map((r) => <button key={r.k} className={range === r.k ? "on" : ""} onClick={() => setRange(r.k)}>{r.fa}</button>)}</div>
    </div>
    <div className="dh-plot">
      {!c ? <div className="dh-skel" /> : !g ? <p className="muted dh-msg">دیتایی برای این بازه نیست</p> :
        <svg key={gen + ":" + win.join()} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onMouseLeave={() => setHov(null)}
          onMouseMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setHov(Math.max(0, Math.min(c.length - 1, Math.round(((e.clientX - b.left) / b.width) * (c.length - 1))))); }}>
          <defs>
            <linearGradient id="dhg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={col} stopOpacity=".26" /><stop offset="1" stopColor={col} stopOpacity="0" /></linearGradient>
            <filter id="dhglow" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="5" /></filter>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={18 + f * (H - 50)} y2={18 + f * (H - 50)} className="dh-grid" />)}
          {c.map((k, i) => { const vh = (k.v / g.vmax) * (H * 0.42); return vh > 0.5 ? <line key={i} x1={g.x(i)} x2={g.x(i)} y1={H} y2={H - vh} className="dh-vol" style={{ animationDelay: `${(i / c.length) * 500}ms` }} /> : null; })}
          <line x1={0} x2={W} y1={g.y(g.avg)} y2={g.y(g.avg)} className="dh-avg" />
          <path d={`${g.line}L${g.x(c.length - 1)},${H}L${g.x(0)},${H}Z`} fill="url(#dhg)" className="dh-area" />
          <path d={g.line} fill="none" stroke={col} strokeWidth={5} opacity={0.35} filter="url(#dhglow)" pathLength={1} className="dh-draw" />
          <path d={g.line} fill="none" stroke={col} strokeWidth={2} vectorEffect="non-scaling-stroke" pathLength={1} className="dh-draw" />
          {hov != null && <><line x1={g.x(hov)} x2={g.x(hov)} y1={0} y2={H} className="dh-cross" /><circle cx={g.x(hov)} cy={g.y(c[hov].c)} r={5} fill={col} stroke="var(--card)" strokeWidth={2} /></>}
        </svg>}
      {g && c && hov == null && <>
        <span className={`dh-mark hi ${g.y(g.hi) / H < 0.3 ? "flip" : ""}`} style={{ left: `${(g.x(g.hiI) / W) * 100}%`, top: `${(g.y(g.hi) / H) * 100}%` }}><em>سقف</em>{nf(g.hi, decimals)}</span>
        <span className="dh-mark lo" style={{ left: `${(g.x(g.loI) / W) * 100}%`, top: `${(g.y(g.lo) / H) * 100}%` }}><em>کف</em>{nf(g.lo, decimals)}</span></>}
    </div>
    {all && all.length > 20 && <Brush data={all} win={win} setWin={setWin} up={!!g?.up} rangeKey={range} />}
  </section>;
}

/** Overview strip under the chart; drag the window, or its edges, to zoom. */
function Brush({ data, win, setWin, up, rangeKey }: { data: Candle[]; win: [number, number]; setWin: (w: [number, number]) => void; up: boolean; rangeKey: string }) {
  const ref = useRef<HTMLDivElement>(null); const drag = useRef<{ mode: "a" | "b" | "m"; x: number; w: [number, number] } | null>(null);
  const hi = Math.max(...data.map((k) => k.c)), lo = Math.min(...data.map((k) => k.c)), sp = hi - lo || 1;
  const pts = data.map((k, i) => `${((i / (data.length - 1)) * 100).toFixed(2)},${(26 - ((k.c - lo) / sp) * 22).toFixed(2)}`).join(" ");
  // the strip is laid out left-to-right in time, whatever the page direction
  const frac = (clientX: number) => { const b = ref.current!.getBoundingClientRect(); return (clientX - b.left) / b.width; };
  useEffect(() => {
    const mv = (e: PointerEvent) => { const d = drag.current; if (!d) return; const dx = frac(e.clientX) - d.x; let [a, b] = d.w; const minW = 0.06;
      if (d.mode === "m") { const w = b - a; a = Math.max(0, Math.min(1 - w, a + dx)); b = a + w; }
      else if (d.mode === "a") a = Math.max(0, Math.min(b - minW, a + dx)); else b = Math.min(1, Math.max(a + minW, b + dx));
      setWin([a, b]); };
    const up = () => { drag.current = null; document.body.classList.remove("dragging"); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
  }, [setWin]);
  const start = (mode: "a" | "b" | "m") => (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); drag.current = { mode, x: frac(e.clientX), w: win }; document.body.classList.add("dragging"); };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => data[Math.round(f * (data.length - 1))]);
  return <div className="dh-brush" dir="ltr">
    <div className="dh-strip" ref={ref} onDoubleClick={() => setWin([0, 1])} title="برای بزرگ‌نمایی بکشید · دوبار کلیک برای بازنشانی">
      <svg viewBox="0 0 100 28" preserveAspectRatio="none"><polyline points={pts} fill="none" stroke={up ? "#089981" : "#f23645"} strokeWidth={1} vectorEffect="non-scaling-stroke" opacity={0.7} /></svg>
      <div className="dh-win" style={{ left: `${win[0] * 100}%`, width: `${(win[1] - win[0]) * 100}%` }} onPointerDown={start("m")}>
        <i className="a" onPointerDown={start("a")} /><i className="b" onPointerDown={start("b")} />
      </div>
    </div>
    <div className="dh-ticks">{ticks.map((k, i) => <span key={i}>{k ? when(k.t, rangeKey === "1D" || rangeKey === "5D" ? rangeKey : "1Y") : ""}</span>)}</div>
  </div>;
}

/** Step-style sparkline with a dotted fill, like a little equaliser. */
function Spark({ c, up }: { c: number[]; up: boolean }) {
  if (c.length < 2) return null; const hi = Math.max(...c), lo = Math.min(...c), sp = hi - lo || 1; const W = 200, H = 44;
  const y = (v: number) => 4 + (1 - (v - lo) / sp) * (H - 8); const dx = W / (c.length - 1);
  const d = c.map((v, i) => (i ? `H${(i * dx).toFixed(1)}V${y(v).toFixed(1)}` : `M0,${y(v).toFixed(1)}`)).join("");
  return <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="dk-spark">
    <defs><pattern id={`dots${up ? "u" : "d"}`} width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".8" fill={up ? "#089981" : "#f23645"} opacity=".45" /></pattern></defs>
    <path d={`${d}V${H}H0Z`} fill={`url(#dots${up ? "u" : "d"})`} /><path d={d} fill="none" stroke={up ? "#089981" : "#f23645"} strokeWidth={1.6} vectorEffect="non-scaling-stroke" pathLength={1} className="dh-draw" />
  </svg>;
}

/** Cards of related symbols, each with a step sparkline of its last 60 days. */
export function PeerCards({ peers }: { peers: { symbol: string; name: string; r: number }[] }) {
  const [data, setData] = useState<Record<string, Candle[]>>({});
  useEffect(() => { peers.forEach((p) => fetch(`/api/candles?symbol=${encodeURIComponent(p.symbol)}&tf=1D&limit=60`).then((x) => x.json()).then((j) => setData((d) => ({ ...d, [p.symbol]: j.candles ?? [] }))).catch(() => {})); }, [peers]);
  return <div className="dk dk-peers"><h3><span className="dk-ic"><Icon n="compare" size={14} /></span>نمادهای هم‌جهت</h3>
    {peers.map((p, i) => { const c = data[p.symbol]; const last = c?.[c.length - 1], first = c?.[0]; const ch = last && first ? ((last.c - first.c) / first.c) * 100 : null;
      return <Link key={p.symbol} href={`/symbols/${p.symbol}`} className="dk-peer" style={{ animationDelay: `${i * 80}ms` }}>
        <div className="dk-peer-h"><SymbolIcon symbol={p.symbol} size={26} /><span>{p.name}</span><b className={ch == null ? "muted" : ch >= 0 ? "up" : "down"} dir="ltr">{ch == null ? "" : `${ch >= 0 ? "+" : ""}${nf(ch, 1)}٪`}</b></div>
        <div className="dk-peer-b"><div><span className="muted">آخرین قیمت</span><b className="ltr">{last ? nf(last.c, 2) : "…"}</b><span className="muted">هم‌بستگی {nf(p.r, 2)}</span></div>{c && <Spark c={c.map((k) => k.c)} up={(ch ?? 0) >= 0} />}</div>
      </Link>; })}
  </div>;
}

/** Volume as a dot matrix; daily, weekly or monthly buckets. */
export function VolumeCard({ candles }: { candles: Candle[] }) {
  const [mode, setMode] = useState<"d" | "w" | "m">("d");
  const bars = useMemo(() => {
    if (mode === "d") return candles.slice(-40).map((k) => ({ t: k.t, v: k.v }));
    const out: { t: number; v: number }[] = []; const key = (t: number) => { const d = new Date(t * 1000); return mode === "m" ? d.getUTCFullYear() * 12 + d.getUTCMonth() : Math.floor(t / (7 * 86400)); };
    for (const k of candles) { const kk = key(k.t); const l = out[out.length - 1]; if (l && key(l.t) === kk) l.v += k.v; else out.push({ t: k.t, v: k.v }); }
    return out.slice(mode === "w" ? -30 : -24);
  }, [candles, mode]);
  const vmax = Math.max(1, ...bars.map((b) => b.v)); const last = bars[bars.length - 1]?.v ?? 0; const prev = bars[bars.length - 2]?.v ?? 0; const ch = prev ? ((last - prev) / prev) * 100 : null;
  const ROWS = 18;
  return <div className="dk dk-vol"><h3><span className="dk-ic"><Icon n="volume" size={14} /></span>حجم معاملات
    <span className="dk-tabs">{([["d", "روزانه"], ["w", "هفتگی"], ["m", "ماهانه"]] as const).map(([k, fa]) => <button key={k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>{fa}</button>)}</span></h3>
    <div className="dk-big"><b className="ltr">{big(last)}</b>{ch != null && <span className={ch >= 0 ? "up" : "down"} dir="ltr">{ch >= 0 ? "+" : ""}{nf(ch, 1)}٪</span>}</div>
    <div className="dk-dots" key={mode} dir="ltr">{bars.map((b, i) => { const n = Math.max(1, Math.round((b.v / vmax) * ROWS)); return <div key={i} title={`${new Date(b.t * 1000).toLocaleDateString("fa-IR")} · ${big(b.v)}`} style={{ animationDelay: `${i * 18}ms` }}>
      {Array.from({ length: n }, (_, j) => <i key={j} className={i === bars.length - 1 ? "last" : ""} />)}</div>; })}</div>
  </div>;
}

/** Snapshot: prev close and open over an arc, plus day and 52-week ranges with the price's place in each. */
export function SnapshotCard({ st, price, decimals }: { st: { open: number | null; prevClose: number | null; dayLow: number | null; dayHigh: number | null; low52: number | null; high52: number | null }; price: number | null; decimals: number }) {
  const pos = (lo: number | null, hi: number | null) => (price == null || lo == null || hi == null || hi <= lo ? 0.5 : Math.max(0, Math.min(1, (price - lo) / (hi - lo))));
  const p52 = pos(st.low52, st.high52); const a = Math.PI * (1 - p52);
  const Range = ({ lo, hi, t }: { lo: number | null; hi: number | null; t: string }) => <div className="dk-rng"><div className="dk-rng-l"><span><em>کف</em>{nf(lo, decimals)}</span><span><em>سقف</em>{nf(hi, decimals)}</span></div>
    <div className="dk-rng-bar" dir="ltr"><span style={{ left: `${pos(lo, hi) * 100}%` }} /></div><div className="muted dk-rng-t">{t}</div></div>;
  return <div className="dk dk-snap"><h3><span className="dk-ic"><Icon n="target" size={14} /></span>نمای کلی قیمت</h3>
    <div className="dk-arc"><svg viewBox="0 0 200 100">
      {[0, 1, 2].map((k) => <path key={k} d={`M${30 + k * 12},96 A${70 - k * 12},${70 - k * 12} 0 0 1 ${170 - k * 12},96`} fill="none" stroke="var(--line)" strokeWidth={2} />)}
      <path d="M30,96 A70,70 0 0 1 170,96" fill="none" stroke="var(--strong)" strokeWidth={3} strokeLinecap="round" pathLength={1} strokeDasharray={`${p52} 1`} className="dk-arc-on" />
      <circle cx={100 + 70 * Math.cos(a)} cy={96 - 70 * Math.sin(a)} r={5} fill="var(--strong)" />
    </svg><div className="dk-arc-v"><div><span className="muted">پایانی قبل</span><b className="ltr">{nf(st.prevClose, decimals)}</b></div><div><span className="muted">باز شدن</span><b className="ltr">{nf(st.open, decimals)}</b></div></div></div>
    <Range lo={st.dayLow} hi={st.dayHigh} t="بازه‌ی امروز" /><Range lo={st.low52} hi={st.high52} t="بازه‌ی ۵۲ هفته" />
  </div>;
}
