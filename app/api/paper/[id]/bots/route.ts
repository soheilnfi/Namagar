import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { userPlan } from "@/lib/billing/server";
import { getScript } from "@/lib/server/scripts";
import { canRun, runCode } from "@/lib/server/listings";
import { compile } from "@/lib/script/lang";
import { findInstrument } from "@/lib/market/instruments";
import { TIMEFRAMES } from "@/lib/market/types";

// A bot runs one of the user's saved scripts on a symbol and trades the paper account on its signals.
const Body = z.object({ scriptId: z.string().uuid().optional(), listingId: z.number().int().optional(), symbol: z.string().max(30), tf: z.enum(TIMEFRAMES as [string, ...string[]]), size: z.number().min(0.01).max(1), inputs: z.record(z.string().max(80), z.union([z.number().finite(), z.boolean()])).default({}) });
const own = async (id: number, userId: number) => !!(await db.query("SELECT 1 FROM paper_accounts WHERE id=$1 AND user_id=$2", [id, userId])).rows[0];
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const id = Number((await params).id); const u = await currentUser(); if (!u) return bad("وارد شوید", 401);
  if (!(await own(id, u.id))) return bad("پیدا نشد", 404);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const inst = findInstrument(p.data.symbol); if (!inst) return bad("نماد ناشناخته");
  if (inst.timeframes && !inst.timeframes.includes(p.data.tf as never)) return bad("این تایم‌فریم برای این نماد نیست");
  let code: string | null = null;
  if (p.data.listingId) { if (await canRun(p.data.listingId, u.id)) code = await runCode(p.data.listingId); }
  else if (p.data.scriptId) code = (await getScript(u.id, p.data.scriptId))?.code ?? null;
  if (!code) return bad("اسکریپت پیدا نشد", 404);
  try { if (!compile(code).isStrategy) return bad("این اسکریپت سیگنال معامله (buy/sell/exit) ندارد"); } catch { return bad("اسکریپت خطا دارد"); }
  const { limits } = await userPlan(u.id);
  const r = await db.query(`INSERT INTO paper_bots(account_id,script_id,listing_id,symbol,tf,size,inputs) SELECT $1,$2,$9,$3,$4,$5,$6
    WHERE (SELECT count(*) FROM paper_bots b JOIN paper_accounts a ON a.id=b.account_id WHERE a.user_id=$7 AND b.active) < $8 RETURNING id`,
    [id, p.data.listingId ? null : p.data.scriptId, inst.symbol, p.data.tf, p.data.size, JSON.stringify(p.data.inputs), u.id, limits.bots, p.data.listingId ?? null]);
  if (!r.rows[0]) return bad(limits.bots ? `سقف ربات فعال در اشتراک شما ${limits.bots} است` : "ربات معامله‌ی کاغذی در اشتراک پایه و بالاتر است", 402);
  return NextResponse.json({ id: Number(r.rows[0].id) });
}
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const id = Number((await params).id); const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const b = z.object({ bot: z.number().int(), active: z.boolean() }).safeParse(await req.json().catch(() => null)); if (!b.success) return bad("ورودی نامعتبر");
  if (!(await own(id, u.id))) return bad("پیدا نشد", 404);
  if (b.data.active) {
    const { limits } = await userPlan(u.id);
    const n = (await db.query("SELECT count(*)::int AS n FROM paper_bots b JOIN paper_accounts a ON a.id=b.account_id WHERE a.user_id=$1 AND b.active", [u.id])).rows[0].n;
    if (n >= limits.bots) return bad(`سقف ربات فعال در اشتراک شما ${limits.bots} است`, 402);
  }
  await db.query("UPDATE paper_bots SET active=$3 WHERE id=$1 AND account_id=$2", [b.data.bot, id, b.data.active]); return NextResponse.json({ ok: true });
}
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const id = Number((await params).id); const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (!(await own(id, u.id))) return bad("پیدا نشد", 404);
  await db.query("DELETE FROM paper_bots WHERE id=$1 AND account_id=$2", [Number(req.nextUrl.searchParams.get("bot")), id]); return NextResponse.json({ ok: true });
}
