// Backtester. Signals come from a script run (lib/script/lang); a signal recorded on bar i's close is
// filled at bar i+1's open, never on the bar that produced it (no look-ahead).
// Market rules (spec §7): Tehran exchange — long only, fees and sell tax, daily price limit with
// buy/sell queues (an order cannot fill on a bar locked at the limit), T+2 settlement of sale proceeds,
// whole shares. Crypto — maker/taker fee, shorting, leverage and funding. Every fill is capped at a share
// of the bar's real volume; the rest waits for the next bar (partial fills).
import type { Candle } from "../market/types";
import type { Signal } from "../script/lang";

export type Rules = {
  market: "tse" | "crypto" | "irt";
  buyFee: number; sellFee: number;      // fractions, e.g. 0.003712
  slippage: number;                      // fraction of price, against us
  short: boolean; leverage: number;      // leverage 1 = none
  priceLimit: number;                    // daily range as fraction (tse), 0 = none
  settlement: number;                    // bars until sale proceeds can be reused
  wholeUnits: boolean;
  volumeCap: number;                     // max fraction of a bar's volume we may take, 0 = no cap
  fundingPerDay: number;                 // fraction of position value charged per day (crypto perpetuals), longs pay when > 0
};
export const RULES: Record<Rules["market"], Rules> = {
  // TSE: buy 0.3712%, sell 0.88% (incl. 0.5% sell tax); ±5% default daily range; T+2
  tse: { market: "tse", buyFee: 0.003712, sellFee: 0.0088, slippage: 0.001, short: false, leverage: 1, priceLimit: 0.05, settlement: 2, wholeUnits: true, volumeCap: 0.1, fundingPerDay: 0 },
  crypto: { market: "crypto", buyFee: 0.001, sellFee: 0.001, slippage: 0.0005, short: true, leverage: 1, priceLimit: 0, settlement: 0, wholeUnits: false, volumeCap: 0.05, fundingPerDay: 0 },
  // Iranian exchanges, gold coin, free-market FX: long only, fee per side
  irt: { market: "irt", buyFee: 0.0025, sellFee: 0.0025, slippage: 0.002, short: false, leverage: 1, priceLimit: 0, settlement: 0, wholeUnits: false, volumeCap: 0, fundingPerDay: 0 },
};

export type Trade = { side: "long" | "short"; entryBar: number; entryT: number; entryPrice: number; exitBar: number | null; exitT: number | null; exitPrice: number | null;
  qty: number; fees: number; pnl: number; pnlPct: number; bars: number; label: string };
export type BtOpts = { capital: number; size: number /* fraction of equity per entry, 0..1 */; rules: Rules; from?: number; to?: number; periodsPerYear: number; riskFree?: number /* annual */ };
export type Stats = {
  totalReturn: number; cagr: number; maxDrawdown: number; maxDdBars: number; sharpe: number; sortino: number; volatility: number;
  trades: number; winRate: number; avgWin: number; avgLoss: number; expectancy: number; profitFactor: number; exposure: number;
  fees: number; buyHold: number; blocked: number; partial: number; liquidated: boolean; finalEquity: number;
};
export type BtResult = { equity: number[]; t: number[]; drawdown: number[]; trades: Trade[]; stats: Stats; notes: string[] };

/** Bar locked at the upper (buy queue) or lower (sell queue) price limit: one price all day at the limit. */
export function lockedAt(c: Candle, prevClose: number, limit: number): "up" | "down" | null {
  if (!limit || !prevClose || c.h !== c.l) return null;
  const tol = prevClose * 0.002;
  if (c.c >= prevClose * (1 + limit) - tol) return "up";
  if (c.c <= prevClose * (1 - limit) + tol) return "down";
  return null;
}

