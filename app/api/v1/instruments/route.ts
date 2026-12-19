import { syncInstruments } from "@/lib/market/instrumentsServer";
import { NextResponse } from "next/server";
import { api } from "@/lib/server/apikeys";
import { INSTRUMENTS } from "@/lib/market/instruments";
export const GET = api("data:read", async () => { await syncInstruments(); return NextResponse.json(INSTRUMENTS.map((i) => ({ symbol: i.symbol, name: i.nameFa, market: i.market, quote: i.quote, timeframes: i.timeframes ?? ["1m", "5m", "15m", "1h", "4h", "1D", "1W"] }))); });
