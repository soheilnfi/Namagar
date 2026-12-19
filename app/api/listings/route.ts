import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin, limited, ip } from "@/lib/server/http";
import { member, postBlock, autoReport } from "@/lib/server/social";
import { getScript } from "@/lib/server/scripts";
import { list, create } from "@/lib/server/listings";
import { compile, ScriptError } from "@/lib/script/lang";
import { scan } from "@/lib/social/moderation";

export async function GET(req: NextRequest) {
  if (limited(`ls:${ip(req)}`, 120, 60_000)) return bad("too many requests", 429);
  const q = req.nextUrl.searchParams; const kind = q.get("kind");
  if (q.get("installed")) { // listings the member has installed (for paper bots)
    const m = await member(); if (!m) return NextResponse.json([]);
    const r = await db.query("SELECT l.id,l.name,l.is_strategy,l.mode FROM listing_access a JOIN listings l ON l.id=a.listing_id WHERE a.user_id=$1 AND NOT l.hidden ORDER BY a.created_at DESC", [m.id]);
    return NextResponse.json(r.rows.map((x) => ({ ...x, id: Number(x.id) })));
  }
  return NextResponse.json(await list({ sort: q.get("sort") === "new" ? "new" : "popular", kind: kind === "strategy" || kind === "indicator" ? kind : undefined, q: q.get("q")?.slice(0, 40) || undefined, user: Number(q.get("user")) || undefined }));
}
const Body = z.object({ scriptId: z.string().uuid(), name: z.string().trim().min(3).max(60), description: z.string().trim().min(30).max(4000), mode: z.enum(["open", "protected"]), price: z.number().int().min(0).max(1_000_000_000).default(0) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const block = await postBlock(m, "listing"); if (block) return bad(block, 403);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر");
  if (p.data.price > 0 && process.env.MARKET_PAID_ENABLED !== "1") return bad("فروش اسکریپت هنوز فعال نیست (نیازمند قرارداد تسویه با فروشندگان)", 403);
  const s = await getScript(m.id, p.data.scriptId); if (!s) return bad("اسکریپت پیدا نشد", 404);
  let isStrategy = false; try { isStrategy = compile(s.code).isStrategy; } catch (e) { return bad(e instanceof ScriptError ? `اسکریپت خطا دارد: ${e.message}` : "اسکریپت خطا دارد"); }
  const v = scan(`${p.data.name}\n${p.data.description}`); if (v.action === "block") return bad(v.message!, 422);
  const id = await create(m.id, { name: p.data.name, description: p.data.description, mode: p.data.mode, price: p.data.price, code: s.code, isStrategy });
  if (v.action === "review") await autoReport("listing", id, v.flags.includes("advice") ? "advice" : "spam", `فیلتر خودکار: ${v.flags.join(", ")}`, 2);
  return NextResponse.json({ id });
}
