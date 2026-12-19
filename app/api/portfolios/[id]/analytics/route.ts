// Performance, benchmarks, risk, behaviour statistics and planning for one portfolio.
import { coach } from "@/lib/ai/insights";
import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/server/auth";
import { bad, limited } from "@/lib/server/http";
import { owned, getTxs, getMeta } from "@/lib/portfolio/server";
import { analytics } from "@/lib/portfolio/history";
import { roundTrips, behaviour, isManual } from "@/lib/portfolio/calc";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { findInstrument } from "@/lib/market/instruments";
import { getQuote } from "@/lib/market/registry";
import { watch } from "@/lib/tse/server";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const id = (await ctx.params).id; if (!(await owned(u.id, id))) return bad("not found", 404);
  if (limited(`pan:${u.id}`, 20, 60_000)) return bad("درخواست زیاد است", 429);
  await syncInstruments();
  const txs = await getTxs(id);
  if (txs.some((t) => t.symbol.startsWith("TSE_"))) await watch().catch(() => null);
  const usd = (await getQuote("USDIRT").catch(() => null))?.last ?? NaN;
  const fx = (s: string) => (isManual(s) || findInstrument(s)?.quote === "IRT" ? 1 : usd);
  const [a, meta] = await Promise.all([analytics(txs), getMeta(id)]);
  const beh = behaviour(roundTrips(txs), fx);
  return NextResponse.json({ ...a, behaviour: beh, coach: coach(beh), targets: meta.targets ?? {} }, { headers: { "Cache-Control": "no-store" } });
}
