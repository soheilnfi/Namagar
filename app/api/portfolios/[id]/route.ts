import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { owned, getTxs, addTx, deleteTx, listPortfolios } from "@/lib/portfolio/server";
import { positions, heldAt, csvCell } from "@/lib/portfolio/calc";
import { findInstrument } from "@/lib/market/instruments";
import { getQuote } from "@/lib/market/registry";

type Ctx = { params: Promise<{ id: string }> };
async function guard(ctx: Ctx) {
  const u = await currentUser(); if (!u) return { err: bad("unauthorized", 401) };
  const id = (await ctx.params).id;
  if (!(await owned(u.id, id))) return { err: bad("not found", 404) }; // same answer for "not yours" and "doesn't exist"
  return { u, id };
}

export async function GET(req: NextRequest, ctx: Ctx) {
  const g = await guard(ctx); if ("err" in g) return g.err;
  const txs = await getTxs(g.id);
  if (req.nextUrl.searchParams.get("format") === "csv") {
    const head = ["date", "symbol", "side", "qty", "price", "fee", "note"];
    const lines = [...txs].sort((a, b) => a.at - b.at).map((t) => [new Date(t.at * 1000).toISOString().slice(0, 10), t.symbol, t.side, t.qty, t.price, t.fee, t.note ?? ""].map(csvCell).join(","));
    return new Response("﻿" + [head.join(","), ...lines].join("\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="portfolio.csv"`, "Cache-Control": "no-store" } });
  }
  const pos = [...positions(txs).values()];
  const usd = await getQuote("USDIRT").catch(() => null);
  const g18 = await getQuote("GERAM18").catch(() => null);
  const rows = await Promise.all(pos.map(async (p) => {
    const inst = findInstrument(p.symbol); const q = await getQuote(p.symbol).catch(() => null);
    // value everything in toman; USD/USDT quotes use the free-market dollar
    const fx = inst?.quote === "IRT" ? 1 : usd?.last ?? NaN;
    const last = q?.last ?? NaN; const value = p.qty * last * fx;
    return { ...p, nameFa: inst?.nameFa ?? p.symbol, quote: inst?.quote, last, value, unrealized: p.qty ? (last - p.avgCost) * p.qty * fx : 0, realizedToman: p.realized * fx, costToman: p.cost * fx, dayChangePct: q?.changePct ?? null };
  }));
  const total = rows.reduce((s, r) => s + (Number.isFinite(r.value) ? r.value : 0), 0);
  const name = (await listPortfolios(g.u.id)).find((x) => x.id === g.id)?.name;
  return NextResponse.json({
    name, txs: txs.sort((a, b) => b.at - a.at), rows,
    total: { toman: total, usd: usd ? total / usd.last : null, gold18Grams: g18 ? total / g18.last : null,
      cost: rows.reduce((s, r) => s + r.costToman, 0), unrealized: rows.reduce((s, r) => s + r.unrealized, 0), realized: rows.reduce((s, r) => s + r.realizedToman, 0) },
    asOf: Math.floor(Date.now() / 1000),
  }, { headers: { "Cache-Control": "no-store" } });
}

const TxS = z.object({ symbol: z.string().max(30), side: z.enum(["buy", "sell"]), qty: z.number().positive().finite(), price: z.number().positive().finite(),
  fee: z.number().min(0).finite().default(0), at: z.number().int().min(946684800).max(4102444800), note: z.string().max(500).optional() });
export async function POST(req: NextRequest, ctx: Ctx) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const g = await guard(ctx); if ("err" in g) return g.err;
  const p = TxS.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر است");
  const inst = findInstrument(p.data.symbol); if (!inst) return bad("نماد ناشناخته است");
  if (p.data.at > Date.now() / 1000 + 3600) return bad("تاریخ در آینده است");
  if (p.data.side === "sell") {
    const held = heldAt(await getTxs(g.id), inst.symbol, p.data.at);
    if (p.data.qty > held + 1e-9) return bad("مقدار فروش از موجودی آن تاریخ بیشتر است");
  }
  return NextResponse.json({ id: await addTx(g.id, { ...p.data, symbol: inst.symbol }) });
}
export async function DELETE(req: NextRequest, ctx: Ctx) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const g = await guard(ctx); if ("err" in g) return g.err;
  await deleteTx(g.id, req.nextUrl.searchParams.get("tx") || "");
  return NextResponse.json({ ok: true });
}
