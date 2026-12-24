// Explanatory drawings for the educational articles: thin line illustrations in the site's colours (CSS variables only,
// so they follow the dark and the light theme), Persian labels, no script and no ids. An article places one with
// "@figure(name:variant) alt | caption"; the names are listed in lib/learn/figureList.ts. Time runs left to right as on
// every chart, the text is right-to-left. Indicator drawings are computed from a made-up price series with the real
// formulas, and the option payoffs from strikes and premiums, so the shapes are the true ones.
import type { ReactElement, ReactNode } from "react";
import { figureOk } from "@/lib/learn/figureList";

const W = 720;
const UP = "var(--up)", DN = "var(--down)", AC = "var(--accent)", MU = "var(--muted)", LN = "var(--line)", TX = "var(--text)", ST = "var(--strong)", P2 = "var(--panel2)";
type Pt = [number, number];
type OHLC = [open: number, high: number, low: number, close: number];
type Art = [height: number, body: ReactNode];

// ── numbers and paths ──
const r = (n: number) => Math.round(n * 10) / 10;
/** Persian digits, «٫» for the decimal point and «٬» between thousands. */
const fa = (v: number | string) => (typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 3 }) : v).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]).replace(/\./g, "٫").replace(/,/g, "٬");
const sc = (d0: number, d1: number, p0: number, p1: number) => (v: number) => p0 + ((v - d0) / (d1 - d0)) * (p1 - p0);
const seq = <A,>(n: number, f: (i: number) => A) => Array.from({ length: n }, (_, i) => f(i));
const poly = (p: Pt[]) => "M" + p.filter((q) => Number.isFinite(q[1])).map(([x, y]) => `${r(x)} ${r(y)}`).join("L");
/** A smooth curve through the points (Catmull-Rom as cubic Béziers). */
const smooth = (p: Pt[]) => p.reduce((d, [x, y], i) => { if (!i) return `M${r(x)} ${r(y)}`; const a = p[Math.max(i - 2, 0)], b = p[i - 1], n = p[Math.min(i + 1, p.length - 1)];
  return `${d}C${r(b[0] + (x - a[0]) / 6)} ${r(b[1] + (y - a[1]) / 6)} ${r(x - (n[0] - b[0]) / 6)} ${r(y - (n[1] - b[1]) / 6)} ${r(x)} ${r(y)}`; }, "");
const hl = (x0: number, x1: number, y: number) => `M${r(x0)} ${r(y)}H${r(x1)}`;
const vl = (x: number, y0: number, y1: number) => `M${r(x)} ${r(y0)}V${r(y1)}`;
const arrow = (x0: number, y0: number, x1: number, y1: number, s = 6) => { const a = Math.atan2(y1 - y0, x1 - x0), h = (t: number) => `M${r(x1)} ${r(y1)}L${r(x1 - s * Math.cos(a + t))} ${r(y1 - s * Math.sin(a + t))}`; return `M${r(x0)} ${r(y0)}L${r(x1)} ${r(y1)}${h(0.5)}${h(-0.5)}`; };
/** A bracket beside a vertical span (ticks point by d) or under a horizontal one. */
const brV = (x: number, y0: number, y1: number, d = 5) => `M${r(x + d)} ${r(y0)}H${r(x)}V${r(y1)}H${r(x + d)}`;
const brH = (x0: number, x1: number, y: number, d = -5) => `M${r(x0)} ${r(y + d)}V${r(y)}H${r(x1)}V${r(y + d)}`;

// ── a made-up but repeatable price series, and the indicators computed from it ──
const noise = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const wave = (n: number, seed: number, f: (t: number) => number, amp = 1) => { const z = noise(seed); return seq(n, (i) => f(i / (n - 1)) + z() * amp); };
const sin = (turns: number) => Math.sin(turns * 2 * Math.PI);
const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const roll = (v: number[], n: number, f: (w: number[]) => number) => v.map((_, i) => (i < n - 1 ? NaN : f(v.slice(i - n + 1, i + 1))));
const sma = (v: number[], n: number) => roll(v, n, avg);
const ema = (v: number[], n: number) => { let e = v[0]; return v.map((x) => (e += (2 / (n + 1)) * (x - e))); };
const mid = (v: number[], n: number) => roll(v, n, (w) => (Math.max(...w) + Math.min(...w)) / 2);
const rsi = (v: number[], n: number) => { let g = 0, l = 0; return v.map((x, i) => { const d = i ? x - v[i - 1] : 0; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; return i < n ? NaN : 100 - 100 / (1 + g / (l || 1e-9)); }); };
/** Candles of a random walk with the given drift per bar. */
const walk = (n: number, seed: number, drift: (i: number) => number, vol = 3): OHLC[] => { const z = noise(seed); let c = 50;
  return seq(n, (i) => { const o = c; c = o + drift(i) + z() * vol; return [o, Math.max(o, c) + (z() + 1.3) * vol * 0.45, Math.min(o, c) - (z() + 1.3) * vol * 0.45, c]; }); };
const fit = (vs: number[][], p0: number, p1: number) => { const a = vs.flat().filter(Number.isFinite); return sc(Math.min(...a), Math.max(...a), p0, p1); };

// ── drawing pieces ──
const RTL = { direction: "rtl", unicodeBidi: "plaintext" } as const;
/** A label. `a` says where x sits on the text: "m" its middle, "r" its right edge (the text runs to the left of x),
 *  "l" its left edge. With direction rtl the anchor "start" is the right end, hence the swap. */
const T = ({ x, y, a = "m", c = MU, s = 12.5, b, children }: { x: number; y: number; a?: "m" | "l" | "r"; c?: string; s?: number; b?: boolean; children: ReactNode }) =>
  <text x={r(x)} y={r(y)} textAnchor={a === "m" ? "middle" : a === "r" ? "start" : "end"} fill={c} fontSize={s} fontWeight={b ? 600 : undefined} fontFamily="inherit" style={RTL}>{children}</text>;
const L = ({ d, c = TX, w = 1.75, dash, o }: { d: string; c?: string; w?: number; dash?: boolean | string; o?: number }) => <path d={d} stroke={c} strokeWidth={w} strokeDasharray={dash === true ? "5 5" : dash || undefined} opacity={o} />;
const Fill = ({ d, c, o = 0.14 }: { d: string; c: string; o?: number }) => <path d={d} fill={c} fillOpacity={o} />;
const Box = ({ x, y, w, h, c, o = 0.14, rx = 0, line }: { x: number; y: number; w: number; h: number; c: string; o?: number; rx?: number; line?: string }) => <rect x={r(x)} y={r(y)} width={r(w)} height={r(h)} rx={rx} fill={c} fillOpacity={o} stroke={line} strokeWidth={line ? 1.25 : undefined} />;
const Ring = ({ x, y, c = AC }: { x: number; y: number; c?: string }) => <circle cx={r(x)} cy={r(y)} r={8} stroke={c} strokeWidth={1.5} />;
const Dot = ({ x, y, c = AC }: { x: number; y: number; c?: string }) => <circle cx={r(x)} cy={r(y)} r={3.5} fill={c} />;
const Base = ({ y, x0 = 40, x1 = 680 }: { y: number; x0?: number; x1?: number }) => <L d={hl(x0, x1, y)} c={LN} w={1} />;
/** Legend entries in a row from the right edge, as Persian reads: a short stroke and its name. */
const Legend = ({ items, y = 24, x = 680 }: { items: [name: string, colour: string, dash?: string][]; y?: number; x?: number }) => { let at = x;
  return <g>{items.map(([t, c, dash]) => { const x0 = at; at -= t.length * 6.6 + 48; return <g key={t}><path d={hl(x0 - 20, x0, y - 4)} stroke={c} strokeWidth={2} strokeDasharray={dash} /><T x={x0 - 28} y={y} a="r">{t}</T></g>; })}</g>; };
