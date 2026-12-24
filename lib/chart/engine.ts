// Namagar chart engine: a dependency-free canvas renderer for OHLCV data.
// Coordinates: x by bar index (float), y by price. Drawings are stored in (time, price) so they survive
// data reloads and timeframe changes. Indicators come from ./library, chart types from ./transforms.
import type { Candle } from "../market/types";
import { niceStep, sessions, sessionUnit, tpoLetter, tpoProfile, volumeProfile, type Profile, type Tpo } from "./profile";
import { compute, byId, type Output } from "./library";
import { transform, NON_TIME, type ChartType, type TBar } from "./transforms";
export type { ChartType } from "./transforms";

export type Theme = {
  bg: string; grid: string; text: string; axisText: string; border: string;
  up: string; down: string; upVol: string; downVol: string; cross: string; labelBg: string; draw: string;
};
export const DARK: Theme = {
  bg: "#141416", grid: "#1e1e22", text: "#e9e9ea", axisText: "#a9a9ae", border: "#26262a",
  up: "#089981", down: "#f23645", upVol: "rgba(8,153,129,.35)", downVol: "rgba(242,54,69,.35)",
  cross: "#8b8b90", labelBg: "#2c2c31", draw: "#2962ff",
};
export const LIGHT: Theme = {
  bg: "#ffffff", grid: "#eff1f4", text: "#1a1c20", axisText: "#3a3d44", border: "#e3e6eb",
  up: "#089981", down: "#f23645", upVol: "rgba(8,153,129,.3)", downVol: "rgba(242,54,69,.3)",
  cross: "#9598a1", labelBg: "#131722", draw: "#2962ff",
};
/** Dark theme for charts embedded in site cards (neutral grey surface instead of the workspace navy). */
export const CARD_DARK: Theme = { ...DARK };
/** Colour-blind friendly palette (blue/orange instead of green/red). */
export const CB_COLORS = { up: "#1e88e5", down: "#ff8f00", upVol: "rgba(30,136,229,.35)", downVol: "rgba(255,143,0,.35)" };

/** Price overlay from the indicator library. `period` is the legacy single parameter (SMA/EMA/BB). */
/** src: id of another indicator whose first line is this one's input (indicator on indicator). tf: compute on another timeframe's bars. */
export type Overlay = { id: string; kind: string; period?: number; params?: Record<string, number>; color: string; hidden?: boolean; src?: string; tf?: string };
/** Sub-pane study: library indicator, or "script" for lines from a user script. */
export type Study = { id: string; kind: string; params?: Record<string, number>; hidden?: boolean; src?: string; tf?: string };
/** Lines from a user script or an external series: pane 0 over price, pane 1 in the script study pane. */
export type CustomLine = { label: string; color: string; values: number[]; pane: 0 | 1; hist?: boolean };
export type Marker = { t: number; kind: "buy" | "sell" | "exit" | "event" | "pattern"; label: string; color?: string; above?: boolean };
/** Another symbol drawn on the same chart (percent scale). closes align with this chart's bars by time. */
export type Compare = { symbol: string; color: string; candles: Candle[] };
/** A marked area or segment on the price pane. t2 null: runs to the right edge. line: a dashed segment at p1 with its label in the middle. */
export type ChartZone = { t1: number; t2: number | null; p1: number; p2: number; color: string; label?: string; line?: boolean; faint?: boolean };
export type Level = { p: number; color: string; label: string; dash?: boolean };

export type Tool = "cursor" | "trend" | "ray" | "extended" | "hline" | "hray" | "vline" | "rect" | "ellipse" | "arrow" | "channel" | "fib" | "fibext" | "fibfan" | "gannfan" | "gannbox" | "pitchfork" | "long" | "short" | "measure" | "text" | "label" | "xabcd" | "abcd" | "elliott" | "elliottabc" | "path" | "pricerange" | "daterange" | "triangle" | "circle" | "callout" | "highlighter" | "avwap" | "regression" | "fixedvp" | "note"
  | "headshoulders" | "threedrives" | "fibtime" | "fibcircle" | "fibchannel" | "cycles" | "gannsquare" | "sine";
export type TP = { t: number; p: number };
export type Drawing = { id: string; tool: Exclude<Tool, "cursor">; a: TP; b: TP; more?: TP[]; text?: string; color?: string; dash?: boolean; locked?: boolean; hidden?: boolean; width?: number };
export type HoverInfo = { candle: Candle; index: number; values: { label: string; color: string; value: number; owner?: string }[] } | null;
/** Number of points each tool needs (path: until double click). */
export const TOOL_POINTS: Record<Exclude<Tool, "cursor">, number> = {
  trend: 2, ray: 2, extended: 2, hline: 1, hray: 1, vline: 1, rect: 2, ellipse: 2, arrow: 2, channel: 3, fib: 2, fibext: 3, fibfan: 2, gannfan: 2, gannbox: 2, pitchfork: 3,
  long: 3, short: 3, measure: 2, text: 1, label: 1, xabcd: 5, abcd: 4, elliott: 6, elliottabc: 4, path: 99,
  pricerange: 2, daterange: 2, triangle: 3, circle: 2, callout: 2, highlighter: 99, avwap: 1, regression: 2, fixedvp: 2, note: 1,
  headshoulders: 7, threedrives: 7, fibtime: 2, fibcircle: 2, fibchannel: 3, cycles: 2, gannsquare: 2, sine: 2,
};

const TIME_H = 26, STUDY_H = 110, PAD_TOP = 8;
const OVERLAY_COLORS = ["#2962ff", "#ff9800", "#e91e63", "#00bcd4", "#9c27b0", "#43a047", "#795548"];
export { OVERLAY_COLORS };
const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const FIBEXT = [0, 0.618, 1, 1.272, 1.618, 2, 2.618];

type Opts = {
  theme?: Theme;
  formatPrice: (p: number) => string;
  formatTime: (t: number, withTime: boolean) => string;
  onHover?: (h: HoverInfo) => void;
  onDrawingsChange?: (d: Drawing[]) => void;
  /** Crosshair time for syncing several charts (null when the pointer leaves). */
  onCrosshair?: (t: number | null) => void;
  /** Visible time span changed (scroll or zoom), for syncing other charts. */
  onRange?: (from: number, to: number) => void;
  /** Ask the host for text (text/label tools); return null to cancel. */
  askText?: (initial: string, tool: Drawing["tool"]) => Promise<string | null>;
  onSelect?: (d: Drawing | null) => void;
};
type Line = { label: string; color: string; values: number[]; dash?: boolean; dots?: boolean; owner?: string };

