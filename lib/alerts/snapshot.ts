import { getQuote } from "../market/registry";
import { GOLD_ITEMS, intrinsic, bubblePct } from "../market/gold";
import type { Snapshot } from "./eval";

/** Current price, day change and (for gold items) bubble for each symbol. */
export async function snapshots(symbols: string[]): Promise<Map<string, Snapshot>> {
  const out = new Map<string, Snapshot>();
  const needGold = symbols.some((s) => GOLD_ITEMS.some((g) => g.symbol === s));
  const [ounce, usd] = needGold ? await Promise.all([getQuote("XAUUSD").catch(() => null), getQuote("USDIRT").catch(() => null)]) : [null, null];
  await Promise.all(symbols.map(async (s) => {
    try {
      const q = await getQuote(s);
      const g = GOLD_ITEMS.find((x) => x.symbol === s);
      out.set(s, { price: q.last, changePct: q.changePct, bubblePct: g && ounce && usd ? bubblePct(q.last, intrinsic(g.pure, ounce.last, usd.last)) : undefined });
    } catch {}
  }));
  return out;
}
