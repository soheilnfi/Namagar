import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/server/auth";
import { bad, ip, limited, sameOrigin } from "@/lib/server/http";
import { check, enabled } from "@/lib/server/totp";
import { openTradeSession, closeTradeSession } from "@/lib/server/tradeSession";
import { tradeCall } from "@/lib/trade/client";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`unlock:${u.id}`, 6, 300_000)) return bad("تلاش زیاد است؛ ۵ دقیقه بعد", 429);
  if (!(await enabled(u.id))) return bad("اول ورود دومرحله‌ای را فعال کنید", 403);
  const b = await req.json().catch(() => ({}));
  if (!(await check(u.id, String(b.code ?? "")))) return bad("کد درست نیست", 401);
  await openTradeSession(u.id, ip(req));
  const r = await tradeCall<{ newIp: boolean }>("sessionOpened", u.id, {}, { ip: ip(req) }).catch(() => ({ newIp: false }));
  return NextResponse.json({ ok: true, ...r });
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  await closeTradeSession(u.id); return NextResponse.json({ ok: true });
}
