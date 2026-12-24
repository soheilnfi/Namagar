"use client";
// Footprint chart on a canvas: one column per bar, one cell per price row with the volume sold (left) and bought (right).
// Rows are merged when they would be too thin to read. Drag to scroll, wheel to change the column width.
import { useEffect, useMemo, useRef, useState } from "react";
import { digits, type Prefs } from "@/lib/fmt";
import { imbalances, type FootBar, type FootRow } from "@/lib/market/orderflow";

const AXIS = 64, FOOT = 62, TIME = 20, MIN_ROW = 13;
const short = (n: number) => { const a = Math.abs(n); return a >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : a >= 1e4 ? `${Math.round(n / 1e3)}K` : a >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : a >= 100 ? `${Math.round(n)}` : a >= 10 ? n.toFixed(1) : a >= 1 ? n.toFixed(2) : a ? n.toFixed(3) : "0"; };
/** Rows merged `m` at a time (step grows m-fold), lowest price first. */
function merge(rows: FootRow[], step: number, m: number): FootRow[] {
  if (m <= 1) return rows; const big = step * m; const out = new Map<number, FootRow>();
  for (const [p, b, a] of rows) { const k = Math.floor(p / big + 1e-9); const r = out.get(k); if (r) { r[1] += b; r[2] += a; } else out.set(k, [+(k * big).toPrecision(12), b, a]); }
  return [...out.values()].sort((x, y) => x[0] - y[0]);
}

