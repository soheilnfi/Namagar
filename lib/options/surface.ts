// Implied-volatility surface of one underlying: strike × expiry, from the option chain.
// Each cell is read from the out-of-the-money contract (put below the spot, call above): that side trades more and
// its price carries less intrinsic value, so its implied volatility is the more reliable of the two.
import { impliedVol, type Kind } from "./bs";

export type ChainRow = { type: Kind; k: number; exp: string; days: number; close: number; vol: number; bid: number; ask: number };
export type SurfaceCell = { iv: number; kind: Kind; price: number; /** priced from the order book because nothing traded today */ quoted: boolean };
export type Surface = {
  strikes: number[]; expiries: { exp: string; days: number; /** volatility at the spot price, read between the two strikes around it (or at the nearest strike) */ atm: number | null; atmStrike: number | null; /** IV at 90% of the spot minus IV at 110%, each read between the strikes around it */ skew: number | null; n: number }[];
  cells: (SurfaceCell | null)[][]; /** cells[strike][expiry] */ min: number; max: number; n: number;
};
/** The price a contract is valued at: today's closing price when it traded, else the middle of a two-sided book. */
export const markOf = (o: Pick<ChainRow, "close" | "vol" | "bid" | "ask">) => (o.vol > 0 && o.close > 0 ? { price: o.close, quoted: false } : o.bid > 0 && o.ask > 0 ? { price: (o.bid + o.ask) / 2, quoted: true } : null);

export function volSurface(rows: ChainRow[], S: number, r: number): Surface {
  const empty: Surface = { strikes: [], expiries: [], cells: [], min: 0, max: 0, n: 0 };
  if (!(S > 0)) return empty;
  const exps = [...new Map(rows.map((o) => [o.exp, o.days])).entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const strikes = [...new Set(rows.map((o) => o.k))].sort((a, b) => a - b);
  const at = new Map(rows.map((o) => [`${o.exp}|${o.k}|${o.type}`, o]));
  const ivOf = (o: ChainRow | undefined): SurfaceCell | null => {
    const m = o && markOf(o); if (!o || !m) return null;
    const iv = impliedVol(m.price, { S, K: o.k, T: Math.max(o.days, 0.5) / 365, r, kind: o.type });
    // the solver's own limits (0.01% and 500%) mean "no answer", not a volatility
    return iv == null || iv <= 0.0002 || iv >= 4.99 ? null : { iv, kind: o.type, price: m.price, quoted: m.quoted };
  };
  const cells = strikes.map((k) => exps.map(([exp]) => {
    const otm: Kind = k >= S ? "call" : "put", itm: Kind = otm === "call" ? "put" : "call";
    return ivOf(at.get(`${exp}|${k}|${otm}`)) ?? ivOf(at.get(`${exp}|${k}|${itm}`));
  }));
  const col = (j: number) => strikes.map((k, i) => ({ k, c: cells[i][j] })).filter((x): x is { k: number; c: SurfaceCell } => !!x.c);
  const near = (xs: { k: number; c: SurfaceCell }[], target: number, tol: number) => { const b = xs.reduce<{ k: number; c: SurfaceCell } | null>((a, x) => (!a || Math.abs(x.k - target) < Math.abs(a.k - target) ? x : a), null); return b && Math.abs(b.k - target) / S <= tol ? b : null; };
  // volatility at a price between two listed strikes: a straight line between them, when they are not far apart
  const interp = (xs: { k: number; c: SurfaceCell }[], target: number) => {
    const lo = [...xs].reverse().find((x) => x.k <= target), hi = xs.find((x) => x.k >= target); if (!lo || !hi) return null;
    if (lo.k === hi.k) return lo.c.iv; if ((hi.k - lo.k) / S > 0.25) return null;
    return lo.c.iv + ((hi.c.iv - lo.c.iv) * (target - lo.k)) / (hi.k - lo.k);
  };
  const expiries = exps.map(([exp, days], j) => {
    const xs = col(j); const a = near(xs, S, 0.08), lo = interp(xs, S * 0.9), hi = interp(xs, S * 1.1);
    return { exp, days, atm: interp(xs, S) ?? a?.c.iv ?? null, atmStrike: a?.k ?? null, skew: lo != null && hi != null ? lo - hi : null, n: xs.length };
  });
  const all = cells.flat().filter((c): c is SurfaceCell => !!c).map((c) => c.iv);
  // strikes and expiries without a single readable contract only add empty rows and columns
  const keepK = strikes.map((_, i) => cells[i].some(Boolean)), keepE = expiries.map((e) => e.n > 0);
  return { strikes: strikes.filter((_, i) => keepK[i]), expiries: expiries.filter((_, j) => keepE[j]), cells: cells.filter((_, i) => keepK[i]).map((row) => row.filter((_, j) => keepE[j])),
    min: all.length ? Math.min(...all) : 0, max: all.length ? Math.max(...all) : 0, n: all.length };
}
