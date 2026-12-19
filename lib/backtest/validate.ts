// One backtest job, start to end, as a pure function: the worker thread calls it with data already
// fetched, so the job itself has no network or database access. Validation tools (spec §7): parameter
// optimisation, out-of-sample hold-out, walk-forward, Monte Carlo on trades, overfitting warnings, and a
// multi-symbol portfolio with periodic rebalancing.
import type { Candle, Timeframe } from "../market/types";
import { TF_SECONDS } from "../market/types";
import { compile, run, type Program, type Signal } from "../script/lang";
import { backtest, periodsPerYear, inDollars, drawdown, stats as statsOf, RULES, type Rules, type Stats, type Trade } from "./engine";

export type Metric = "sharpe" | "totalReturn" | "profitFactor" | "maxDrawdown" | "sortino";
export type GridParam = { title: string; from: number; to: number; step: number };
export type BtRequest = {
  code: string; symbol: string; tf: Timeframe; inputs: Record<string, number | boolean>;
  capital: number; size: number; market: Rules["market"]; rules?: Partial<Rules>; riskFree?: number;
  mode: "single" | "optimize" | "walkforward" | "portfolio";
  grid?: GridParam[]; metric?: Metric; oosFraction?: number; folds?: number; monteCarlo?: boolean;
  symbols?: string[]; rebalance?: number;
};
export type BtData = { candles: Record<string, Candle[]>; others: Record<string, Candle[]>; usd?: Candle[] };
export type Limits = { maxCombos: number; maxSteps: number };
type Run = { equity: number[]; t: number[]; drawdown: number[]; equityUsd?: number[]; trades: Trade[]; stats: Stats; notes: string[] };
export type BtOutput = {
  main: Run; inputs: { title: string; def: number | boolean }[];
  optimize?: { rows: { params: Record<string, number>; stats: Stats }[]; tested: number; best: Record<string, number> };
  oos?: { splitT: number; inSample: Stats; outSample: Stats; params: Record<string, number> };
  walkforward?: { folds: { fromT: number; toT: number; params: Record<string, number>; inSample: Stats; outSample: Stats }[]; efficiency: number; equity: number[]; t: number[] };
  monteCarlo?: { runs: number; p5: number; p50: number; p95: number; ddP50: number; ddP95: number; lossProb: number };
  portfolio?: { symbols: { symbol: string; stats: Stats }[]; equity: number[]; t: number[]; stats: Stats };
  warnings: string[];
};

const better = (m: Metric, a: Stats, b: Stats) => (m === "maxDrawdown" ? a.maxDrawdown > b.maxDrawdown : (a[m] as number) > (b[m] as number));
const score = (m: Metric, s: Stats) => (m === "maxDrawdown" ? s.maxDrawdown : Number.isFinite(s[m] as number) ? (s[m] as number) : 1e9);

export function combos(grid: GridParam[], max: number): Record<string, number>[] {
  let out: Record<string, number>[] = [{}];
  for (const g of grid) {
    if (!(g.step > 0) || g.to < g.from) throw new Error(`بازه‌ی «${g.title}» نامعتبر است`);
    const vals: number[] = []; for (let v = g.from; v <= g.to + 1e-9 && vals.length <= max; v += g.step) vals.push(Math.round(v * 1e6) / 1e6);
    out = out.flatMap((o) => vals.map((v) => ({ ...o, [g.title]: v })));
    if (out.length > max) throw new Error(`ترکیب پارامترها ${out.length.toLocaleString("fa-IR")} است؛ سقف اشتراک شما ${max.toLocaleString("fa-IR")} است`);
  }
  return out;
}

/** Deterministic PRNG so the same job gives the same Monte Carlo numbers. */
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function monteCarlo(trades: Trade[], equity: number[], from: number, capital: number, runs = 1000) {
  const closed = trades.filter((t) => t.exitBar != null);
  const r = closed.map((t) => { const e = equity[t.entryBar - from - 1] ?? capital; return e > 0 ? t.pnl / e : 0; });
  if (r.length < 5) return null;
  const rnd = mulberry32(42); const finals: number[] = [], dds: number[] = [];
  for (let k = 0; k < runs; k++) {
    let eq = 1, peak = 1, mdd = 0;
    for (let i = 0; i < r.length; i++) { eq *= 1 + r[Math.floor(rnd() * r.length)]; peak = Math.max(peak, eq); mdd = Math.min(mdd, eq / peak - 1); if (eq <= 0) { eq = 0; mdd = -1; break; } }
    finals.push((eq - 1) * 100); dds.push(mdd * 100);
  }
  finals.sort((a, b) => a - b); dds.sort((a, b) => a - b);
  const q = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor(p * a.length))];
  return { runs, p5: q(finals, 0.05), p50: q(finals, 0.5), p95: q(finals, 0.95), ddP50: q(dds, 0.5), ddP95: q(dds, 0.05), lossProb: (finals.filter((x) => x < 0).length / runs) * 100 };
}

