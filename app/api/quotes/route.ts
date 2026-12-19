import { syncInstruments } from "@/lib/market/instrumentsServer";
import { NextRequest, NextResponse } from "next/server";
import { getQuote } from "@/lib/market/registry";
import { INSTRUMENTS } from "@/lib/market/instruments";

export async function GET(req: NextRequest) {
  await syncInstruments();
  const want = (req.nextUrl.searchParams.get("symbols") || INSTRUMENTS.map((i) => i.symbol).join(",")).toUpperCase().split(",").slice(0, 50);
  const rows = await Promise.all(want.map(async (s) => { try { return await getQuote(s); } catch { return { symbol: s, error: true }; } }));
  return NextResponse.json(rows, { headers: { "Cache-Control": "no-store" } });
}
