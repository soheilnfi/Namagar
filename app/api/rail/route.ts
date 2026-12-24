// Data for the side rail's watchlist panel: the user's watchlist (or a default list) with names and quotes.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { getQuote } from "@/lib/market/registry";
import { findInstrument, INSTRUMENTS } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { watch } from "@/lib/tse/server";
import { getSetting } from "@/lib/server/settings";

export async function GET(req: NextRequest) {
  await syncInstruments(); const u = await currentUser();
  if (req.nextUrl.searchParams.get("hot")) { // movers: the curated non-stock list plus the biggest Tehran movers by value
    const snap = await watch().catch(() => null);
    const tse = (snap?.rows ?? []).filter((r) => r.kind === "stock" && r.value > 0).sort((a, b) => Math.abs(b.closePct) - Math.abs(a.closePct)).slice(0, 8)
      .map((r) => ({ symbol: `TSE_${r.insCode}`, name: `${r.symbol} — ${r.name}`, market: "stock", decimals: 0, last: r.close, change: r.close - r.yesterday, changePct: r.closePct }));
    const cur = await Promise.all(INSTRUMENTS.filter((i) => i.market !== "stock").slice(0, 30).map(async (i) => { const q = await getQuote(i.symbol).catch(() => null);
      return q ? { symbol: i.symbol, name: i.nameFa, market: i.market, decimals: i.decimals, last: q.last, change: q.last - q.last / (1 + q.changePct / 100), changePct: q.changePct } : null; }));
    return NextResponse.json({ mine: !!u, items: [...tse, ...cur.filter(Boolean)] }, { headers: { "Cache-Control": "no-store" } });
  }
  let syms = u ? (await db.query("SELECT symbol FROM watchlist_items WHERE user_id=$1 ORDER BY position, symbol", [u.id])).rows.map((r) => r.symbol as string) : [];
  if (!syms.length) syms = (await getSetting("defaults")).watchlist; // a visitor, or a user with an empty list: the list set in the admin panel
  if (syms.some((s) => s.startsWith("TSE_"))) await watch().catch(() => null);
  const rows = await Promise.all(syms.slice(0, 60).map(async (s) => {
    const i = findInstrument(s); if (!i) return null; const q = await getQuote(i.symbol).catch(() => null);
    const change = q ? q.last - q.last / (1 + q.changePct / 100) : null;
    return { symbol: i.symbol, name: i.nameFa, market: i.market, decimals: i.decimals, last: q?.last ?? null, change, changePct: q?.changePct ?? null };
  }));
  return NextResponse.json({ mine: !!u, items: rows.filter(Boolean) }, { headers: { "Cache-Control": "no-store" } });
}
