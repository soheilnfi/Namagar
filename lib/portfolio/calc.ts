// Portfolio math (spec §11). Pure and tested.
// Transaction kinds: buy, sell, dividend (cash income), bonus (free shares from a capital increase: qty at zero cost),
// mark (the current price of a manual asset such as a deposit, property or physical coin without a feed).
export type Side = "buy" | "sell" | "dividend" | "bonus" | "mark";
export type Tx = { id: string; symbol: string; side: Side; qty: number; price: number; fee: number; at: number; note?: string;
  tax?: number; tags?: string[]; strategy?: string; reason?: string; chart?: string; paid?: boolean };
export type Position = { symbol: string; qty: number; avgCost: number; cost: number; realized: number; fees: number; income: number };
export type Method = "avg" | "fifo";
export const isManual = (s: string) => s.startsWith("M:");

/** Replays transactions in time order. Average cost or first-in-first-out lots. */
export function positions(txs: Tx[], method: Method = "avg"): Map<string, Position> {
  const out = new Map<string, Position>(); const lots = new Map<string, { qty: number; cost: number }[]>();
  for (const t of [...txs].sort((a, b) => a.at - b.at || order(a) - order(b))) {
    const p = out.get(t.symbol) ?? { symbol: t.symbol, qty: 0, avgCost: 0, cost: 0, realized: 0, fees: 0, income: 0 };
    const L = lots.get(t.symbol) ?? []; lots.set(t.symbol, L);
    const tax = t.tax ?? 0;
    if (t.side === "mark") { out.set(t.symbol, p); continue; }
    p.fees += t.fee + tax;
    if (t.side === "dividend") { if (t.paid !== false) p.income += t.qty * t.price - t.fee - tax; }
    else if (t.side === "bonus") { p.qty += t.qty; L.push({ qty: t.qty, cost: 0 }); }
    else if (t.side === "buy") { const c = t.qty * t.price + t.fee + tax; p.qty += t.qty; L.push({ qty: t.qty, cost: c / t.qty }); p.cost += c; }
    else {
      const q = Math.min(t.qty, p.qty); let basis = 0;
      if (method === "fifo") { let left = q; while (left > 1e-12 && L.length) { const l = L[0]; const take = Math.min(left, l.qty); basis += take * l.cost; l.qty -= take; left -= take; if (l.qty < 1e-12) L.shift(); } }
      else { basis = q * (p.qty ? p.cost / p.qty : 0); scaleLots(L, p.qty ? (p.qty - q) / p.qty : 0); }
      p.realized += q * t.price - t.fee - tax - basis; p.qty -= q; p.cost -= basis;
    }
    if (method === "fifo") p.cost = L.reduce((a, l) => a + l.qty * l.cost, 0);
    if (p.qty < 1e-12) { p.qty = 0; p.cost = 0; L.length = 0; }
    p.avgCost = p.qty ? p.cost / p.qty : 0;
    out.set(t.symbol, p);
  }
  return out;
}
const order = (t: Tx) => (t.side === "buy" || t.side === "bonus" ? 0 : t.side === "sell" ? 1 : 2);
function scaleLots(L: { qty: number }[], k: number) { for (const l of L) l.qty *= k; }

/** Quantity held of a symbol just before time `at` (to validate a sell). */
export function heldAt(txs: Tx[], symbol: string, at: number) {
  return txs.filter((t) => t.symbol === symbol && t.at <= at).reduce((q, t) => q + (t.side === "buy" || t.side === "bonus" ? t.qty : t.side === "sell" ? -t.qty : 0), 0);
}
/** Latest manual price of a manual asset (mark, else last buy/sell price). */
export function manualPrice(txs: Tx[], symbol: string) {
  const xs = txs.filter((t) => t.symbol === symbol && (t.side === "mark" || t.side === "buy" || t.side === "sell")).sort((a, b) => b.at - a.at);
  return xs[0]?.price;
}

