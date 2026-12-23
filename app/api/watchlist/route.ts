import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { findInstrument } from "@/lib/market/instruments";

export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const r = await db.query("SELECT symbol FROM watchlist_items WHERE user_id=$1 ORDER BY position, symbol", [u.id]);
  return NextResponse.json(r.rows.map((x) => x.symbol));
}
const Body = z.object({ symbols: z.array(z.string()).max(200) });
export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("درخواست نامعتبر است");
  const syms = [...new Set(p.data.symbols.map((s) => s.toUpperCase()))].filter((s) => findInstrument(s));
  const c = await db.connect();
  try {
    await c.query("BEGIN"); await c.query("DELETE FROM watchlist_items WHERE user_id=$1", [u.id]);
    for (const [i, s] of syms.entries()) await c.query("INSERT INTO watchlist_items(user_id,symbol,position) VALUES($1,$2,$3)", [u.id, s, i]);
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  return NextResponse.json(syms);
}