export default function Footprint({ bars, step, prefs, tfSec, height = 560 }: { bars: FootBar[]; step: number; prefs: Prefs; tfSec: number; height?: number }) {
  const ref = useRef<HTMLCanvasElement>(null); const wrap = useRef<HTMLDivElement>(null);
  const [cw, setCw] = useState(96); const [off, setOff] = useState(0); const [w, setW] = useState(900); const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ x: number; off: number } | null>(null);
  useEffect(() => { const el = wrap.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect(); }, []);
  const plotW = w - AXIS, plotH = height - FOOT - TIME;
  const shown = Math.max(1, Math.floor(plotW / cw)); const maxOff = Math.max(0, bars.length - shown); const o = Math.min(maxOff, Math.max(0, Math.round(off)));
  const vis = useMemo(() => bars.slice(Math.max(0, bars.length - shown - o), bars.length - o), [bars, shown, o]);
  const view = useMemo(() => {
    if (!vis.length || !(step > 0)) return null;
    const lo = Math.min(...vis.map((b) => b.l)), hi = Math.max(...vis.map((b) => b.h)); const n = Math.max(1, Math.ceil((hi - lo) / step) + 1);
    const m = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((k) => plotH / Math.ceil(n / k + 1) >= MIN_ROW) ?? 1000; const big = step * m;
    const p0 = Math.floor(lo / big + 1e-9) * big, p1 = (Math.floor(hi / big + 1e-9) + 1) * big; const rows = Math.round((p1 - p0) / big);
    const cols = vis.map((b) => { const r = merge(b.rows, step, m); return { b, rows: r, imb: imbalances(r), max: Math.max(1e-12, ...r.map((x) => x[1] + x[2])) }; });
    return { p0, p1, rows, big, rh: plotH / rows, cols };
  }, [vis, step, plotH]);

  useEffect(() => {
    const c = ref.current; if (!c) return; const dpr = window.devicePixelRatio || 1; c.width = w * dpr; c.height = height * dpr; const ctx = c.getContext("2d")!; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(c); const V = (k: string) => css.getPropertyValue(k).trim(); const T = { text: V("--text"), muted: V("--muted"), up: V("--up") || "#089981", down: V("--down") || "#f23645", line: V("--border"), strong: V("--strong"), panel2: V("--panel2") };
    const fa = (s: string) => digits(s, prefs);
    ctx.clearRect(0, 0, w, height); ctx.font = "11px IRANYekanX, system-ui, sans-serif"; ctx.textBaseline = "middle";
    if (!view) { ctx.fillStyle = T.muted; ctx.textAlign = "center"; ctx.fillText("داده‌ای برای نمایش نیست", w / 2, height / 2); return; }
    const { p0, p1, rh, big, cols } = view; const Y = (p: number) => plotH - ((p - p0) / (p1 - p0)) * plotH;
    const x0 = plotW - cols.length * cw; // newest bar touches the price axis
    // price rows and axis
    ctx.strokeStyle = T.line; ctx.lineWidth = 1; ctx.fillStyle = T.muted; ctx.textAlign = "left";
    const dec = Math.max(0, -Math.floor(Math.log10(big) + 1e-9)); const every = Math.max(1, Math.ceil(16 / rh));
    for (let r = 0; r * big + p0 <= p1 + 1e-9; r++) { const y = Math.round(Y(p0 + r * big)) + 0.5; if (r % every === 0) { ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(plotW, y); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillText(fa((p0 + r * big).toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })), plotW + 6, y); } }
    const text = rh >= MIN_ROW && cw >= 70;
    cols.forEach(({ b, rows, imb, max }, i) => {
      const x = x0 + i * cw; const cellX = x + 9, cellW = cw - 12; const up = b.c >= b.o;
      // candle at the left edge of the column
      ctx.strokeStyle = ctx.fillStyle = up ? T.up : T.down; ctx.beginPath(); ctx.moveTo(x + 4.5, Y(b.h)); ctx.lineTo(x + 4.5, Y(b.l)); ctx.stroke();
      ctx.fillRect(x + 2, Math.min(Y(b.o), Y(b.c)), 5, Math.max(1, Math.abs(Y(b.o) - Y(b.c))));
      const hot = new Map(imb.map((m) => [`${m.price}:${m.side}`, 1]));
      for (const [p, buy, sell] of rows) {
        const y = Y(p + big), tot = buy + sell; if (!tot) continue;
        ctx.globalAlpha = 0.1 + 0.5 * (tot / max); ctx.fillStyle = buy >= sell ? T.up : T.down; ctx.fillRect(cellX, y + 0.5, cellW, rh - 1); ctx.globalAlpha = 1;
        if (p === Math.floor(b.poc / big + 1e-9) * big) { ctx.strokeStyle = "#ff9800"; ctx.strokeRect(cellX + 0.5, y + 1, cellW - 1, rh - 2); }
        if (text) {
          const hs = hot.has(`${p}:sell`), hb = hot.has(`${p}:buy`);
          ctx.font = `${hs ? "700 " : ""}11px IRANYekanX, system-ui, sans-serif`; ctx.fillStyle = hs ? T.down : T.text; ctx.textAlign = "right"; ctx.fillText(fa(short(sell)), cellX + cellW / 2 - 5, y + rh / 2);
          ctx.font = `${hb ? "700 " : ""}11px IRANYekanX, system-ui, sans-serif`; ctx.fillStyle = hb ? T.up : T.text; ctx.textAlign = "left"; ctx.fillText(fa(short(buy)), cellX + cellW / 2 + 5, y + rh / 2);
          ctx.fillStyle = T.muted; ctx.textAlign = "center"; ctx.font = "10px system-ui"; ctx.fillText("×", cellX + cellW / 2, y + rh / 2); ctx.font = "11px IRANYekanX, system-ui, sans-serif";
        }
      }
    });
    // foot: delta, volume and cumulative delta of the shown bars
    const fy = plotH + 4; ctx.strokeStyle = T.line; ctx.beginPath(); ctx.moveTo(0, plotH + 0.5); ctx.lineTo(w, plotH + 0.5); ctx.stroke();
    ctx.textAlign = "left"; ctx.fillStyle = T.muted; ["دلتا", "حجم", "CVD"].forEach((k, n) => ctx.fillText(k, plotW + 6, fy + 9 + n * 18));
    let cum = 0; const maxD = Math.max(1e-12, ...cols.map((c) => Math.abs(c.b.delta)));
    cols.forEach(({ b }, i) => {
      const x = x0 + i * cw; cum += b.delta; ctx.textAlign = "center";
      ctx.globalAlpha = 0.15 + 0.55 * (Math.abs(b.delta) / maxD); ctx.fillStyle = b.delta >= 0 ? T.up : T.down; ctx.fillRect(x + 2, fy, cw - 4, 17); ctx.globalAlpha = 1;
      if (cw >= 44) { ctx.fillStyle = T.strong; ctx.fillText(fa(short(b.delta)), x + cw / 2, fy + 9); ctx.fillStyle = T.text; ctx.fillText(fa(short(b.v)), x + cw / 2, fy + 27); ctx.fillStyle = cum >= 0 ? T.up : T.down; ctx.fillText(fa(short(cum)), x + cw / 2, fy + 45); }
      const d = new Date(b.t * 1000); const lab = tfSec >= 86400 ? d.toLocaleDateString(prefs.calendar === "jalali" ? "fa-IR-u-nu-latn" : "en-GB", { month: "numeric", day: "numeric", timeZone: "UTC" }) : d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" });
      if (cw >= 44 || i % Math.ceil(44 / cw) === 0) { ctx.fillStyle = T.muted; ctx.fillText(fa(lab), x + cw / 2, height - TIME / 2); }
    });
    // crosshair row
    if (mouse && mouse.y < plotH && mouse.x < plotW) {
      const p = p0 + Math.floor(((plotH - mouse.y) / plotH) * view.rows) * big; const y = Y(p + big);
      ctx.strokeStyle = T.muted; ctx.setLineDash([3, 3]); ctx.strokeRect(0.5, Math.round(y) + 0.5, plotW - 1, rh); ctx.setLineDash([]);
      ctx.fillStyle = T.strong; ctx.fillRect(plotW + 1, y + rh / 2 - 9, AXIS - 1, 18); ctx.fillStyle = V("--panel") || "#000"; ctx.textAlign = "left"; ctx.fillText(fa(p.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })), plotW + 6, y + rh / 2);
    }
  }, [view, w, height, prefs, mouse, cw, plotW, plotH, tfSec]);

  return (
    <div ref={wrap} style={{ position: "relative", direction: "ltr", touchAction: "none", cursor: "grab" }}
      onPointerDown={(e) => { drag.current = { x: e.clientX, off: o }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setMouse({ x: e.clientX - r.left, y: e.clientY - r.top }); if (drag.current) setOff(Math.min(maxOff, Math.max(0, drag.current.off + (e.clientX - drag.current.x) / cw))); }}
      onPointerUp={() => (drag.current = null)} onPointerLeave={() => { drag.current = null; setMouse(null); }}
      onWheel={(e) => { if (!e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY)) setOff(Math.min(maxOff, Math.max(0, o - e.deltaX / cw))); else setCw((c) => Math.max(26, Math.min(150, c * (e.deltaY < 0 ? 1.1 : 0.9)))); }}>
      <canvas ref={ref} style={{ width: "100%", height, display: "block" }} role="img" aria-label="نمودار فوت‌پرینت: حجم خرید و فروش در هر قیمت" />
    </div>
  );
}
