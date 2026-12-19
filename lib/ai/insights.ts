// Data-based "AI" extras (spec §14): similar symbols by return correlation, unusual-activity flags, and a
// trading-journal coach built from the user's own closed trades. Plain statistics, explained in words;
// none of it says what to buy or sell.
import type { Candle } from "../market/types";

const DAY = 86400;
/** Daily log returns keyed by UTC day. */
export function dailyReturns(c: Candle[]): Map<number, number> {
  const m = new Map<number, number>();
  for (let i = 1; i < c.length; i++) if (c[i - 1].c > 0 && c[i].c > 0) m.set(Math.floor(c[i].t / DAY), Math.log(c[i].c / c[i - 1].c));
  return m;
}
/** Pearson correlation over shared days; null with fewer than `min` days in common. */
export function correlation(a: Map<number, number>, b: Map<number, number>, min = 40): number | null {
  const xs: number[] = [], ys: number[] = [];
  for (const [d, x] of a) { const y = b.get(d); if (y !== undefined) { xs.push(x); ys.push(y); } }
  const n = xs.length; if (n < min) return null;
  const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
export function similar(target: Candle[], others: { symbol: string; candles: Candle[] }[], top = 5) {
  const r0 = dailyReturns(target.slice(-260));
  return others.map((o) => ({ symbol: o.symbol, r: correlation(r0, dailyReturns(o.candles.slice(-260))) }))
    .filter((x): x is { symbol: string; r: number } => x.r != null).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, top);
}

export type Flag = { kind: "volume" | "move" | "gap" | "range"; z: number; text: string };
const stats = (xs: number[]) => { const m = xs.reduce((s, v) => s + v, 0) / xs.length; const sd = Math.sqrt(xs.reduce((s, v) => s + (v - m) ** 2, 0) / xs.length); return { m, sd }; };
/** Unusual last bar against the previous 60: volume, move size, opening gap, day range. */
export function anomalies(c: Candle[], window = 60, zMin = 2.5): Flag[] {
  if (c.length < window + 2) return [];
  const last = c[c.length - 1], prev = c[c.length - 2], hist = c.slice(-window - 1, -1);
  const out: Flag[] = [];
  const vol = stats(hist.map((k) => k.v)); if (vol.sd > 0 && last.v > 0) { const z = (last.v - vol.m) / vol.sd; if (z >= zMin) out.push({ kind: "volume", z, text: `حجم آخرین روز ${(last.v / (vol.m || 1)).toFixed(1)} برابر میانگین ${window} روز است` }); }
  const rets = hist.slice(1).map((k, i) => Math.log(k.c / hist[i].c)); const r = stats(rets); const lr = Math.log(last.c / prev.c);
  if (r.sd > 0) { const z = (lr - r.m) / r.sd; if (Math.abs(z) >= zMin) out.push({ kind: "move", z, text: `تغییر قیمت آخرین روز (${((Math.exp(lr) - 1) * 100).toFixed(1)}٪) ${Math.abs(z).toFixed(1)} برابر انحراف معیار معمول است` }); }
  const gaps = hist.slice(1).map((k, i) => Math.log(k.o / hist[i].c)); const g = stats(gaps); const lg = Math.log(last.o / prev.c);
  if (g.sd > 0) { const z = (lg - g.m) / g.sd; if (Math.abs(z) >= zMin + 0.5 && Math.abs(lg) > 0.005) out.push({ kind: "gap", z, text: `بازگشایی با شکاف ${((Math.exp(lg) - 1) * 100).toFixed(1)}٪ نسبت به پایانی قبل` }); }
  const rng = stats(hist.map((k) => (k.h - k.l) / (k.c || 1))); const lr2 = (last.h - last.l) / (last.c || 1);
  if (rng.sd > 0) { const z = (lr2 - rng.m) / rng.sd; if (z >= zMin) out.push({ kind: "range", z, text: `دامنه‌ی نوسان روز ${(lr2 * 100).toFixed(1)}٪ است؛ بیشتر از معمول` }); }
  return out;
}

