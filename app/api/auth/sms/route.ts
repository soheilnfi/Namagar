import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { createSession, logEvent } from "@/lib/server/auth";
import { check } from "@/lib/server/totp";
import { bad, ip, limited, sameOrigin } from "@/lib/server/http";
import { checkOtp, devPhoneUser, devSmsCode, issueOtp, normPhone, smsAvailable, useBackupCode } from "@/lib/server/account";
import { getSetting } from "@/lib/server/settings";

// Sign in with a one-time SMS code, for accounts that have verified a mobile number. Same answer whether or not the
// number has an account (no enumeration). Accounts with 2FA still need their authenticator or backup code.
const Body = z.object({ phone: z.string().max(20), code: z.string().max(10).optional(), code2: z.string().max(16).optional() });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const dev = devSmsCode();
  if (!dev && (!smsAvailable() || !(await getSetting("signup")).smsLogin)) return bad("ورود با پیامک فعلاً در دسترس نیست", 503);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("شماره را درست وارد کنید");
  const phone = normPhone(p.data.phone); if (!phone) return bad("شماره‌ی موبایل معتبر نیست (مثل ۰۹۱۲۱۲۳۴۵۶۷)");
  if (limited(`sms:${ip(req)}`, 10, 3600_000) || limited(`sms:${phone}`, 5, 3600_000)) return bad("تعداد درخواست زیاد است؛ بعداً امتحان کنید", 429);
  // development: any number, fixed code, no SMS sent
  if (dev) {
    if (!p.data.code) return NextResponse.json({ sent: true });
    if (p.data.code.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).trim() !== dev) return bad("کد درست نیست یا منقضی شده", 401);
    const du = await devPhoneUser(phone);
    if (du.totp_enabled_at) {
      const c2 = p.data.code2 ?? ""; if (!c2) return NextResponse.json({ need2fa: true }, { status: 401 });
      const okk = c2.replace(/\s/g, "").length > 8 ? await useBackupCode(Number(du.id), c2) : await check(Number(du.id), c2);
      if (!okk) return bad("کد ورود دومرحله‌ای درست نیست", 401);
    }
    await createSession(Number(du.id), "sms");
    return NextResponse.json({ ok: true });
  }
  const u = (await db.query("SELECT id, totp_enabled_at FROM users WHERE phone=$1 AND phone_verified_at IS NOT NULL AND deleted_at IS NULL", [phone])).rows[0];
  if (!p.data.code) {
    if (u) { const e = await issueOtp(phone, "login", Number(u.id)); if (e) return bad(e, 429); }
    return NextResponse.json({ sent: true });
  }
  // with 2FA on, a correct SMS code first asks for the second factor without being spent
  if (u?.totp_enabled_at && !p.data.code2) return (await checkOtp(phone, "login", p.data.code, false)) != null ? NextResponse.json({ need2fa: true }, { status: 401 }) : bad("کد درست نیست یا منقضی شده", 401);
  const ok = await checkOtp(phone, "login", p.data.code);
  if (ok == null || !u) return bad("کد درست نیست یا منقضی شده", 401);
  if (u.totp_enabled_at) {
    const c2 = p.data.code2 ?? ""; const okk = c2.replace(/\s/g, "").length > 8 ? await useBackupCode(Number(u.id), c2) : await check(Number(u.id), c2);
    if (!okk) { await logEvent(Number(u.id), "2fa-failed", ip(req)); return bad("کد ورود دومرحله‌ای درست نیست", 401); }
  }
  await createSession(Number(u.id), "sms");
  return NextResponse.json({ ok: true });
}