/** Candles from OHLC rows; `hi` picks the ones in full colour, the rest are dimmed as context. */
const Candles = ({ cs, x, y, w = 16, hi }: { cs: OHLC[]; x: (i: number) => number; y: (v: number) => number; w?: number; hi?: (i: number) => boolean }) => <g>{cs.map(([o, h, l, c], i) => { const col = c >= o ? UP : DN, t = y(Math.max(o, c));
  return <g key={i} opacity={!hi || hi(i) ? 1 : 0.38}><path d={vl(x(i), y(h), y(l))} stroke={col} strokeWidth={1.5} /><rect x={r(x(i) - w / 2)} y={r(t)} width={w} height={r(Math.max(y(Math.min(o, c)) - t, 1.5))} rx={1.5} fill={col} /></g>; })}</g>;

// ── candle patterns: the candles, which of them are the pattern, and its name ──
const CANDLE: Record<string, { fa: string; at: [number, number]; eq?: number; c: OHLC[] }> = {
  doji: { fa: "دوجی", at: [3, 3], c: [[40, 51, 38, 49], [49, 60, 47, 58], [58, 69, 56, 67], [71, 80, 62, 71], [69, 71, 57, 59], [59, 61, 49, 51]] },
  hammer: { fa: "چکش", at: [3, 3], c: [[82, 84, 70, 72], [72, 74, 61, 63], [63, 65, 52, 54], [46, 51, 32, 50], [51, 62, 50, 60], [60, 71, 58, 69]] },
  "inverted-hammer": { fa: "چکش وارونه", at: [3, 3], c: [[82, 84, 70, 72], [72, 74, 61, 63], [63, 65, 52, 54], [46, 64, 45, 50], [52, 63, 50, 61], [61, 72, 59, 70]] },
  "shooting-star": { fa: "ستاره‌ی دنباله‌دار", at: [3, 3], c: [[30, 42, 28, 40], [40, 52, 38, 50], [50, 62, 48, 60], [66, 84, 61, 62], [60, 62, 49, 51], [51, 53, 40, 42]] },
  "hanging-man": { fa: "مرد آویزان", at: [3, 3], c: [[30, 42, 28, 40], [40, 52, 38, 50], [50, 62, 48, 60], [66, 67, 46, 62], [60, 62, 49, 51], [51, 53, 40, 42]] },
  marubozu: { fa: "ماروبوزو", at: [3, 3], c: [[40, 47, 37, 44], [44, 48, 40, 42], [42, 47, 40, 46], [46, 74, 46, 74], [74, 79, 70, 76], [76, 80, 72, 74]] },
  "spinning-top": { fa: "فرفره", at: [3, 3], c: [[36, 48, 34, 46], [46, 57, 44, 55], [55, 66, 53, 64], [65, 80, 52, 68], [67, 72, 58, 61], [61, 66, 54, 63]] },
  "engulfing-bull": { fa: "پوشای صعودی", at: [3, 4], c: [[88, 90, 78, 80], [80, 82, 70, 72], [72, 74, 63, 65], [65, 66, 58, 59], [57, 74, 55, 72], [72, 82, 70, 80]] },
  "engulfing-bear": { fa: "پوشای نزولی", at: [3, 4], c: [[20, 30, 18, 28], [28, 38, 26, 36], [36, 45, 34, 43], [43, 50, 42, 49], [51, 53, 34, 36], [36, 38, 26, 28]] },
  harami: { fa: "هارامی", at: [2, 3], c: [[86, 88, 76, 78], [78, 80, 69, 71], [71, 72, 44, 46], [52, 59, 50, 57], [57, 67, 55, 65], [65, 75, 63, 73]] },
  piercing: { fa: "نفوذی", at: [2, 3], c: [[90, 92, 80, 82], [82, 84, 73, 75], [75, 76, 57, 58], [54, 70, 52, 69], [69, 79, 67, 77], [77, 86, 75, 84]] },
  "dark-cloud": { fa: "ابر سیاه", at: [2, 3], c: [[20, 30, 18, 28], [28, 37, 26, 35], [35, 53, 34, 52], [56, 58, 39, 41], [41, 43, 31, 33], [33, 35, 24, 26]] },
  "morning-star": { fa: "ستاره‌ی صبحگاهی", at: [2, 4], c: [[92, 94, 82, 84], [84, 86, 75, 77], [77, 78, 58, 59], [54, 56, 49, 51], [55, 74, 54, 72], [72, 82, 70, 80]] },
  "evening-star": { fa: "ستاره‌ی عصرگاهی", at: [2, 4], c: [[18, 28, 16, 26], [26, 35, 24, 33], [33, 52, 32, 51], [56, 61, 54, 59], [55, 56, 36, 38], [38, 40, 28, 30]] },
  "three-soldiers": { fa: "سه سرباز سفید", at: [3, 5], c: [[52, 54, 42, 44], [44, 46, 35, 37], [37, 39, 29, 31], [31, 45, 30, 44], [40, 57, 39, 56], [52, 70, 51, 69]] },
  "three-crows": { fa: "سه کلاغ سیاه", at: [3, 5], c: [[38, 48, 36, 46], [46, 56, 44, 54], [54, 64, 52, 62], [62, 63, 48, 49], [53, 54, 36, 37], [41, 42, 23, 24]] },
  tweezer: { fa: "انبرک (دو سقف برابر)", at: [3, 4], eq: 72, c: [[30, 41, 28, 39], [39, 50, 37, 48], [48, 58, 46, 56], [56, 72, 55, 70], [70, 72, 57, 59], [59, 61, 48, 50]] },
};

// ── line schemes on a 0…100 grid: the price path, straight lines, labels, marked points ──
type Tag = [x: number, y: number, text: string, dy?: number, a?: "m" | "l" | "r", colour?: string];
type Scheme = { p: Pt[]; soft?: boolean; c?: string; lines?: [from: Pt, to: Pt, colour?: string, dash?: boolean][]; tags?: Tag[]; rings?: Pt[]; zones?: [x0: number, x1: number, y0: number, y1: number, colour: string][]; more?: ReactNode };
const X = sc(0, 100, 48, 672), Y = sc(0, 100, 292, 36), at = (p: Pt[]) => p.map(([x, y]): Pt => [X(x), Y(y)]);
const scheme = ({ p, soft, c, lines = [], tags = [], rings = [], zones = [], more }: Scheme): Art => [340, <>
  {zones.map(([x0, x1, y0, y1, col], i) => <Box key={i} x={X(x0)} y={Y(y1)} w={X(x1) - X(x0)} h={Y(y0) - Y(y1)} c={col} o={0.22} />)}
  <Base y={306} />
  {lines.map(([a, b, col = AC, dash], i) => <L key={i} d={poly(at([a, b]))} c={col} w={1.5} dash={dash} />)}
  <L d={(soft ? smooth : poly)(at(p))} c={c} w={2} />{more}
  {rings.map(([x, y], i) => <Ring key={i} x={X(x)} y={Y(y)} />)}
  {tags.map(([x, y, t, dy = -12, a, col], i) => <T key={i} x={X(x)} y={Y(y) + dy} a={a} c={col}>{t}</T>)}
</>];
const flip = (p: Pt[]) => p.map(([x, y]): Pt => [x, 100 - y]);