export function backtest(candles: Candle[], signals: Signal[], o: BtOpts): BtResult {
  const R = o.rules; const n = candles.length; const from = Math.max(1, o.from ?? 1), to = Math.min(n, o.to ?? n);
  const notes: string[] = [];
  let cash = o.capital, qty = 0, liquidated = false, fees = 0, blocked = 0, partial = 0, exposed = 0;
  const unsettled: { at: number; amount: number }[] = [];
  const trades: Trade[] = []; let open: Trade | null = null;
  const equity: number[] = [], ts: number[] = [];
  // the target position each signal asks for: +1 long, -1 short, 0 flat
  const bySignalBar = new Map<number, Signal>();
  for (const s of signals) bySignalBar.set(s.bar, s); // the last signal on a bar wins
  let want: { dir: 1 | -1 | 0; label: string } | null = null;
  const value = (price: number) => cash + unsettled.reduce((a, u) => a + u.amount, 0) + qty * price;
  const available = (bar: number) => {
    for (let k = unsettled.length - 1; k >= 0; k--) if (unsettled[k].at <= bar) { cash += unsettled[k].amount; unsettled.splice(k, 1); }
    return cash;
  };
  const round = (q: number) => (R.wholeUnits ? Math.floor(q) : Math.floor(q * 1e8) / 1e8);

  for (let i = from; i < to; i++) {
    const c = candles[i], prev = candles[i - 1];
    // signal from the previous bar's close becomes the target; a newer signal replaces an unfilled one
    const s = bySignalBar.get(i - 1);
    if (s) want = { dir: s.kind === "buy" ? 1 : s.kind === "sell" ? (R.short ? -1 : 0) : 0, label: s.label };
    if (want && !liquidated) {
      const lock = lockedAt(c, prev.c, R.priceLimit);
      const target = want.dir;
      const cur = Math.sign(qty);
      // close the opposite or unwanted side first
      if (cur !== 0 && cur !== target) {
        if ((cur > 0 && lock === "down") || (cur < 0 && lock === "up")) { blocked++; }
        else {
          const cap = R.volumeCap ? R.volumeCap * c.v : Infinity; const q = Math.min(Math.abs(qty), cap);
          if (q < Math.abs(qty)) partial++;
          const px = cur > 0 ? c.o * (1 - R.slippage) : c.o * (1 + R.slippage);
          const fee = q * px * (cur > 0 ? R.sellFee : R.buyFee); fees += fee;
          const proceeds = cur > 0 ? q * px - fee : -(q * px) - fee;
          if (R.settlement && cur > 0) unsettled.push({ at: i + R.settlement, amount: proceeds }); else cash += proceeds;
          if (open) {
            open.fees += fee;
            open.pnl += (cur > 0 ? px - open.entryPrice : open.entryPrice - px) * q - fee;
            if (q >= Math.abs(qty)) { open.exitBar = i; open.exitT = c.t; open.exitPrice = px; open.bars = i - open.entryBar; open.pnlPct = (open.pnl / (open.entryPrice * open.qty)) * 100; trades.push(open); open = null; }
          }
          qty -= cur * q;
        }
      }
      // open the wanted side
      if (target !== 0 && Math.sign(qty) === 0 && !(target > 0 && lock === "up") && !(target < 0 && lock === "down")) {
        const eq = value(c.o); const free = available(i);
        const budget = Math.min(free, eq * o.size) * R.leverage;
        const px = target > 0 ? c.o * (1 + R.slippage) : c.o * (1 - R.slippage);
        const fee1 = target > 0 ? R.buyFee : R.sellFee;
        let q = round(budget / (px * (1 + fee1)));
        const cap = R.volumeCap ? round(R.volumeCap * c.v) : Infinity; if (q > cap) { q = cap; partial++; }
        if (q > 0) {
          const fee = q * px * fee1; fees += fee;
          cash -= target > 0 ? q * px + fee : -(q * px) + fee;
          qty = target * q;
          open = { side: target > 0 ? "long" : "short", entryBar: i, entryT: c.t, entryPrice: px, exitBar: null, exitT: null, exitPrice: null, qty: q, fees: fee, pnl: -fee, pnlPct: 0, bars: 0, label: want.label };
          want = null;
        }
      } else if (target !== 0 && Math.sign(qty) === 0) blocked++;
      else if (Math.sign(qty) === target) want = null;
    }
    // funding on open crypto positions, charged per bar
    if (R.fundingPerDay && qty) { const f = Math.abs(qty) * c.c * R.fundingPerDay * ((c.t - prev.t) / 86400); cash -= qty > 0 ? f : -f; fees += Math.abs(f); }
    if (qty) exposed++;
    const eq = value(c.c);
    if (eq <= 0 && !liquidated) { liquidated = true; notes.push(`حساب در کندل ${i} صفر شد (لیکویید)`); qty = 0; cash = 0; unsettled.length = 0; if (open) { open.exitBar = i; open.exitT = c.t; open.exitPrice = c.c; trades.push(open); open = null; } }
    equity.push(liquidated ? 0 : eq); ts.push(c.t);
  }
  if (open) { // mark the open position to the last close, kept as an open trade
    const last = candles[to - 1]; const px = last.c;
    open.pnl += (open.side === "long" ? px - open.entryPrice : open.entryPrice - px) * open.qty; open.pnlPct = (open.pnl / (open.entryPrice * open.qty)) * 100; open.bars = to - 1 - open.entryBar;
    trades.push(open);
  }
  const start = candles[from - 1]?.c ?? candles[0].c, end = candles[to - 1].c;
  const bh = (end * (1 - R.sellFee)) / (start * (1 + R.buyFee)) - 1;
  if (blocked) notes.push(`${blocked} بار سفارش به‌خاطر صف یا قفل دامنه پر نشد`);
  if (partial) notes.push(`${partial} بار سفارش به‌خاطر سقف سهم از حجم معامله ناقص پر شد`);
  return { equity, t: ts, drawdown: drawdown(equity), trades, stats: stats(equity, ts, trades, o, { fees, buyHold: bh, blocked, partial, liquidated, exposure: equity.length ? exposed / equity.length : 0 }), notes };
}

