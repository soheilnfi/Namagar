// Fee estimates for the order ticket. Exchanges change fees and tier them by volume, so these are shown as
// estimates; the fee actually charged comes back with each fill.
export type FeeInfo = { buy: number; sell: number; note: string };
const TABLE: Record<string, FeeInfo> = {
  sandbox: { buy: 0.001, sell: 0.001, note: "کارمزد حساب آزمایشی" },
  nobitex: { buy: Number(process.env.NOBITEX_FEE ?? 0.0025), sell: Number(process.env.NOBITEX_FEE ?? 0.0025), note: "تخمینی؛ کارمزد واقعی به سطح حساب شما در صرافی بستگی دارد" },
  "tse-broker": { buy: 0.003712, sell: 0.0088, note: "کارمزد و مالیات فروش بورس (سهام)" },
};
export const feeInfo = (adapter: string): FeeInfo => TABLE[adapter] ?? { buy: 0.002, sell: 0.002, note: "تخمینی" };
/** Value, fee and the amount paid (buy) or received (sell). */
export function preview(side: "buy" | "sell", qty: number, price: number, f: FeeInfo) {
  const value = qty * price; const fee = value * (side === "buy" ? f.buy : f.sell);
  return { value, fee, net: side === "buy" ? value + fee : value - fee };
}
/** Split a total into n slices; whole units for markets that trade in shares. */
export function slicesOf(total: number, n: number, whole: boolean): number[] {
  if (whole) { const b = Math.floor(total / n); const r = Math.round(total - b * n); return Array.from({ length: n }, (_, i) => b + (i < r ? 1 : 0)); }
  const b = Math.floor((total / n) * 1e8) / 1e8; const out = Array.from({ length: n }, () => b); out[n - 1] = +(total - b * (n - 1)).toFixed(8); return out;
}