const TREND: Record<string, Scheme> = {
  up: { p: [[4, 14], [20, 44], [30, 30], [46, 62], [56, 46], [72, 76], [82, 62], [96, 92]], lines: [[[0, 11.5], [100, 73.1]]],
    tags: [[46, 62, "سقف بالاتر"], [72, 76, "سقف بالاتر"], [31, 30, "کف بالاتر", 19, "l"], [57, 46, "کف بالاتر", 19, "l"], [98, 53, "خط روند صعودی", 0, "r", AC]] },
  down: { p: [[4, 90], [20, 60], [30, 74], [46, 42], [56, 58], [72, 28], [82, 42], [96, 12]], lines: [[[0, 92.5], [100, 30.9]]],
    tags: [[46, 42, "کف پایین‌تر", 20], [72, 28, "کف پایین‌تر", 20], [31, 74, "سقف پایین‌تر", -9, "l"], [57, 58, "سقف پایین‌تر", -9, "l"], [98, 51, "خط روند نزولی", 0, "r", AC]] },
  range: { p: [[4, 50], [14, 71], [26, 31], [38, 71], [50, 31], [62, 71], [74, 31], [86, 71], [96, 52]], lines: [[[0, 74], [100, 74]], [[0, 28], [100, 28]]],
    tags: [[50, 74, "سقف محدوده"], [38, 28, "کف محدوده", 20]] },
  channel: { p: [[4, 14], [20, 42], [30, 30], [46, 58], [56, 46], [72, 74], [82, 62], [94, 86.5]], lines: [[[0, 11.5], [100, 73.1]], [[0, 29.7], [100, 91.2]]],
    tags: [[2, 44, "خط کانال", 0, "l", AC], [98, 55, "خط روند", 0, "r", AC]] },
};
const HS: Pt[] = [[2, 8], [16, 50], [26, 32], [42, 82], [58, 32], [70, 50], [80, 32], [92, 8]], DT: Pt[] = [[2, 10], [24, 76], [42, 44], [60, 76], [78, 44], [92, 12]];
const PATTERN: Record<string, Scheme> = {
  "head-shoulders": { p: HS, lines: [[[8, 32], [98, 32]]], tags: [[16, 50, "شانه‌ی چپ"], [42, 82, "سر"], [70, 50, "شانه‌ی راست"], [98, 32, "خط گردن", -12, "r", AC]] },
  "inverse-head-shoulders": { p: flip(HS), lines: [[[8, 68], [98, 68]]], tags: [[16, 50, "شانه‌ی چپ", 20], [42, 18, "سر", 20], [70, 50, "شانه‌ی راست", 20], [98, 68, "خط گردن", 21, "r", AC]] },
  "double-top": { p: DT, lines: [[[8, 44], [98, 44]]], tags: [[24, 76, "قله‌ی اول"], [60, 76, "قله‌ی دوم"], [98, 44, "خط گردن", -12, "r", AC]] },
  "double-bottom": { p: flip(DT), lines: [[[8, 56], [98, 56]]], tags: [[24, 24, "کف اول", 20], [60, 24, "کف دوم", 20], [98, 56, "خط گردن", 21, "r", AC]] },
  triangle: { p: [[2, 10], [15, 85], [28, 25], [41, 72], [52, 36], [62, 61.5], [70, 44], [78, 60], [92, 90]], lines: [[[10, 87.5], [79, 53]], [[20, 21.3], [79, 48.4]]], rings: [[75.2, 54.4]],
    tags: [[37, 87, "خط مقاومت", 0, "r", AC], [60, 27, "خط حمایت", 0, "m", AC], [72, 65, "شکست", 0, "r", TX]] },
  flag: { p: [[4, 6], [30, 72], [36, 60], [42, 68], [48, 56], [54, 64], [60, 52], [90, 96]], lines: [[[30, 72], [71, 58.3]], [[36, 60], [71, 48.3]]], rings: [[65.6, 60.1]],
    tags: [[20, 34, "میله‌ی پرچم", 0, "l"], [50, 44, "پرچم", 0, "m", AC], [63, 68, "شکست", 0, "r", TX]] },
  wedge: { p: [[8, 14], [20, 58], [30, 32.9], [44, 68.1], [54, 53.6], [66, 77.3], [74, 70.8], [84, 84.9], [96, 50]], lines: [[[14, 55.5], [88, 86.6]], [[4, 10.6], [88, 82.8]]], rings: [[85.5, 80.6]],
    tags: [[40, 75, "کنج صعودی", 0, "r", AC], [90, 75, "شکست", 0, "l", TX]] },
  "cup-handle": { p: [[2, 46], [10, 72], [18, 56], [26, 40], [35, 33], [44, 40], [52, 56], [60, 72], [65, 67], [70, 63], [75, 67], [80, 77], [94, 96]], soft: true, lines: [[[6, 75], [92, 75], AC, true]], rings: [[79, 75]],
    tags: [[35, 33, "فنجان", 22], [70, 63, "دسته", 22], [76, 75, "شکست", -12, "r", TX]] },
  rectangle: { p: [[2, 10], [20, 70], [30, 46], [42, 70], [54, 46], [66, 70], [76, 46], [92, 94]], lines: [[[14, 71], [96, 71]], [[14, 45], [96, 45]]], rings: [[84.3, 71]],
    tags: [[15, 71, "مقاومت", -9, "l", AC], [15, 45, "حمایت", 20, "l", AC], [81.5, 71, "شکست", -12, "r", TX]] },
};

// ── two panels sharing the time axis: price above, an indicator below ──
const TOP: Pt = [46, 166], BOT: Pt = [212, 310];
const tx = (n: number, x1 = 680) => (i: number) => 40 + (i / (n - 1)) * (x1 - 40);
const line = (v: number[], x: (i: number) => number, y: (v: number) => number) => poly(v.map((p, i): Pt => [x(i), y(p)]));
const panels = (top: string, bottom: string, body: ReactNode, x1 = 680): Art => [336, <>
  <T x={40} y={26} a="l">{top}</T><T x={40} y={198} a="l">{bottom}</T><Base y={176} x1={x1} /><Base y={320} x1={x1} />{body}</>];
/** RSI or stochastic: a 0…100 oscillator with its two limits and the shaded extremes. */
const oscillator = (stoch: boolean): Art => { const n = 70, x = tx(n, 600), [hi, lo] = stoch ? [80, 20] : [70, 30];
  const p = stoch ? wave(110, 12, (t) => 50 + 10 * sin(t * 3.2) + 4 * sin(t * 11), 3.2) : wave(110, 7, (t) => 50 + 22 * sin(t * 2.6 - 0.2), 0.7), raw = roll(p, 14, (w) => ((w[13] - Math.min(...w)) / (Math.max(...w) - Math.min(...w))) * 100), k = sma(raw, 3);
  const v = p.slice(-n), a = (stoch ? k : rsi(p, 14)).slice(-n), d = sma(k, 3).slice(-n), y = fit([v], TOP[1], TOP[0]), yo = sc(0, 100, BOT[1], BOT[0]);
  return panels("قیمت", stoch ? "استوکاستیک" : "RSI", <>
    <Box x={40} y={yo(100)} w={560} h={yo(hi) - yo(100)} c={DN} o={0.1} /><Box x={40} y={yo(lo)} w={560} h={yo(0) - yo(lo)} c={UP} o={0.1} />
    {[hi, lo].map((l) => <g key={l}><L d={hl(40, 600, yo(l))} c={MU} w={1} dash /><T x={32} y={yo(l) + 4} a="r">{fa(l)}</T></g>)}
    <T x={610} y={yo((100 + hi) / 2) + 4} a="l">اشباع خرید</T><T x={610} y={yo(lo / 2) + 4} a="l">اشباع فروش</T>
    <L d={line(v, x, y)} /><L d={line(a, x, yo)} c={AC} />{stoch && <><L d={line(d, x, yo)} w={1.25} /><Legend x={600} y={198} items={[["%K", AC], ["%D", TX]]} /></>}
  </>, 600); };
