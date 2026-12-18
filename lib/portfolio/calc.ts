// Average-cost portfolio math (spec §11). Pure and tested.
export type Tx = { id: string; symbol: string; side: "buy" | "sell"; qty: number; price: number; fee: number; at: number; note?: string };
export type Position = { symbol: string; qty: number; avgCost: number; cost: number; realized: number; fees: number };

/** Replays transactions in time order. Selling more than held is rejected by the caller. */
export function positions(txs: Tx[]): Map<string, Position> {
  const out = new Map<string, Position>();
  for (const t of [...txs].sort((a, b) => a.at - b.at)) {
    const p = out.get(t.symbol) ?? { symbol: t.symbol, qty: 0, avgCost: 0, cost: 0, realized: 0, fees: 0 };
    p.fees += t.fee;
    if (t.side === "buy") {
      p.cost += t.qty * t.price + t.fee; p.qty += t.qty; p.avgCost = p.qty ? p.cost / p.qty : 0;
    } else {
      const q = Math.min(t.qty, p.qty);
      p.realized += q * t.price - t.fee - q * p.avgCost;
      p.qty -= q; p.cost = p.qty * p.avgCost;
      if (p.qty < 1e-12) { p.qty = 0; p.cost = 0; p.avgCost = 0; }
    }
    out.set(t.symbol, p);
  }
  return out;
}
/** Quantity held of a symbol just before time `at` (to validate a sell). */
export function heldAt(txs: Tx[], symbol: string, at: number) {
  return txs.filter((t) => t.symbol === symbol && t.at <= at).reduce((q, t) => q + (t.side === "buy" ? t.qty : -t.qty), 0);
}

/** CSV cell safe from spreadsheet formula injection. */
export function csvCell(v: unknown): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
