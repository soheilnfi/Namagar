// Namagar chart engine: a dependency-free canvas renderer for OHLCV data.
// Coordinates: x by bar index (float), y by price. Drawings are stored in
// (time, price) so they survive data reloads and timeframe changes.
import type { Candle } from "../market/types";
import { sma, ema, bollinger, rsi, macd } from "./indicators";

export type Theme = {
  bg: string; grid: string; text: string; axisText: string; border: string;
  up: string; down: string; upVol: string; downVol: string; cross: string; labelBg: string; draw: string;
};
export const DARK: Theme = {
  bg: "#131722", grid: "#1f2330", text: "#d1d4dc", axisText: "#b2b5be", border: "#2a2e39",
  up: "#089981", down: "#f23645", upVol: "rgba(8,153,129,.35)", downVol: "rgba(242,54,69,.35)",
  cross: "#9598a1", labelBg: "#363a45", draw: "#2962ff",
};
export const LIGHT: Theme = {
  bg: "#ffffff", grid: "#f0f3fa", text: "#131722", axisText: "#131722", border: "#e0e3eb",
  up: "#089981", down: "#f23645", upVol: "rgba(8,153,129,.3)", downVol: "rgba(242,54,69,.3)",
  cross: "#9598a1", labelBg: "#131722", draw: "#2962ff",
};

/** Dark theme for charts embedded in site cards (neutral grey surface instead of the workspace navy). */
export const CARD_DARK: Theme = { ...DARK, bg: "#1e1e1e", grid: "#2a2a2a", border: "#2e2e2e", labelBg: "#3a3a3a" };

export type ChartType = "candles" | "bars" | "line" | "area" | "heikin" | "columns";
export type Overlay = { id: string; kind: "sma" | "ema" | "bb"; period: number; color: string };
export type Study = { id: string; kind: "rsi" | "macd" | "script" };
/** Lines from a user script: pane 0 over price, pane 1 in the script study pane. */
export type CustomLine = { label: string; color: string; values: number[]; pane: 0 | 1 };
export type Marker = { t: number; kind: "buy" | "sell" | "exit"; label: string };
export type Tool = "cursor" | "trend" | "ray" | "hline" | "vline" | "rect" | "fib";
export type Drawing = { id: string; tool: Exclude<Tool, "cursor">; a: { t: number; p: number }; b: { t: number; p: number }; color?: string; dash?: boolean };
export type HoverInfo = { candle: Candle; index: number; values: { label: string; color: string; value: number }[] } | null;

const TIME_H = 26, STUDY_H = 110, PAD_TOP = 8;
const OVERLAY_COLORS = ["#2962ff", "#ff9800", "#e91e63", "#00bcd4", "#9c27b0"];
export { OVERLAY_COLORS };

type Opts = {
  theme?: Theme;
  formatPrice: (p: number) => string;
  formatTime: (t: number, withTime: boolean) => string;
  onHover?: (h: HoverInfo) => void;
  onDrawingsChange?: (d: Drawing[]) => void;
};

export class ChartEngine {
  private ctx: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1;
  private data: Candle[] = [];
  private view: Candle[] = []; // data after chart-type transform (heikin)
  private spacing = 8; // px per bar
  private offset = 8; // bars of empty space to the right of the last bar
  private mouse: { x: number; y: number } | null = null;
  private drag: { x: number; offset: number } | null = null;
  private pending: Drawing | null = null;
  private raf = 0;
  private ro: ResizeObserver;
  private interval = 60;
  private priceLock: { min: number; max: number } | null = null;
  type: ChartType = "candles";
  overlays: Overlay[] = [];
  studies: Study[] = [];
  drawings: Drawing[] = [];
  custom: CustomLine[] = [];
  markers: Marker[] = [];
  tool: Tool = "cursor";
  logScale = false;
  theme: Theme;