/** Price making a new extreme that the oscillator does not confirm. */
const divergence = (bear: boolean): Art => { const m = (p: Pt[]) => (bear ? p : flip(p)), x = sc(0, 100, 40, 680), y1 = sc(0, 100, 160, 60), y2 = sc(0, 100, 304, 222), col = bear ? DN : UP, dy = bear ? -10 : 19;
  const p = m([[2, 20], [16, 48], [24, 36], [40, 70], [54, 44], [72, 88], [86, 60], [98, 70]]), o = m([[2, 30], [16, 58], [24, 42], [40, 84], [54, 36], [72, 62], [86, 28], [98, 40]]);
  const px = (q: Pt[], y: (v: number) => number) => q.map(([a, b]): Pt => [x(a), y(b)]);
  return panels("قیمت", "اسیلاتور", <>
    <L d={poly(px(p, y1))} w={2} /><L d={smooth(px(o, y2))} c={AC} w={2} />
    <L d={poly(px([p[3], p[5]], y1))} c={col} w={1.5} dash /><L d={poly(px([o[3], o[5]], y2))} c={col} w={1.5} dash />
    {[p[3], p[5]].map(([a, b]) => <Dot key={a} x={x(a)} y={y1(b)} c={col} />)}{[o[3], o[5]].map(([a, b]) => <Dot key={a} x={x(a)} y={y2(b)} c={col} />)}
    <T x={x(72)} y={y1(p[5][1]) + dy} c={TX}>{bear ? "سقف بالاتر" : "کف پایین‌تر"}</T><T x={x(72) + 4} y={y2(o[5][1]) + dy} a="l" c={TX}>{bear ? "سقف پایین‌تر" : "کف بالاتر"}</T>
  </>); };

// ── option payoffs at expiry: legs are calls, puts or the share itself, bought (+1) or sold (−1) ──
type Leg = [kind: "c" | "p" | "s", strike: number, side: 1 | -1, premium: number];
const PAYOFF: Record<string, Leg[]> = {
  "long-call": [["c", 100, 1, 8]], "long-put": [["p", 100, 1, 8]], "short-call": [["c", 100, -1, 8]], "short-put": [["p", 100, -1, 8]],
  "covered-call": [["s", 100, 1, 0], ["c", 110, -1, 6]], "protective-put": [["s", 100, 1, 0], ["p", 90, 1, 6]],
  "bull-call-spread": [["c", 90, 1, 12], ["c", 110, -1, 4]], "bear-put-spread": [["p", 110, 1, 12], ["p", 90, -1, 4]],
  straddle: [["c", 100, 1, 8], ["p", 100, 1, 8]], strangle: [["p", 90, 1, 5], ["c", 110, 1, 5]],
};
const payoff = (legs: Leg[]): Art => { const [s0, s1] = [60, 140], pay = (s: number) => legs.reduce((a, [k, st, q, pr]) => a + q * ((k === "c" ? Math.max(s - st, 0) : k === "p" ? Math.max(st - s, 0) : s - st) - pr), 0);
  const strikes = legs.filter((l) => l[0] !== "s").map((l) => l[1]), ks = [...new Set([s0, ...strikes, s1])].sort((a, b) => a - b);
  // the payoff is straight between strikes, so the break-evens are where a piece crosses zero
  const be = ks.slice(1).flatMap((b, i) => { const a = ks[i], pa = pay(a), pb = pay(b); return pa * pb < 0 ? [a + ((b - a) * pa) / (pa - pb)] : []; });
  const xs = [...ks, ...be].sort((a, b) => a - b), ps = xs.map(pay), top = Math.max(...ps, 0), bot = Math.min(...ps, 0), pad = (top - bot) * 0.12;
  const x = sc(s0, s1, 72, 688), y = sc(bot - pad, top + pad, 276, 40), z = y(0);
  return [340, <>
    {xs.slice(1).map((b, i) => { const a = xs[i]; return <Fill key={i} d={`${poly([[x(a), z], [x(a), y(pay(a))], [x(b), y(pay(b))], [x(b), z]])}Z`} c={pay((a + b) / 2) > 0 ? UP : DN} />; })}
    <L d={vl(72, 36, 276)} c={LN} w={1} /><L d={hl(72, 688, 276)} c={LN} w={1} /><L d={hl(72, 688, z)} c={MU} w={1} />
    {strikes.map((k) => <g key={k}><L d={vl(x(k), 276, y(pay(k)))} c={MU} w={1} dash="3 4" /><T x={x(k)} y={296}>قیمت اعمال</T></g>)}
    <L d={poly(xs.map((s): Pt => [x(s), y(pay(s))]))} w={2} />
    {be.map((s) => { const right = pay(s + 1) < 0; return <g key={s}><Dot x={x(s)} y={z} /><T x={x(s) + (right ? 9 : -9)} y={z - 9} a={right ? "l" : "r"} c={TX}>نقطه‌ی سربه‌سر</T></g>; })}
    <T x={72} y={24} a="l">سود / زیان</T><T x={62} y={z + 4} a="r">{fa(0)}</T><T x={380} y={326}>قیمت دارایی پایه در سررسید</T>
  </>]; };

