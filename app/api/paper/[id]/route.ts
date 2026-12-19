import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { valuation } from "@/lib/server/paper";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id); const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const a = (await db.query("SELECT a.id,a.name,a.currency,a.created_at,c.title AS contest,c.ends_at FROM paper_accounts a LEFT JOIN contests c ON c.id=a.contest_id WHERE a.id=$1 AND a.user_id=$2", [id, u.id])).rows[0];
  if (!a) return bad("پیدا نشد", 404);
  const orders = (await db.query("SELECT id,symbol,side,type,qty::float8 AS qty,limit_price::float8 AS limit,status,fill_price::float8 AS price,fee::float8 AS fee,source,note,created_at,filled_at FROM paper_orders WHERE account_id=$1 ORDER BY id DESC LIMIT 100", [id])).rows;
  const bots = (await db.query("SELECT id,script_id,symbol,tf,size::float8 AS size,inputs,active,last_bar,last_error,created_at FROM paper_bots WHERE account_id=$1 ORDER BY id", [id])).rows;
  return NextResponse.json({ account: { id, name: a.name, currency: a.currency, contest: a.contest, contestEnds: a.ends_at }, ...(await valuation(id)), orders, bots });
}
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const id = Number((await params).id); const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  await db.query("DELETE FROM paper_accounts WHERE id=$1 AND user_id=$2", [id, u.id]); return NextResponse.json({ ok: true });
}
