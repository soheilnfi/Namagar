// Order-book behaviour from consecutive 5-level snapshots (scripts/tse-collect).
// Everything here is arithmetic on public snapshots: it describes what changed in the book,
// never who did it or why.

export type Snap = { t: number; last: number; volume: number; levels: [number, number, number, number, number, number][] }; // [bidQty,bidCount,bid,ask,askCount,askQty]
export type BookEvent = { t: number; side: "buy" | "sell"; kind: "large_order" | "removed"; price: number; qty: number };

const median = (xs: number[]) => { const s = xs.filter((x) => x > 0).sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };

/** Queue volume at the first level over time: buy queue positive, sell queue negative, 0 when no queue. */
export function queueSeries(snaps: Snap[], maxAllowed: number, minAllowed: number) {
  return snaps.map((s) => {
    const l = s.levels[0]; if (!l) return { t: s.t, v: 0 };
    if (l[3] === 0 && maxAllowed > 0 && l[2] >= maxAllowed) return { t: s.t, v: l[0] };
    if (l[2] === 0 && minAllowed > 0 && l[3] > 0 && l[3] <= minAllowed) return { t: s.t, v: -l[5] };
    return { t: s.t, v: 0 };
  });
}
/** Shares per minute the queue grew (+) or shrank (−) over the last `minutes`. */
export function queueSpeed(series: { t: number; v: number }[], minutes = 5): number | null {
  if (series.length < 2) return null;
  const end = series[series.length - 1]; const start = [...series].reverse().find((p) => end.t - p.t >= minutes * 60) ?? series[0];
  const dt = (end.t - start.t) / 60; if (dt <= 0 || Math.sign(end.v) !== Math.sign(start.v) || end.v === 0) return null;
  return (Math.abs(end.v) - Math.abs(start.v)) / dt;
}

/** Large orders appearing at a price level, and queue volume that left without being traded.
 *  `mult`: size relative to the median level size in that snapshot. `minQty` filters noise. */
export function bookEvents(snaps: Snap[], mult = 5, minQty = 1): BookEvent[] {
  const out: BookEvent[] = [];
  for (let i = 1; i < snaps.length; i++) {
    const a = snaps[i - 1], b = snaps[i]; const traded = Math.max(0, b.volume - a.volume);
    const med = median(a.levels.flatMap((l) => [l[0], l[5]])); // baseline before the change, so a big order can't hide itself
    for (const side of ["buy", "sell"] as const) {
      const qi = side === "buy" ? 0 : 5, pi = side === "buy" ? 2 : 3;
      const before = new Map(a.levels.map((l) => [l[pi], l[qi]])); const after = new Map(b.levels.map((l) => [l[pi], l[qi]]));
      for (const [price, q] of after) {
        if (!price) continue; const add = q - (before.get(price) ?? 0);
        if (med && add >= med * mult && add >= minQty) out.push({ t: b.t, side, kind: "large_order", price, qty: add });
      }
      // first level kept its price but lost more volume than traded: the difference was withdrawn
      const p0 = a.levels[0]?.[pi], q0 = a.levels[0]?.[qi] ?? 0;
      if (p0 && b.levels[0]?.[pi] === p0) {
        const gone = q0 - (b.levels[0][qi] ?? 0) - traded;
        if (gone >= Math.max(minQty, q0 * 0.3) && q0 > 0) out.push({ t: b.t, side, kind: "removed", price: p0, qty: gone });
      }
    }
  }
  return out.reverse();
}
