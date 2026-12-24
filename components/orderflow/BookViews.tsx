"use client";
// The order book two ways: cumulative depth around the mid price, and resting orders over time as a heat map.
import { useEffect, useRef, useState } from "react";
import { digits, fmtNum, type Prefs } from "@/lib/fmt";

export type DepthPoint = { p: number; q: number; cum: number };
export type HeatCol = { t: number; mid: number; k0: number; q: number[] };

export function DepthChart({ bids, asks, mid, prefs, height = 240 }: { bids: DepthPoint[]; asks: DepthPoint[]; mid: number; prefs: Prefs; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 800, H = height; const lo = bids[bids.length - 1].p, hi = asks[asks.length - 1].p; const top = Math.max(bids[bids.length - 1].cum, asks[asks.length - 1].cum) * 1.05 || 1;
  const x = (p: number) => ((p - lo) / (hi - lo)) * W, y = (c: number) => H - (c / top) * H;
  // steps: the cumulative amount holds until the next price level
  const path = (pts: DepthPoint[], from: number) => { let d = `M${x(from).toFixed(1)},${H}`; let prev = from; for (const pt of pts) { d += ` L${x(prev).toFixed(1)},${y(pt.cum).toFixed(1)} L${x(pt.p).toFixed(1)},${y(pt.cum).toFixed(1)}`; prev = pt.p; } return `${d} L${x(prev).toFixed(1)},${H} Z`; };
  const at = hover == null ? null : hover < mid ? bids.find((b) => b.p <= hover) ?? bids[bids.length - 1] : asks.find((a) => a.p >= hover) ?? asks[asks.length - 1];
  return (
    <div style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", height, display: "block", direction: "ltr" }} role="img" aria-label="نمودار عمق بازار"
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(lo + ((e.clientX - r.left) / r.width) * (hi - lo)); }} onMouseLeave={() => setHover(null)}>
        <path d={path(bids, mid)} fill="var(--up)" fillOpacity={0.22} stroke="var(--up)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <path d={path(asks, mid)} fill="var(--down)" fillOpacity={0.22} stroke="var(--down)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        <line x1={x(mid)} x2={x(mid)} y1={0} y2={H} stroke="var(--muted)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
        {at && <line x1={x(at.p)} x2={x(at.p)} y1={0} y2={H} stroke="var(--text)" strokeWidth={0.7} vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="ltr" style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "var(--muted)", marginTop: 4, direction: "ltr" }}><span>{fmtNum(lo, prefs)}</span><span>{fmtNum(mid, prefs)}</span><span>{fmtNum(hi, prefs)}</span></div>
      <p className="note" style={{ minHeight: 20 }}>{at ? <>تا قیمت <bdi>{fmtNum(at.p, prefs)}</bdi> ({fmtNum(((at.p - mid) / mid) * 100, prefs, 2)}٪ از میانه): <bdi>{fmtNum(at.cum, prefs, 2)}</bdi> واحد سفارش {at.p < mid ? "خرید" : "فروش"} در دفتر است.</> : "نشانگر را روی نمودار ببرید تا مجموع سفارش‌های تا آن قیمت را ببینید."}</p>
    </div>
  );
}

/** Columns are snapshots (oldest left), rows are price bins; brighter means more resting quantity. The line is the mid price. */
export function BookHeat({ cols, step, prefs, height = 340 }: { cols: HeatCol[]; step: number; prefs: Prefs; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null); const wrap = useRef<HTMLDivElement>(null); const [w, setW] = useState(800);
  useEffect(() => { const el = wrap.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  useEffect(() => {
    const c = ref.current; if (!c || !cols.length) return; const dpr = window.devicePixelRatio || 1; c.width = w * dpr; c.height = height * dpr; const ctx = c.getContext("2d")!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(c); const muted = css.getPropertyValue("--muted").trim(), strong = css.getPropertyValue("--strong").trim(), bg = css.getPropertyValue("--panel2").trim();
    const AX = 62, TM = 18, pw = w - AX, ph = height - TM; ctx.clearRect(0, 0, w, height); ctx.fillStyle = bg; ctx.fillRect(0, 0, pw, ph);
    const k0 = Math.min(...cols.map((x) => x.k0)), k1 = Math.max(...cols.map((x) => x.k0 + x.q.length)); const rows = k1 - k0; const rh = ph / rows;
    // colour scale from the 98th percentile so one huge wall does not wash everything else out
    const all = cols.flatMap((x) => x.q).filter((x) => x > 0).sort((a, b) => a - b); const cap = all[Math.floor(all.length * 0.98)] || 1;
    const slots = Math.max(cols.length, 40); const cwid = pw / slots; const x0 = pw - cols.length * cwid;
    cols.forEach((col, i) => {
      const x = x0 + i * cwid;
      col.q.forEach((q, j) => { if (!q) return; const v = Math.min(1, q / cap); const y = ph - (col.k0 + j - k0 + 1) * rh;
        // dark blue → cyan → yellow → white
        const r = Math.round(255 * Math.max(0, Math.min(1, v * 2.4 - 0.9))), g = Math.round(255 * Math.max(0, Math.min(1, v * 1.7 - 0.15))), b = Math.round(255 * Math.max(0.25, Math.min(1, 0.35 + v * 1.2 - Math.max(0, v - 0.6) * 2.2)));
        ctx.fillStyle = `rgba(${r},${g},${b},${0.25 + 0.75 * v})`; ctx.fillRect(x, y, Math.ceil(cwid) + 0.5, Math.ceil(rh) + 0.5); });
    });
    const Y = (p: number) => ph - ((p / step - k0) / rows) * ph;
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.6; ctx.beginPath(); cols.forEach((col, i) => { const x = x0 + (i + 0.5) * cwid, y = Y(col.mid); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
    ctx.font = "11px IRANYekanX, system-ui, sans-serif"; ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.fillStyle = muted;
    for (let n = 0; n <= 6; n++) { const p = (k0 + (rows * n) / 6) * step; const y = Math.min(ph - 7, Math.max(7, Y(p))); ctx.fillText(digits(p.toLocaleString("en-US", { maximumFractionDigits: step < 1 ? Math.ceil(-Math.log10(step)) : 0 }), prefs), pw + 6, y); }
    const last = cols[cols.length - 1]; ctx.fillStyle = strong; ctx.fillRect(pw + 1, Y(last.mid) - 8, AX - 1, 16); ctx.fillStyle = bg; ctx.fillText(digits(last.mid.toLocaleString("en-US", { maximumFractionDigits: step < 1 ? Math.ceil(-Math.log10(step)) : 0 }), prefs), pw + 6, Y(last.mid));
    ctx.fillStyle = muted; ctx.textAlign = "center"; const tl = (t: number) => digits(new Date(t * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" }), prefs);
    const every = Math.max(1, Math.ceil(cols.length / Math.max(2, Math.floor(pw / 90)))); cols.forEach((col, i) => { if ((cols.length - 1 - i) % every === 0) ctx.fillText(tl(col.t), Math.max(18, Math.min(pw - 18, x0 + (i + 0.5) * cwid)), height - TM / 2); });
  }, [cols, w, height, step, prefs]);
  return <div ref={wrap} style={{ direction: "ltr" }}><canvas ref={ref} style={{ width: "100%", height, display: "block", borderRadius: 8 }} role="img" aria-label="نقشه‌ی گرمایی دفتر سفارش در زمان" /></div>;
}
