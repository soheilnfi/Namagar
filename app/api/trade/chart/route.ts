// Lines for the chart: the person's open position, open limit orders and pending stop/take orders on a symbol.
import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/server/auth";
import { tradeCall, tradeConfigured } from "@/lib/trade/client";
import { position, type OrderRow } from "@/lib/trade/position";

export async function GET(req: NextRequest) {
  const u = await currentUser(); const sym = req.nextUrl.searchParams.get("symbol")?.toUpperCase().slice(0, 30);
  if (!u || !sym || !tradeConfigured()) return NextResponse.json({ lines: [] });
  try {
    const [orders, conds] = await Promise.all([tradeCall<OrderRow[]>("orders", u.id, { limit: 500 }), tradeCall<{ symbol: string; kind: string; side: string; qty: number; trigger_price: number | null; extreme: number | null; trail_pct: number | null; status: string }[]>("conditionals", u.id)]);
    const lines: { p: number; kind: string; label: string }[] = [];
    const pos = position(orders, sym); if (pos) lines.push({ p: pos.avg, kind: "position", label: `میانگین خرید · ${+pos.qty.toFixed(8)}` });
    for (const o of orders) if (o.symbol === sym && o.type === "limit" && ["open", "partial"].includes(o.status) && o.price) lines.push({ p: o.price, kind: o.side, label: `${o.side === "buy" ? "خرید" : "فروش"} محدود · ${o.qty - o.filled_qty}` });
    for (const c of conds) if (c.symbol === sym && c.status === "active") {
      const p = c.kind === "trailing" && c.extreme && c.trail_pct ? (c.side === "sell" ? c.extreme * (1 - c.trail_pct / 100) : c.extreme * (1 + c.trail_pct / 100)) : c.trigger_price;
      if (p) lines.push({ p, kind: c.kind === "take" ? "take" : "stop", label: `${c.kind === "take" ? "حد سود" : c.kind === "trailing" ? "حد ضرر دنباله‌دار" : "حد ضرر"} · ${c.qty}` });
    }
    return NextResponse.json({ lines }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ lines: [] }); }
}