/** Drawings that carry the user's own words. */
const WITH_TEXT = ["text", "label", "callout", "note"] as const;
export class ChartEngine {
  private ctx: CanvasRenderingContext2D;
  private w = 0; private h = 0; private dpr = 1;
  private data: Candle[] = [];
  private view: TBar[] = []; // data after chart-type transform
  private spacing = 8; private offset = 8; private tick = 0;
  /** View options set from the chart settings. */
  /** watermark: big faint text in the middle of the chart (lines split by \n); fontPx: axis and label text size. */
  view_opts = { countdown: true, sessions: false, grid: true, priceLine: true, drawingsHidden: false, watermark: "", fontPx: 11 };
  private get font() { return `${this.view_opts.fontPx}px IRANYekanX, system-ui, sans-serif`; }
  private mouse: { x: number; y: number } | null = null;
  private drag: { x: number; offset: number } | null = null;
  private scaleDrag: { y: number; range: { min: number; max: number } } | null = null;
  private pending: Drawing | null = null; private pendingN = 0;
  private sel: string | null = null; private move: { id: string; handle: number; start: TP; orig: Drawing } | null = null;
  private raf = 0; private ro: ResizeObserver;
  private interval = 60;
  private priceLock: { min: number; max: number } | null = null;
  private extCross: number | null = null;
  type: ChartType = "candles";
  box = 0; // box size for renko/pnf/kagi/range (0 = automatic)
  overlays: Overlay[] = [];
  studies: Study[] = [];
  drawings: Drawing[] = [];
  custom: CustomLine[] = [];
  markers: Marker[] = [];
  compares: Compare[] = [];
  levels: Level[] = [];
  zones: ChartZone[] = [];
  /** Externally computed sub-pane series keyed by study kind (e.g. TSE buyer power), aligned to bars by time. */
  /** step: each bar takes the latest point at or before it (statistics published on their own schedule, e.g. funding every 8 hours). */
  external = new Map<string, { t: number[]; lines: { key: string; values: number[]; color?: string; hist?: boolean }[]; levels?: number[]; step?: boolean }>();
  /** Names of server-fed studies, shown while their data is on the way or missing. */
  labels = new Map<string, string>();
  private extCache = new WeakMap<object, { key: string; map: number[] }>();
  /** For each bar, the index of the external point shown on it (-1: none). */
  private extMap(ex: { t: number[]; step?: boolean }) {
    const v = this.view; const key = `${v.length}:${v[0]?.t}:${v[v.length - 1]?.t}:${ex.t.length}`; const h = this.extCache.get(ex); if (h?.key === key) return h.map;
    let map: number[];
    if (ex.step) { map = []; let j = -1; for (const b of v) { while (j + 1 < ex.t.length && ex.t[j + 1] <= b.t) j++; map.push(j); } }
    else { const idx = new Map(ex.t.map((t, k) => [t, k])); map = v.map((b) => idx.get(b.t) ?? -1); }
    this.extCache.set(ex, { key, map }); return map;
  }
  volumeProfile = false;
  /** Profile of each session (day, week or month by bar length): volume at price, or time at price (TPO). */
  sessionProfile: "" | "vp" | "tpo" = "";
  private profCache = new Map<string, Profile | Tpo | null>();
  private sessCache: { key: string; list: { from: number; to: number }[] } | null = null;
  showVolume = true;
  tool: Tool = "cursor";
  logScale = false;
  /** price: plain; percent: change from the first visible bar; indexed: first visible bar = 100. */
  scaleMode: "price" | "percent" | "indexed" = "price";
  theme: Theme;
  magnet = false;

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
    canvas.addEventListener("dblclick", this.onDbl);
    window.addEventListener("keydown", this.onKey);
  }
  destroy() {
    cancelAnimationFrame(this.raf); this.ro.disconnect();
    window.removeEventListener("pointerup", this.onUp); window.removeEventListener("keydown", this.onKey);
  }

  // The last bar glides to each new price instead of jumping, so a live chart visibly moves up and down.
  private glide = { t: 0, c: 0, at: 0 };
  private calm = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private glided(): Candle | undefined {
    const k = this.view[this.view.length - 1]; const g = this.glide; if (!k) return k; const now = performance.now(); const dt = Math.min(64, now - g.at); g.at = now;
    if (this.calm || g.t !== k.t || NON_TIME.includes(this.type) || Math.abs(k.c - g.c) > (k.h - k.l) * 4 + Math.abs(k.c) * 0.01) { g.t = k.t; g.c = k.c; return k; }
    g.c += (k.c - g.c) * (1 - Math.exp(-dt / 80));
    if (Math.abs(this.pToY(k.c) - this.pToY(g.c)) < 0.15) { g.c = k.c; return k; }
    return { ...k, c: g.c };
  }

  setData(c: Candle[], intervalSec: number, keepView = false) { this.data = c; this.interval = intervalSec; this.transform(); if (!keepView) this.fit(); else this.request(); }
  /** Live update: replace the last bar or append a new one. */
  update(c: Candle) {
    const last = this.data[this.data.length - 1];
    if (last && last.t === c.t) this.data[this.data.length - 1] = c; else if (!last || c.t > last.t) this.data.push(c);
    this.transform(); this.request();
  }
  getData() { return this.data; }
  setType(t: ChartType) { this.type = t; this.transform(); this.fit(); }
  setTheme(t: Theme) { this.theme = t; this.request(); }
  setDrawings(d: Drawing[]) { this.drawings = d; if (this.sel && !d.some((x) => x.id === this.sel)) this.sel = null; this.request(); }
  setViewOpts(o: Partial<ChartEngine["view_opts"]>) { this.view_opts = { ...this.view_opts, ...o }; if (o.drawingsHidden) this.sel = null; this.request(); }
  /** Select a drawing from outside (object tree). */
  select(id: string | null) { this.sel = id; this.request(); this.opts.onSelect?.(this.selected()); }
  setCrosshairTime(t: number | null) { this.extCross = t; this.request(); }
  /** Style new drawings of each tool start with (drawing templates set as default). */
  toolStyle: Partial<Record<string, { color?: string; dash?: boolean; width?: number }>> = {};
  /** Copy of the selected drawing, shifted a few bars right, selected afterwards. */
  cloneSelected() {
    const d = this.selected(); if (!d) return null; const dt = this.interval * 5; const sh = (p: TP) => ({ t: p.t + dt, p: p.p });
    const c: Drawing = { ...d, id: Math.random().toString(36).slice(2), a: sh(d.a), b: sh(d.b), more: d.more?.map(sh), locked: false };
    this.drawings = [...this.drawings, c]; this.sel = c.id; this.opts.onDrawingsChange?.(this.drawings); this.opts.onSelect?.(c); this.request(); return c;
  }
  private lastRange = ""; private quietRange = false;
  /** Show the span between two times (from another chart). */
  setTimeRange(from: number, to: number) {
    const n = this.view.length; if (!n || to <= from) return;
    const i0 = this.tToIdx(from), i1 = this.tToIdx(to); if (!(i1 > i0)) return;
    this.spacing = Math.max(1.5, Math.min(60, this.plotW / (i1 - i0 + 1))); this.offset = n - 1 - i1; this.quietRange = true; this.request();
  }
  fit() { this.spacing = NON_TIME.includes(this.type) ? 14 : 8; this.offset = 8; this.priceLock = null; this.request(); }
  /** Scroll so time t is at the right edge (replay, go-to-date). */
  /** Fit the bars from time `t` (or all bars) into the plot width. */
  showSince(t: number | null) {
    const n = this.view.length; if (!n) return;
    const from = t == null ? 0 : Math.max(0, Math.min(n - 1, this.tToIdx(t)));
    const bars = n - from + 4; this.spacing = Math.max(1.5, Math.min(60, (this.plotW - 16) / bars)); this.offset = 4; this.priceLock = null; this.request();
  }
  goTo(t: number) { const i = this.tToIdx(t); this.offset = this.view.length - 1 - i + 8; this.request(); }
  request() { cancelAnimationFrame(this.raf); this.raf = requestAnimationFrame(() => this.draw()); }
  /** PNG of the current chart. */
  snapshot() { return this.canvas.toDataURL("image/png"); }
  selected() { return this.drawings.find((d) => d.id === this.sel) ?? null; }
  deleteSelected() { if (!this.sel) return; this.drawings = this.drawings.filter((d) => d.id !== this.sel); this.sel = null; this.opts.onSelect?.(null); this.opts.onDrawingsChange?.(this.drawings); this.request(); }
  updateSelected(patch: Partial<Drawing>) { if (!this.sel) return; this.drawings = this.drawings.map((d) => (d.id === this.sel ? { ...d, ...patch } : d)); this.opts.onDrawingsChange?.(this.drawings); this.request(); }

  private transform() { this.view = transform(this.type, this.data, this.box || undefined); }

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
  private get visibleStudies() { return this.studies.filter((s) => !s.hidden); }
  private get mainH() { return this.h - TIME_H - this.visibleStudies.length * STUDY_H; }
  private idxToX(i: number) { const n = this.view.length; return this.plotW - (n - 1 - i + this.offset) * this.spacing - this.spacing / 2; }
  private xToIdx(x: number) { const n = this.view.length; return n - 1 + this.offset - (this.plotW - this.spacing / 2 - x) / this.spacing; }
  private visibleRange(): [number, number] { return [Math.max(0, Math.floor(this.xToIdx(0))), Math.min(this.view.length - 1, Math.ceil(this.xToIdx(this.plotW)))]; }
  private range = { min: 0, max: 1 };
  private base = 1; // first visible close, for percent/indexed modes
  private tr = (p: number) => (this.logScale ? Math.log(Math.max(p, 1e-12)) : p);
  private untr = (v: number) => (this.logScale ? Math.exp(v) : v);
  private pToY(p: number) { const { min, max } = this.range; const top = PAD_TOP, bot = this.mainH - 4; return bot - ((this.tr(p) - this.tr(min)) / (this.tr(max) - this.tr(min) || 1)) * (bot - top); }
  private yToP(y: number) { const { min, max } = this.range; const top = PAD_TOP, bot = this.mainH - 4; return this.untr(this.tr(min) + ((bot - y) / (bot - top)) * (this.tr(max) - this.tr(min))); }
  private tToIdx(t: number) {
    const v = this.view; if (!v.length) return 0;
    if (t <= v[0].t) return (t - v[0].t) / this.interval;
    if (t >= v[v.length - 1].t) return v.length - 1 + (NON_TIME.includes(this.type) ? 0 : (t - v[v.length - 1].t) / this.interval);
    let lo = 0, hi = v.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (v[m].t <= t) lo = m; else hi = m; }
    return v[hi].t === v[lo].t ? lo : lo + (t - v[lo].t) / (v[hi].t - v[lo].t);
  }
  private idxToT(i: number) { const v = this.view; if (!v.length) return 0; const j = Math.max(0, Math.min(v.length - 1, Math.floor(i))); return v[j].t + (NON_TIME.includes(this.type) ? 0 : (i - j) * this.interval); }
  /** Decimals on a percent/indexed scale: more when the visible range is narrow, so small moves still show in the number. */
  private pctDigits(mid: number, wide: number) { const span = ((this.range.max - this.range.min) / this.base) * 100; return span < 1 ? 3 : span < 20 ? mid : wide; }
  private fmtAxis(p: number) {
    if (this.scaleMode === "percent") { const v = (p / this.base - 1) * 100; return `${v >= 0 ? "+" : ""}${v.toFixed(this.pctDigits(Math.abs(v) < 10 ? 2 : 1, Math.abs(v) < 10 ? 2 : 1))}%`; }
    if (this.scaleMode === "indexed") return ((p / this.base) * 100).toFixed(this.pctDigits(2, 1));
    return this.opts.formatPrice(p);
  }

  // ---- computed overlays ----
  private outCache = new Map<string, { len: number; last: number; out: ReturnType<typeof compute> }>();
  /** Bars of other timeframes, for indicators set to another timeframe. */
  htf = new Map<string, Candle[]>();
  setHtf(tf: string, c: Candle[]) { this.htf.set(tf, c); this.outCache.clear(); this.request(); }
  private paramsOfItem(x: Overlay | Study) { const o = x as Overlay; return o.period != null ? { ...(o.params ?? {}), length: o.period } : x.params; }
  /** One indicator's output on this chart's bars, following its input (another indicator) or its own timeframe. */
  private calcItem(x: Overlay | Study, depth = 0): Output | null {
    if (x.src && depth < 3) {
      const src = [...this.overlays, ...this.studies].find((y) => y.id === x.src && y.id !== x.id);
      const so = src ? this.calcItem(src, depth + 1) : null; const line = so?.lines.find((l) => !l.hist) ?? so?.lines[0];
      if (!line) return null;
      // indicators can't start on missing values: feed only the defined stretch and pad the front back
      let i0 = 0; while (i0 < line.values.length && !Number.isFinite(line.values[i0])) i0++;
      const bars = this.view.slice(i0).map((k, j) => { const v = line.values[i0 + j]; return { t: k.t, o: v, h: v, l: v, c: v, v: k.v }; });
      const key = `src:${x.kind}:${JSON.stringify(this.paramsOfItem(x) ?? {})}:${x.src}:${depth}`; const h = this.outCache.get(key); const last = bars[bars.length - 1];
      if (h && h.len === this.view.length && h.last === last?.c) return h.out;
      const out = bars.length > 1 ? compute(x.kind, bars, this.paramsOfItem(x)) : null;
      const padded = out && { ...out, lines: out.lines.map((l) => ({ ...l, values: [...new Array(i0).fill(NaN), ...l.values] })) };
      this.outCache.set(key, { len: this.view.length, last: last?.c, out: padded as Output }); return padded;
    }
    const hb = x.tf ? this.htf.get(x.tf) : undefined;
    if (hb && hb.length > 1 && !NON_TIME.includes(this.type)) {
      const key = `htf:${x.kind}:${JSON.stringify(this.paramsOfItem(x) ?? {})}:${x.tf}`; const h = this.outCache.get(key); const lastV = this.view[this.view.length - 1];
      if (h && h.len === this.view.length + hb.length && h.last === (lastV?.c ?? 0) + hb[hb.length - 1].c) return h.out;
      const out = compute(x.kind, hb, this.paramsOfItem(x)); if (!out) return null;
      // each bar takes the value of the higher-timeframe bar it falls in (stair steps)
      const map: number[] = []; let j = 0; for (const k of this.view) { while (j + 1 < hb.length && hb[j + 1].t <= k.t) j++; map.push(hb[j].t <= k.t ? j : -1); }
      const res = { ...out, lines: out.lines.map((l) => ({ ...l, values: map.map((m) => (m < 0 ? NaN : l.values[m])) })) };
      this.outCache.set(key, { len: this.view.length + hb.length, last: (lastV?.c ?? 0) + hb[hb.length - 1].c, out: res }); return res;
    }
    return this.calc(x.kind, this.paramsOfItem(x));
  }
  /** Overlays fed by a sub-pane study are drawn in that study's pane. */
  private inStudyPane(o: Overlay) { return !!o.src && this.studies.some((s) => s.id === o.src); }
  private calc(kind: string, params: Record<string, number> | undefined) {
    const key = `${kind}:${JSON.stringify(params ?? {})}:${this.type}`; const last = this.view[this.view.length - 1];
    const h = this.outCache.get(key); if (h && h.len === this.view.length && h.last === last?.c) return h.out;
    const out = compute(kind, this.view, params); this.outCache.set(key, { len: this.view.length, last: last?.c, out }); if (this.outCache.size > 60) this.outCache.clear();
    return out;
  }
  private computed(): Line[] {
    const lines: Line[] = [];
    for (const o of this.overlays) {
      if (o.hidden || this.inStudyPane(o)) continue;
      const out = this.calcItem(o);
      out?.lines.forEach((l) => lines.push({ label: l.key, color: l.color ?? o.color, values: l.values, dash: l.dash, dots: l.dots, owner: o.id }));
    }
    for (const c of this.custom) if (c.pane === 0 && c.values.length === this.view.length) lines.push({ label: c.label, color: c.color, values: c.values });
    // compared symbols, rescaled into this chart's price space at the first visible bar
    for (const cmp of this.compares) lines.push({ label: cmp.symbol, color: cmp.color, values: this.align(cmp.candles) });
    return lines;
  }
  /** Change of a compared symbol from the first visible bar to bar i (default: the last visible one), in percent. */
  comparePct(symbol: string, i?: number): number | null {
    const c = this.compares.find((x) => x.symbol === symbol); if (!c || !this.view.length) return null;
    const v = this.align(c.candles); const [a, b] = this.visibleRange(); let k = a; while (k <= b && Number.isNaN(v[k])) k++;
    const x = v[i ?? b]; return v[k] && Number.isFinite(x) ? (x / v[k] - 1) * 100 : null;
  }
  private alignCache = new WeakMap<Compare["candles"], { key: string; v: number[] }>();
  private align(c: Candle[]) {
    // both sides can change under the same length (another timeframe, a live bar), so the key holds their ends too
    const vw = this.view, e = c[c.length - 1]; const key = `${vw.length}:${vw[0]?.t}:${vw[vw.length - 1]?.t}:${c.length}:${e?.t}:${e?.c}`; const h = this.alignCache.get(c); if (h?.key === key) return h.v;
    const out = new Array(this.view.length).fill(NaN); let j = 0;
    for (let i = 0; i < this.view.length; i++) { while (j + 1 < c.length && c[j + 1].t <= this.view[i].t) j++; if (c[j] && c[j].t <= this.view[i].t) out[i] = c[j].c; }
    this.alignCache.set(c, { key, v: out }); return out;
  }

  // ---- drawing ----
  private draw() {
    const { ctx, theme: T } = this; const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = T.bg; ctx.fillRect(0, 0, this.w, this.h);
    ctx.font = this.font; ctx.textBaseline = "middle";
    if (this.view_opts.watermark) { // under everything else
      const [l1, ...rest] = this.view_opts.watermark.split("\n"); ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = T.text; ctx.textAlign = "center";
      const cx = this.plotW / 2, cy = this.mainH / 2; const big = Math.max(28, Math.min(96, this.plotW / Math.max(4, l1.length) * 1.1));
      ctx.font = `800 ${big}px IRANYekanX, system-ui, sans-serif`; ctx.fillText(l1, cx, cy - (rest.length ? 14 : 0));
      ctx.font = `600 ${Math.round(big / 3.2)}px IRANYekanX, system-ui, sans-serif`; rest.forEach((r, k) => ctx.fillText(r, cx, cy + big * 0.45 + k * big * 0.36));
      ctx.restore(); ctx.font = this.font;
    }
    if (!this.view.length) return;
    if (this.opts.onRange) { // report the visible span when it changes (not when it was set from outside)
      const f = this.idxToT(Math.max(0, this.xToIdx(0))), t = this.idxToT(this.xToIdx(this.plotW)); const key = `${Math.round(f)}:${Math.round(t)}`;
      if (key !== this.lastRange) { this.lastRange = key; if (!this.quietRange) this.opts.onRange(f, t); } this.quietRange = false;
    }

    const [a, b] = this.visibleRange();
    let lines = this.computed();
    // percent/indexed: compare lines are rebased to the main series at the first visible bar
    this.base = this.view[a]?.c || 1;
    if (this.compares.length) {
      lines = lines.map((ln) => {
        const cmp = this.compares.find((x) => x.symbol === ln.label); if (!cmp) return ln;
        let k = a; while (k <= b && Number.isNaN(ln.values[k])) k++; const cb = ln.values[k]; if (!cb) return ln;
        return { ...ln, values: ln.values.map((v) => (this.base * v) / cb) };
      });
    }
    let min = Infinity, max = -Infinity;
    for (let i = a; i <= b; i++) {
      const k = this.view[i];
      if (this.type === "line" || this.type === "area" || this.type === "stepline" || this.type === "baseline") { min = Math.min(min, k.c); max = Math.max(max, k.c); }
      else if (this.type === "columns") { min = Math.min(min, k.c, 0); max = Math.max(max, k.c, 0); }
      else { min = Math.min(min, k.l); max = Math.max(max, k.h); }
      for (const ln of lines) { const v = ln.values[i]; if (!Number.isNaN(v) && Number.isFinite(v)) { min = Math.min(min, v); max = Math.max(max, v); } }
    }
    for (const l of this.levels) if (l.p > min - (max - min) && l.p < max + (max - min)) { min = Math.min(min, l.p); max = Math.max(max, l.p); }
    if (!Number.isFinite(min)) { min = 0; max = 1; }
    const pad = (max - min) * 0.08 || Math.abs(max) * 0.01 || 1;
    this.range = this.priceLock ?? { min: min - pad, max: max + pad };
    const widest = Math.max(ctx.measureText(this.fmtAxis(this.range.max)).width, ctx.measureText(this.fmtAxis(this.range.min)).width);
    this.axisW = Math.max(60, Math.ceil(widest + 18));

    const mainH = this.mainH, pw = this.plotW;
    const ticks = this.logScale ? this.logTicks(Math.max(3, Math.floor(mainH / 60))) : niceTicks(this.range.min, this.range.max, Math.max(3, Math.floor(mainH / 60)));
    ctx.strokeStyle = this.view_opts.grid ? T.grid : "transparent"; ctx.lineWidth = 1; ctx.beginPath();
    for (const p of ticks) { const y = Math.round(this.pToY(p)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(pw, y); }
    const tTicks = this.timeTicks(a, b);
    for (const { i } of tTicks) { const x = Math.round(this.idxToX(i)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, this.h - TIME_H); }
    ctx.stroke();
    if (this.view_opts.sessions && this.interval < 86400) { // a dashed line where each Tehran day starts
      ctx.strokeStyle = T.cross; ctx.globalAlpha = 0.35; ctx.setLineDash([4, 4]); ctx.beginPath();
      const day = (t: number) => Math.floor((t + 12600) / 86400);
      for (let i = Math.max(1, a); i <= b; i++) if (day(this.view[i].t) !== day(this.view[i - 1].t)) { const x = Math.round(this.idxToX(i) - this.spacing / 2) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, this.h - TIME_H); }
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw, mainH); ctx.clip();
    if (this.showVolume) this.drawVolume(a, b, mainH);
    if (this.volumeProfile) this.drawVolumeProfile(a, b);
    if (this.sessionProfile) this.drawSessionProfiles(a, b);
    this.drawFills(a, b);
    const lastReal = this.view[this.view.length - 1], lastShown = this.glided();
    if (lastShown) this.view[this.view.length - 1] = lastShown; this.drawSeries(a, b); if (lastReal) this.view[this.view.length - 1] = lastReal;
    if (lastShown !== lastReal) this.request();
    for (const ln of lines) this.drawLine(ln.values, a, b, ln.color, ln.dash, undefined, ln.dots);
    this.drawZones();
    this.drawLevels();
    this.drawDrawings();
    this.drawMarkers(a, b);
    ctx.restore();

    let top = mainH;
    for (const s of this.visibleStudies) { this.drawStudy(s, a, b, top); top += STUDY_H; }

    ctx.fillStyle = T.bg; ctx.fillRect(pw, 0, this.axisW, this.h); ctx.fillRect(0, this.h - TIME_H, this.w, TIME_H);
    ctx.strokeStyle = T.border; ctx.beginPath();
    ctx.moveTo(pw + 0.5, 0); ctx.lineTo(pw + 0.5, this.h); ctx.moveTo(0, this.h - TIME_H + 0.5); ctx.lineTo(this.w, this.h - TIME_H + 0.5);
    for (let k = 0; k < this.visibleStudies.length; k++) { const y = mainH + k * STUDY_H + 0.5; ctx.moveTo(0, y); ctx.lineTo(this.w, y); }
    ctx.stroke();
    ctx.fillStyle = T.axisText; ctx.textAlign = "left";
    for (const p of ticks) { const y = this.pToY(p); if (y > 6 && y < mainH - 6) ctx.fillText(this.fmtAxis(p), pw + 8, y); }
    ctx.textAlign = "center";
    for (const { i, label } of tTicks) ctx.fillText(label, this.idxToX(i), this.h - TIME_H / 2);

    const last = lastShown!, prev = this.view[this.view.length - 2];
    const lastColor = !prev || last.c >= (this.type === "line" ? prev.c : this.type === "columns" ? 0 : last.o) ? T.up : T.down;
    const ly = this.pToY(last.c);
    if (ly >= 0 && ly <= mainH) {
      if (this.view_opts.priceLine) { ctx.setLineDash([2, 2]); ctx.strokeStyle = lastColor; ctx.beginPath(); ctx.moveTo(0, Math.round(ly) + 0.5); ctx.lineTo(pw, Math.round(ly) + 0.5); ctx.stroke(); ctx.setLineDash([]); }
      this.axisLabel(ly, this.fmtAxis(last.c), lastColor, "#fff");
      // time left until this bar closes, under the price tag
      if (this.view_opts.countdown && this.interval > 0 && this.interval < 7 * 86400 && !NON_TIME.includes(this.type)) {
        const left = last.t + this.interval - Date.now() / 1000;
        if (left > 0 && left <= this.interval) {
          const s = Math.floor(left), hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60, p2 = (n: number) => String(n).padStart(2, "0");
          const txt = hh ? `${p2(hh)}:${p2(mm)}:${p2(ss)}` : `${p2(mm)}:${p2(ss)}`;
          ctx.fillStyle = lastColor; ctx.globalAlpha = 0.85; ctx.fillRect(pw + 1, ly + 9, this.axisW - 1, 15); ctx.globalAlpha = 1; ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(txt, pw + 6, ly + 17);
          clearTimeout(this.tick); this.tick = window.setTimeout(() => this.request(), 1000);
        }
      }
    }
    for (const ln of lines.filter((l) => this.compares.some((c) => c.symbol === l.label))) { const v = ln.values[b]; if (!Number.isNaN(v)) this.axisLabel(this.pToY(v), this.fmtAxis(v), ln.color, "#fff"); }
    this.drawCrosshair(a, b, lines);
  }

  private logTicks(count: number) {
    const lo = Math.log10(Math.max(this.range.min, 1e-12)), hi = Math.log10(this.range.max); const out: number[] = [];
    const step = (hi - lo) / count; for (let k = 0; k <= count; k++) { const v = 10 ** (lo + step * k); const m = 10 ** Math.floor(Math.log10(v)); out.push(Math.round(v / m * 10) / 10 * m); }
    return [...new Set(out)];
  }

  private drawSeries(a: number, b: number) {
    const { ctx, theme: T } = this; const v = this.view;
    const bw = Math.max(1, Math.floor(this.spacing * 0.7)); const half = bw / 2;
    if (this.type === "columns") {
      const y0 = this.pToY(0);
      for (let i = a; i <= b; i++) { const y = this.pToY(v[i].c); ctx.fillStyle = v[i].c >= 0 ? T.up : T.down; ctx.fillRect(Math.round(this.idxToX(i) - half), Math.min(y, y0), bw, Math.max(1, Math.abs(y - y0))); }
      return;
    }
    if (this.type === "line" || this.type === "area" || this.type === "stepline") {
      ctx.beginPath();
      for (let i = a; i <= b; i++) {
        const x = this.idxToX(i), y = this.pToY(v[i].c);
        if (i === a) ctx.moveTo(x, y); else if (this.type === "stepline") { ctx.lineTo(x, this.pToY(v[i - 1].c)); ctx.lineTo(x, y); } else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = T.draw; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      if (this.type === "area") {
        ctx.lineTo(this.idxToX(b), this.mainH); ctx.lineTo(this.idxToX(a), this.mainH); ctx.closePath();
        const g = ctx.createLinearGradient(0, 0, 0, this.mainH); g.addColorStop(0, "rgba(41,98,255,.28)"); g.addColorStop(1, "rgba(41,98,255,0)");
        ctx.fillStyle = g; ctx.fill();
      }
      return;
    }
    if (this.type === "baseline") { // above/below the first visible close
      const yb = this.pToY(this.base);
      for (const [up, clip] of [[true, [0, yb]], [false, [yb, this.mainH]]] as const) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, clip[0], this.plotW, clip[1] - clip[0]); ctx.clip();
        ctx.beginPath(); for (let i = a; i <= b; i++) { const x = this.idxToX(i), y = this.pToY(v[i].c); i === a ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        ctx.strokeStyle = up ? T.up : T.down; ctx.lineWidth = 2; ctx.stroke();
        ctx.lineTo(this.idxToX(b), yb); ctx.lineTo(this.idxToX(a), yb); ctx.closePath(); ctx.globalAlpha = 0.15; ctx.fillStyle = up ? T.up : T.down; ctx.fill(); ctx.globalAlpha = 1;
        ctx.restore();
      }
      ctx.setLineDash([3, 3]); ctx.strokeStyle = T.cross; ctx.beginPath(); ctx.moveTo(0, yb); ctx.lineTo(this.plotW, yb); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      return;
    }
    if (this.type === "kagi") {
      for (let i = a; i <= b; i++) {
        const k = v[i]; const x = this.idxToX(i); ctx.strokeStyle = k.dir === 1 ? T.up : T.down; ctx.lineWidth = k.dir === 1 ? 3 : 1.2;
        ctx.beginPath(); if (i > 0) { ctx.moveTo(this.idxToX(i - 1), this.pToY(k.o)); ctx.lineTo(x, this.pToY(k.o)); } else ctx.moveTo(x, this.pToY(k.o)); ctx.lineTo(x, this.pToY(k.c)); ctx.stroke();
      }
      ctx.lineWidth = 1; return;
    }
    if (this.type === "pnf") {
      ctx.lineWidth = 1.4;
      for (let i = a; i <= b; i++) {
        const k = v[i]; const box = k.box || 1; const x = this.idxToX(i); const s = Math.min(this.spacing * 0.4, Math.abs(this.pToY(0) - this.pToY(box)) * 0.45 || 4);
        ctx.strokeStyle = k.dir === 1 ? T.up : T.down;
        for (let p = k.l; p <= k.h + 1e-9; p += box) {
          const y = this.pToY(p + box / 2); ctx.beginPath();
          if (k.dir === 1) { ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); } else ctx.ellipse(x, y, s, s, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.lineWidth = 1; return;
    }
    for (let i = a; i <= b; i++) {
      const k = v[i]; const x = Math.round(this.idxToX(i)); const up = k.c >= k.o;
      const color = this.type === "hollow" && i > 0 ? (k.c >= v[i - 1].c ? T.up : T.down) : up ? T.up : T.down;
      ctx.strokeStyle = ctx.fillStyle = color;
      const yo = this.pToY(k.o), yc = this.pToY(k.c), yh = this.pToY(k.h), yl = this.pToY(k.l);
      if (this.type === "bars") {
        ctx.beginPath(); ctx.moveTo(x + 0.5, yh); ctx.lineTo(x + 0.5, yl);
        ctx.moveTo(x - half, Math.round(yo) + 0.5); ctx.lineTo(x + 0.5, Math.round(yo) + 0.5);
        ctx.moveTo(x + 0.5, Math.round(yc) + 0.5); ctx.lineTo(x + half + 1, Math.round(yc) + 0.5); ctx.stroke();
      } else if (this.type === "hilo") {
        ctx.fillRect(Math.round(x - half + 0.5), Math.round(yh), bw, Math.max(1, Math.round(yl - yh)));
      } else {
        const wick = !["renko", "linebreak"].includes(this.type);
        if (wick) ctx.fillRect(x, Math.round(yh), 1, Math.max(1, Math.round(yl - yh)));
        const top = Math.round(Math.min(yo, yc)); const hh = Math.max(1, Math.round(Math.abs(yc - yo)));
        if (bw >= 3) {
          if (this.type === "hollow" && up) { ctx.fillStyle = this.theme.bg; ctx.fillRect(Math.round(x - half + 0.5), top, bw, hh); ctx.strokeRect(Math.round(x - half + 0.5) + 0.5, top + 0.5, bw - 1, Math.max(0, hh - 1)); }
          else ctx.fillRect(Math.round(x - half + 0.5), top, bw, hh);
        }
      }
    }
  }

  private drawVolume(a: number, b: number, mainH: number) {
    const { ctx, theme: T } = this; let mv = 0;
    for (let i = a; i <= b; i++) mv = Math.max(mv, this.view[i].v);
    if (!mv) return;
    const hMax = mainH * 0.18; const bw = Math.max(1, Math.floor(this.spacing * 0.7));
    for (let i = a; i <= b; i++) { const k = this.view[i]; const hh = (k.v / mv) * hMax; ctx.fillStyle = k.c >= k.o ? T.upVol : T.downVol; ctx.fillRect(Math.round(this.idxToX(i) - bw / 2 + 0.5), mainH - hh, bw, hh); }
  }
  /** Volume at price over the visible bars (24 rows), with the point of control. */
  private drawVolumeProfile(a: number, b: number) {
    const { ctx, theme: T } = this; const rows = 24; const { min, max } = this.range; const step = (max - min) / rows; if (!(step > 0)) return;
    const up = new Array(rows).fill(0), dn = new Array(rows).fill(0);
    for (let i = a; i <= b; i++) { const k = this.view[i]; const r = Math.max(0, Math.min(rows - 1, Math.floor(((k.h + k.l) / 2 - min) / step))); (k.c >= k.o ? up : dn)[r] += k.v; }
    const tot = up.map((x, i) => x + dn[i]); const mx = Math.max(...tot); if (!mx) return; const poc = tot.indexOf(mx);
    const W = this.plotW * 0.22;
    for (let r = 0; r < rows; r++) {
      const y1 = this.pToY(min + (r + 1) * step), y2 = this.pToY(min + r * step); const hh = Math.max(1, y2 - y1 - 1);
      const wu = (up[r] / mx) * W, wd = (dn[r] / mx) * W;
      ctx.fillStyle = T.upVol; ctx.fillRect(this.plotW - wu - wd, y1, wu, hh); ctx.fillStyle = T.downVol; ctx.fillRect(this.plotW - wd, y1, wd, hh);
      if (r === poc) { ctx.strokeStyle = "#ff9800"; ctx.beginPath(); ctx.moveTo(0, (y1 + y2) / 2); ctx.lineTo(this.plotW, (y1 + y2) / 2); ctx.stroke(); }
    }
  }
  /** One profile per session, anchored at the session's first bar: point of control, value area (70%), and for TPO the initial balance. */
  private drawSessionProfiles(a: number, b: number) {
    const unit = sessionUnit(this.interval); if (!unit || NON_TIME.includes(this.type) || this.scaleMode !== "price") return;
    const { ctx, theme: T } = this; const v = this.view; const tpo = this.sessionProfile === "tpo";
    const step = niceStep((this.range.max - this.range.min) / Math.max(10, Math.floor(this.mainH / (tpo ? 12 : 6)))); if (!(step > 0)) return;
    const sk = `${unit}:${v.length}:${v[0]?.t}`; if (this.sessCache?.key !== sk) this.sessCache = { key: sk, list: sessions(v, unit) };
    if (this.profCache.size > 400) this.profCache.clear();
    const ib = Math.max(1, Math.round(3600 / this.interval));
    for (const s of this.sessCache.list) {
      if (s.to < a || s.from > b) continue;
      const last = v[s.to]; const key = `${this.sessionProfile}:${s.from}:${s.to}:${step}:${last.v}:${last.c}:${v[s.from].t}`;
      let pr = this.profCache.get(key); if (pr === undefined) { pr = tpo ? tpoProfile(v, s.from, s.to, step, ib) : volumeProfile(v, s.from, s.to, step); this.profCache.set(key, pr); }
      if (!pr) continue;
      const x0 = this.idxToX(s.from) - this.spacing / 2, x1 = this.idxToX(s.to) + this.spacing / 2; const wide = Math.max(this.spacing, x1 - x0);
      const xa = Math.max(x0, 0); // a session that began off-screen keeps its profile at the left edge
      const yOf = (r: number) => this.pToY(pr!.p0 + r * step); const rh = Math.max(1, yOf(0) - yOf(1));
      ctx.strokeStyle = T.cross; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(Math.round(x0) + 0.5, 0); ctx.lineTo(Math.round(x0) + 0.5, this.mainH); ctx.stroke(); ctx.globalAlpha = 1;
      if ("total" in pr) {
        const W = Math.min((x1 - xa) * 0.5, 260);
        for (let r = 0; r < pr.total.length; r++) {
          if (!pr.total[r]) continue; const y = yOf(r + 1); const inVa = r >= pr.val && r <= pr.vah; const wu = (pr.up[r] / pr.max) * W, wd = (pr.down[r] / pr.max) * W;
          ctx.globalAlpha = inVa ? 0.85 : 0.4; ctx.fillStyle = T.upVol; ctx.fillRect(xa + 1, y + 0.5, wu, Math.max(1, rh - 1)); ctx.fillStyle = T.downVol; ctx.fillRect(xa + 1 + wu, y + 0.5, wd, Math.max(1, rh - 1));
        }
        ctx.globalAlpha = 1;
      } else {
        const cell = Math.max(2, Math.min(11, ((x1 - xa) * 0.95) / pr.max)); const letters = rh >= 10 && cell >= 8 && pr.periods <= 52;
        if (letters) { ctx.font = `${Math.min(11, Math.floor(rh))}px ui-monospace, Menlo, monospace`; ctx.textAlign = "center"; }
        for (let r = 0; r < pr.rows.length; r++) {
          const row = pr.rows[r]; if (!row.length) continue; const y = yOf(r + 1); const inVa = r >= pr.val && r <= pr.vah;
          if (letters) row.forEach((period, k) => { ctx.fillStyle = period < ib ? "#2962ff" : inVa ? T.text : T.axisText; ctx.fillText(tpoLetter(period), xa + 2 + (k + 0.5) * cell, y + rh / 2); });
          else { ctx.globalAlpha = inVa ? 0.55 : 0.25; ctx.fillStyle = T.axisText; ctx.fillRect(xa + 1, y + 0.5, row.length * cell, Math.max(1, rh - 1)); ctx.globalAlpha = 1; }
        }
        if (letters) ctx.font = this.font;
        // initial balance: the range of the session's first hour (or first bar on longer bars)
        if (Number.isFinite(pr.ibLow)) { ctx.strokeStyle = "#2962ff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(xa + 1, this.pToY(pr.ibHigh)); ctx.lineTo(xa + 1, this.pToY(pr.ibLow)); ctx.stroke(); ctx.lineWidth = 1; }
      }
      const yPoc = Math.round((yOf(pr.poc) + yOf(pr.poc + 1)) / 2) + 0.5, yVah = Math.round(yOf(pr.vah + 1)) + 0.5, yVal = Math.round(yOf(pr.val)) + 0.5;
      ctx.strokeStyle = "#ff9800"; ctx.beginPath(); ctx.moveTo(x0, yPoc); ctx.lineTo(x1, yPoc); ctx.stroke();
      ctx.strokeStyle = T.axisText; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(x0, yVah); ctx.lineTo(x1, yVah); ctx.moveTo(x0, yVal); ctx.lineTo(x1, yVal); ctx.stroke(); ctx.setLineDash([]);
      if (wide > 150) { ctx.textAlign = "right"; ctx.fillStyle = "#ff9800"; ctx.fillText("POC", x1 - 4, yPoc - 7); ctx.fillStyle = T.axisText; ctx.fillText("VAH", x1 - 4, yVah - 7); ctx.fillText("VAL", x1 - 4, yVal + 8); }
    }
    ctx.textAlign = "left";
  }
  /** Shaded areas between two lines of an overlay (Ichimoku cloud). */
  private drawFills(a: number, b: number) {
    const { ctx } = this;
    for (const o of this.overlays) {
      if (o.hidden || !byId.get(o.kind) || this.inStudyPane(o)) continue; const out = this.calcItem(o); if (!out?.fill) continue;
      const A = out.lines.find((l) => l.key === out.fill![0])?.values, B = out.lines.find((l) => l.key === out.fill![1])?.values; if (!A || !B) continue;
      for (let i = Math.max(a, 1); i <= b; i++) {
        if ([A[i], B[i], A[i - 1], B[i - 1]].some(Number.isNaN)) continue;
        ctx.fillStyle = A[i] >= B[i] ? "rgba(67,160,71,.14)" : "rgba(229,57,53,.14)"; ctx.beginPath();
        ctx.moveTo(this.idxToX(i - 1), this.pToY(A[i - 1])); ctx.lineTo(this.idxToX(i), this.pToY(A[i])); ctx.lineTo(this.idxToX(i), this.pToY(B[i])); ctx.lineTo(this.idxToX(i - 1), this.pToY(B[i - 1])); ctx.closePath(); ctx.fill();
      }
    }
  }

  private drawLine(values: number[], a: number, b: number, color: string, dash = false, yFn = (p: number) => this.pToY(p), dots = false) {
    const { ctx } = this;
    if (dots) { ctx.fillStyle = color; for (let i = a; i <= b; i++) { const v = values[i]; if (!Number.isNaN(v)) { ctx.beginPath(); ctx.arc(this.idxToX(i), yFn(v), 1.8, 0, Math.PI * 2); ctx.fill(); } } return; }
    ctx.beginPath(); let started = false;
    for (let i = a; i <= b; i++) { const v = values[i]; if (Number.isNaN(v) || !Number.isFinite(v)) { started = false; continue; } const x = this.idxToX(i), y = yFn(v); started ? ctx.lineTo(x, y) : ctx.moveTo(x, y); started = true; }
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; if (dash) ctx.setLineDash([4, 3]);
    ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
  }
  private drawZones() {
    const { ctx } = this; if (!this.zones.length) return;
    for (const z of this.zones) {
      const x1 = this.idxToX(this.tToIdx(z.t1)) - (z.line ? 0 : this.spacing / 2), x2 = z.t2 == null ? this.plotW : this.idxToX(this.tToIdx(z.t2)) + (z.line ? 0 : this.spacing / 2);
      if (x2 < 0 || x1 > this.plotW) continue; const y1 = this.pToY(z.p1), y2 = this.pToY(z.p2);
      if (z.line) {
        ctx.strokeStyle = z.color; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(x1, Math.round(y1) + 0.5); ctx.lineTo(x2, Math.round(y1) + 0.5); ctx.stroke(); ctx.setLineDash([]);
        if (z.label) { ctx.fillStyle = z.color; ctx.textAlign = "center"; ctx.fillText(z.label, (x1 + x2) / 2, y1 - 7); }
      } else {
        const top = Math.min(y1, y2), h = Math.max(1, Math.abs(y2 - y1));
        ctx.fillStyle = z.color; ctx.globalAlpha = z.faint ? 0.07 : 0.16; ctx.fillRect(x1, top, x2 - x1, h); ctx.globalAlpha = z.faint ? 0.3 : 0.7; ctx.strokeStyle = z.color; ctx.strokeRect(Math.round(x1) + 0.5, Math.round(top) + 0.5, x2 - x1, h); ctx.globalAlpha = z.faint ? 0.5 : 1;
        if (z.label && x2 - x1 > 26) { ctx.textAlign = "right"; ctx.fillText(z.label, Math.min(x2, this.plotW) - 4, top + Math.min(h / 2, 8)); }
        ctx.globalAlpha = 1;
      }
    }
    ctx.textAlign = "left";
  }
  private drawLevels() {
    const { ctx } = this;
    for (const l of this.levels) {
      const y = Math.round(this.pToY(l.p)) + 0.5; ctx.strokeStyle = l.color; ctx.setLineDash(l.dash === false ? [] : [6, 4]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.plotW, y); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = l.color; ctx.textAlign = "left"; ctx.fillText(l.label, 6, y - 7);
    }
  }

  private drawMarkers(a: number, b: number) {
    if (!this.markers.length) return;
    const { ctx, theme: T } = this; const s = Math.max(4, Math.min(7, this.spacing * 0.6));
    const stack = new Map<number, number>();
    for (const m of this.markers) {
      const i = Math.round(this.tToIdx(m.t)); if (i < a || i > b || !this.view[i]) continue;
      const x = this.idxToX(i), k = this.view[i];
      if (m.kind === "event") { // small lettered badge along the bottom
        const n = stack.get(i) ?? 0; stack.set(i, n + 1); const y = this.mainH - 12 - n * 18;
        ctx.fillStyle = m.color ?? T.draw; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.font = "bold 9px IRANYekanX, system-ui"; ctx.fillText(m.label.slice(0, 1), x, y + 0.5); ctx.font = this.font;
        continue;
      }
      if (m.kind === "pattern") {
        const y = m.above ? this.pToY(k.h) - 14 : this.pToY(k.l) + 14;
        ctx.font = "10px IRANYekanX, system-ui"; const w = ctx.measureText(m.label).width + 8;
        ctx.fillStyle = m.color ?? "#787b86"; ctx.globalAlpha = 0.85; ctx.fillRect(x - w / 2, y - 8, w, 16); ctx.globalAlpha = 1;
        ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(m.label, x, y); ctx.font = this.font;
        continue;
      }
      ctx.fillStyle = m.kind === "buy" ? T.up : m.kind === "sell" ? T.down : "#787b86"; ctx.beginPath();
      if (m.kind === "buy") { const y = this.pToY(k.l) + 6; ctx.moveTo(x, y); ctx.lineTo(x - s, y + s * 1.6); ctx.lineTo(x + s, y + s * 1.6); }
      else { const y = this.pToY(k.h) - 6; ctx.moveTo(x, y); ctx.lineTo(x - s, y - s * 1.6); ctx.lineTo(x + s, y - s * 1.6); }
      ctx.closePath(); ctx.fill();
    }
  }

  private drawStudy(s: Study, a: number, b: number, top: number) {
    const { ctx, theme: T } = this; const h = STUDY_H, pw = this.plotW;
    ctx.save(); ctx.beginPath(); ctx.rect(0, top, pw, h); ctx.clip();
    let series: { v: number[]; c: string; hist?: boolean; dash?: boolean }[] = []; let levels: number[] = []; let range: [number, number] | undefined; let title = "";
    if (s.kind === "script") {
      series = this.custom.filter((c) => c.pane === 1 && c.values.length === this.view.length).map((c) => ({ v: c.values, c: c.color, hist: c.hist }));
      title = this.custom.filter((c) => c.pane === 1).map((c) => c.label).join(" · ");
    } else if (this.external.has(s.kind)) {
      const ex = this.external.get(s.kind)!; const map = this.extMap(ex);
      series = ex.lines.map((l, k) => ({ v: map.map((j) => (j < 0 ? NaN : l.values[j] ?? NaN)), c: l.color ?? OVERLAY_COLORS[k], hist: l.hist }));
      levels = ex.levels ?? []; title = ex.lines.map((l) => l.key).join(" · ");
    } else {
      const out = this.calcItem(s); const ind = byId.get(s.kind);
      if (out) { series = out.lines.map((l, k) => ({ v: l.values, c: l.color ?? OVERLAY_COLORS[k % OVERLAY_COLORS.length], hist: l.hist, dash: l.dash })); levels = out.levels ?? []; range = out.range; }
      // indicators applied on this one (e.g. an average of RSI) share its pane
      for (const o of this.overlays) if (o.src === s.id && !o.hidden) { const oo = this.calcItem(o); oo?.lines.forEach((l) => series.push({ v: l.values, c: l.color ?? o.color, dash: l.dash })); }
      title = out?.lines.filter((l) => !l.hist).map((l) => l.key)[0] ?? ind?.en ?? this.labels.get(s.kind) ?? s.kind;
      if (ind && !title.includes(ind.en)) title = `${ind.en} ${title}`;
    }
    let lo = Infinity, hi = -Infinity;
    if (range) [lo, hi] = range;
    else {
      for (let i = a; i <= b; i++) for (const x of series) { const v = x.v[i]; if (!Number.isNaN(v) && Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
      for (const l of levels) if (Number.isFinite(lo)) { lo = Math.min(lo, l); hi = Math.max(hi, l); }
      if (!Number.isFinite(lo)) { lo = -1; hi = 1; }
      const p = (hi - lo) * 0.1 || 1; lo -= p; hi += p;
    }
    const y = (v: number) => top + 6 + (1 - (v - lo) / (hi - lo || 1)) * (h - 12);
    if (levels.length) {
      if (range && levels.length === 2) { ctx.fillStyle = "rgba(126,87,194,.07)"; ctx.fillRect(0, y(levels[1]), pw, y(levels[0]) - y(levels[1])); }
      ctx.setLineDash([3, 3]); ctx.strokeStyle = T.cross; ctx.beginPath();
      for (const l of levels) { ctx.moveTo(0, Math.round(y(l)) + 0.5); ctx.lineTo(pw, Math.round(y(l)) + 0.5); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    for (const sr of series.filter((x) => x.hist)) {
      const bw = Math.max(1, Math.floor(this.spacing * 0.6)); const z = y(Math.max(lo, Math.min(hi, 0)));
      for (let i = a; i <= b; i++) { const v = sr.v[i]; if (Number.isNaN(v)) continue; ctx.fillStyle = v >= 0 ? T.upVol : T.downVol; const yy = y(v); ctx.fillRect(Math.round(this.idxToX(i) - bw / 2), Math.min(z, yy), bw, Math.abs(yy - z)); }
    }
    for (const sr of series.filter((x) => !x.hist)) this.drawLine(sr.v, a, b, sr.c, sr.dash, y);
    ctx.restore();
    ctx.fillStyle = T.axisText; ctx.textAlign = "left"; ctx.fillText(title, 8, top + 12);
    const main = series.find((x) => !x.hist) ?? series[0]; if (!main) return;
    const lastV = main.v[b]; if (!Number.isNaN(lastV) && Number.isFinite(lastV)) ctx.fillText(Math.abs(lastV) >= 1e5 ? lastV.toExponential(2) : lastV.toFixed(2), pw + 8, y(lastV));
  }

  // ---- drawings ----
  private pts(d: Drawing): TP[] { return [d.a, d.b, ...(d.more ?? [])]; }
  private xy(p: TP) { return { x: this.idxToX(this.tToIdx(p.t)), y: this.pToY(p.p) }; }
  private drawDrawings() {
    if (this.view_opts.drawingsHidden && !this.pending) return;
    const all = (this.pending ? [...this.drawings, this.pending] : this.drawings).filter((d) => !d.hidden || d === this.pending);
    for (const d of all) this.drawOne(d, d.id === this.sel || d === this.pending);
  }
  private drawOne(d: Drawing, selected: boolean) {
    const { ctx } = this; const P = this.pts(d).map((p) => this.xy(p)); const [p1, p2] = P;
    const col = d.color ?? this.theme.draw; ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = d.width ?? 1.5; ctx.setLineDash(d.dash ? [6, 4] : []); ctx.textAlign = "left";
    const seg = (a: { x: number; y: number }, b: { x: number; y: number }) => { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); };
    const extend = (a: { x: number; y: number }, b: { x: number; y: number }, both: boolean) => {
      const k = b.x === a.x ? 0 : (b.y - a.y) / (b.x - a.x); const xe = b.x >= a.x ? this.plotW : 0; const xs = both ? (b.x >= a.x ? 0 : this.plotW) : a.x;
      ctx.moveTo(xs, a.y + k * (xs - a.x)); ctx.lineTo(xe, a.y + k * (xe - a.x));
    };
    const label = (text: string, x: number, y: number, bg?: string) => { const w = ctx.measureText(text).width + 8; if (bg) { ctx.fillStyle = bg; ctx.fillRect(x - 2, y - 9, w, 18); ctx.fillStyle = "#fff"; } else ctx.fillStyle = col; ctx.fillText(text, x + 2, y); ctx.fillStyle = col; };
    ctx.beginPath();
    switch (d.tool) {
      case "hline": ctx.moveTo(0, p1.y); ctx.lineTo(this.plotW, p1.y); ctx.stroke(); label(this.opts.formatPrice(d.a.p), 4, p1.y - 9); break;
      case "hray": ctx.moveTo(p1.x, p1.y); ctx.lineTo(this.plotW, p1.y); ctx.stroke(); label(this.opts.formatPrice(d.a.p), p1.x + 4, p1.y - 9); break;
      case "vline": ctx.moveTo(p1.x, 0); ctx.lineTo(p1.x, this.mainH); ctx.stroke(); break;
      case "trend": seg(p1, p2); ctx.stroke(); break;
      case "ray": extend(p1, p2, false); ctx.stroke(); break;
      case "extended": extend(p1, p2, true); ctx.stroke(); break;
      case "arrow": { seg(p1, p2); const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x); ctx.moveTo(p2.x, p2.y); ctx.lineTo(p2.x - 10 * Math.cos(ang - 0.4), p2.y - 10 * Math.sin(ang - 0.4)); ctx.moveTo(p2.x, p2.y); ctx.lineTo(p2.x - 10 * Math.cos(ang + 0.4), p2.y - 10 * Math.sin(ang + 0.4)); ctx.stroke(); break; }
      case "rect": ctx.globalAlpha = 0.12; ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y); ctx.globalAlpha = 1; ctx.rect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y); ctx.stroke(); break;
      case "ellipse": ctx.ellipse((p1.x + p2.x) / 2, (p1.y + p2.y) / 2, Math.abs(p2.x - p1.x) / 2, Math.abs(p2.y - p1.y) / 2, 0, 0, Math.PI * 2); ctx.globalAlpha = 0.1; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); break;
      case "channel": { if (!P[2]) { seg(p1, p2); ctx.stroke(); break; } const dy = P[2].y - p1.y - ((p2.y - p1.y) * (P[2].x - p1.x)) / (p2.x - p1.x || 1); seg(p1, p2); seg({ x: p1.x, y: p1.y + dy }, { x: p2.x, y: p2.y + dy }); ctx.stroke(); ctx.setLineDash([3, 3]); ctx.beginPath(); seg({ x: p1.x, y: p1.y + dy / 2 }, { x: p2.x, y: p2.y + dy / 2 }); ctx.stroke(); ctx.globalAlpha = 0.08; ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p2.x, p2.y + dy); ctx.lineTo(p1.x, p1.y + dy); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; break; }
      case "fib": case "fibext": {
        const base = d.tool === "fib" ? null : this.pts(d)[2]; const lv = d.tool === "fib" ? FIB : FIBEXT;
        const x0 = Math.min(p1.x, p2.x, P[2]?.x ?? Infinity), x1 = this.plotW;
        if (d.tool === "fibext") { seg(p1, p2); if (P[2]) seg(p2, P[2]); ctx.stroke(); }
        if (d.tool === "fib" || base) {
          ctx.beginPath();
          for (const k of lv) {
            const p = d.tool === "fib" ? d.b.p + (d.a.p - d.b.p) * k : base!.p + (d.b.p - d.a.p) * k; const y = this.pToY(p);
            ctx.moveTo(d.tool === "fib" ? Math.min(p1.x, p2.x) : x0, y); ctx.lineTo(d.tool === "fib" ? Math.max(p1.x, p2.x) : x1, y);
            label(`${k}  (${this.opts.formatPrice(p)})`, (d.tool === "fib" ? Math.min(p1.x, p2.x) : x0) + 2, y - 8);
          }
          ctx.stroke();
        }
        break;
      }
      case "fibfan": for (const k of [0.382, 0.5, 0.618, 1]) { const y = p1.y + (p2.y - p1.y) * k; extend(p1, { x: p2.x, y }, false); } ctx.stroke(); break;
      case "gannfan": { // 1x8 … 8x1 angles relative to the box spanned by the two points
        const dx = p2.x - p1.x, dy = p2.y - p1.y;
        for (const r of [1 / 8, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 8]) extend(p1, r <= 1 ? { x: p2.x, y: p1.y + dy * r } : { x: p1.x + dx / r, y: p2.y }, false);
        ctx.stroke(); break;
      }
      case "gannbox": { ctx.rect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y); for (const k of [0.25, 0.382, 0.5, 0.618, 0.75]) { const x = p1.x + (p2.x - p1.x) * k, y = p1.y + (p2.y - p1.y) * k; ctx.moveTo(x, p1.y); ctx.lineTo(x, p2.y); ctx.moveTo(p1.x, y); ctx.lineTo(p2.x, y); } ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.moveTo(p1.x, p2.y); ctx.lineTo(p2.x, p1.y); ctx.stroke(); break; }
      case "pitchfork": { if (!P[2]) { seg(p1, p2); ctx.stroke(); break; } const m = { x: (p2.x + P[2].x) / 2, y: (p2.y + P[2].y) / 2 }; extend(p1, m, false); const dx = m.x - p1.x, dy = m.y - p1.y; extend(p2, { x: p2.x + dx, y: p2.y + dy }, false); extend(P[2], { x: P[2].x + dx, y: P[2].y + dy }, false); seg(p2, P[2]); ctx.stroke(); break; }
      case "long": case "short": {
        if (!P[2]) { seg(p1, p2); ctx.stroke(); break; }
        // a = entry, b = target, c = stop; the box spans from entry to the later of the points
        const xe = Math.max(p2.x, P[2].x, p1.x + 60); const ent = d.a.p, tgt = d.b.p, stp = this.pts(d)[2].p;
        ctx.globalAlpha = 0.18; ctx.fillStyle = this.theme.up; ctx.fillRect(p1.x, Math.min(p1.y, p2.y), xe - p1.x, Math.abs(p2.y - p1.y)); ctx.fillStyle = this.theme.down; ctx.fillRect(p1.x, Math.min(p1.y, P[2].y), xe - p1.x, Math.abs(P[2].y - p1.y)); ctx.globalAlpha = 1;
        ctx.fillStyle = col; seg(p1, { x: xe, y: p1.y }); ctx.stroke();
        const rr = Math.abs(tgt - ent) / (Math.abs(ent - stp) || 1); const pct = (v: number) => `${(((v - ent) / ent) * 100).toFixed(2)}%`;
        label(`هدف ${this.opts.formatPrice(tgt)} (${pct(tgt)})`, p1.x + 4, p2.y + (p2.y < p1.y ? 10 : -10), this.theme.up);
        label(`حد ضرر ${this.opts.formatPrice(stp)} (${pct(stp)})`, p1.x + 4, P[2].y + (P[2].y < p1.y ? 10 : -10), this.theme.down);
        label(`ریسک به بازده ${rr.toFixed(2)}`, p1.x + 4, p1.y - 10, this.theme.labelBg);
        break;
      }
      case "measure": {
        const dp = d.b.p - d.a.p; const bars = Math.round(this.tToIdx(d.b.t) - this.tToIdx(d.a.t));
        ctx.globalAlpha = 0.15; ctx.fillStyle = dp >= 0 ? this.theme.up : this.theme.down; ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y); ctx.globalAlpha = 1;
        ctx.strokeStyle = dp >= 0 ? this.theme.up : this.theme.down; seg(p1, p2); ctx.stroke();
        label(`${dp >= 0 ? "+" : ""}${this.opts.formatPrice(dp)} (${((dp / d.a.p) * 100).toFixed(2)}%) · ${bars} کندل`, Math.min(p1.x, p2.x), Math.min(p1.y, p2.y) - 12, dp >= 0 ? this.theme.up : this.theme.down);
        break;
      }
      case "text": ctx.font = "13px IRANYekanX, system-ui"; ctx.fillStyle = col; ctx.textAlign = "left"; ctx.fillText(d.text ?? "", p1.x, p1.y); ctx.font = this.font; break;
      case "label": { const t = d.text || this.opts.formatPrice(d.a.p); label(t, p1.x, p1.y, col); break; }
      case "pricerange": case "daterange": {
        const up = d.b.p >= d.a.p; const c2 = d.tool === "pricerange" ? (up ? this.theme.up : this.theme.down) : col;
        ctx.globalAlpha = 0.12; ctx.fillStyle = c2; ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y); ctx.globalAlpha = 1; ctx.strokeStyle = c2;
        if (d.tool === "pricerange") { const mx = (p1.x + p2.x) / 2; seg({ x: p1.x, y: p1.y }, { x: p2.x, y: p1.y }); seg({ x: p1.x, y: p2.y }, { x: p2.x, y: p2.y }); seg({ x: mx, y: p1.y }, { x: mx, y: p2.y }); ctx.stroke();
          const dp = d.b.p - d.a.p; label(`${dp >= 0 ? "+" : ""}${this.opts.formatPrice(dp)} (${((dp / d.a.p) * 100).toFixed(2)}%)`, mx - 40, p2.y + (up ? -12 : 12), c2); }
        else { const my = (p1.y + p2.y) / 2; seg({ x: p1.x, y: p1.y }, { x: p1.x, y: p2.y }); seg({ x: p2.x, y: p1.y }, { x: p2.x, y: p2.y }); seg({ x: p1.x, y: my }, { x: p2.x, y: my }); ctx.stroke();
          const bars = Math.round(this.tToIdx(d.b.t) - this.tToIdx(d.a.t)); const sec = Math.abs(d.b.t - d.a.t); const span = sec >= 86400 ? `${Math.round(sec / 86400)} روز` : `${Math.round(sec / 3600)} ساعت`;
          label(`${Math.abs(bars)} کندل · ${span}`, Math.min(p1.x, p2.x), Math.max(p1.y, p2.y) + 12, col); }
        break;
      }
      case "triangle": P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); if (P.length > 2) ctx.closePath(); ctx.globalAlpha = 0.1; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); break;
      case "circle": { const r = Math.hypot(p2.x - p1.x, p2.y - p1.y); ctx.arc(p1.x, p1.y, r, 0, Math.PI * 2); ctx.globalAlpha = 0.1; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); break; }
      case "callout": case "note": {
        const t = d.text || (d.tool === "note" ? "یادداشت" : "متن"); ctx.font = "12px IRANYekanX, system-ui"; const w = ctx.measureText(t).width + 16;
        const bx = d.tool === "note" ? p1.x + 10 : p2.x, by = d.tool === "note" ? p1.y - 30 : p2.y - 12;
        if (d.tool === "callout") { seg(p1, { x: bx + w / 2, y: by + 12 }); ctx.stroke(); } else { ctx.arc(p1.x, p1.y, 3, 0, Math.PI * 2); ctx.fill(); }
        ctx.beginPath(); ctx.fillStyle = col; ctx.roundRect?.(bx, by, w, 24, 8); ctx.fill(); ctx.fillStyle = "#fff"; ctx.fillText(t, bx + 8, by + 12); ctx.font = this.font; break;
      }
      case "highlighter": ctx.globalAlpha = 0.3; ctx.lineWidth = 12; ctx.lineCap = "round"; ctx.lineJoin = "round"; P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke(); ctx.globalAlpha = 1; ctx.lineCap = "butt"; ctx.lineJoin = "miter"; break;
      case "avwap": { // volume-weighted average price from the anchor bar onwards
        const i0 = Math.max(0, Math.round(this.tToIdx(d.a.t))); let pv = 0, vv = 0; let first = true;
        for (let i = i0; i < this.view.length; i++) { const k = this.view[i]; const v = k.v || 1; pv += ((k.h + k.l + k.c) / 3) * v; vv += v; const x = this.idxToX(i), y = this.pToY(pv / vv); if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y); }
        ctx.lineWidth = 2; ctx.stroke(); label("VWAP لنگری", p1.x + 4, p1.y + 14, col); break;
      }
      case "regression": { // least-squares line between the two times, with ±2 standard deviation bands
        const i0 = Math.max(0, Math.round(Math.min(this.tToIdx(d.a.t), this.tToIdx(d.b.t)))), i1 = Math.min(this.view.length - 1, Math.round(Math.max(this.tToIdx(d.a.t), this.tToIdx(d.b.t))));
        const n = i1 - i0 + 1; if (n < 3) { seg(p1, p2); ctx.stroke(); break; }
        let sx = 0, sy = 0, sxy = 0, sxx = 0; for (let i = i0; i <= i1; i++) { const y = this.view[i].c; sx += i; sy += y; sxy += i * y; sxx += i * i; }
        const k = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), c0 = (sy - k * sx) / n; let e = 0; for (let i = i0; i <= i1; i++) e += (this.view[i].c - (c0 + k * i)) ** 2; const sd = Math.sqrt(e / n);
        for (const off of [0, 2, -2]) { ctx.beginPath(); ctx.setLineDash(off ? [5, 4] : []); ctx.moveTo(this.idxToX(i0), this.pToY(c0 + k * i0 + off * sd)); ctx.lineTo(this.idxToX(i1), this.pToY(c0 + k * i1 + off * sd)); ctx.stroke(); }
        ctx.setLineDash([]); break;
      }
      case "fixedvp": { // volume at price between the two times, drawn from the left edge of the range
        const i0 = Math.max(0, Math.round(Math.min(this.tToIdx(d.a.t), this.tToIdx(d.b.t)))), i1 = Math.min(this.view.length - 1, Math.round(Math.max(this.tToIdx(d.a.t), this.tToIdx(d.b.t))));
        if (i1 <= i0) break; let lo = Infinity, hi = -Infinity; for (let i = i0; i <= i1; i++) { lo = Math.min(lo, this.view[i].l); hi = Math.max(hi, this.view[i].h); }
        const N = 24, bins = new Array(N).fill(0), step = (hi - lo) / N || 1; for (let i = i0; i <= i1; i++) { const k = this.view[i]; const j = Math.min(N - 1, Math.floor(((k.h + k.l + k.c) / 3 - lo) / step)); bins[j] += k.v || 1; }
        const mx = Math.max(...bins), x0 = this.idxToX(i0), wmax = (this.idxToX(i1) - x0) * 0.6, poc = bins.indexOf(mx);
        for (let j = 0; j < N; j++) { const y0 = this.pToY(lo + step * (j + 1)), y1 = this.pToY(lo + step * j); ctx.globalAlpha = j === poc ? 0.55 : 0.25; ctx.fillStyle = j === poc ? this.theme.down : col; ctx.fillRect(x0, y0 + 1, (bins[j] / mx) * wmax, Math.max(1, y1 - y0 - 2)); }
        ctx.globalAlpha = 0.6; ctx.strokeStyle = col; ctx.strokeRect(x0, this.pToY(hi), this.idxToX(i1) - x0, this.pToY(lo) - this.pToY(hi)); ctx.globalAlpha = 1; break;
      }
      case "fibtime": { // vertical lines at Fibonacci bar counts from the first point
        const i0 = this.tToIdx(d.a.t), span = this.tToIdx(d.b.t) - i0; if (!span) { seg(p1, p2); ctx.stroke(); break; }
        for (const k of [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89]) { const x = this.idxToX(i0 + span * k); if (x > this.plotW) break; ctx.moveTo(x, 0); ctx.lineTo(x, this.mainH); label(String(k), x + 2, 12); }
        ctx.stroke(); break;
      }
      case "fibcircle": { const r = Math.hypot(p2.x - p1.x, p2.y - p1.y); seg(p1, p2);
        for (const k of [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]) { ctx.moveTo(p1.x + r * k, p1.y); ctx.arc(p1.x, p1.y, r * k, 0, Math.PI * 2); }
        ctx.stroke(); for (const k of [0.382, 0.618, 1, 1.618]) label(String(k), p1.x + r * k + 2, p1.y - 8); break; }
      case "fibchannel": { if (!P[2]) { seg(p1, p2); ctx.stroke(); break; }
        const dy = P[2].y - p1.y - ((p2.y - p1.y) * (P[2].x - p1.x)) / (p2.x - p1.x || 1);
        for (const k of [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618]) { extend({ x: p1.x, y: p1.y + dy * k }, { x: p2.x, y: p2.y + dy * k }, false); label(String(k), p1.x - 30, p1.y + dy * k); }
        ctx.stroke(); break; }
      case "cycles": { // the gap between the two points repeated across the chart
        const i0 = this.tToIdx(d.a.t), gap = Math.abs(this.tToIdx(d.b.t) - i0); if (gap < 1) { seg(p1, p2); ctx.stroke(); break; }
        for (let k = 0; k < 200; k++) { const x = this.idxToX(i0 + gap * k); if (x > this.plotW) break; if (x < 0) continue; ctx.moveTo(x, 0); ctx.lineTo(x, this.mainH); }
        ctx.stroke(); ctx.globalAlpha = 0.5; ctx.beginPath(); for (let k = 0; k < 200; k++) { const xa = this.idxToX(i0 + gap * k), xb = this.idxToX(i0 + gap * (k + 1)); if (xa > this.plotW) break; ctx.moveTo(xb, this.mainH - 2); ctx.arc((xa + xb) / 2, this.mainH - 2, (xb - xa) / 2, 0, Math.PI, true); } ctx.stroke(); ctx.globalAlpha = 1; break;
      }
      case "sine": { // a sine wave whose half period and amplitude are set by the two points
        const half = p2.x - p1.x || 1, amp = (p2.y - p1.y) / 2, mid = (p1.y + p2.y) / 2; let first = true;
        for (let x = Math.min(p1.x, 0); x <= this.plotW; x += 2) { const y = mid - amp * Math.cos(((x - p1.x) / half) * Math.PI); if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y); }
        ctx.stroke(); break;
      }
      case "gannsquare": { // grid of the box with both diagonals and 1/3 · 2/3 fans from each corner
        const w = p2.x - p1.x, h = p2.y - p1.y; ctx.rect(p1.x, p1.y, w, h);
        for (const k of [1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4]) { ctx.moveTo(p1.x + w * k, p1.y); ctx.lineTo(p1.x + w * k, p2.y); ctx.moveTo(p1.x, p1.y + h * k); ctx.lineTo(p2.x, p1.y + h * k); }
        ctx.stroke(); ctx.beginPath(); ctx.globalAlpha = 0.7; seg(p1, p2); seg({ x: p1.x, y: p2.y }, { x: p2.x, y: p1.y });
        for (const k of [1 / 3, 2 / 3]) { seg(p1, { x: p2.x, y: p1.y + h * k }); seg(p1, { x: p1.x + w * k, y: p2.y }); seg({ x: p1.x, y: p2.y }, { x: p2.x, y: p2.y - h * k }); seg({ x: p1.x, y: p2.y }, { x: p1.x + w * k, y: p1.y }); }
        ctx.stroke(); ctx.globalAlpha = 1; break;
      }
      case "headshoulders": case "threedrives": {
        P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
        const pp = this.pts(d);
        if (d.tool === "headshoulders") {
          // neckline through the two troughs (points 2 and 4), extended right
          if (P[4]) { ctx.beginPath(); ctx.setLineDash([6, 4]); extend(P[2], P[4], false); ctx.stroke(); ctx.setLineDash(d.dash ? [6, 4] : []); }
          if (P[3] && P[2]) { ctx.globalAlpha = 0.1; ctx.beginPath(); ctx.moveTo(P[1].x, P[1].y); for (let i = 2; i <= Math.min(5, P.length - 1); i++) ctx.lineTo(P[i].x, P[i].y); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; }
          const names = ["", "شانه‌ی چپ", "", "سر", "", "شانه‌ی راست", ""];
          pp.forEach((p, i) => { if (names[i]) label(names[i], P[i].x - 20, P[i].y + (i > 0 && p.p > pp[i - 1].p ? -14 : 14), col); });
          if (P[6] && P[4]) { const at = (t: number) => pp[4].t === pp[2].t ? pp[2].p : pp[2].p + ((pp[4].p - pp[2].p) * (t - pp[2].t)) / (pp[4].t - pp[2].t);
            const tgt = at(pp[6].t) - (pp[3].p - at(pp[3].t)); const y = this.pToY(tgt); // measured move: head height off the neckline, from the breakout
            ctx.beginPath(); ctx.setLineDash([3, 3]); ctx.moveTo(P[6].x - 30, y); ctx.lineTo(P[6].x + 30, y); ctx.stroke(); ctx.setLineDash([]); label(`هدف ${this.opts.formatPrice(tgt)}`, P[6].x + 32, y, col); }
        } else {
          const names = ["0", "1", "A", "2", "B", "3", ""]; pp.forEach((p, i) => { if (names[i]) label(names[i], P[i].x - 4, P[i].y + (i > 0 && p.p > pp[i - 1].p ? -14 : 14), col); });
        }
        break;
      }
      case "xabcd": case "abcd": case "elliott": case "elliottabc": case "path": {
        const names = d.tool === "xabcd" ? ["X", "A", "B", "C", "D"] : d.tool === "abcd" ? ["A", "B", "C", "D"] : d.tool === "elliott" ? ["0", "1", "2", "3", "4", "5"] : d.tool === "elliottabc" ? ["0", "A", "B", "C"] : [];
        P.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
        if (d.tool === "xabcd" && P.length >= 3) { ctx.globalAlpha = 0.1; ctx.beginPath(); ctx.moveTo(P[0].x, P[0].y); ctx.lineTo(P[1].x, P[1].y); ctx.lineTo(P[2].x, P[2].y); ctx.closePath(); ctx.fill(); if (P[4]) { ctx.beginPath(); ctx.moveTo(P[2].x, P[2].y); ctx.lineTo(P[3].x, P[3].y); ctx.lineTo(P[4].x, P[4].y); ctx.closePath(); ctx.fill(); } ctx.globalAlpha = 1; }
        const pp = this.pts(d);
        pp.forEach((p, i) => {
          const nm = names[i]; if (!nm) return; const up = i > 0 && p.p > pp[i - 1].p;
          label(nm, P[i].x - 4, P[i].y + (up ? -14 : 14), col);
          // retracement ratios of harmonic legs
          if ((d.tool === "xabcd" || d.tool === "abcd") && i >= 2) { const r = Math.abs(p.p - pp[i - 1].p) / (Math.abs(pp[i - 1].p - pp[i - 2].p) || 1); ctx.fillStyle = col; ctx.fillText(r.toFixed(3), (P[i].x + P[i - 1].x) / 2 + 4, (P[i].y + P[i - 1].y) / 2); }
        });
        break;
      }
    }
    ctx.lineWidth = 1; ctx.setLineDash([]);
    if (selected) for (const p of P) { ctx.fillStyle = this.theme.bg; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }
  /** Distance from a point to a drawing (handles first). Returns handle index or -1 for the body. */
  private hit(d: Drawing, x: number, y: number): number | null {
    if (d.hidden || this.view_opts.drawingsHidden) return null;
    const P = this.pts(d).map((p) => this.xy(p));
    for (let i = 0; i < P.length; i++) if (Math.hypot(P[i].x - x, P[i].y - y) < 7) return i;
    const near = (a: { x: number; y: number }, b: { x: number; y: number }) => { const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2; const t = l2 ? Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / l2)) : 0; return Math.hypot(x - (a.x + t * (b.x - a.x)), y - (a.y + t * (b.y - a.y))) < 6; };
    if (d.tool === "hline" || d.tool === "hray") return Math.abs(y - P[0].y) < 6 && (d.tool === "hline" || x >= P[0].x) ? -1 : null;
    if (d.tool === "vline") return Math.abs(x - P[0].x) < 6 ? -1 : null;
    if (d.tool === "avwap" || d.tool === "note") return Math.hypot(P[0].x - x, P[0].y - y) < 10 ? -1 : null;
    if (d.tool === "fibtime" || d.tool === "cycles") return P.some((p) => Math.abs(x - p.x) < 6) ? -1 : null;
    if (d.tool === "fibcircle") { const r = Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y), q = Math.hypot(x - P[0].x, y - P[0].y); return [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618].some((k) => Math.abs(q - r * k) < 5) ? -1 : null; }
    if (d.tool === "circle") return Math.abs(Math.hypot(x - P[0].x, y - P[0].y) - Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y)) < 6 ? -1 : null;
    if (["rect", "ellipse", "fib", "gannbox", "gannsquare", "measure", "long", "short", "pricerange", "daterange", "regression", "fixedvp"].includes(d.tool)) { const xs = P.map((p) => p.x), ys = P.map((p) => p.y); return x >= Math.min(...xs) - 4 && x <= Math.max(...xs, d.tool === "long" || d.tool === "short" ? P[0].x + 60 : -Infinity) + 4 && y >= Math.min(...ys) - 4 && y <= Math.max(...ys) + 4 ? -1 : null; }
    if (d.tool === "text" || d.tool === "label") return Math.abs(y - P[0].y) < 10 && x >= P[0].x - 4 && x <= P[0].x + 120 ? -1 : null;
    for (let i = 1; i < P.length; i++) if (near(P[i - 1], P[i])) return -1;
    return null;
  }

  private drawCrosshair(a: number, b: number, lines: Line[]) {
    const { ctx, theme: T } = this;
    let x: number, y: number | null;
    if (this.mouse) { x = this.mouse.x; y = this.mouse.y; }
    else if (this.extCross != null) { x = this.idxToX(Math.round(this.tToIdx(this.extCross))); y = null; }
    else { this.emitHover(this.view.length - 1, lines); return; }
    if (x > this.plotW || (y != null && y > this.h - TIME_H)) return;
    const i = Math.max(a, Math.min(b, Math.round(this.xToIdx(x))));
    const sx = Math.round(this.idxToX(i)) + 0.5;
    ctx.setLineDash([4, 4]); ctx.strokeStyle = T.cross; ctx.beginPath();
    ctx.moveTo(sx, 0); ctx.lineTo(sx, this.h - TIME_H); if (y != null) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(this.plotW, Math.round(y) + 0.5); }
    ctx.stroke(); ctx.setLineDash([]);
    if (y != null && y < this.mainH) this.axisLabel(y, this.fmtAxis(this.yToP(y)), T.labelBg, "#fff");
    const lbl = this.opts.formatTime(this.view[i].t, this.interval < 86400);
    ctx.font = this.font; const tw = ctx.measureText(lbl).width + 14;
    ctx.fillStyle = T.labelBg; ctx.fillRect(sx - tw / 2, this.h - TIME_H + 1, tw, TIME_H - 2);
    ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(lbl, sx, this.h - TIME_H / 2);
    this.emitHover(i, lines);
  }
  private lastHover = -2;
  private emitHover(i: number, lines: Line[]) {
    if (!this.opts.onHover || i === this.lastHover) return;
    this.lastHover = i;
    const k = this.view[i]; if (!k) return this.opts.onHover(null);
    this.opts.onHover({ candle: k, index: i, values: lines.filter((l) => !l.label.endsWith("+") && !l.label.endsWith("-")).map((l) => ({ label: l.label, color: l.color, value: l.values[i], owner: l.owner })) });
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
  private pt(e: PointerEvent | WheelEvent | MouseEvent) { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private toTP(x: number, y: number): TP {
    const i = Math.round(this.xToIdx(x)); let p = this.yToP(y); const t = this.idxToT(this.xToIdx(x));
    if (this.magnet && this.view[i]) { const k = this.view[i]; p = [k.o, k.h, k.l, k.c].reduce((best, v) => (Math.abs(this.pToY(v) - y) < Math.abs(this.pToY(best) - y) ? v : best), k.c); return { t: k.t, p }; }
    return { t, p };
  }
  private touches = new Map<number, { x: number; y: number }>();
  private pinch: { dist: number; spacing: number } | null = null;
  private onMove = (e: PointerEvent) => {
    const p = this.pt(e); this.mouse = p;
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, p);
    if (this.pinch && this.touches.size === 2) { const [a, b] = [...this.touches.values()]; this.zoomAt((a.x + b.x) / 2, (this.pinch.spacing * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.dist / this.spacing); return; }
    if (this.scaleDrag) { // drag on the price axis: stretch/compress the price scale
      const f = Math.exp((p.y - this.scaleDrag.y) * 0.01); const { min, max } = this.scaleDrag.range; const mid = (min + max) / 2, half = ((max - min) / 2) * f;
      this.priceLock = { min: mid - half, max: mid + half }; this.request(); return;
    }
    if (this.move) {
      const tp = this.toTP(p.x, p.y); const o = this.move.orig; const dt = tp.t - this.move.start.t, dp = tp.p - this.move.start.p;
      const shift = (q: TP) => ({ t: q.t + dt, p: q.p + dp });
      const moved: Drawing = this.move.handle < 0 ? { ...o, a: shift(o.a), b: shift(o.b), more: o.more?.map(shift) } : (() => { const all = this.pts(o).map((q, k) => (k === this.move!.handle ? tp : q)); return { ...o, a: all[0], b: all[1], more: all.slice(2) }; })();
      this.drawings = this.drawings.map((d) => (d.id === o.id ? moved : d)); this.request(); return;
    }
    if (this.drag) { const dx = p.x - this.drag.x; this.offset = Math.max(-this.view.length + 5, Math.min(this.view.length, this.drag.offset + dx / this.spacing)); }
    if (this.pending) { const tp = this.toTP(p.x, p.y); if (this.pendingN === 1) this.pending.b = tp; else { const m = [...(this.pending.more ?? [])]; m[this.pendingN - 2] = tp; this.pending.more = m; } }
    const hov = this.tool === "cursor" && !this.drag ? this.drawings.some((d) => this.hit(d, p.x, p.y) != null) : false;
    this.canvas.style.cursor = this.tool !== "cursor" ? "crosshair" : this.drag ? "grabbing" : p.x > this.plotW ? "ns-resize" : hov ? "pointer" : "crosshair";
    const i = Math.round(this.xToIdx(p.x)); this.opts.onCrosshair?.(this.view[i] ? this.view[i].t : null);
    this.request();
  };
  private onDown = (e: PointerEvent) => {
    const p = this.pt(e);
    if (e.pointerType === "touch") {
      this.touches.set(e.pointerId, p);
      if (this.touches.size === 2) { const [a, b] = [...this.touches.values()]; this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, spacing: this.spacing }; this.drag = null; return; }
    }
    if (p.x > this.plotW && p.y < this.mainH) { this.scaleDrag = { y: p.y, range: { ...this.range } }; this.canvas.setPointerCapture(e.pointerId); return; }
    if (this.tool !== "cursor" && p.x < this.plotW && p.y < this.mainH) { this.addPoint(this.toTP(p.x, p.y)); return; }
    if (this.tool === "cursor" && p.y < this.mainH) {
      for (const d of [...this.drawings].reverse()) {
        const h = this.hit(d, p.x, p.y); if (h == null) continue;
        this.sel = d.id; this.opts.onSelect?.(d);
        if (!d.locked) { this.move = { id: d.id, handle: h, start: this.toTP(p.x, p.y), orig: d }; this.canvas.setPointerCapture(e.pointerId); }
        this.request(); return;
      }
      if (this.sel) { this.sel = null; this.opts.onSelect?.(null); }
    }
    this.canvas.setPointerCapture(e.pointerId);
    this.drag = { x: p.x, offset: this.offset };
  };
  private addPoint(tp: TP) {
    const tool = this.tool as Exclude<Tool, "cursor">; const need = TOOL_POINTS[tool];
    if (!this.pending) {
      const d: Drawing = { id: Math.random().toString(36).slice(2), tool, a: tp, b: { ...tp }, ...(this.toolStyle[tool] ?? {}) };
      if (need === 1) { this.pending = d; void this.commit(); return; }
      this.pending = d; this.pendingN = 1; return;
    }
    if (this.pendingN === 1) this.pending.b = tp; else { const m = [...(this.pending.more ?? [])]; m[this.pendingN - 2] = tp; this.pending.more = m; }
    this.pendingN++;
    if (this.pendingN >= need) void this.commit();
    else { const m = [...(this.pending.more ?? [])]; m[this.pendingN - 2] = { ...tp }; this.pending.more = m; }
  }
  private async commit() {
    const d = this.pending; if (!d) return; this.pending = null; this.pendingN = 0;
    // drop the trailing rubber-band point of unfinished free paths
    if ((WITH_TEXT as readonly string[]).includes(d.tool) && !d.text) { this.request(); const t = await this.opts.askText?.("", d.tool); if (t == null) return; d.text = t.slice(0, 200); }
    this.drawings = [...this.drawings, d]; this.sel = d.id;
    this.opts.onDrawingsChange?.(this.drawings); this.opts.onSelect?.(this.selected()); this.request();
  }
  private onUp = (e: PointerEvent) => {
    if (this.move) { this.move = null; this.opts.onDrawingsChange?.(this.drawings); }
    this.drag = null; this.scaleDrag = null;
    if (this.touches.delete(e.pointerId) && this.touches.size < 2) this.pinch = null;
    if (e.pointerType === "touch" && !this.pending) { this.mouse = null; this.lastHover = -2; this.request(); }
  };
  private onDbl = (e: MouseEvent) => {
    const p = this.pt(e);
    if (this.pending && (this.pending.tool === "path" || this.pending.tool === "highlighter")) { const m = this.pending.more ?? []; this.pending.more = m.slice(0, -1); void this.commit(); return; }
    if (p.x > this.plotW) { this.priceLock = null; this.request(); return; }
    const d = this.selected(); if (d && (WITH_TEXT as readonly string[]).includes(d.tool)) { void this.opts.askText?.(d.text ?? "", d.tool).then((t) => { if (t != null) { this.sel = d.id; this.updateSelected({ text: t.slice(0, 200) }); } }); return; }
    this.fit();
  };
  private onLeave = () => { this.mouse = null; this.lastHover = -2; this.opts.onCrosshair?.(null); this.request(); };
  private onKey = (e: KeyboardEvent) => {
    const el = document.activeElement; if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
    if (e.key === "Escape") { if (this.pending) { this.pending = null; this.pendingN = 0; } else if (this.sel) { this.sel = null; this.opts.onSelect?.(null); } this.request(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && this.sel) { e.preventDefault(); this.cloneSelected(); return; }
    if ((e.key === "Delete" || e.key === "Backspace") && this.sel) { e.preventDefault(); this.deleteSelected(); }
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
  /** Keyboard-driven scrolling and zoom for the host's shortcuts. */
  scrollBars(n: number) { this.offset = Math.max(-this.view.length + 5, Math.min(this.view.length, this.offset + n)); this.request(); }
  zoom(f: number) { this.zoomAt(this.plotW - 40, f); }
  clearDrawings() { this.drawings = []; this.sel = null; this.opts.onDrawingsChange?.([]); this.request(); }
}

export function niceTicks(min: number, max: number, count: number): number[] {
  const span = max - min; if (!(span > 0)) return [min];
  const raw = span / count; const mag = 10 ** Math.floor(Math.log10(raw)); const n = raw / mag;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  const out: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) out.push(+v.toPrecision(12));
  return out;
}