  constructor(private canvas: HTMLCanvasElement, private opts: Opts) {
    this.ctx = canvas.getContext("2d")!;
    this.theme = opts.theme ?? DARK;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement!);
    this.resize();
    canvas.addEventListener("pointermove", this.onMove);
    canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointerup", this.onUp);
    canvas.addEventListener("pointerleave", this.onLeave);
    canvas.addEventListener("wheel", this.onWheel, { passive: false });
    canvas.addEventListener("dblclick", () => this.fit());
    window.addEventListener("keydown", this.onKey);
  }

  destroy() {
    cancelAnimationFrame(this.raf); this.ro.disconnect();
    window.removeEventListener("pointerup", this.onUp); window.removeEventListener("keydown", this.onKey);
  }

  setData(c: Candle[], intervalSec: number, keepView = false) {
    this.data = c; this.interval = intervalSec; this.transform();
    if (!keepView) this.fit(); else this.request();
  }
  /** Live update: replace the last bar or append a new one. */
  update(c: Candle) {
    const last = this.data[this.data.length - 1];
    if (last && last.t === c.t) this.data[this.data.length - 1] = c;
    else if (!last || c.t > last.t) this.data.push(c);
    this.transform(); this.request();
  }
  setType(t: ChartType) { this.type = t; this.transform(); this.request(); }
  setTheme(t: Theme) { this.theme = t; this.request(); }
  setDrawings(d: Drawing[]) { this.drawings = d; this.request(); }
  fit() { this.spacing = 8; this.offset = 8; this.priceLock = null; this.request(); }
  request() { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.draw()); }

  private transform() {
    if (this.type !== "heikin") { this.view = this.data; return; }
    const out: Candle[] = [];
    for (const k of this.data) {
      const p = out[out.length - 1];
      const c = (k.o + k.h + k.l + k.c) / 4;
      const o = p ? (p.o + p.c) / 2 : (k.o + k.c) / 2;
      out.push({ t: k.t, o, c, h: Math.max(k.h, o, c), l: Math.min(k.l, o, c), v: k.v });
    }
    this.view = out;
  }

  private resize() {
    const r = this.canvas.parentElement!.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1; this.w = r.width; this.h = r.height;
    this.canvas.width = Math.round(r.width * this.dpr); this.canvas.height = Math.round(r.height * this.dpr);
    this.canvas.style.width = r.width + "px"; this.canvas.style.height = r.height + "px";
    this.request();
  }

  // ---- geometry ----
  private axisW = 70;
  private get plotW() { return this.w - this.axisW; }
  private get mainH() { return this.h - TIME_H - this.studies.length * STUDY_H; }
  private idxToX(i: number) { const n = this.view.length; return this.plotW - (n - 1 - i + this.offset) * this.spacing - this.spacing / 2; }
  private xToIdx(x: number) { const n = this.view.length; return n - 1 + this.offset - (this.plotW - this.spacing / 2 - x) / this.spacing; }
  private visibleRange(): [number, number] {
    const a = Math.max(0, Math.floor(this.xToIdx(0))); const b = Math.min(this.view.length - 1, Math.ceil(this.xToIdx(this.plotW)));
    return [a, b];
  }
  private range = { min: 0, max: 1 };
  private tr = (p: number) => (this.logScale ? Math.log(Math.max(p, 1e-12)) : p);
  private untr = (v: number) => (this.logScale ? Math.exp(v) : v);
  private pToY(p: number) {
    const { min, max } = this.range; const top = PAD_TOP, bot = this.mainH - 4;
    return bot - ((this.tr(p) - this.tr(min)) / (this.tr(max) - this.tr(min) || 1)) * (bot - top);
  }
  private yToP(y: number) {
    const { min, max } = this.range; const top = PAD_TOP, bot = this.mainH - 4;
    return this.untr(this.tr(min) + ((bot - y) / (bot - top)) * (this.tr(max) - this.tr(min)));
  }
  private tToIdx(t: number) {
    const v = this.view; if (!v.length) return 0;
    // binary search, then extrapolate past either end
    if (t <= v[0].t) return (t - v[0].t) / this.interval;
    if (t >= v[v.length - 1].t) return v.length - 1 + (t - v[v.length - 1].t) / this.interval;
    let lo = 0, hi = v.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (v[m].t <= t) lo = m; else hi = m; }
    return lo + (t - v[lo].t) / (v[hi].t - v[lo].t);
  }
  private idxToT(i: number) {
    const v = this.view; if (!v.length) return 0;
    const j = Math.max(0, Math.min(v.length - 1, Math.floor(i)));
    return v[j].t + (i - j) * this.interval;
  }

  // ---- computed overlays ----
  private computed() {
    const closes = this.view.map((c) => c.c);
    const lines: { label: string; color: string; values: number[]; dash?: boolean }[] = [];
    for (const o of this.overlays) {
      if (o.kind === "sma") lines.push({ label: `SMA ${o.period}`, color: o.color, values: sma(closes, o.period) });
      if (o.kind === "ema") lines.push({ label: `EMA ${o.period}`, color: o.color, values: ema(closes, o.period) });
      if (o.kind === "bb") {
        const b = bollinger(closes, o.period);
        lines.push({ label: `BB ${o.period}`, color: o.color, values: b.mid }, { label: "BB+", color: o.color, values: b.up, dash: true }, { label: "BB-", color: o.color, values: b.lo, dash: true });
      }
    }
    for (const c of this.custom) if (c.pane === 0 && c.values.length === this.view.length) lines.push({ label: c.label, color: c.color, values: c.values });
    return { closes, lines };
  }

  // ---- drawing ----
  private draw() {
    const { ctx, theme: T } = this; const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, this.w, this.h);
    ctx.font = "11px IRANYekanX, system-ui, sans-serif"; ctx.textBaseline = "middle";
    if (!this.view.length) return;

    const [a, b] = this.visibleRange();
    const { closes, lines } = this.computed();
    let min = Infinity, max = -Infinity;
    for (let i = a; i <= b; i++) {
      const k = this.view[i];
      if (this.type === "line" || this.type === "area") { min = Math.min(min, k.c); max = Math.max(max, k.c); }
      else if (this.type === "columns") { min = Math.min(min, k.c, 0); max = Math.max(max, k.c, 0); }
      else { min = Math.min(min, k.l); max = Math.max(max, k.h); }
      for (const ln of lines) { const v = ln.values[i]; if (!Number.isNaN(v)) { min = Math.min(min, v); max = Math.max(max, v); } }
    }
    if (!Number.isFinite(min)) { min = 0; max = 1; }
    const pad = (max - min) * 0.08 || Math.abs(max) * 0.01 || 1;
    this.range = this.priceLock ?? { min: min - pad, max: max + pad };
    // price axis grows to fit the widest label (rial figures are long)
    const widest = Math.max(ctx.measureText(this.opts.formatPrice(this.range.max)).width, ctx.measureText(this.opts.formatPrice(this.range.min)).width);
    this.axisW = Math.max(60, Math.ceil(widest + 18));

    const mainH = this.mainH, pw = this.plotW;
    // grid + price axis ticks
    const ticks = niceTicks(this.range.min, this.range.max, Math.max(3, Math.floor(mainH / 60)));
    ctx.strokeStyle = T.grid; ctx.lineWidth = 1; ctx.beginPath();
    for (const p of ticks) { const y = Math.round(this.pToY(p)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(pw, y); }
    const tTicks = this.timeTicks(a, b);
    for (const { i } of tTicks) { const x = Math.round(this.idxToX(i)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, this.h - TIME_H); }
    ctx.stroke();

    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw, mainH); ctx.clip();
    this.drawVolume(a, b, mainH);
    this.drawSeries(a, b);
    for (const ln of lines) this.drawLine(ln.values, a, b, ln.color, ln.dash);
    this.drawDrawings();
    this.drawMarkers(a, b);
    ctx.restore();

    // studies
    let top = mainH;
    for (const s of this.studies) { this.drawStudy(s, closes, a, b, top); top += STUDY_H; }

    // axes
    ctx.fillStyle = T.bg; ctx.fillRect(pw, 0, this.axisW, this.h); ctx.fillRect(0, this.h - TIME_H, this.w, TIME_H);
    ctx.strokeStyle = T.border; ctx.beginPath();
    ctx.moveTo(pw + 0.5, 0); ctx.lineTo(pw + 0.5, this.h); ctx.moveTo(0, this.h - TIME_H + 0.5); ctx.lineTo(this.w, this.h - TIME_H + 0.5);
    for (let k = 0; k < this.studies.length; k++) { const y = mainH + k * STUDY_H + 0.5; ctx.moveTo(0, y); ctx.lineTo(this.w, y); }
    ctx.stroke();
    ctx.fillStyle = T.axisText; ctx.textAlign = "left";
    for (const p of ticks) { const y = this.pToY(p); if (y > 6 && y < mainH - 6) ctx.fillText(this.opts.formatPrice(p), pw + 8, y); }
    ctx.textAlign = "center";
    for (const { i, label } of tTicks) ctx.fillText(label, this.idxToX(i), this.h - TIME_H / 2);

    // last price line
    const last = this.view[this.view.length - 1], prev = this.view[this.view.length - 2];
    const lastColor = !prev || last.c >= (this.type === "line" ? prev.c : this.type === "columns" ? 0 : last.o) ? T.up : T.down;
    const ly = this.pToY(last.c);
    if (ly >= 0 && ly <= mainH) {
      ctx.setLineDash([2, 2]); ctx.strokeStyle = lastColor; ctx.beginPath(); ctx.moveTo(0, Math.round(ly) + 0.5); ctx.lineTo(pw, Math.round(ly) + 0.5); ctx.stroke(); ctx.setLineDash([]);
      this.axisLabel(ly, this.opts.formatPrice(last.c), lastColor, "#fff");
    }

    this.drawCrosshair(a, b, lines);
  }

  private drawSeries(a: number, b: number) {
    const { ctx, theme: T } = this; const v = this.view;
    const bw = Math.max(1, Math.floor(this.spacing * 0.7)); const half = bw / 2;
    if (this.type === "columns") { // signed bars from zero (e.g. net money flow)
      const y0 = this.pToY(0);
      for (let i = a; i <= b; i++) { const y = this.pToY(v[i].c); ctx.fillStyle = v[i].c >= 0 ? T.up : T.down; ctx.fillRect(Math.round(this.idxToX(i) - half), Math.min(y, y0), bw, Math.max(1, Math.abs(y - y0))); }
      return;
    }
    if (this.type === "line" || this.type === "area") {
      ctx.beginPath();
      for (let i = a; i <= b; i++) { const x = this.idxToX(i), y = this.pToY(v[i].c); i === a ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.strokeStyle = T.draw; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      if (this.type === "area") {
        ctx.lineTo(this.idxToX(b), this.mainH); ctx.lineTo(this.idxToX(a), this.mainH); ctx.closePath();
        const g = ctx.createLinearGradient(0, 0, 0, this.mainH); g.addColorStop(0, "rgba(41,98,255,.28)"); g.addColorStop(1, "rgba(41,98,255,0)");
        ctx.fillStyle = g; ctx.fill();
      }
      return;
    }
    for (let i = a; i <= b; i++) {
      const k = v[i]; const x = Math.round(this.idxToX(i)); const up = k.c >= k.o;
      ctx.strokeStyle = ctx.fillStyle = up ? T.up : T.down;
      const yo = this.pToY(k.o), yc = this.pToY(k.c), yh = this.pToY(k.h), yl = this.pToY(k.l);
      if (this.type === "bars") {
        ctx.beginPath(); ctx.moveTo(x + 0.5, yh); ctx.lineTo(x + 0.5, yl);
        ctx.moveTo(x - half, Math.round(yo) + 0.5); ctx.lineTo(x + 0.5, Math.round(yo) + 0.5);
        ctx.moveTo(x + 0.5, Math.round(yc) + 0.5); ctx.lineTo(x + half + 1, Math.round(yc) + 0.5); ctx.stroke();
      } else {
        ctx.fillRect(x, Math.round(yh), 1, Math.max(1, Math.round(yl - yh)));
        const top = Math.round(Math.min(yo, yc)); const hh = Math.max(1, Math.round(Math.abs(yc - yo)));
        if (bw >= 3) ctx.fillRect(Math.round(x - half + 0.5), top, bw, hh);
      }
    }
  }

  private drawVolume(a: number, b: number, mainH: number) {
    const { ctx, theme: T } = this; let mv = 0;
    for (let i = a; i <= b; i++) mv = Math.max(mv, this.view[i].v);
    if (!mv) return;
    const hMax = mainH * 0.18; const bw = Math.max(1, Math.floor(this.spacing * 0.7));
    for (let i = a; i <= b; i++) {
      const k = this.view[i]; const hh = (k.v / mv) * hMax;
      ctx.fillStyle = k.c >= k.o ? T.upVol : T.downVol;
      ctx.fillRect(Math.round(this.idxToX(i) - bw / 2 + 0.5), mainH - hh, bw, hh);
    }
  }

  private drawLine(values: number[], a: number, b: number, color: string, dash = false, yFn = (p: number) => this.pToY(p)) {
    const { ctx } = this; ctx.beginPath(); let started = false;
    for (let i = a; i <= b; i++) {
      const v = values[i]; if (Number.isNaN(v)) { started = false; continue; }
      const x = this.idxToX(i), y = yFn(v);
      started ? ctx.lineTo(x, y) : ctx.moveTo(x, y); started = true;
    }
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; if (dash) ctx.setLineDash([4, 3]);
    ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
  }

  private drawMarkers(a: number, b: number) {
    if (!this.markers.length) return;
    const { ctx, theme: T } = this; const s = Math.max(4, Math.min(7, this.spacing * 0.6));
    for (const m of this.markers) {
      const i = Math.round(this.tToIdx(m.t)); if (i < a || i > b || !this.view[i]) continue;
      const x = this.idxToX(i), k = this.view[i];
      ctx.fillStyle = m.kind === "buy" ? T.up : m.kind === "sell" ? T.down : "#787b86"; ctx.beginPath();
      if (m.kind === "buy") { const y = this.pToY(k.l) + 6; ctx.moveTo(x, y); ctx.lineTo(x - s, y + s * 1.6); ctx.lineTo(x + s, y + s * 1.6); }
      else { const y = this.pToY(k.h) - 6; ctx.moveTo(x, y); ctx.lineTo(x - s, y - s * 1.6); ctx.lineTo(x + s, y - s * 1.6); }
      ctx.closePath(); ctx.fill();
    }
  }

  private drawStudy(s: Study, closes: number[], a: number, b: number, top: number) {
    const { ctx, theme: T } = this; const h = STUDY_H, pw = this.plotW;
    ctx.save(); ctx.beginPath(); ctx.rect(0, top, pw, h); ctx.clip();
    let lo: number, hi: number; const series: { v: number[]; c: string }[] = []; let hist: number[] | null = null;
    if (s.kind === "rsi") { lo = 0; hi = 100; series.push({ v: rsi(closes, 14), c: "#7e57c2" }); }
    else if (s.kind === "script") {
      for (const c of this.custom) if (c.pane === 1 && c.values.length === this.view.length) series.push({ v: c.values, c: c.color });
      lo = Infinity; hi = -Infinity;
      for (let i = a; i <= b; i++) for (const x of series) { const v = x.v[i]; if (!Number.isNaN(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
      if (!Number.isFinite(lo)) { lo = -1; hi = 1; }
      const p = (hi - lo) * 0.1 || 1; lo -= p; hi += p;
    }
    else {
      const m = macd(closes); series.push({ v: m.line, c: "#2962ff" }, { v: m.signal, c: "#ff6d00" }); hist = m.hist;
      lo = Infinity; hi = -Infinity;
      for (let i = a; i <= b; i++) for (const x of [m.line[i], m.signal[i], m.hist[i]]) if (!Number.isNaN(x)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
      if (!Number.isFinite(lo)) { lo = -1; hi = 1; }
      const p = (hi - lo) * 0.1 || 1; lo -= p; hi += p;
    }
    const y = (v: number) => top + 6 + (1 - (v - lo) / (hi - lo)) * (h - 12);
    if (s.kind === "rsi") {
      ctx.fillStyle = "rgba(126,87,194,.08)"; ctx.fillRect(0, y(70), pw, y(30) - y(70));
      ctx.setLineDash([3, 3]); ctx.strokeStyle = T.cross; ctx.beginPath();
      for (const l of [30, 70]) { ctx.moveTo(0, Math.round(y(l)) + 0.5); ctx.lineTo(pw, Math.round(y(l)) + 0.5); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (hist) {
      const bw = Math.max(1, Math.floor(this.spacing * 0.6)); const z = y(0);
      for (let i = a; i <= b; i++) { const v = hist[i]; if (Number.isNaN(v)) continue; ctx.fillStyle = v >= 0 ? T.upVol : T.downVol; const yy = y(v); ctx.fillRect(Math.round(this.idxToX(i) - bw / 2), Math.min(z, yy), bw, Math.abs(yy - z)); }
    }
    for (const sr of series) this.drawLine(sr.v, a, b, sr.c, false, y);
    ctx.restore();
    ctx.fillStyle = T.axisText; ctx.textAlign = "left";
    ctx.fillText(s.kind === "rsi" ? "RSI 14" : s.kind === "script" ? this.custom.filter((c) => c.pane === 1).map((c) => c.label).join(" · ") : "MACD 12 26 9", 8, top + 12);
    if (!series.length) return;
    const lastV = series[0].v[b]; if (!Number.isNaN(lastV)) ctx.fillText(lastV.toFixed(2), pw + 8, y(lastV));
  }

  private drawDrawings() {
    const { ctx } = this; const all = this.pending ? [...this.drawings, this.pending] : this.drawings;
    for (const d of all) {
      const x1 = this.idxToX(this.tToIdx(d.a.t)), y1 = this.pToY(d.a.p);
      const x2 = this.idxToX(this.tToIdx(d.b.t)), y2 = this.pToY(d.b.p);
      const col = d.color ?? this.theme.draw; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.5; ctx.setLineDash(d.dash ? [6, 4] : []); ctx.beginPath();
      if (d.tool === "hline") { ctx.moveTo(0, y1); ctx.lineTo(this.plotW, y1); }
      else if (d.tool === "vline") { ctx.moveTo(x1, 0); ctx.lineTo(x1, this.mainH); }
      else if (d.tool === "trend") { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
      else if (d.tool === "ray") { const k = x2 === x1 ? 0 : (y2 - y1) / (x2 - x1); const xe = x2 >= x1 ? this.plotW : 0; ctx.moveTo(x1, y1); ctx.lineTo(xe, y1 + k * (xe - x1)); }
      else if (d.tool === "rect") { ctx.globalAlpha = 0.12; ctx.fillRect(x1, y1, x2 - x1, y2 - y1); ctx.globalAlpha = 1; ctx.rect(x1, y1, x2 - x1, y2 - y1); }
      else if (d.tool === "fib") {
        ctx.stroke(); ctx.beginPath();
        for (const lv of [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]) {
          const p = d.b.p + (d.a.p - d.b.p) * lv; const y = this.pToY(p);
          ctx.moveTo(Math.min(x1, x2), y); ctx.lineTo(Math.max(x1, x2), y);
          ctx.textAlign = "left"; ctx.fillText(`${lv}  (${this.opts.formatPrice(p)})`, Math.min(x1, x2) + 4, y - 7);
        }
      }
      ctx.stroke(); ctx.lineWidth = 1; ctx.setLineDash([]);
      if (d.tool !== "hline" && d.tool !== "vline") for (const [x, y] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  private drawCrosshair(a: number, b: number, lines: { label: string; color: string; values: number[] }[]) {
    if (!this.mouse) { this.emitHover(this.view.length - 1, lines); return; }
    const { ctx, theme: T } = this; const { x, y } = this.mouse;
    if (x > this.plotW || y > this.h - TIME_H) return;
    const i = Math.max(a, Math.min(b, Math.round(this.xToIdx(x))));
    const sx = Math.round(this.idxToX(i)) + 0.5;
    ctx.setLineDash([4, 4]); ctx.strokeStyle = T.cross; ctx.beginPath();
    ctx.moveTo(sx, 0); ctx.lineTo(sx, this.h - TIME_H); ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(this.plotW, Math.round(y) + 0.5);
    ctx.stroke(); ctx.setLineDash([]);
    if (y < this.mainH) this.axisLabel(y, this.opts.formatPrice(this.yToP(y)), T.labelBg, "#fff");
    const lbl = this.opts.formatTime(this.view[i].t, this.interval < 86400);
    ctx.font = "11px IRANYekanX, system-ui, sans-serif"; const tw = ctx.measureText(lbl).width + 14;
    ctx.fillStyle = T.labelBg; ctx.fillRect(sx - tw / 2, this.h - TIME_H + 1, tw, TIME_H - 2);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(lbl, sx, this.h - TIME_H / 2);
    this.emitHover(i, lines);
  }

  private lastHover = -2;
  private emitHover(i: number, lines: { label: string; color: string; values: number[] }[]) {
    if (!this.opts.onHover || i === this.lastHover) return;
    this.lastHover = i;
    const k = this.data[i]; if (!k) return this.opts.onHover(null);
    this.opts.onHover({ candle: k, index: i, values: lines.filter((l) => !l.label.endsWith("+") && !l.label.endsWith("-")).map((l) => ({ label: l.label, color: l.color, value: l.values[i] })) });
  }

  private axisLabel(y: number, text: string, bg: string, fg: string) {
    const { ctx } = this; ctx.fillStyle = bg; ctx.fillRect(this.plotW + 1, y - 10, this.axisW - 1, 20);
    ctx.fillStyle = fg; ctx.textAlign = "left"; ctx.fillText(text, this.plotW + 8, y);
  }

  private timeTicks(a: number, b: number) {
    const out: { i: number; label: string }[] = []; const every = Math.max(1, Math.ceil(110 / this.spacing));
    const intraday = this.interval < 86400;
    for (let i = a - (a % every); i <= b; i += every) if (i >= 0 && this.view[i]) out.push({ i, label: this.opts.formatTime(this.view[i].t, intraday) });
    return out;
  }

  // ---- interaction ----
  private pt(e: PointerEvent | WheelEvent) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private toTP(x: number, y: number) { return { t: this.idxToT(this.xToIdx(x)), p: this.yToP(y) }; }

  private touches = new Map<number, { x: number; y: number }>();
  private pinch: { dist: number; spacing: number } | null = null;
  private onMove = (e: PointerEvent) => {
    const p = this.pt(e); this.mouse = p;
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, p);
    if (this.pinch && this.touches.size === 2) {
      const [a, b] = [...this.touches.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.zoomAt((a.x + b.x) / 2, (this.pinch.spacing * d) / this.pinch.dist / this.spacing);
      return;
    }
    if (this.drag) {
      const dx = p.x - this.drag.x;
      this.offset = Math.max(-this.view.length + 5, Math.min(this.view.length, this.drag.offset + dx / this.spacing));
    }
    if (this.pending) this.pending.b = this.toTP(p.x, p.y);
    this.canvas.style.cursor = this.tool !== "cursor" ? "crosshair" : this.drag ? "grabbing" : p.x > this.plotW ? "ns-resize" : "crosshair";
    this.request();
  };
  private onDown = (e: PointerEvent) => {
    const p = this.pt(e);
    if (e.pointerType === "touch") {
      this.touches.set(e.pointerId, p);
      if (this.touches.size === 2) {
        const [a, b] = [...this.touches.values()];
        this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, spacing: this.spacing }; this.drag = null;
        return;
      }
    }
    if (this.tool !== "cursor" && p.x < this.plotW && p.y < this.mainH) {
      const tp = this.toTP(p.x, p.y);
      if (this.pending) { this.pending.b = tp; this.commit(); return; }
      const d: Drawing = { id: Math.random().toString(36).slice(2), tool: this.tool, a: tp, b: { ...tp } };
      if (this.tool === "hline" || this.tool === "vline") { this.pending = d; this.commit(); return; }
      this.pending = d; return;
    }
    this.canvas.setPointerCapture(e.pointerId);
    this.drag = { x: p.x, offset: this.offset };
  };
  private commit() {
    if (!this.pending) return;
    this.drawings = [...this.drawings, this.pending]; this.pending = null;
    this.opts.onDrawingsChange?.(this.drawings); this.request();
  }
  private onUp = (e: PointerEvent) => {
    this.drag = null;
    if (this.touches.delete(e.pointerId) && this.touches.size < 2) this.pinch = null;
    if (e.pointerType === "touch" && !this.pending) { this.mouse = null; this.lastHover = -2; this.request(); }
  };
  private onLeave = () => { this.mouse = null; this.lastHover = -2; this.request(); };
  private onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && this.pending) { this.pending = null; this.request(); }
  };
  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { this.offset = Math.max(-this.view.length + 5, Math.min(this.view.length, this.offset - e.deltaX / this.spacing)); this.request(); return; }
    this.zoomAt(this.pt(e).x, Math.exp(-e.deltaY * 0.0015));
  };
  /** Zoom by factor, keeping the bar under x fixed. */
  private zoomAt(x: number, factor: number) {
    const anchor = this.xToIdx(x);
    this.spacing = Math.max(1.5, Math.min(60, this.spacing * factor));
    this.offset = (this.plotW - this.spacing / 2 - x) / this.spacing - (this.view.length - 1 - anchor);
    this.request();
  }
  clearDrawings() { this.drawings = []; this.opts.onDrawingsChange?.([]); this.request(); }
}

export function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min; if (!(span > 0)) return [min];
  const raw = span / count; const mag = 10 ** Math.floor(Math.log10(raw)); const n = raw / mag;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(+v.toPrecision(12));
  return out;
}
