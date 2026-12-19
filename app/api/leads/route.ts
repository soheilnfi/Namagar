// Website contact forms. Guests may send; limited per IP; a hidden field catches simple bots.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin, limited, ip } from "@/lib/server/http";

const LEAD_KINDS = ["business", "broker", "education", "ads", "careers", "partner", "media"] as const;
const Body = z.object({ kind: z.enum(LEAD_KINDS), name: z.string().trim().min(2).max(80), company: z.string().trim().max(120).default(""),
  contact: z.string().trim().min(5).max(120), message: z.string().trim().min(10).max(3000), website: z.string().max(0).optional() });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  if (limited(`lead:${ip(req)}`, 5, 3600_000)) return bad("درخواست زیاد است؛ کمی بعد دوباره بفرستید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("لطفاً نام، راه تماس و پیام (حداقل ۱۰ نویسه) را کامل کنید");
  const d = p.data;
  if (!/@|^[+\d۰-۹][\d۰-۹\s-]{6,}$/.test(d.contact)) return bad("ایمیل یا شماره‌ی تماس معتبر وارد کنید");
  await db.query("INSERT INTO leads(kind,name,company,contact,message,ip) VALUES($1,$2,$3,$4,$5,$6)", [d.kind, d.name, d.company, d.contact, d.message, ip(req)]);
  return NextResponse.json({ ok: true });
}