const ART: Record<string, (v: string) => Art | null> = {
  // one rising and one falling candle with every part named
  "candle-anatomy": () => { const [hi, top, bot, lo] = [44, 100, 224, 280];
    const one = (cx: number, up: boolean, s: 1 | -1) => { const col = up ? UP : DN, e = cx + s * 30, b = cx - s * 44; // s: +1 puts the price labels on the right
      return <g key={cx}><path d={vl(cx, hi, lo)} stroke={col} strokeWidth={2} /><rect x={cx - 28} y={top} width={56} height={bot - top} rx={3} fill={col} />
        {([[hi, "بیشترین", 6], [top, up ? "پایانی" : "باز", 32], [bot, up ? "باز" : "پایانی", 32], [lo, "کمترین", 6]] as const).map(([y, t, from]) => <g key={t}><L d={hl(cx + s * from, e + s * 30, y)} c={MU} w={1} dash="2 4" /><T x={e + s * 37} y={y + 4} a={s > 0 ? "l" : "r"} c={TX}>{t}</T></g>)}
        {([[hi, top - 4, "سایه‌ی بالا"], [top + 4, bot - 4, "بدنه"], [bot + 4, lo, "سایه‌ی پایین"]] as const).map(([y0, y1, t]) => <g key={t}><L d={brV(b, y0, y1, s * 5)} c={MU} w={1} /><T x={b - s * 9} y={(y0 + y1) / 2 + 4} a={s > 0 ? "r" : "l"}>{t}</T></g>)}
        <T x={cx} y={312} c={TX} b>{up ? "کندل صعودی" : "کندل نزولی"}</T></g>; };
    return [336, <>{one(520, true, 1)}{one(200, false, -1)}</>]; },
  // a candle pattern inside a few candles of context
  candle: (v) => { const k = CANDLE[v]; if (!k) return null; const n = k.c.length, x = (i: number) => 360 + (i - (n - 1) / 2) * 84, y = fit(k.c, 226, 30), [a, b] = k.at;
    return [300, <>{k.eq !== undefined && <L d={hl(x(a) - 34, x(b) + 34, y(k.eq) - 7)} c={MU} w={1} dash="3 4" />}
      <Candles cs={k.c} x={x} y={y} w={36} hi={(i) => i >= a && i <= b} />
      <L d={brH(x(a) - 26, x(b) + 26, 250)} c={MU} w={1} /><T x={(x(a) + x(b)) / 2} y={276} c={TX}>{k.fa}</T></>]; },
  trend: (v) => (TREND[v] ? scheme(TREND[v]) : null),
  pattern: (v) => (PATTERN[v] ? scheme(PATTERN[v]) : null),
  // two zones; the upper one is broken and then holds from above
  "support-resistance": () => scheme({ p: [[3, 46], [11, 33], [22, 57], [33, 33], [45, 57], [54, 42], [66, 80], [76, 65], [92, 94]], rings: [[76, 65]],
    zones: [[0, 100, 26, 32, UP], [0, 60, 58, 64, DN], [60, 100, 58, 64, UP]],
    tags: [[2, 26, "حمایت", 19, "l"], [2, 64, "مقاومت", -9, "l"], [80, 58, "تبدیل مقاومت به حمایت", 20, "m", TX]] }),
  breakout: () => scheme({ p: [[3, 18], [14, 40], [22, 28], [34, 54], [44, 36], [54, 54], [62, 44], [72, 74], [80, 57], [96, 92]], lines: [[[0, 55], [100, 55]]], rings: [[65.7, 55], [80, 57]],
    tags: [[2, 55, "مقاومت", -9, "l", AC], [63.6, 55, "شکست", -12, "r", TX], [80, 57, "پولبک", 30, "m", TX]] }),
  // a rise from low to high, the retracement levels, and a pullback that turns at 61.8
  fibonacci: () => { const [x0, x1, yl, yh] = [90, 330, 282, 52], lv = (f: number) => yh + f * (yl - yh);
    return [334, <>{[0, 23.6, 38.2, 50, 61.8, 78.6, 100].map((f) => <g key={f}><L d={hl(x0, 604, lv(f / 100))} c={f % 100 ? AC : MU} w={1} o={f % 100 ? 0.7 : 1} dash={f % 100 ? undefined : "3 4"} /><T x={614} y={lv(f / 100) + 4} a="l" c={f === 61.8 ? TX : MU}>{fa(f)}٪</T></g>)}
      <L d={poly([[60, 262], [x0, yl], [150, 208], [176, 236], [240, 124], [262, 154], [x1, yh], [366, 112], [388, 90], [440, lv(0.618)], [482, 150], [506, 172], [566, 92]])} w={2} />
      <Ring x={440} y={lv(0.618)} /><T x={x0} y={yl + 22}>کف</T><T x={x1} y={yh - 12}>سقف</T></>]; },
  elliott: () => { const p: Pt[] = [[3, 8], [15, 34], [23, 21], [45, 74], [55, 57], [69, 92], [79, 66], [87, 79], [97, 48]];
    return scheme({ p: p.slice(0, 6), c: UP, more: <L d={poly(at(p.slice(5)))} c={DN} w={2} />,
      tags: [...["۱", "۲", "۳", "۴", "۵", "A", "B", "C"].map((t, i): Tag => [p[i + 1][0], p[i + 1][1], t, i % 2 ? 22 : -11, "m", ST]), [36, 0, "موج‌های پیش‌رو", 0, "m", UP], [84, 0, "موج‌های اصلاحی", 0, "m", DN]] }); },
  gap: () => { const cs: OHLC[] = [[28, 35, 26, 34], [34, 40, 32, 38], [38, 43, 36, 41], [41, 46, 39, 45], [56, 62, 55, 60], [60, 66, 58, 64], [64, 69, 61, 67]], x = (i: number) => 110 + i * 78, y = sc(24, 71, 276, 40);
    return [320, <><Base y={296} /><Box x={x(3) + 22} y={y(55)} w={640 - x(3) - 22} h={y(46) - y(55)} c={AC} />{[46, 55].map((v) => <L key={v} d={hl(x(3) + 22, 640, y(v))} c={AC} w={1} dash="3 4" />)}
      <Candles cs={cs} x={x} y={y} w={30} /><L d={arrow(x(4) + 40, y(50.5), x(4) + 40, y(54.4), 5) + arrow(x(4) + 40, y(50.5), x(4) + 40, y(46.6), 5)} c={AC} w={1.25} /><T x={x(5) + 30} y={y(50.5) + 4} c={TX}>شکاف</T></>]; },
  "ma-cross": () => { const n = 70, x = tx(n), p = wave(100, 5, (t) => 30 + 190 * (t - 0.68) ** 2 + 2 * sin(t * 5), 1.4), v = p.slice(-n), f = sma(p, 7).slice(-n), s = sma(p, 21).slice(-n), y = fit([v, f, s], 280, 48);
    const i = f.findIndex((a, j) => j > 0 && a > s[j] && f[j - 1] <= s[j - 1]), q = (f[i - 1] - s[i - 1]) / (f[i - 1] - s[i - 1] - f[i] + s[i]), cx = x(i - 1 + q), cy = y(f[i - 1] + q * (f[i] - f[i - 1]));
    return [340, <><Base y={314} /><Legend items={[["قیمت", MU], ["میانگین کوتاه", AC], ["میانگین بلند", TX]]} /><L d={line(v, x, y)} c={MU} w={1.25} /><L d={line(s, x, y)} w={2} /><L d={line(f, x, y)} c={AC} w={2} />
      {i > 0 && <><Ring x={cx} y={cy} c={UP} /><T x={cx} y={cy + 30} c={TX}>تقاطع</T></>}</>]; },
  rsi: () => oscillator(false),
  stochastic: () => oscillator(true),
  divergence: (v) => divergence(v === "bearish"),
  macd: () => { const n = 70, x = tx(n), p = wave(130, 9, (t) => 50 + 18 * sin(t * 1.9 + 0.1) + 5 * sin(t * 6), 1.2), m = ema(p, 12).map((a, i) => a - ema(p, 26)[i]), sg = ema(m, 9);
    const v = p.slice(-n), a = m.slice(-n), b = sg.slice(-n), h = a.map((q, i) => q - b[i]), y = fit([v], TOP[1], TOP[0]), top = Math.max(...[...a, ...b, ...h].map(Math.abs)), yo = sc(-top, top, BOT[1], BOT[0]);
    return panels("قیمت", "MACD", <><Legend y={198} items={[["خط مکدی", AC], ["خط سیگنال", TX], ["هیستوگرام", MU]]} />
      {h.map((q, i) => <rect key={i} x={r(x(i) - 2.5)} y={r(Math.min(yo(q), yo(0)))} width={5} height={r(Math.abs(yo(q) - yo(0)))} fill={q >= 0 ? UP : DN} fillOpacity={0.55} />)}
      <L d={hl(40, 680, yo(0))} c={MU} w={1} /><L d={line(v, x, y)} /><L d={line(b, x, yo)} w={1.5} /><L d={line(a, x, yo)} c={AC} /></>); },
  // bands that tighten while the price is quiet and open when it moves
  bollinger: () => { const n = 80, x = tx(n), z = noise(21); let c = 50;
    const p = seq(110, (i) => { const t = (i - 30) / 79; return (c += t < 0.2 ? z() * 2 : t < 0.55 ? z() * 0.45 : 0.75 + z() * 2.2); });
    const md = sma(p, 20), sd = roll(p, 20, (w) => Math.sqrt(avg(w.map((q) => (q - avg(w)) ** 2)))), v = p.slice(-n), m = md.slice(-n), u = m.map((q, i) => q + 2 * sd.slice(-n)[i]), l = m.map((q, i) => q - 2 * sd.slice(-n)[i]), y = fit([u, l, v], 300, 50);
    const k = u.reduce((b, q, i) => (q - l[i] < u[b] - l[b] ? i : b), 0);
    return [340, <><Base y={314} /><Legend items={[["قیمت", TX], ["باند میانی", MU, "5 5"], ["باند بالا و پایین", AC]]} />
      <Fill d={`${line(u, x, y)}L${line(l, x, y).slice(1).split("L").reverse().join("L")}Z`} c={AC} o={0.08} /><L d={line(u, x, y)} c={AC} w={1.5} /><L d={line(l, x, y)} c={AC} w={1.5} /><L d={line(m, x, y)} c={MU} w={1.25} dash /><L d={line(v, x, y)} w={2} />
      <T x={x(k)} y={y(u[k]) - 16}>فشردگی باندها</T></>]; },
  // the five lines; the cloud is drawn 26 bars ahead and the lagging line 26 bars back
  ichimoku: () => { const lead = 80, n = 60, sh = 26, p = wave(lead + n, 13, (t) => 30 + 46 * t + 5 * sin(t * 3.4), 0.9), x = tx(n + sh);
    const ten = mid(p, 9), kij = mid(p, 26), sb = mid(p, 52), win = (v: number[], d = 0, m = n) => seq(m, (j) => v[lead + j + d]);
    const a = seq(n + sh, (j) => (ten[lead + j - sh] + kij[lead + j - sh]) / 2), b = win(sb, -sh, n + sh), pr = win(p), chi = win(p, sh, n - sh), y = fit([a, b, pr, chi], 300, 52);
    return [340, <><Base y={314} /><Legend items={[["قیمت", TX], ["تنکان‌سن", AC], ["کیجون‌سن", DN], ["سنکو A", UP], ["سنکو B", MU], ["چیکو اسپن", MU, "2 4"]]} />
      {a.slice(1).map((q, i) => <Fill key={i} d={`${poly([[x(i), y(a[i])], [x(i + 1), y(q)], [x(i + 1), y(b[i + 1])], [x(i), y(b[i])]])}Z`} c={a[i] + q > b[i] + b[i + 1] ? UP : DN} />)}
      <L d={line(a, x, y)} c={UP} w={1} /><L d={line(b, x, y)} c={MU} w={1} /><L d={line(chi, x, y)} c={MU} w={1.25} dash="2 4" /><L d={line(win(kij), x, y)} c={DN} w={1.5} /><L d={line(win(ten), x, y)} c={AC} w={1.5} /><L d={line(pr, x, y)} w={2} /></>]; },
  volume: () => { const n = 28, k = 16, x = tx(n, 668), cs = walk(n, 4, (i) => (i === k ? 11 : i < k ? 0.1 : 0.7), 2.4), z = noise(8), vol = seq(n, (i) => (i === k ? 100 : 26 + Math.abs(z()) * 26)), y = fit(cs, TOP[1], TOP[0]), yv = sc(0, 100, 320, 222);
    return panels("قیمت", "حجم", <><Candles cs={cs} x={x} y={y} w={13} />
      {vol.map((v, i) => <rect key={i} x={r(x(i) - 6.5)} y={r(yv(v))} width={13} height={r(320 - yv(v))} fill={cs[i][3] >= cs[i][0] ? UP : DN} fillOpacity={i === k ? 1 : 0.4} />)}
      <T x={x(k)} y={yv(100) - 9} c={TX}>حجم بالا</T></>); },
  // the stop sits two average true ranges under the entry, outside the usual noise
  atr: () => { const n = 22, k = 13, cs = walk(n, 17, () => 1.1, 1.6), x = (i: number) => 60 + i * 23, tr = cs.map(([, h, l], i) => (i ? Math.max(h - l, Math.abs(h - cs[i - 1][3]), Math.abs(l - cs[i - 1][3])) : h - l));
    const e = cs[k][3], st = e - 2 * avg(tr.slice(k - 13, k + 1)), y = fit([...cs, [st]], 286, 40);
    return [326, <><Base y={304} /><Candles cs={cs} x={x} y={y} w={13} /><L d={hl(x(k), 578, y(e))} c={AC} w={1.5} /><L d={hl(x(k), 578, y(st))} c={DN} w={1.5} dash /><Dot x={x(k)} y={y(e)} />
      <L d={brV(596, y(e), y(st), -5)} c={MU} w={1} /><T x={606} y={(y(e) + y(st)) / 2 + 4} a="l" c={TX}>۲ × ATR</T><T x={586} y={y(e) - 9} a="l" c={AC}>ورود</T><T x={586} y={y(st) + 19} a="l" c={DN}>حد ضرر</T></>]; },
  payoff: (v) => (PAYOFF[v] ? payoff(PAYOFF[v]) : null),
  // the day's allowed band around yesterday's close, with the orders waiting at its two ends
  "price-limit": () => { const queue = (y: number, c: string, t: string) => <g>{seq(5, (i) => <rect key={i} x={306 - i * 30} y={y} width={24} height={14} rx={3} fill={c} fillOpacity={0.9 - i * 0.16} />)}<T x={172} y={y + 11} a="r" c={TX}>{t}</T></g>;
    return [340, <><Box x={340} y={60} w={120} h={220} c={P2} o={1} line={LN} /><L d={hl(180, 480, 60)} c={UP} w={2} /><L d={hl(180, 480, 280)} c={DN} w={2} /><L d={hl(324, 480, 170)} dash />
      <L d={arrow(400, 158, 400, 72)} c={UP} w={1.5} /><L d={arrow(400, 182, 400, 268)} c={DN} w={1.5} />{queue(68, UP, "صف خرید")}{queue(258, DN, "صف فروش")}
      <T x={492} y={64} a="l" c={TX}>سقف دامنه‌ی نوسان</T><T x={492} y={174} a="l" c={TX}>قیمت پایانی دیروز</T><T x={492} y={284} a="l" c={TX}>کف دامنه‌ی نوسان</T></>]; },
  // five levels on each side; the bars show the volume waiting at each price
  "order-book": () => { const buy = [[1000, 12000, 4], [999, 8000, 3], [998, 15000, 6], [997, 5000, 2], [996, 10000, 5]], sell = [[1001, 6000, 3], [1002, 9000, 5], [1003, 4000, 2], [1004, 14000, 7], [1005, 7000, 4]];
    const side = (rows: number[][], s: 1 | -1, c: string, t: string) => { const cx = (d: number) => 360 + s * d; // s: +1 is the right half
      return <g><T x={cx(168)} y={24} c={c} b>{t}</T>{["قیمت", "حجم", "تعداد"].map((h, j) => <T key={h} x={cx([54, 170, 290][j])} y={50}>{h}</T>)}
        {rows.map(([p, v, k], i) => { const y = 62 + i * 42, w = (v / 15000) * 324; return <g key={p}><Box x={s > 0 ? 366 : 354 - w} y={y} w={w} h={32} c={c} o={0.16} rx={3} />
          <T x={cx(54)} y={y + 21} c={c}>{fa(p)}</T><T x={cx(170)} y={y + 21} c={TX}>{fa(v)}</T><T x={cx(290)} y={y + 21} c={TX}>{fa(k)}</T></g>; })}</g>; };
    return [300, <>{side(buy, 1, UP, "خرید")}{side(sell, -1, DN, "فروش")}<L d={vl(360, 38, 264)} c={LN} w={1} /><T x={360} y={288} s={12}>اعداد نمونه‌اند</T></>]; },
  // individuals buy more than they sell: the difference is money coming in from them
  "money-flow": () => { const bar = (x: number, real: number, c: string, t: string) => <g><Box x={x} y={80} w={110} h={200 - real * 2} c={MU} o={0.16} line={LN} /><Box x={x} y={280 - real * 2} w={110} h={real * 2} c={AC} o={0.3} line={AC} />
      <T x={x + 55} y={(80 + 280 - real * 2) / 2 + 4} c={TX}>حقوقی</T><T x={x + 55} y={280 - real + 4} c={TX}>حقیقی</T><T x={x + 55} y={302} c={c} b>{t}</T></g>;
    return [326, <><Base y={280} x0={150} x1={570} />{bar(420, 70, UP, "خرید")}{bar(190, 45, DN, "فروش")}<L d={hl(306, 414, 140)} c={MU} w={1} dash="3 4" /><L d={hl(306, 414, 190)} c={MU} w={1} dash="3 4" />
      <L d={arrow(360, 186, 360, 145)} c={UP} w={1.5} /><T x={360} y={126} c={TX}>ورود پول حقیقی</T></>]; },
  bubble: () => [320, <><Base y={270} x0={150} x1={570} /><Box x={400} y={140} w={100} h={130} c={AC} o={0.2} line={AC} /><Box x={220} y={140} w={100} h={130} c={MU} o={0.16} line={LN} /><Box x={220} y={70} w={100} h={70} c={DN} o={0.22} line={DN} />
    <L d={hl(206, 394, 140)} c={MU} w={1} dash="3 4" /><L d={brV(204, 70, 140)} c={DN} w={1.25} /><T x={192} y={109} a="r" c={DN} b>حباب</T><T x={450} y={292} c={TX}>ارزش ذاتی</T><T x={270} y={292} c={TX}>قیمت بازار</T></>],
  // the market price of a fund unit drifting above and then below what its assets are worth
  nav: () => { const n = 81, x = tx(n), y = sc(22, 78, 300, 54), nv = seq(n, (i) => 30 + (40 * i) / 80), p = nv.map((v, i) => v + sin(i / 80) * (17 + 3 * sin((i / 80) * 4.5))), h = 40;
    const area = (a: number, b: number) => `${poly(seq(b - a + 1, (i): Pt => [x(a + i), y(p[a + i])]))}L${r(x(b))} ${r(y(nv[b]))}L${r(x(a))} ${r(y(nv[a]))}Z`;
    return [340, <><Base y={314} /><Legend items={[["قیمت بازار", AC], ["ارزش خالص هر واحد (NAV)", TX]]} /><Fill d={area(0, h)} c={UP} /><Fill d={area(h, 80)} c={DN} /><L d={line(nv, x, y)} w={2} /><L d={line(p, x, y)} c={AC} w={2} />
      <T x={x(20)} y={y(p[20]) - 12} c={TX}>حباب مثبت</T><T x={x(60)} y={y(p[60]) + 22} c={TX}>حباب منفی</T><T x={680} y={332} a="r">زمان</T></>]; },
  // the deepest fall from a peak to the low that follows it
  drawdown: () => { const n = 70, x = tx(n), v = wave(n, 3, (t) => 22 + 62 * t - 30 * Math.exp(-(((t - 0.56) / 0.09) ** 2)) + 4 * sin(t * 5), 1.3), y = fit([v], 290, 56);
    let pk = 0, a = 0, b = 0; v.forEach((q, i) => { if (q > v[pk]) pk = i; if (v[pk] - q > v[a] - v[b]) [a, b] = [pk, i]; });
    const back = v.findIndex((q, i) => i > b && q >= v[a]), e = back < 0 ? n - 1 : back;
    return [340, <><Base y={314} /><Fill d={`${poly(seq(e - a + 1, (i): Pt => [x(a + i), Math.max(y(v[a + i]), y(v[a]))]))}Z`} c={DN} /><L d={hl(x(a), x(e), y(v[a]))} c={MU} w={1} dash="3 4" /><L d={line(v, x, y)} w={2} />
      <L d={arrow(x(b), y(v[a]) + 3, x(b), y(v[b]) - 5)} c={DN} w={1.5} /><Dot x={x(a)} y={y(v[a])} c={DN} /><Dot x={x(b)} y={y(v[b])} c={DN} />
      <T x={x(a)} y={y(v[a]) - 12}>قله</T><T x={x(b)} y={y(v[b]) + 22} c={TX}>بیشترین افت سرمایه</T><T x={40} y={26} a="l">ارزش سرمایه</T><T x={680} y={332} a="r">زمان</T></>]; },
  "risk-reward": () => [330, <><Box x={230} y={85} w={330} h={120} c={UP} /><Box x={230} y={205} w={330} h={60} c={DN} /><L d={hl(230, 560, 85)} c={UP} w={1.5} /><L d={hl(230, 560, 205)} w={1.5} /><L d={hl(230, 560, 265)} c={DN} w={1.5} />
    <L d={poly([[40, 150], [84, 182], [124, 160], [176, 222], [230, 205], [284, 178], [322, 196], [384, 140], [422, 162], [484, 108], [520, 85]])} w={2} /><Dot x={230} y={205} /><Ring x={520} y={85} c={UP} />
    <T x={572} y={89} a="l" c={UP}>هدف</T><T x={572} y={209} a="l" c={TX}>ورود</T><T x={572} y={269} a="l" c={DN}>حد ضرر</T><T x={244} y={108} a="l">سود: ۲ واحد</T><T x={244} y={251} a="l">زیان: ۱ واحد</T>
    <T x={395} y={62} c={TX} b>نسبت سود به زیان ۲ به ۱</T></>],
  allocation: () => { const parts: [string, number, string, number][] = [["سهام", 35, AC, 1], ["طلا", 25, UP, 1], ["درآمد ثابت", 20, MU, 1], ["رمزارز", 10, DN, 1], ["نقد", 10, TX, 0.9]], [cx, cy, rad] = [230, 166, 92]; let from = 0;
    const pt = (f: number) => { const a = f * 2 * Math.PI - Math.PI / 2; return `${r(cx + rad * Math.cos(a))} ${r(cy + rad * Math.sin(a))}`; };
    return [332, <>{parts.map(([t, v, c, o], i) => { const a = from + 0.004, b = (from += v / 100) - 0.004; return <g key={t}><path d={`M${pt(a)}A${rad} ${rad} 0 ${v > 50 ? 1 : 0} 1 ${pt(b)}`} stroke={c} strokeOpacity={o} strokeWidth={34} strokeLinecap="butt" />
      <rect x={616} y={84 + i * 36} width={12} height={12} rx={3} fill={c} fillOpacity={o} /><T x={606} y={95 + i * 36} a="r" c={TX}>{t}</T><T x={452} y={95 + i * 36} a="l">{fa(v)}٪</T></g>; })}
      <T x={cx} y={cy + 4}>نمونه</T></>]; },
  // account → the part put at risk → divided by the distance to the stop → how much to buy
  "position-size": () => { const boxes: [string[], string, string?][] = [[["حساب معاملاتی"], "مثلاً ۱۰۰ میلیون تومان"], [["ریسک هر معامله", "(مثلاً ۱٪)"], "۱ میلیون تومان"], [["فاصله‌ی ورود", "تا حد ضرر"], "۵۰۰ تومان در هر سهم"], [["اندازه‌ی معامله"], "۲٬۰۰۰ سهم", AC]];
    return [300, <>{boxes.map(([t, v, c], i) => { const x = 560 - i * 180; return <g key={i}><Box x={x} y={70} w={140} h={76} c={c ?? P2} o={c ? 0.14 : 1} rx={10} line={c ?? LN} />
      {t.map((s, j) => <T key={s} x={x + 70} y={112 + (j - (t.length - 1) / 2) * 20} c={TX} b={!!c}>{s}</T>)}<T x={x + 70} y={172}>{v}</T>
      {i === 1 ? <T x={x - 20} y={114} c={TX} s={18}>÷</T> : i === 2 ? <path d={`${hl(x - 27, x - 13, 104)}${hl(x - 27, x - 13, 112)}`} stroke={TX} strokeWidth={1.5} /> : i === 0 && <L d={arrow(x - 8, 108, x - 32, 108)} c={MU} w={1.5} />}</g>; })}
      <L d={hl(120, 600, 214)} c={LN} w={1} /><T x={360} y={248} c={TX}>اندازه‌ی معامله = (حساب × درصد ریسک) ÷ فاصله‌ی ورود تا حد ضرر</T></>]; },
  // one cut of the history, or a window that slides forward and is tested on what follows each time
  "backtest-split": (v) => { const part = (x: number, y: number, w: number, h: number, c: string, t?: string) => <g><Box x={x} y={y} w={w} h={h} c={c} o={0.18} rx={5} line={c} />{t && <T x={x + w / 2} y={y + h / 2 + 4} c={TX}>{t}</T>}</g>;
    const time = (x0: number, y: number) => <><L d={arrow(x0, y, 690, y)} c={MU} w={1} /><T x={x0} y={y + 22} a="l">گذشته</T><T x={(x0 + 690) / 2} y={y + 22}>زمان</T><T x={690} y={y + 22} a="r">اکنون</T></>;
    return v === "split" ? [300, <>{part(40, 96, 450, 56, AC, "درون‌نمونه")}{part(496, 96, 194, 56, UP, "خارج از نمونه")}<T x={265} y={178}>ساخت و تنظیم راهبرد</T><T x={593} y={178}>آزمون نهایی</T>{time(40, 226)}</>]
      : [320, <><Legend y={26} x={690} items={[["درون‌نمونه", AC], ["خارج از نمونه", UP]]} />{seq(4, (i) => { const x = 120 + i * 88, y = 50 + i * 50; return <g key={i}>{part(x, y, 216, 32, AC)}{part(x + 220, y, 86, 32, UP)}<T x={x - 12} y={y + 20} a="r">پنجره‌ی {fa(i + 1)}</T></g>; })}{time(120, 262)}</>]; },
  // the block reward halves about every four years
  halving: () => { const st: Pt[] = [[2009, 50], [2012, 25], [2016, 12.5], [2020, 6.25], [2024, 3.125]], x = sc(2009, 2028, 70, 680), y = sc(0, 50, 284, 70), step = st.map(([t, v], i) => `${i ? "V" : `M${r(x(t))} `}${r(y(v))}H${r(x(st[i + 1]?.[0] ?? 2028))}`).join("");
    return [340, <><Fill d={`${step}V284H70Z`} c={AC} o={0.1} /><L d={hl(70, 680, 284)} c={LN} w={1} /><L d={step} c={AC} w={2} />
      {st.map(([t, v], i) => <g key={t}><L d={vl(x(t), 284, 290)} c={MU} w={1} /><T x={x(t)} y={308}>{fa(String(t))}</T><T x={(x(t) + x(st[i + 1]?.[0] ?? 2028)) / 2} y={y(v) - 10} c={TX}>{fa(v)}</T></g>)}
      <T x={680} y={30} a="r">پاداش هر بلاک (بیت‌کوین)</T><T x={375} y={330}>سال</T></>]; },
  // the higher the leverage, the smaller the fall that wipes the position out (about one over the leverage)
  leverage: () => [330, <><L d={hl(36, 566, 64)} w={1.5} /><T x={578} y={68} a="l" c={TX}>قیمت ورود</T>
    {[2, 5, 10, 20].map((l, i) => { const x = 98 + i * 136, h = 400 / l; return <g key={l}><Box x={x - 28} y={64} w={56} h={h} c={DN} /><L d={hl(x - 40, x + 40, 64 + h)} c={DN} w={2} /><T x={x} y={82 + h}>حدود {fa(100 / l)}٪</T><T x={x} y={312} c={TX} b>اهرم {fa(l)}×</T></g>; })}
    <L d={arrow(98, 160, 98, 70, 5) + arrow(98, 160, 98, 258, 5)} c={DN} w={1.25} /><T x={148} y={222} a="l" c={TX}>فاصله تا لیکویید شدن</T><T x={578} y={92} a="l" c={DN}>قیمت لیکویید شدن</T></>],
  // the same rate with and without the profit being reinvested
  compound: () => { const x = sc(0, 20, 70, 590), y = sc(0, 7, 284, 44), t = seq(41, (i) => i / 2), cmp = t.map((q): Pt => [x(q), y(1.1 ** q)]), smp: Pt[] = [[x(0), y(1)], [x(20), y(3)]];
    return [334, <><Fill d={`${poly(cmp)}L${r(smp[1][0])} ${r(smp[1][1])}Z`} c={AC} o={0.08} /><L d={vl(70, 40, 284)} c={LN} w={1} /><L d={hl(70, 590, 284)} c={LN} w={1} /><L d={poly(smp)} w={2} /><L d={poly(cmp)} c={AC} w={2} />
      {[0, 5, 10, 15, 20].map((q) => <g key={q}><L d={vl(x(q), 284, 290)} c={MU} w={1} /><T x={x(q)} y={308}>{fa(q)}</T></g>)}<Dot x={x(0)} y={y(1)} c={TX} />
      <T x={600} y={y(1.1 ** 20) + 4} a="l" c={AC}>رشد مرکب</T><T x={600} y={y(3) + 4} a="l" c={TX}>رشد ساده</T><T x={82} y={y(1) + 22} a="l">سرمایه‌ی اولیه</T><T x={70} y={26} a="l">ارزش سرمایه</T><T x={330} y={328}>سال</T></>]; },
  // money out at the start, coupons along the way, the principal back at the end
  ytm: () => { const x = (i: number) => 110 + i * 104;
    return [320, <><L d={arrow(70, 190, 690, 190)} c={MU} w={1} /><L d={arrow(x(0), 194, x(0), 268, 7)} c={DN} w={2.5} /><T x={x(0)} y={290} c={TX}>قیمت خرید</T>
      {seq(4, (i) => <g key={i}><L d={arrow(x(i + 1), 186, x(i + 1), 150)} c={UP} /><T x={x(i + 1)} y={138}>کوپن</T></g>)}
      <L d={arrow(x(5), 186, x(5), 76, 7)} c={UP} w={2.5} /><T x={x(5)} y={62} c={TX}>اصل در سررسید</T>{seq(6, (i) => <L key={i} d={vl(x(i), 186, 194)} c={MU} w={1} />)}<T x={x(5)} y={214}>سررسید</T><T x={x(2) + 52} y={214}>زمان</T></>]; },
};

/** One drawing by name (and variant, where the name has several); null when there is no such drawing. */
export default function Figure({ name, variant, alt, caption }: { name: string; variant: string; alt: string; caption: string }): ReactElement | null {
  const art = figureOk(name, variant) && Object.hasOwn(ART, name) ? ART[name](variant) : null;
  if (!art) return null;
  const [h, body] = art;
  return <figure className="art-fig">
    <svg role="img" aria-label={alt} width={W} height={h} viewBox={`0 0 ${W} ${h}`} fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ maxWidth: "100%", height: "auto" }}><title>{alt}</title>{body}</svg>
    {caption && <figcaption>{caption}</figcaption>}
  </figure>;
}