const thin = <T>(a: T[], max = 1500): T[] => { if (a.length <= max) return a; const k = a.length / max; return Array.from({ length: max }, (_, i) => a[Math.floor(i * k)]).concat(a.length ? [a[a.length - 1]] : []); };

export function runJob(req: BtRequest, data: BtData, lim: Limits): BtOutput {
  const prog: Program = compile(req.code);
  if (!prog.isStrategy) throw new Error("این اسکریپت سیگنال معامله ندارد؛ برای بک‌تست از buy، sell یا exit استفاده کنید");
  const rules: Rules = { ...RULES[req.market], ...(req.rules ?? {}) };
  if (rules.market === "tse" || rules.market === "irt") { rules.short = false; rules.leverage = 1; }
  rules.leverage = Math.max(1, Math.min(10, rules.leverage));
  const candles = data.candles[req.symbol]; if (!candles?.length) throw new Error("دیتای نماد در دسترس نیست");
  const ppy = periodsPerYear(TF_SECONDS[req.tf], req.market);
  const warnings: string[] = [];
  const memo = new Map<string, { signals: Signal[]; inputs: { title: string; def: number | boolean }[] }>();
  const signalsFor = (c: Candle[], params: Record<string, number | boolean>, key = "") => {
    const k = key + JSON.stringify(params); let m = memo.get(k);
    if (!m) { const r = run(prog, c, { inputs: params, maxSteps: lim.maxSteps, others: data.others }); m = { signals: r.signals, inputs: r.inputs.map((i) => ({ title: i.title, def: i.def })) }; if (memo.size < 2000) memo.set(k, m); }
    return m;
  };
  const bt = (c: Candle[], s: Signal[], from?: number, to?: number) => backtest(c, s, { capital: req.capital, size: req.size, rules, from, to, periodsPerYear: ppy, riskFree: req.riskFree });

  const base = signalsFor(candles, req.inputs);
  const full = bt(candles, base.signals);
  const main: Run = { ...full };
  if (data.usd && (req.market === "tse" || req.market === "irt")) main.equityUsd = inDollars(full.equity, full.t, data.usd);
  const out: BtOutput = { main, inputs: base.inputs, warnings };

  if (req.mode === "optimize" || req.mode === "walkforward") {
    const grid = (req.grid ?? []).filter((g) => base.inputs.some((i) => i.title === g.title));
    if (!grid.length) throw new Error("برای بهینه‌سازی حداقل یک ورودی (input) با بازه لازم است");
    const all = combos(grid, lim.maxCombos); const metric = req.metric ?? "sharpe";
    const withParams = (p: Record<string, number>) => ({ ...req.inputs, ...p });
    if (req.mode === "optimize") {
      const split = Math.floor(candles.length * (1 - Math.min(0.5, Math.max(0, req.oosFraction ?? 0.3))));
      const rows = all.map((p) => ({ params: p, stats: bt(candles, signalsFor(candles, withParams(p)).signals, 1, split).stats }));
      rows.sort((a, b) => score(metric, b.stats) - score(metric, a.stats));
      const best = rows[0].params;
      out.optimize = { rows: rows.slice(0, 30), tested: rows.length, best };
      if (split < candles.length - 5) {
        const os = bt(candles, signalsFor(candles, withParams(best)).signals, split, candles.length).stats;
        out.oos = { splitT: candles[split].t, inSample: rows[0].stats, outSample: os, params: best };
        if (rows.length > 20 && rows[0].stats.sharpe > 0 && os.sharpe < rows[0].stats.sharpe * 0.5) warnings.push("نتیجه‌ی خارج از نمونه خیلی ضعیف‌تر از داخل نمونه است: احتمال بیش‌برازش بالاست");
      }
      for (const g of grid) { const v = best[g.title]; if (v === g.from || Math.abs(v - g.to) < g.step / 2) warnings.push(`بهترین «${g.title}» لبه‌ی بازه است؛ بازه را بزرگ‌تر کنید`); }
      if (rows.length > 100) warnings.push(`${rows.length.toLocaleString("fa-IR")} ترکیب آزموده شد؛ هر چه ترکیب بیشتر، شانس پیدا کردن نتیجه‌ی تصادفی خوب بیشتر`);
    } else {
      const k = Math.max(2, Math.min(8, req.folds ?? 4)); const seg = Math.floor((candles.length - 1) / (k + 1));
      if (seg < 30) throw new Error("دیتا برای آزمون پیش‌رونده کم است");
      const folds: NonNullable<BtOutput["walkforward"]>["folds"] = []; const chain: number[] = [], chainT: number[] = []; let eq = req.capital;
      let isSum = 0, osSum = 0;
      for (let f = 0; f < k; f++) {
        const a = 1 + f * seg, b = a + seg, c2 = Math.min(candles.length, b + seg);
        let best = all[0], bestS: Stats | null = null;
        for (const p of all) { const s = bt(candles, signalsFor(candles, withParams(p)).signals, a, b).stats; if (!bestS || better(metric, s, bestS)) { best = p; bestS = s; } }
        const os = bt(candles, signalsFor(candles, withParams(best)).signals, b, c2);
        folds.push({ fromT: candles[b].t, toT: candles[c2 - 1].t, params: best, inSample: bestS!, outSample: os.stats });
        for (let i = 0; i < os.equity.length; i++) { const prev = i ? os.equity[i - 1] : req.capital; chain.push((eq *= prev > 0 ? os.equity[i] / prev : 1)); chainT.push(os.t[i]); }
        isSum += bestS!.totalReturn / Math.max(1, b - a); osSum += os.stats.totalReturn / Math.max(1, c2 - b);
      }
      const eff = isSum > 0 ? osSum / isSum : 0;
      out.walkforward = { folds, efficiency: eff, equity: thin(chain), t: thin(chainT) };
      if (eff < 0.5) warnings.push("کارایی آزمون پیش‌رونده زیر ۵۰٪ است: پارامترهای بهینه در دوره‌ی بعد خوب کار نکرده‌اند");
    }
  }

  if (req.mode === "portfolio") {
    const syms = (req.symbols ?? []).slice(0, 10); if (syms.length < 2) throw new Error("برای پرتفوی حداقل دو نماد لازم است");
    const sleeves = syms.map((s) => { const c = data.candles[s]; if (!c?.length) throw new Error(`دیتای ${s} در دسترس نیست`); const r = bt(c, signalsFor(c, req.inputs, s).signals); return { symbol: s, r }; });
    const times = [...new Set(sleeves.flatMap((s) => s.r.t))].sort((a, b) => a - b);
    const rets = sleeves.map((s) => { const m = new Map<number, number>(); s.r.equity.forEach((v, i) => { const p = i ? s.r.equity[i - 1] : req.capital; m.set(s.r.t[i], p > 0 ? v / p - 1 : 0); }); return m; });
    const w = sleeves.map(() => 1 / sleeves.length); const reb = Math.max(0, Math.floor(req.rebalance ?? 0));
    let eq = req.capital; const peq: number[] = [];
    times.forEach((t, i) => {
      if (reb && i > 0 && i % reb === 0) w.fill(1 / sleeves.length);
      const grow = w.map((x, k) => x * (1 + (rets[k].get(t) ?? 0))); const tot = grow.reduce((a, b) => a + b, 0);
      eq *= tot; for (let k = 0; k < w.length; k++) w[k] = grow[k] / tot; peq.push(eq);
    });
    const allTrades = sleeves.flatMap((s) => s.r.trades);
    const ps = statsOf(peq, times, allTrades, { capital: req.capital, periodsPerYear: ppy, riskFree: req.riskFree },
      { fees: sleeves.reduce((a, s) => a + s.r.stats.fees / sleeves.length, 0), buyHold: sleeves.reduce((a, s) => a + s.r.stats.buyHold / 100 / sleeves.length, 0), blocked: 0, partial: 0, liquidated: false, exposure: sleeves.reduce((a, s) => a + s.r.stats.exposure / 100 / sleeves.length, 0) });
    out.portfolio = { symbols: sleeves.map((s) => ({ symbol: s.symbol, stats: s.r.stats })), equity: thin(peq), t: thin(times), stats: ps };
    void drawdown;
  }

  const target = out.portfolio ? null : full;
  if (target) {
    if (target.stats.trades < 30) warnings.push(`فقط ${target.stats.trades.toLocaleString("fa-IR")} معامله‌ی بسته: برای نتیجه‌ی آماری قابل‌اتکا دست‌کم ۳۰ معامله لازم است`);
    const wins = target.trades.filter((t) => t.exitBar != null && t.pnl > 0).map((t) => t.pnl).sort((a, b) => b - a);
    const gp = wins.reduce((a, b) => a + b, 0);
    if (wins.length >= 3 && gp > 0 && (wins[0] + (wins[1] ?? 0)) / gp > 0.5) warnings.push("بیش از نیمی از سود از یکی دو معامله آمده است");
    if (req.monteCarlo) { const mc = monteCarlo(target.trades, target.equity, 1, req.capital); if (mc) out.monteCarlo = mc; else warnings.push("برای مونت‌کارلو دست‌کم ۵ معامله‌ی بسته لازم است"); }
  }
  // the client gets a thinned curve; trades are capped
  main.equity = thin(full.equity); main.t = thin(full.t); main.drawdown = thin(full.drawdown); if (main.equityUsd) main.equityUsd = thin(main.equityUsd);
  main.trades = full.trades.slice(-500);
  return out;
}