export function drawdown(eq: number[]) {
  let peak = -Infinity; return eq.map((v) => { peak = Math.max(peak, v); return peak > 0 ? v / peak - 1 : 0; });
}

export function stats(eq: number[], ts: number[], trades: Trade[], o: Pick<BtOpts, "capital" | "periodsPerYear" | "riskFree">,
  x: { fees: number; buyHold: number; blocked: number; partial: number; liquidated: boolean; exposure: number }): Stats {
  const final = eq.length ? eq[eq.length - 1] : o.capital;
  const rets: number[] = []; let prev = o.capital;
  for (const v of eq) { rets.push(prev > 0 ? v / prev - 1 : 0); prev = v; }
  const mean = rets.reduce((a, b) => a + b, 0) / Math.max(1, rets.length);
  const rf = (o.riskFree ?? 0) / o.periodsPerYear;
  const sd = Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / Math.max(1, rets.length - 1));
  const dd = Math.sqrt(rets.reduce((a, r) => a + Math.min(0, r - rf) ** 2, 0) / Math.max(1, rets.length));
  const years = ts.length > 1 ? (ts[ts.length - 1] - ts[0]) / (365.25 * 86400) : 0;
  const total = final / o.capital - 1;
  let mdd = 0, ddBars = 0, peakIdx = 0, peak = -Infinity;
  eq.forEach((v, i) => { if (v > peak) { peak = v; peakIdx = i; } const d = peak > 0 ? v / peak - 1 : 0; if (d < mdd) mdd = d; if (d < 0) ddBars = Math.max(ddBars, i - peakIdx); });
  const closed = trades.filter((t) => t.exitBar != null);
  const wins = closed.filter((t) => t.pnl > 0), losses = closed.filter((t) => t.pnl <= 0);
  const gp = wins.reduce((a, t) => a + t.pnl, 0), gl = -losses.reduce((a, t) => a + t.pnl, 0);
  const avg = (a: Trade[]) => (a.length ? a.reduce((s, t) => s + t.pnlPct, 0) / a.length : 0);
  return {
    totalReturn: total * 100, cagr: years > 0.05 && final > 0 ? ((final / o.capital) ** (1 / years) - 1) * 100 : NaN,
    maxDrawdown: mdd * 100, maxDdBars: ddBars,
    sharpe: sd > 0 ? ((mean - rf) / sd) * Math.sqrt(o.periodsPerYear) : 0, sortino: dd > 0 ? ((mean - rf) / dd) * Math.sqrt(o.periodsPerYear) : 0,
    volatility: sd * Math.sqrt(o.periodsPerYear) * 100,
    trades: closed.length, winRate: closed.length ? (wins.length / closed.length) * 100 : 0, avgWin: avg(wins), avgLoss: avg(losses),
    expectancy: avg(closed), profitFactor: gl > 0 ? gp / gl : gp > 0 ? Infinity : 0, exposure: x.exposure * 100,
    fees: x.fees, buyHold: x.buyHold * 100, blocked: x.blocked, partial: x.partial, liquidated: x.liquidated, finalEquity: final,
  };
}

/** Bars per year for annualising: the Tehran exchange trades ~240 days, 24×7 markets every day. */
export function periodsPerYear(tfSec: number, market: Rules["market"]) {
  if (tfSec >= 86400) return market === "tse" ? (tfSec >= 604800 ? 48 : 240) : 365 * 86400 / tfSec;
  return (market === "tse" ? 240 * 3.5 * 3600 : 365 * 86400) / tfSec;
}

/** Equity in dollars for toman-priced instruments, using the free-market dollar on each bar's date. */
export function inDollars(eq: number[], ts: number[], usd: Candle[]): number[] {
  let j = 0; return eq.map((v, i) => {
    while (j + 1 < usd.length && usd[j + 1].t <= ts[i]) j++;
    const r = usd[j] && usd[j].t <= ts[i] ? usd[j].c : NaN; return r ? v / r : NaN;
  });
}
