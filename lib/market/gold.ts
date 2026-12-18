// Gold, coin and crypto calculators (spec §10). Pure functions; tested.
export const TROY_OZ_G = 31.1034768;

/** Pure gold grams per piece. Coin: 8.133 g at 900‰. */
export const GOLD_ITEMS = [
  { symbol: "SEKKEH", nameFa: "سکه امامی", pure: 8.133 * 0.9 },
  { symbol: "SEKKEB", nameFa: "سکه بهار آزادی", pure: 8.133 * 0.9 },
  { symbol: "NIM", nameFa: "نیم سکه", pure: 4.0665 * 0.9 },
  { symbol: "ROB", nameFa: "ربع سکه", pure: 2.03325 * 0.9 },
  { symbol: "GERAMI", nameFa: "سکه گرمی", pure: 1.01 * 0.9 },
  { symbol: "GERAM18", nameFa: "طلای ۱۸ عیار (گرم)", pure: 0.75 },
  { symbol: "GERAM24", nameFa: "طلای ۲۴ عیار (گرم)", pure: 0.995 },
] as const;

/** Intrinsic value in toman from ounce (USD) and dollar (toman). */
export const intrinsic = (pureGrams: number, ounceUsd: number, usdToman: number) => (ounceUsd / TROY_OZ_G) * pureGrams * usdToman;
export const bubblePct = (price: number, value: number) => (value ? ((price - value) / value) * 100 : NaN);
/** The dollar rate implied by a gold price ("hidden dollar"). */
export const hiddenDollar = (price: number, pureGrams: number, ounceUsd: number) => price / ((ounceUsd / TROY_OZ_G) * pureGrams);

/** Median of several sources, dropping outliers more than `tol` away from it (spec §10 security). */
export function robustMedian(values: number[], tol = 0.05): { value: number; used: number; dropped: number } {
  const v = values.filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b);
  if (!v.length) return { value: NaN, used: 0, dropped: 0 };
  const med = (a: number[]) => (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2);
  const m = med(v); const kept = v.filter((x) => Math.abs(x - m) / m <= tol);
  return { value: med(kept), used: kept.length, dropped: v.length - kept.length };
}

/** Align daily series by date and compute a bubble series. */
export function bubbleSeries(price: { t: number; c: number }[], ounce: { t: number; c: number }[], usd: { t: number; c: number }[], pure: number) {
  const day = (t: number) => Math.floor(t / 86400);
  const om = new Map(ounce.map((x) => [day(x.t), x.c])); const um = new Map(usd.map((x) => [day(x.t), x.c]));
  const out: { t: number; bubble: number; value: number; price: number }[] = [];
  let lo: number | undefined, lu: number | undefined;
  for (const p of price) {
    const d = day(p.t); lo = om.get(d) ?? lo; lu = um.get(d) ?? lu; // carry last known (weekends)
    if (lo && lu) { const value = intrinsic(pure, lo, lu); out.push({ t: p.t, price: p.c, value, bubble: bubblePct(p.c, value) }); }
  }
  return out;
}
