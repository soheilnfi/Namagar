import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin, limited } from "@/lib/server/http";
import { startEnroll, check, enabled } from "@/lib/server/totp";
import { securityNotice, stepUp } from "@/lib/server/stepUp";
import { newBackupCodes } from "@/lib/server/account";
import { logEvent } from "@/lib/server/auth";
import { ip } from "@/lib/server/http";

export async function GET() { const u = await currentUser(); if (!u) return bad("unauthorized", 401); return NextResponse.json({ enabled: await enabled(u.id) }); }
const Body = z.object({ act: z.enum(["start", "confirm", "disable"]), code: z.string().max(16).optional(), password: z.string().max(200).optional() });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`totp:${u.id}`, 10, 300_000)) return bad("تلاش زیاد است؛ چند دقیقه صبر کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  if (p.data.act === "start") {
    if (await enabled(u.id)) return bad("ورود دومرحله‌ای فعال است");
    // the new secret is revealed only here, so asking for the password here also guards "confirm"
    const no = await stepUp(u.id, p.data.password); if (no) return bad(no, 401);
    return NextResponse.json(await startEnroll(u.id, u.email));
  }
  if (p.data.act === "confirm") {
    if (!(await check(u.id, p.data.code ?? "", true))) return bad("کد درست نیست");
    await db.query("UPDATE users SET totp_enabled_at=now() WHERE id=$1", [u.id]);
    await db.query("INSERT INTO trade_events(user_id,kind,detail) VALUES($1,'totp-enabled','{}')", [u.id]);
    await logEvent(u.id, "totp-enabled", ip(req)); await securityNotice(u.id, "ورود دومرحله‌ای برای حساب شما فعال شد");
    return NextResponse.json({ ok: true, backupCodes: await newBackupCodes(u.id) }); // shown once
  }
  // disabling needs a valid current code, and closes any open trading session
  if (!(await check(u.id, p.data.code ?? ""))) return bad("کد درست نیست");
  await db.query("UPDATE users SET totp_enabled_at=NULL, totp_secret=NULL WHERE id=$1", [u.id]);
  await db.query("DELETE FROM trade_unlocks WHERE user_id=$1", [u.id]);
  await db.query("DELETE FROM totp_backup_codes WHERE user_id=$1", [u.id]);
  await logEvent(u.id, "totp-disabled", ip(req));
  await db.query("INSERT INTO trade_events(user_id,kind,detail) VALUES($1,'totp-disabled','{}')", [u.id]);
  return NextResponse.json({ ok: true });
}
