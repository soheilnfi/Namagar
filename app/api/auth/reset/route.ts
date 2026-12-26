import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { createSession, logEvent } from "@/lib/server/auth";
import { checkOtp, normPhone } from "@/lib/server/account";
import { bad, giveBack, ip, limited, sameOrigin, take } from "@/lib/server/http";
import { finishReset, resetOwner } from "@/lib/server/recovery";
import { secondFactor } from "@/lib/server/stepUp";
import { enabled } from "@/lib/server/totp";

const pw = z.string().min(8).max(200); const code2 = z.string().max(16).optional();
const Body = z.union([
  z.object({ token: z.string().regex(/^[\w-]{43}$/), password: pw.optional(), code2 }),
  z.object({ phone: z.string().max(20), code: z.string().max(10), password: pw, code2 }),
]);
/** Set a new password with the emailed link or the texted code. An account with two-factor sign-in still needs its second
 *  factor. A token without a password only asks whether the link is still good. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const at = ip(req); if (limited(`reset:${at}`, 30, 900_000)) return bad("تعداد تلاش زیاد است؛ ۱۵ دقیقه بعد امتحان کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("رمز حداقل ۸ نویسه لازم است");
  const d = p.data; const need2fa = () => NextResponse.json({ need2fa: true }, { status: 401 });
  const dead = () => bad("این پیوند استفاده شده یا منقضی شده است؛ یک پیوند تازه بگیرید", 410);
  let id: number; let phone = ""; const token = "token" in d ? d.token : null;
  if ("token" in d) {
    const owner = await resetOwner(d.token); if (!owner) return dead(); id = owner;
    if (!d.password) return NextResponse.json({ valid: true, need2fa: await enabled(id) });
  } else {
    // the code is looked at first and used up only once the second factor is in
    phone = normPhone(d.phone) ?? ""; const who = phone ? await checkOtp(phone, "reset", d.code, false) : null;
    if (!who) return bad("کد درست نیست یا منقضی شده", 401); id = who;
  }
  if (await enabled(id)) {
    if (!d.code2) return need2fa();
    const key = `2fa:${id}`; if (!take(key, 10, 900_000)) return bad("تعداد تلاش زیاد است؛ ۱۵ دقیقه بعد امتحان کنید", 429);
    if (!(await secondFactor(id, d.code2))) { await logEvent(id, "2fa-failed", at); return bad("کد ورود دومرحله‌ای درست نیست", 401); }
    giveBack(key);
  }
  if (phone && !(await db.query("DELETE FROM phone_otps WHERE phone=$1 AND purpose='reset' AND user_id=$2", [phone, id])).rowCount) return bad("کد درست نیست یا منقضی شده", 401);
  if (!(await finishReset(id, d.password!, token, at))) return dead();
  await createSession(id, "reset");
  return NextResponse.json({ ok: true });
}
