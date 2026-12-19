import { NextResponse } from "next/server";
import { api } from "@/lib/server/apikeys";
import { getQuote } from "@/lib/market/registry";
import { findInstrument } from "@/lib/market/instruments";
export const GET = api("data:read", async (req) => {
  const syms = (req.nextUrl.searchParams.get("symbols") || req.nextUrl.searchParams.get("symbol") || "").toUpperCase().split(",").filter(Boolean).slice(0, 20);
  if (!syms.length) return NextResponse.json({ error: "symbols required" }, { status: 400 });
  const out = await Promise.all(syms.map(async (s) => {
    const i = findInstrument(s); if (!i) return { symbol: s, error: "unknown symbol" };
    if (i.market === "stock" && process.env.API_TSE_ENABLED !== "1") return { symbol: s, error: "Tehran exchange data is not available over the API" };
    return getQuote(i.symbol).catch((e) => ({ symbol: s, error: (e as Error).message }));
  }));
  return NextResponse.json(out);
});
