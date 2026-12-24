// Volume and time at price, per session: the session volume profile and the market profile (TPO).
// Pure functions; the chart engine draws their output.
export type PBar = { t: number; o: number; h: number; l: number; c: number; v: number };

/** 1, 2 or 5 times a power of ten, nearest to x from above. */
export function niceStep(x: number) {
  if (!(x > 0)) return 1; const m = 10 ** Math.floor(Math.log10(x)); const f = x / m;
  return +((f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * m).toPrecision(12);
}

export type SessionUnit = "day" | "week" | "month";
/** What one session is for a bar length: a day for bars up to an hour, a week up to twelve hours, a month for daily bars. */
export const sessionUnit = (intervalSec: number): SessionUnit | null => (intervalSec <= 3600 ? "day" : intervalSec < 86400 ? "week" : intervalSec === 86400 ? "month" : null);
const TEHRAN = 12600; // UTC+3:30, no daylight saving
const monthFmt = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", { year: "numeric", month: "numeric", timeZone: "Asia/Tehran" });
const monthCache = new Map<number, string>();
/** Sessions follow the Tehran calendar: days from midnight, weeks from Saturday, Jalali months. */
export function sessionKey(t: number, unit: SessionUnit): string | number {
  const day = Math.floor((t + TEHRAN) / 86400); if (unit === "day") return day;
  if (unit === "week") return Math.floor((day + 5) / 7); // 1970-01-03 was a Saturday
  let k = monthCache.get(day); if (!k) { k = monthFmt.format(new Date(t * 1000)); if (monthCache.size > 5000) monthCache.clear(); monthCache.set(day, k); } return k;
}
/** Index ranges (inclusive) of consecutive bars that share a session. */
export function sessions(bars: { t: number }[], unit: SessionUnit): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = []; let key: string | number | null = null;
  bars.forEach((b, i) => { const k = sessionKey(b.t, unit); if (k !== key) { out.push({ from: i, to: i }); key = k; } else out[out.length - 1].to = i; });
  return out;
}

/** Rows around the busiest one that hold `share` of the total: grows towards the heavier neighbour. */
export function valueArea(total: number[], poc: number, share = 0.7): [lo: number, hi: number] {
  const sum = total.reduce((a, b) => a + b, 0); let lo = poc, hi = poc, acc = total[poc] ?? 0;
  while (acc < sum * share && (lo > 0 || hi < total.length - 1)) {
    const up = hi < total.length - 1 ? total[hi + 1] : -1, down = lo > 0 ? total[lo - 1] : -1;
    if (up >= down) acc += total[++hi]; else acc += total[--lo];
  }
  return [lo, hi];
}

export type Profile = { p0: number; step: number; up: number[]; down: number[]; total: number[]; max: number; /** row indexes */ poc: number; val: number; vah: number; volume: number };
/** Volume at price of bars[from..to]. A bar's volume is spread over the rows between its low and high in proportion to the overlap. Row r covers [p0 + r·step, p0 + (r+1)·step). */
export function volumeProfile(bars: PBar[], from: number, to: number, step: number): Profile | null {
  if (!(step > 0) || to < from) return null; let lo = Infinity, hi = -Infinity;
  for (let i = from; i <= to; i++) { lo = Math.min(lo, bars[i].l); hi = Math.max(hi, bars[i].h); }
  if (!Number.isFinite(lo)) return null;
  const k0 = Math.floor(lo / step + 1e-9), n = Math.floor(hi / step + 1e-9) - k0 + 1; if (n > 4000) return null;
  const up = new Array<number>(n).fill(0), down = new Array<number>(n).fill(0); let volume = 0;
  for (let i = from; i <= to; i++) {
    const b = bars[i]; if (!(b.v > 0)) continue; volume += b.v; const side = b.c >= b.o ? up : down; const span = b.h - b.l;
    const r0 = Math.floor(b.l / step + 1e-9) - k0, r1 = Math.floor(b.h / step + 1e-9) - k0;
    if (!(span > 0) || r0 === r1) { side[r0] += b.v; continue; }
    for (let r = r0; r <= r1; r++) { const a = Math.max(b.l, (k0 + r) * step), z = Math.min(b.h, (k0 + r + 1) * step); if (z > a) side[r] += (b.v * (z - a)) / span; }
  }
  const total = up.map((x, i) => x + down[i]); const max = Math.max(...total); if (!(max > 0)) return null;
  const poc = total.indexOf(max); const [val, vah] = valueArea(total, poc);
  return { p0: +(k0 * step).toPrecision(12), step, up, down, total, max, poc, val, vah, volume };
}

export type Tpo = { p0: number; step: number; /** periods (0 = first bar of the session) that traded in each row */ rows: number[][]; max: number; poc: number; val: number; vah: number; periods: number; /** initial balance: range of the first periods */ ibLow: number; ibHigh: number };
/** Market profile: every bar is one period and marks each price row it traded in. */
export function tpoProfile(bars: PBar[], from: number, to: number, step: number, ibPeriods = 2): Tpo | null {
  if (!(step > 0) || to < from) return null; let lo = Infinity, hi = -Infinity;
  for (let i = from; i <= to; i++) { lo = Math.min(lo, bars[i].l); hi = Math.max(hi, bars[i].h); }
  if (!Number.isFinite(lo)) return null;
  const k0 = Math.floor(lo / step + 1e-9), n = Math.floor(hi / step + 1e-9) - k0 + 1; if (n > 4000) return null;
  const rows: number[][] = Array.from({ length: n }, () => []);
  for (let i = from; i <= to; i++) { const r0 = Math.floor(bars[i].l / step + 1e-9) - k0, r1 = Math.floor(bars[i].h / step + 1e-9) - k0; for (let r = r0; r <= r1; r++) rows[r].push(i - from); }
  const counts = rows.map((r) => r.length); const max = Math.max(...counts);
  // several rows often share the top count: the one nearest the middle of the range is the point of control
  let poc = 0, best = Infinity; counts.forEach((c, r) => { const d = Math.abs(r - (n - 1) / 2); if (c === max && d < best) { best = d; poc = r; } });
  const [val, vah] = valueArea(counts, poc); let ibLow = Infinity, ibHigh = -Infinity;
  for (let i = from; i <= Math.min(to, from + ibPeriods - 1); i++) { ibLow = Math.min(ibLow, bars[i].l); ibHigh = Math.max(ibHigh, bars[i].h); }
  return { p0: +(k0 * step).toPrecision(12), step, rows, max, poc, val, vah, periods: to - from + 1, ibLow, ibHigh };
}
/** A, B, … Z, a, … z for the first 52 periods of a session. */
export const tpoLetter = (period: number) => (period < 26 ? String.fromCharCode(65 + period) : period < 52 ? String.fromCharCode(97 + period - 26) : "•");
