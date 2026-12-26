import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bad, ip, limited, sameOrigin } from "@/lib/server/http";
import { normPhone } from "@/lib/server/account";
import { linkBase, mailReady, mailReset, takeRecovery, textReady, textReset } from "@/lib/server/recovery";

export async function GET(req: NextRequest) { return NextResponse.json({ email: mailReady(req.nextUrl.origin), sms: await textReady() }); }
const Body = z.union([z.object({ email: z.string().trim().email().max(200) }), z.object({ phone: z.string().max(20) })]);
/** Ask for a reset link or code. The answer is always the same; the lookup and the sending happen after it, so the
 *  time it takes says nothing either. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ایمیل را درست وارد کنید");
  const tooMany = () => bad("تعداد درخواست زیاد است؛ یک ساعت بعد امتحان کنید", 429);
  if (limited(`forgot:${ip(req)}`, 10, 3600_000)) return tooMany();
  if ("email" in p.data) {
    const base = linkBase(req.nextUrl.origin); if (!mailReady(req.nextUrl.origin) || !base) return bad("بازیابی با ایمیل فعلاً در دسترس نیست", 503);
    const email = p.data.email.toLowerCase(); if (!takeRecovery(email, true)) return tooMany();
    after(() => mailReset(email, base).catch((e) => console.error("password reset", (e as Error).message)));
  } else {
    if (!(await textReady())) return bad("بازیابی با پیامک فعلاً در دسترس نیست", 503);
    const phone = normPhone(p.data.phone); if (!phone) return bad("شماره‌ی موبایل معتبر نیست (مثل ۰۹۱۲۱۲۳۴۵۶۷)");
    if (!takeRecovery(phone, false)) return tooMany();
    after(() => textReset(phone).catch((e) => console.error("password reset", (e as Error).message)));
  }
  return NextResponse.json({ sent: true });
}
