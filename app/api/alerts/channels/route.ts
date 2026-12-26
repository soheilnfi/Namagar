// Linking and verifying alert channels, quiet hours, and a test message.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentUser, logEvent } from "@/lib/server/auth";
import { bad, ip, limited, sameOrigin, take } from "@/lib/server/http";
import { CHANNEL_FA, confirmVerify, deliverExternal, linkUrlAvailable, startLink, startVerify, userChannels } from "@/lib/server/channels";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const A = z.discriminatedUnion("act", [
  z.object({ act: z.literal("link"), channel: z.enum(["telegram", "bale"]) }),
  z.object({ act: z.literal("eitaaStart"), token: z.string().trim().min(10).max(120).regex(/^[\w:.-]+$/), chatId: z.string().trim().min(1).max(60).regex(/^[@\w-]+$/) }),
  z.object({ act: z.literal("emailStart") }),
  z.object({ act: z.literal("confirm"), channel: z.enum(["eitaa", "email"]), code: z.string().trim().max(10) }),
  z.object({ act: z.literal("unlink"), channel: z.enum(["telegram", "bale", "eitaa"]) }),
  z.object({ act: z.literal("prefs"), quietFrom: z.union([hhmm, z.literal("")]), quietTo: z.union([hhmm, z.literal("")]), detailed: z.boolean() }),
  z.object({ act: z.literal("test"), channel: z.enum(["email", "telegram", "bale", "eitaa", "sms", "call"]) }),
]);
export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const c = await userChannels(u.id);
  return NextResponse.json({ ...c, fa: CHANNEL_FA, linkable: { telegram: linkUrlAvailable("telegram"), bale: linkUrlAvailable("bale") } });
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`chan:${u.id}`, 20, 600_000)) return bad("درخواست زیاد؛ چند دقیقه صبر کنید", 429);
  const p = A.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const d = p.data;
  switch (d.act) {
    case "link": { const r = await startLink(u.id, d.channel); return r ? NextResponse.json(r) : bad("ربات این پیام‌رسان هنوز راه‌اندازی نشده", 503); }
    case "eitaaStart": return (await startVerify(u.id, "eitaa", { token: d.token, chatId: d.chatId })) ? NextResponse.json({ sent: true }) : bad("ارسال به ایتا نشد؛ توکن ایتایار و شناسه‌ی کانال را بررسی کنید");
    case "emailStart":
      if (!take(`mailv:${u.id}`, 5, 3600_000)) return bad("درخواست زیاد؛ بعداً امتحان کنید", 429);
      return (await startVerify(u.id, "email", { email: u.email })) ? NextResponse.json({ sent: true }) : bad("ارسال ایمیل ممکن نشد", 503);
    case "confirm": // a 6-digit code now also opens organisation invitations: few guesses only
      if (!take(`vcode:${u.id}`, 5, 600_000)) return bad("تلاش زیاد است؛ ۱۰ دقیقه بعد امتحان کنید", 429);
      if (await confirmVerify(u.id, d.channel, d.code)) { if (d.channel === "email") await logEvent(u.id, "email-verified", ip(req)); return NextResponse.json({ ok: true }); }
      return bad("کد درست نیست یا منقضی شده", 401);
    case "unlink": await db.query("DELETE FROM channel_links WHERE user_id=$1 AND channel=$2", [u.id, d.channel]); return NextResponse.json({ ok: true });
    case "prefs": await db.query("UPDATE users SET alert_prefs=$2 WHERE id=$1", [u.id, JSON.stringify({ quietFrom: d.quietFrom || undefined, quietTo: d.quietTo || undefined, detailed: d.detailed })]); return NextResponse.json({ ok: true });
    case "test": { const r = await deliverExternal(u.id, null, [d.channel], { full: "این یک پیام آزمایشی از نماگر است.", title: "آزمایش هشدار نماگر" });
      const s = r[d.channel]; return s === "ok" ? NextResponse.json({ ok: true }) : bad(s === "quiet" ? "الان ساعت سکوت است" : s === "cap" ? "سقف ارسال امروز پر شده" : s === "not-linked" ? "این کانال وصل یا تأیید نشده" : "ارسال ناموفق بود"); }
  }
}