/** CSV cell safe from spreadsheet formula injection. */
export function csvCell(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// ---------- returns ----------
export type Point = { t: number; value: number; flow: number }; // value at end of day; flow = money put in that day (sells and income negative)
/** Time-weighted return: chains daily returns, removing the effect of deposits and withdrawals. Returns the cumulative curve. */
export function twrCurve(pts: Point[]) {
  const out: { t: number; r: number }[] = []; let acc = 1;
  for (let i = 0; i < pts.length; i++) {
    const prev = i ? pts[i - 1].value : 0; const p = pts[i];
    if (prev > 0) { const r = (p.value - p.flow) / prev; if (Number.isFinite(r) && r > 0) acc *= r; }
    out.push({ t: p.t, r: (acc - 1) * 100 });
  }
  return out;
}
/** Internal rate of return (annual) for dated cash flows from the investor's side: negative = paid in. */
export function xirr(flows: { t: number; amount: number }[]): number | null {
  if (flows.length < 2 || !flows.some((f) => f.amount > 0) || !flows.some((f) => f.amount < 0)) return null;
  const t0 = flows[0].t; const yrs = (t: number) => (t - t0) / (365.25 * 86400);
  const f = (r: number) => flows.reduce((a, x) => a + x.amount / Math.pow(1 + r, yrs(x.t)), 0);
  let lo = -0.9999, hi = 100; if (f(lo) * f(hi) > 0) return null;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid; if (hi - lo < 1e-9) break; }
  return ((lo + hi) / 2) * 100;
}
/** Money-weighted flows from transactions (toman) plus the current value as a final inflow. */
export function mwrFlows(txs: Tx[], fx: (t: Tx) => number, now: number, value: number) {
  const fl = [...txs].filter((t) => t.side === "buy" || t.side === "sell" || (t.side === "dividend" && t.paid !== false)).sort((a, b) => a.at - b.at).map((t) => {
    const amt = (t.qty * t.price) * fx(t); const costs = (t.fee + (t.tax ?? 0)) * fx(t);
    return { t: t.at, amount: t.side === "buy" ? -(amt + costs) : amt - costs };
  });
  fl.push({ t: now, amount: value }); return fl;
}

// ---------- risk ----------
export const dailyReturns = (vals: number[]) => vals.slice(1).map((v, i) => (vals[i] > 0 ? v / vals[i] - 1 : 0));
const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / (x.length || 1);
const sd = (x: number[]) => { const m = mean(x); return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, x.length - 1)); };
export function maxDrawdown(curve: number[]) { let peak = -Infinity, dd = 0; for (const v of curve) { peak = Math.max(peak, v); if (peak > 0) dd = Math.min(dd, v / peak - 1); } return dd * 100; }
export function volatility(r: number[], perYear = 252) { return r.length > 2 ? sd(r) * Math.sqrt(perYear) * 100 : null; }
export function beta(r: number[], m: number[]) { const n = Math.min(r.length, m.length); if (n < 10) return null; const a = r.slice(-n), b = m.slice(-n); const mb = mean(b), ma = mean(a);
  const cov = a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0) / (n - 1); const vb = sd(b) ** 2; return vb ? cov / vb : null; }
export function correlation(a: number[], b: number[]) { const n = Math.min(a.length, b.length); if (n < 10) return null; const x = a.slice(-n), y = b.slice(-n); const sx = sd(x), sy = sd(y); if (!sx || !sy) return null;
  const mx = mean(x), my = mean(y); return x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0) / (n - 1) / sx / sy; }
/** One-day historical value at risk at 95% as a positive percent of the portfolio. */
export function var95(r: number[]) { if (r.length < 20) return null; const s = [...r].sort((a, b) => a - b); return -s[Math.floor(s.length * 0.05)] * 100; }
/** Concentration: Herfindahl index (0–10000) and largest weight. */
export function concentration(weights: number[]) { const w = weights.filter((x) => x > 0); return { hhi: w.reduce((a, x) => a + x * x, 0), top: Math.max(0, ...w) }; }

// ---------- planning ----------
/** Trades to reach target weights (percent) at current prices; cash added is optional. */
export function rebalance(rows: { symbol: string; value: number; price: number }[], targets: Record<string, number>, addCash = 0) {
  const total = rows.reduce((a, r) => a + r.value, 0) + addCash;
  const syms = new Set([...rows.map((r) => r.symbol), ...Object.keys(targets)]);
  return [...syms].map((s) => {
    const r = rows.find((x) => x.symbol === s); const cur = r?.value ?? 0; const want = ((targets[s] ?? 0) / 100) * total;
    const diff = want - cur; const price = r?.price ?? NaN;
    return { symbol: s, currentPct: total ? (cur / total) * 100 : 0, targetPct: targets[s] ?? 0, amount: diff, qty: Number.isFinite(price) && price > 0 ? diff / price : null };
  }).filter((x) => Math.abs(x.amount) > total * 0.0005).sort((a, b) => a.amount - b.amount);
}
/** New weights after a hypothetical trade (value in toman; negative = sell). */
export function whatIf(rows: { symbol: string; value: number }[], symbol: string, amount: number) {
  const m = new Map(rows.map((r) => [r.symbol, r.value])); m.set(symbol, Math.max(0, (m.get(symbol) ?? 0) + amount));
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  return [...m.entries()].map(([s, v]) => ({ symbol: s, value: v, pct: total ? (v / total) * 100 : 0 })).sort((a, b) => b.pct - a.pct);
}

