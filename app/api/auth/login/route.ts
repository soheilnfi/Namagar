import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { verifyPassword, createSession, logEvent } from "@/lib/server/auth";
import { useBackupCode } from "@/lib/server/account";
import { check } from "@/lib/server/totp";
import { bad, giveBack, ip, limited, sameOrigin, take } from "@/lib/server/http";
import { DEVICE_COOKIE, DEVICE_DAYS, deviceToken, loginAttempt, trustedDevice } from "@/lib/server/loginGuard";

const Body = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200), code: z.string().max(16).optional() });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("ایمیل و رمز را وارد کنید");
  const at = ip(req);
  const tooMany = () => bad("تعداد تلاش زیاد است؛ ۱۵ دقیقه بعد امتحان کنید", 429);
  if (limited(`login:${at}`, 20, 900_000)) return tooMany();
  const email = p.data.email.toLowerCase();
  const u = (await db.query("SELECT id,password_hash,totp_enabled_at FROM users WHERE email=$1", [email])).rows[0];
  const trusted = !!u && trustedDevice(req.cookies.get(DEVICE_COOKIE)?.value, Number(u.id), u.password_hash);
  const attempt = loginAttempt(email, at, trusted); if (!attempt) return tooMany();
  // same message either way: no account enumeration
  if (!u || !(await verifyPassword(p.data.password, u.password_hash))) { if (u) await logEvent(Number(u.id), "login-failed", at); return bad("ایمیل یا رمز نادرست است", 401); }
  if (u.totp_enabled_at) { // second step: the password alone is not enough
    if (!p.data.code) { attempt.notAFailure(); return NextResponse.json({ need2fa: true }, { status: 401 }); }
    // wrong codes need the password first, so this account-wide cap cannot be used to lock someone out from outside
    const codes = `2fa:${u.id}`; if (!take(codes, 10, 900_000)) return tooMany();
    // a 6-digit authenticator code, or one of the single-use backup codes (xxxxx-xxxxx)
    const backup = p.data.code.replace(/\s/g, "").length > 8;
    if (!(backup ? await useBackupCode(Number(u.id), p.data.code) : await check(Number(u.id), p.data.code))) { await logEvent(Number(u.id), "2fa-failed", at); return bad("کد ورود دومرحله‌ای درست نیست", 401); }
    giveBack(codes);
    if (backup) await logEvent(Number(u.id), "backup-code-used", at);
  }
  attempt.succeeded();
  await createSession(Number(u.id), "password");
  const res = NextResponse.json({ ok: true });
  const device = deviceToken(Number(u.id), u.password_hash);
  if (device) res.cookies.set(DEVICE_COOKIE, device, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/api/auth", maxAge: DEVICE_DAYS * 86400 });
  return res;
}
