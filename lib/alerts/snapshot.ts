import { getQuote } from "../market/registry";
import { GOLD_ITEMS, intrinsic, bubblePct } from "../market/gold";
import { tseCode } from "../market/instruments";
import { watch, queueOf } from "../tse/server";
import type { Snapshot } from "./eval";
import { parseFormula, symbolsOf, evalNode } from "../chart/formula";

/** Current price, day change and (for gold items) bubble for each symbol. TSE symbols come from the
 *  market-watch snapshot (last trade, queue, individual money flow) instead of daily candles. */
export async function snapshots(symbols: string[]): Promise<Map<string, Snapshot>> {
  const out = new Map<string, Snapshot>();
  const needGold = symbols.some((s) => GOLD_ITEMS.some((g) => g.symbol === s));
  const tse = symbols.map((s) => [s, tseCode(s)] as const).filter(([, c]) => c);
  const [ounce, usd] = needGold ? await Promise.all([getQuote("XAUUSD").catch(() => null), getQuote("USDIRT").catch(() => null)]) : [null, null];
  const snap = tse.length ? await watch().catch(() => null) : null;
  for (const [s, c] of tse) {
    const r = snap?.byCode.get(c!); if (!r || !(r.last > 0)) continue;
    out.set(s, { price: r.last, changePct: r.lastPct, queue: queueOf(r), netIndividual: r.netIndividual, maxAllowed: r.maxAllowed, minAllowed: r.minAllowed });
  }
  await Promise.all(symbols.filter((s) => s.startsWith("=")).map(async (s) => {
    try {
      const f = parseFormula(s.slice(1)); const syms = [...symbolsOf(f)]; const qs = await Promise.all(syms.map((x) => getQuote(x)));
      const val = (pick: (q: Awaited<ReturnType<typeof getQuote>>) => number) => evalNode(f, Object.fromEntries(syms.map((x, i) => [x, pick(qs[i])])));
      const now = val((q) => q.last), prev = val((q) => q.last / (1 + q.changePct / 100));
      if (Number.isFinite(now)) out.set(s, { price: now, changePct: prev ? ((now - prev) / prev) * 100 : 0 });
    } catch {}
  }));
  await Promise.all(symbols.filter((s) => !out.has(s) && !tseCode(s) && !s.startsWith("=")).map(async (s) => {
    try {
      const q = await getQuote(s);
      const g = GOLD_ITEMS.find((x) => x.symbol === s);
      out.set(s, { price: q.last, changePct: q.changePct, bubblePct: g && ounce && usd ? bubblePct(q.last, intrinsic(g.pure, ounce.last, usd.last)) : undefined });
    } catch {}
  }));
  return out;
}
