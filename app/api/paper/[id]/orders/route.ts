import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { placeOrder, cancelOrder } from "@/lib/server/paper";
import { db } from "@/lib/server/db";

const Body = z.object({ symbol: z.string().max(30), side: z.enum(["buy", "sell"]), type: z.enum(["market", "limit"]), qty: z.number().positive().finite().max(1e12), limit: z.number().positive().finite().optional() });
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const id = Number((await params).id); const u = await currentUser(); if (!u) return bad("وارد شوید", 401);
  if (limited(`paperord:${u.id}`, 30, 60_000)) return bad("سفارش زیاد است؛ کمی صبر کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const c = (await db.query("SELECT c.starts_at, c.ends_at FROM paper_accounts a LEFT JOIN contests c ON c.id=a.contest_id WHERE a.id=$1 AND a.user_id=$2", [id, u.id])).rows[0];
  if (c?.starts_at && (Date.now() < +c.starts_at || Date.now() > +c.ends_at)) return bad("مسابقه شروع نشده یا تمام شده است");
  try {
    const r = await placeOrder(id, p.data.symbol, p.data, { userId: u.id });
    return r.ok ? NextResponse.json(r) : bad(r.reason);
  } catch (e) { return bad(`قیمت این نماد الان در دسترس نیست (${(e as Error).message.slice(0, 80)})`, 502); }
}
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const id = Number((await params).id); const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const ok = await cancelOrder(id, Number(req.nextUrl.searchParams.get("order")), u.id);
  return ok ? NextResponse.json({ ok }) : bad("سفارش باز پیدا نشد", 404);
}
