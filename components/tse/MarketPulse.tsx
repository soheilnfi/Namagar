"use client";
// Market summary as pictures: breadth donut and change histogram, queue balance, where the money traded,
// and which sectors individuals bought or sold. Small SVGs, no chart library.
import { fmtInt, fmtCompact, type Prefs } from "@/lib/fmt";

type B = { count: number; up: number; down: number; buyQueue: number; sellQueue: number; value: number; netIndividual: number };
type Sec = { sector: string; name: string; value: number; netIndividual: number };
const UP = "var(--up)", DOWN = "var(--down)", FLAT = "var(--muted)";
const SEC_COLORS = ["#2962ff", "#7e57c2", "#26a69a", "#f5a623", "#ec407a", "#8d8d93"];
const short = (s: string) => s.replace(/^(محصولات|استخراج|ساخت)\s/, "").split(/[\s،]/).slice(0, 2).join(" ");

function Donut({ parts, size = 74, w = 11 }: { parts: { v: number; c: string }[]; size?: number; w?: number }) {
  const r = (size - w) / 2, C = 2 * Math.PI * r, tot = parts.reduce((a, p) => a + p.v, 0) || 1; let off = 0;
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)", flex: "none" }}>
    <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--panel2)" strokeWidth={w} />
    {parts.map((p, i) => { const len = (p.v / tot) * C; const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.c} strokeWidth={w} strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-off} className="mp-arc" />; off += len; return el; })}
  </svg>;
}

export default function MarketPulse({ b, sectors, changes, p }: { b: B; sectors: Sec[]; changes: number[]; p: Prefs }) {
  const flat = Math.max(0, b.count - b.up - b.down);
  // change histogram: −6% … +6% in 1% buckets (Tehran limit is usually ±5%)
  const bins = Array.from({ length: 12 }, (_, i) => ({ lo: i - 6, n: 0 }));
  for (const c of changes) { const i = Math.min(11, Math.max(0, Math.floor(c) + 6)); bins[i].n++; }
  const maxBin = Math.max(1, ...bins.map((x) => x.n));
  const q = b.buyQueue + b.sellQueue || 1;
  const byVal = [...sectors].filter((s) => s.value > 0).sort((a, c) => c.value - a.value); const top = byVal.slice(0, 5); const rest = byVal.slice(5).reduce((a, s) => a + s.value, 0);
  const share = [...top.map((s, i) => ({ name: short(s.name), v: s.value, c: SEC_COLORS[i] })), ...(rest > 0 ? [{ name: "سایر", v: rest, c: SEC_COLORS[5] }] : [])];
  const flows = [...sectors].filter((s) => s.netIndividual !== 0).sort((a, c) => c.netIndividual - a.netIndividual);
  const fl = [...flows.slice(0, 3), ...flows.slice(-3).filter((s) => !flows.slice(0, 3).includes(s))]; const maxF = Math.max(1, ...fl.map((s) => Math.abs(s.netIndividual)));
  return <div className="mp">
    <div className="panel mp-card">
      <div className="mp-k">مثبت / منفی <span className="muted">از {fmtInt(b.count, p)} نماد</span></div>
      <div className="mp-row">
        <Donut parts={[{ v: b.up, c: UP }, { v: flat, c: FLAT }, { v: b.down, c: DOWN }]} />
        <div className="mp-legend"><span><i style={{ background: UP }} />مثبت <b className="up">{fmtInt(b.up, p)}</b></span><span><i style={{ background: FLAT }} />بی‌تغییر <b>{fmtInt(flat, p)}</b></span><span><i style={{ background: DOWN }} />منفی <b className="down">{fmtInt(b.down, p)}</b></span></div>
      </div>
      <svg className="mp-hist" viewBox="0 0 120 30" preserveAspectRatio="none" aria-label="توزیع درصد تغییر پایانی">
        {bins.map((x, i) => { const h = (x.n / maxBin) * 28; return <rect key={i} x={i * 10 + 1} y={30 - h} width={8} height={h} rx={1.5} fill={x.lo < 0 ? DOWN : UP} opacity={0.35 + 0.65 * (x.n / maxBin)}><title>{`${x.lo}٪ تا ${x.lo + 1}٪: ${x.n} نماد`}</title></rect>; })}
      </svg>
      <div className="mp-axis" dir="ltr"><span>−6%</span><span>0</span><span>+6%</span></div>
    </div>
    <div className="panel mp-card">
      <div className="mp-k">صف خرید / فروش</div>
      <div className="mp-big"><b className="up">{fmtInt(b.buyQueue, p)}</b><span className="muted">در برابر</span><b className="down">{fmtInt(b.sellQueue, p)}</b></div>
      <div className="mp-split"><div style={{ flex: b.buyQueue || 0.0001, background: UP }} /><div style={{ flex: b.sellQueue || 0.0001, background: DOWN }} /></div>
      <div className="mp-axis"><span>{fmtInt(Math.round((b.buyQueue / q) * 100), p)}٪ صف خرید</span><span>{fmtInt(Math.round((b.sellQueue / q) * 100), p)}٪ صف فروش</span></div>
    </div>
    <div className="panel mp-card">
      <div className="mp-k">ارزش معاملات <span className="muted">تومان</span></div>
      <div className="mp-big"><b>{fmtCompact(b.value, p)}</b></div>
      <div className="mp-split">{share.map((s) => <div key={s.name} title={`${s.name}: ${fmtCompact(s.v, p)}`} style={{ flex: s.v, background: s.c }} />)}</div>
      <div className="mp-legend wrap">{share.map((s) => <span key={s.name}><i style={{ background: s.c }} />{s.name} <b>{fmtInt(Math.round((s.v / (b.value || 1)) * 100), p)}٪</b></span>)}</div>
    </div>
    <div className="panel mp-card">
      <div className="mp-k">ورود پول حقیقی <b className={b.netIndividual >= 0 ? "up" : "down"} style={{ marginInlineStart: 6 }}>{fmtCompact(b.netIndividual, p)}</b></div>
      <div className="mp-flows">{fl.map((s) => { const w = (Math.abs(s.netIndividual) / maxF) * 50; const pos = s.netIndividual >= 0; return <div key={s.sector} className="mp-flow" title={`${s.name}: ${fmtCompact(s.netIndividual, p)}`}>
        <span className="mp-fn">{short(s.name)}</span>
        <span className="mp-ft"><span className="mp-mid" /><span className="mp-fb" style={{ width: `${w}%`, background: pos ? UP : DOWN, [pos ? "insetInlineStart" : "insetInlineEnd"]: "50%" } as React.CSSProperties} /></span>
        <b className={pos ? "up" : "down"}>{fmtCompact(s.netIndividual, p)}</b></div>; })}</div>
    </div>
  </div>;
}
