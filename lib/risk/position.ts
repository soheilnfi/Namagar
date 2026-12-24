// Position size from the money one is willing to lose: how many units fit between the entry and the stop.
// Pure arithmetic, no advice: the stop and the risk are the user's own numbers.
export type SizeIn = {
  balance: number; /** percent of the balance lost if the stop is hit */ riskPct: number; entry: number; stop: number; target?: number;
  /** fee on entry and on exit, percent of the traded value */ feeInPct?: number; feeOutPct?: number;
  /** 1 = no leverage */ leverage?: number; /** smallest tradable quantity (0 = any) */ lot?: number;
};
export type SizeOut = {
  side: "long" | "short"; riskAmount: number; /** loss per unit at the stop, fees included */ perUnit: number; qty: number; value: number; margin: number; /** position value over balance */ exposure: number;
  loss: number; lossPct: number; stopPct: number; /** the balance (times leverage) could not carry the full size */ capped: boolean;
  profit: number | null; targetPct: number | null; rr: number | null; /** price where fees are covered */ breakeven: number;
};
export function positionSize(i: SizeIn): SizeOut | { error: string } {
  const { balance, riskPct, entry, stop } = i; const fin = (i.feeInPct ?? 0) / 100, fout = (i.feeOutPct ?? 0) / 100; const lev = Math.max(1, i.leverage ?? 1);
  if (!(balance > 0)) return { error: "موجودی را وارد کنید" };
  if (!(riskPct > 0 && riskPct <= 100)) return { error: "درصد ریسک باید بین صفر و صد باشد" };
  if (!(entry > 0) || !(stop > 0)) return { error: "قیمت ورود و حد ضرر را وارد کنید" };
  if (entry === stop) return { error: "حد ضرر نباید با قیمت ورود برابر باشد" };
  const side = stop < entry ? "long" : "short"; const riskAmount = (balance * riskPct) / 100;
  const perUnit = Math.abs(entry - stop) + entry * fin + stop * fout;
  let qty = riskAmount / perUnit; let capped = false;
  const most = (balance * lev) / (entry * (1 + fin)); if (qty > most) { qty = most; capped = true; }
  if (i.lot && i.lot > 0) qty = Math.floor(qty / i.lot + 1e-9) * i.lot;
  if (!(qty > 0)) return { error: "با این ریسک و فاصله‌ی حد ضرر، حتی یک واحد هم نمی‌شود خرید" };
  const value = qty * entry; const loss = qty * perUnit;
  // long: sell at x covers buy fee and sell fee → x(1 − fout) = entry(1 + fin); short mirrors it
  const breakeven = side === "long" ? (entry * (1 + fin)) / (1 - fout) : (entry * (1 - fin)) / (1 + fout);
  let profit: number | null = null, targetPct: number | null = null, rr: number | null = null; const t = i.target;
  if (t && t > 0 && (side === "long" ? t > entry : t < entry)) { profit = qty * (Math.abs(t - entry) - entry * fin - t * fout); targetPct = ((t - entry) / entry) * 100; rr = profit / loss; }
  return { side, riskAmount, perUnit, qty, value, margin: value / lev, exposure: value / balance, loss, lossPct: (loss / balance) * 100, stopPct: ((stop - entry) / entry) * 100, capped, profit, targetPct, rr, breakeven };
}
/** Share of trades that must win for the result to be zero at a given reward-to-risk. */
export const breakevenWinRate = (rr: number) => (rr > 0 ? 100 / (1 + rr) : 100);
