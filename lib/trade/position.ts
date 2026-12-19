// Open position from the person's own fills (average-cost method), for the lines drawn on the chart.
export type OrderRow = { symbol: string; side: "buy" | "sell"; type: string; status: string; qty: number; price: number | null; filled_qty: number; avg_price: number | null; created_at: string };
export function position(rows: OrderRow[], symbol: string): { qty: number; avg: number } | null {
  let qty = 0, cost = 0;
  for (const o of [...rows].filter((r) => r.symbol === symbol && r.filled_qty > 0 && r.avg_price != null).sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at))) {
    if (o.side === "buy") { qty += o.filled_qty; cost += o.filled_qty * o.avg_price!; }
    else { const q = Math.min(qty, o.filled_qty); if (qty > 0) cost -= (cost / qty) * q; qty -= q; }
    if (qty < 1e-12) { qty = 0; cost = 0; }
  }
  return qty > 0 ? { qty, avg: cost / qty } : null;
}
