// Historical run of a filter on daily candles, with forward returns.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GroupS } from "@/lib/screener/eval";
import { prepare, historical } from "@/lib/screener/server";
import { currentUser } from "@/lib/server/auth";
import { userPlan } from "@/lib/billing/server";
import { bad, limited } from "@/lib/server/http";

const Body = z.object({ group: GroupS, markets: z.array(z.enum(["crypto", "gold", "fx", "metal", "commodity", "stock"])).max(6).default([]), code: z.string().max(3000).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), horizons: z.array(z.number().int().min(1).max(250)).min(1).max(4).default([5, 20]) });
export async function POST(req: NextRequest) {
  const u = await currentUser(); if (!u) return bad("برای اجرای تاریخی وارد شوید", 401);
  if (limited(`scrh:${u.id}`, 10, 60_000)) return bad("درخواست زیاد است؛ یک دقیقه صبر کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  const date = Date.parse(p.data.date + "T23:59:59Z") / 1000; if (!(date < Date.now() / 1000) || date < Date.now() / 1000 - 5 * 365 * 86400) return bad("تاریخ باید در پنج سال گذشته باشد");
  const { limits, scope } = await userPlan(u.id);
  let f; try { f = prepare(p.data); } catch (e) { return bad((e as Error).message); }
  if (f.conditions > limits.screenerConditions) return bad(`سقف شرط فیلتر ${scope} ${limits.screenerConditions} است`, 402);
  return NextResponse.json(await historical(f, date, p.data.horizons));
}