type Group = { key: string; n: number; win: number; pnl: number; avgPct: number };
type Behaviour = { n: number; winRate: number | null; avgWinPct: number | null; avgLossPct: number | null; profitFactor: number | null; avgDaysWin: number | null; avgDaysLoss: number | null;
  byStrategy: Group[]; byTag: Group[]; byWeekday: Group[]; byHour: Group[]; byHolding: Group[] };
export type Note = { tone: "good" | "warn" | "info"; text: string };
const p = (n: number, d = 0) => n.toLocaleString("fa-IR", { maximumFractionDigits: d });
/** Plain-language observations about the user's own trading habits. */
export function coach(b: Behaviour): Note[] {
  const out: Note[] = [];
  if (b.n < 10) out.push({ tone: "info", text: `فقط ${p(b.n)} معامله‌ی بسته‌شده دارید؛ نتیجه‌گیری از کمتر از ۱۰ معامله قابل اتکا نیست.` });
  if (b.avgDaysLoss != null && b.avgDaysWin != null && b.avgDaysLoss > b.avgDaysWin * 1.5 && b.avgDaysLoss - b.avgDaysWin >= 2)
    out.push({ tone: "warn", text: `معاملات زیان‌ده را به‌طور میانگین ${p(b.avgDaysLoss)} روز و سودده را ${p(b.avgDaysWin)} روز نگه داشته‌اید؛ این الگوی رایج «زود فروختن سود و نگه‌داشتن زیان» است.` });
  if (b.avgWinPct != null && b.avgLossPct != null && b.winRate != null) {
    const rr = Math.abs(b.avgWinPct / (b.avgLossPct || -1e-9)); const need = 100 / (1 + rr);
    if (b.winRate < need) out.push({ tone: "warn", text: `با نسبت میانگین سود به زیان ${p(rr, 2)}، برای سر به سر شدن نرخ برد حدود ${p(need)}٪ لازم است؛ نرخ برد شما ${p(b.winRate)}٪ است.` });
    else out.push({ tone: "good", text: `نرخ برد ${p(b.winRate)}٪ با نسبت سود به زیان ${p(rr, 2)} از حد سر به سر (${p(need)}٪) بالاتر است.` });
  }
  if (b.profitFactor != null) out.push(b.profitFactor >= 1.5 ? { tone: "good", text: `ضریب سود ${p(b.profitFactor, 2)} است: مجموع سودها ${p(b.profitFactor, 1)} برابر مجموع زیان‌ها.` }
    : b.profitFactor < 1 ? { tone: "warn", text: `ضریب سود ${p(b.profitFactor, 2)} است: مجموع زیان‌ها از سودها بیشتر بوده است.` } : { tone: "info", text: `ضریب سود ${p(b.profitFactor, 2)} است.` });
  const worst = (g: Group[], min = 4) => g.filter((x) => x.n >= min).sort((a, b2) => a.pnl - b2.pnl)[0];
  const best = (g: Group[], min = 4) => g.filter((x) => x.n >= min).sort((a, b2) => b2.pnl - a.pnl)[0];
  const ws = worst(b.byStrategy); if (ws && ws.pnl < 0 && b.byStrategy.length > 1) out.push({ tone: "warn", text: `استراتژی «${ws.key}» در ${p(ws.n)} معامله زیان‌ده بوده (نرخ برد ${p(ws.win)}٪).` });
  const bs = best(b.byStrategy); if (bs && bs.pnl > 0 && b.byStrategy.length > 1) out.push({ tone: "good", text: `بهترین نتیجه را با «${bs.key}» گرفته‌اید (${p(bs.n)} معامله، نرخ برد ${p(bs.win)}٪).` });
  const wd = worst(b.byWeekday, 3); if (wd && wd.pnl < 0 && wd.win < (b.winRate ?? 0) - 15) out.push({ tone: "info", text: `ورودهای روز ${wd.key} نرخ برد کمتری (${p(wd.win)}٪) از میانگین شما داشته‌اند.` });
  const hd = worst(b.byHolding, 3); if (hd && hd.pnl < 0) out.push({ tone: "info", text: `معاملات «${hd.key}» در مجموع زیان‌ده بوده‌اند.` });
  return out;
}
