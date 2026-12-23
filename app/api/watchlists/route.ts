import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { findInstrument } from "@/lib/market/instruments";
import { watch } from "@/lib/tse/server";

// Several named watchlists per account. The first one mirrors the legacy single list (watchlist_items) on first use.
const Item = z.object({ symbol: z.string().max(40), note: z.string().max(300).optional(), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional() });
const List = z.object({ id: z.number().int().optional(), name: z.string().trim().min(1).max(40), color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable().optional(), items: z.array(Item).max(300), columns: z.array(z.enum(["last", "chg", "vol", "high", "low", "note"])).max(6).optional() });
async function lists(uid: number) {
  let r = await db.query("SELECT id, name, color, items, columns FROM watchlists WHERE user_id=$1 ORDER BY position, id", [uid]);
  if (!r.rows.length) {
    const old = await db.query("SELECT symbol FROM watchlist_items WHERE user_id=$1 ORDER BY position", [uid]);
    await db.query("INSERT INTO watchlists(user_id,name,items) VALUES($1,'اصلی',$2)", [uid, JSON.stringify(old.rows.map((x) => ({ symbol: x.symbol })))]);
    r = await db.query("SELECT id, name, color, items, columns FROM watchlists WHERE user_id=$1 ORDER BY position, id", [uid]);
  }
  return r.rows.map((x) => ({ ...x, id: Number(x.id) }));
}
export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  return NextResponse.json(await lists(u.id));
}
/** Create or update one list. */
export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const p = List.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("درخواست نامعتبر است");
  if (p.data.items.some((i) => /^TSE_/i.test(i.symbol))) { await watch().catch(() => null); }
  const items = p.data.items.map((i) => ({ ...i, symbol: i.symbol.toUpperCase() })).filter((i, k, a) => findInstrument(i.symbol) && a.findIndex((x) => x.symbol === i.symbol) === k);
  if (p.data.id) {
    const r = await db.query("UPDATE watchlists SET name=$3, color=$4, items=$5, columns=COALESCE($6,columns) WHERE id=$1 AND user_id=$2 RETURNING id", [p.data.id, u.id, p.data.name, p.data.color ?? null, JSON.stringify(items), p.data.columns ? JSON.stringify(p.data.columns) : null]);
    if (!r.rowCount) return bad("not found", 404);
    if ((await lists(u.id))[0].id === p.data.id) { // keep the legacy list (alerts, digest) in step with the first list
      const c = await db.connect();
      try { await c.query("BEGIN"); await c.query("DELETE FROM watchlist_items WHERE user_id=$1", [u.id]); for (const [i, s] of items.entries()) await c.query("INSERT INTO watchlist_items(user_id,symbol,position) VALUES($1,$2,$3)", [u.id, s.symbol, i]); await c.query("COMMIT"); }
      catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
    }
  } else {
    const n = await db.query("SELECT count(*)::int n FROM watchlists WHERE user_id=$1", [u.id]); if (n.rows[0].n >= 30) return bad("حداکثر ۳۰ واچ‌لیست");
    await db.query("INSERT INTO watchlists(user_id,name,color,items,position) VALUES($1,$2,$3,$4,$5)", [u.id, p.data.name, p.data.color ?? null, JSON.stringify(items), n.rows[0].n]);
  }
  return NextResponse.json(await lists(u.id));
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const id = Number(req.nextUrl.searchParams.get("id"));
  const all = await lists(u.id); if (all.length <= 1) return bad("دست‌کم یک واچ‌لیست لازم است");
  await db.query("DELETE FROM watchlists WHERE id=$1 AND user_id=$2", [id, u.id]);
  return NextResponse.json(await lists(u.id));
}
