import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { checkUrl, saveWebhook, deliver } from "@/lib/server/webhook";

export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const w = (await db.query("SELECT url,last_status,created_at FROM webhooks WHERE user_id=$1", [u.id])).rows[0];
  return NextResponse.json(w ?? null);
}
export async function PUT(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`wh:${u.id}`, 10, 3600_000)) return bad("تغییر زیاد است؛ بعداً امتحان کنید", 429);
  const p = z.object({ url: z.string().max(500) }).safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const e = await checkUrl(p.data.url); if (e) return bad(e);
  return NextResponse.json({ secret: await saveWebhook(u.id, p.data.url) });
}
export async function POST(req: NextRequest) { // send a test event
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`whtest:${u.id}`, 5, 60_000)) return bad("درخواست زیاد است", 429);
  return NextResponse.json({ status: await deliver(u.id, "test", { message: "آزمایش وب‌هوک نماگر" }) });
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  await db.query("DELETE FROM webhooks WHERE user_id=$1", [u.id]); return NextResponse.json({ ok: true });
}
