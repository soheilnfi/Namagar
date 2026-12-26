import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/http";
import { member, isMod, notify, modLog } from "@/lib/server/social";
import { get, canRun, updateCode } from "@/lib/server/listings";
import { getScript, saveScript } from "@/lib/server/scripts";
import { userPlan } from "@/lib/billing/server";
import { compile, ScriptError } from "@/lib/script/lang";

type P = { params: Promise<{ id: string }> };
const idOf = async (p: P) => Number((await p.params).id) || 0;

export async function GET(_req: NextRequest, p: P) {
  const id = await idOf(p); const l = await get(id); const m = await member();
  if (!l || (l.hidden && l.userId !== m?.id && !isMod(m))) return bad("پیدا نشد", 404);
  const mine = l.userId === m?.id; const { code, ...rest } = l;
  const access = m ? await canRun(id, m.id) : false;
  const liked = m ? !!(await db.query("SELECT 1 FROM likes WHERE user_id=$1 AND kind='listing' AND ref_id=$2", [m.id, id])).rowCount : false;
  // protected code never leaves the server, not even to moderators
  return NextResponse.json({ ...rest, mine, access, liked, code: l.mode === "open" || mine ? code() : null, paidEnabled: process.env.MARKET_PAID_ENABLED === "1" });
}

const Act = z.discriminatedUnion("act", [
  z.object({ act: z.literal("install") }), z.object({ act: z.literal("like") }),
  z.object({ act: z.literal("update"), scriptId: z.string().uuid() }),
]);
export async function POST(req: NextRequest, p: P) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const id = await idOf(p); const l = await get(id); if (!l || l.hidden) return bad("پیدا نشد", 404);
  const a = Act.safeParse(await req.json().catch(() => null)); if (!a.success) return bad("ورودی نامعتبر");
  if (a.data.act === "like") {
    const ins = await db.query("INSERT INTO likes(user_id,kind,ref_id) VALUES($1,'listing',$2) ON CONFLICT DO NOTHING RETURNING 1", [m.id, id]);
    if (ins.rowCount) await db.query("UPDATE listings SET likes=likes+1 WHERE id=$1", [id]);
    else { await db.query("DELETE FROM likes WHERE user_id=$1 AND kind='listing' AND ref_id=$2", [m.id, id]); await db.query("UPDATE listings SET likes=greatest(0,likes-1) WHERE id=$1", [id]); }
    return NextResponse.json({ liked: !!ins.rowCount });
  }
  if (a.data.act === "update") { // author publishes a new version from one of their scripts
    if (l.userId !== m.id) return bad("forbidden", 403);
    const s = await getScript(m.id, a.data.scriptId); if (!s) return bad("اسکریپت پیدا نشد", 404);
    let isStrategy = false; try { isStrategy = compile(s.code).isStrategy; } catch (e) { return bad(e instanceof ScriptError ? `اسکریپت خطا دارد: ${e.message}` : "اسکریپت خطا دارد"); }
    return NextResponse.json({ version: await updateCode(id, m.id, s.code, isStrategy) });
  }
  // install
  if (l.price_toman > 0 && !(await canRun(id, m.id))) return bad("این اسکریپت پولی است و خرید آن هنوز فعال نیست", 402);
  const fresh = await db.query("INSERT INTO listing_access(user_id,listing_id,kind) VALUES($1,$2,'free') ON CONFLICT DO NOTHING RETURNING 1", [m.id, id]);
  if (fresh.rowCount) { await db.query("UPDATE listings SET installs=installs+1 WHERE id=$1", [id]); if (l.userId !== m.id) await notify(l.userId, `${m.displayName} اسکریپت «${l.name}» را نصب کرد`, `/market-scripts/${id}`); }
  if (l.mode === "open") { // open code: a private, editable copy in "my scripts"
    const { limits, scope } = await userPlan(m.id);
    const s = await saveScript(m.id, { name: `${l.name} (${l.author.handle ?? "بازارچه"})`, code: l.code() }, limits.scripts);
    if (!s) return bad(`سقف اسکریپت ${scope} ${limits.scripts} است`, 402);
    return NextResponse.json({ scriptId: s.id });
  }
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: NextRequest, p: P) { // author withdraws (hidden; installs keep nothing for protected)
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const id = await idOf(p);
  const r = await db.query("UPDATE listings SET hidden=true WHERE id=$1 AND user_id=$2", [id, m.id]);
  if (r.rowCount) await modLog(m.id, "author-withdraw", "listing", id);
  return NextResponse.json({ ok: !!r.rowCount });
}