// ---------- journal and behaviour ----------
export type Trip = { symbol: string; open: number; close: number; qty: number; pnl: number; pnlPct: number; days: number; strategy?: string; tags: string[] };
/** Closed round trips (FIFO matching of sells to buys), for behaviour statistics. */
export function roundTrips(txs: Tx[]): Trip[] {
  const lots = new Map<string, { qty: number; price: number; at: number; fee: number; strategy?: string; tags: string[] }[]>(); const out: Trip[] = [];
  for (const t of [...txs].sort((a, b) => a.at - b.at || order(a) - order(b))) {
    const L = lots.get(t.symbol) ?? []; lots.set(t.symbol, L);
    if (t.side === "buy") L.push({ qty: t.qty, price: t.price, at: t.at, fee: (t.fee + (t.tax ?? 0)) / t.qty, strategy: t.strategy, tags: t.tags ?? [] });
    else if (t.side === "bonus") L.push({ qty: t.qty, price: 0, at: t.at, fee: 0, tags: [] });
    else if (t.side === "sell") {
      let left = t.qty; const sellFee = (t.fee + (t.tax ?? 0)) / t.qty;
      while (left > 1e-12 && L.length) {
        const l = L[0]; const q = Math.min(left, l.qty); const cost = q * (l.price + l.fee); const pnl = q * (t.price - sellFee) - cost;
        out.push({ symbol: t.symbol, open: l.at, close: t.at, qty: q, pnl, pnlPct: cost ? (pnl / cost) * 100 : 0, days: (t.at - l.at) / 86400, strategy: t.strategy ?? l.strategy, tags: [...new Set([...l.tags, ...(t.tags ?? [])])] });
        l.qty -= q; left -= q; if (l.qty < 1e-12) L.shift();
      }
    }
  }
  return out;
}
const WD = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];
export function behaviour(trips: Trip[], fx = (_s: string) => 1) {
  const group = (key: (t: Trip) => string) => {
    const m = new Map<string, Trip[]>(); for (const t of trips) { const k = key(t); m.set(k, [...(m.get(k) ?? []), t]); }
    return [...m.entries()].map(([k, xs]) => ({ key: k, n: xs.length, win: (xs.filter((x) => x.pnl > 0).length / xs.length) * 100, pnl: xs.reduce((a, x) => a + x.pnl * fx(x.symbol), 0), avgPct: mean(xs.map((x) => x.pnlPct)) }));
  };
  const wins = trips.filter((t) => t.pnl > 0), losses = trips.filter((t) => t.pnl <= 0);
  const tehran = (t: number) => new Date((t + 3.5 * 3600) * 1000);
  return {
    n: trips.length, winRate: trips.length ? (wins.length / trips.length) * 100 : null,
    avgWinPct: wins.length ? mean(wins.map((x) => x.pnlPct)) : null, avgLossPct: losses.length ? mean(losses.map((x) => x.pnlPct)) : null,
    profitFactor: losses.length ? wins.reduce((a, x) => a + x.pnl * fx(x.symbol), 0) / Math.abs(losses.reduce((a, x) => a + x.pnl * fx(x.symbol), 0) || 1) : null,
    avgDaysWin: wins.length ? mean(wins.map((x) => x.days)) : null, avgDaysLoss: losses.length ? mean(losses.map((x) => x.days)) : null,
    byStrategy: group((t) => t.strategy || "بدون استراتژی"), byTag: trips.some((t) => t.tags.length) ? group((t) => t.tags[0] ?? "بدون برچسب") : [],
    byWeekday: group((t) => WD[tehran(t.open).getUTCDay()]), byHour: group((t) => `${String(tehran(t.open).getUTCHours()).padStart(2, "0")}:00`),
    byHolding: group((t) => (t.days < 1 ? "کمتر از ۱ روز" : t.days < 7 ? "۱ تا ۷ روز" : t.days < 30 ? "۱ هفته تا ۱ ماه" : t.days < 180 ? "۱ تا ۶ ماه" : "بیش از ۶ ماه")),
  };
}
/** Monthly returns from a TWR curve (Tehran-agnostic UTC months). */
export function monthly(curve: { t: number; r: number }[]) {
  const out: { month: string; pct: number }[] = []; let prevEnd = 1, key = "", last = 1;
  for (const p of curve) { const d = new Date(p.t * 1000); const k = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    if (k !== key) { if (key) out.push({ month: key, pct: (last / prevEnd - 1) * 100 }); prevEnd = key ? last : 1 + p.r / 100; key = k; } last = 1 + p.r / 100; }
  if (key) out.push({ month: key, pct: (last / prevEnd - 1) * 100 });
  return out;
}
