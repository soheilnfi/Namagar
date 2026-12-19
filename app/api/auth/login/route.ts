import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { verifyPassword, createSession, logEvent } from "@/lib/server/auth";
import { useBackupCode } from "@/lib/server/account";
import { check } from "@/lib/server/totp";
import { bad, ip, limited, sameOrigin } from "@/lib/server/http";

const Body = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200), code: z.string().max(16).optional() });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("ایمیل و رمز را وارد کنید");
  if (limited(`login:${ip(req)}`, 20, 900_000) || limited(`login:${p.data.email.toLowerCase()}`, 8, 900_000)) return bad("تعداد تلاش زیاد است؛ ۱۵ دقیقه بعد امتحان کنید", 429);
  const r = await db.query("SELECT id,password_hash,totp_enabled_at FROM users WHERE email=lower($1)", [p.data.email]);
  const u = r.rows[0];
  // same message either way: no account enumeration
  if (!u || !(await verifyPassword(p.data.password, u.password_hash))) { if (u) await logEvent(Number(u.id), "login-failed", ip(req)); return bad("ایمیل یا رمز نادرست است", 401); }
  if (u.totp_enabled_at) { // second step: the password alone is not enough
    if (!p.data.code) return NextResponse.json({ need2fa: true }, { status: 401 });
    // a 6-digit authenticator code, or one of the single-use backup codes (xxxxx-xxxxx)
    const backup = p.data.code.replace(/\s/g, "").length > 8;
    if (!(backup ? await useBackupCode(Number(u.id), p.data.code) : await check(Number(u.id), p.data.code))) { await logEvent(Number(u.id), "2fa-failed", ip(req)); return bad("کد ورود دومرحله‌ای درست نیست", 401); }
    if (backup) await logEvent(Number(u.id), "backup-code-used", ip(req));
  }
  await createSession(Number(u.id), "password");
  return NextResponse.json({ ok: true });
}
