import { syncInstruments } from "@/lib/market/instrumentsServer";
import { NextRequest, NextResponse } from "next/server";
import { getQuote } from "@/lib/market/registry";
import { INSTRUMENTS, findInstrument } from "@/lib/market/instruments";

export async function GET(req: NextRequest) {
  await syncInstruments();
  const want = (req.nextUrl.searchParams.get("symbols") || INSTRUMENTS.map((i) => i.symbol).join(",")).toUpperCase().split(",").slice(0, 50);
  const rows = await Promise.all(want.map(async (s) => { try { const q = await getQuote(s); return s.startsWith("TSE_") ? { ...q, nameFa: findInstrument(s)?.nameFa } : q; } catch { return { symbol: s, error: true, nameFa: s.startsWith("TSE_") ? findInstrument(s)?.nameFa : undefined }; } }));
  return NextResponse.json(rows, { headers: { "Cache-Control": "no-store" } });
}
