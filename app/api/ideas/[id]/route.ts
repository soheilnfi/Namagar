import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/http";
import { member, isMod, autoReport, modLog, notify } from "@/lib/server/social";
import { getIdea } from "@/lib/server/ideas";
import { scan } from "@/lib/social/moderation";
import { getSeries } from "@/lib/market/registry";
import type { Timeframe } from "@/lib/market/types";

type P = { params: Promise<{ id: string }> };
const idOf = async (p: P) => Number((await p.params).id) || 0;

export async function GET(_req: NextRequest, p: P) {
  const id = await idOf(p); const m = await member(); const i = await getIdea(id, m?.id);
  if (!i || ((i.hidden || i.deleted) && i.userId !== m?.id && !isMod(m))) return bad("تحلیل پیدا نشد", 404);
  await db.query("UPDATE ideas SET views=views+1 WHERE id=$1", [id]);
  return NextResponse.json({ ...i, mine: i.userId === m?.id, canModerate: isMod(m) });
}

const Edit = z.object({ title: z.string().trim().min(5).max(120), body: z.string().trim().min(30).max(8000) });
const Update = z.object({ update: z.string().trim().min(5).max(2000) });
const Act = z.object({ action: z.enum(["like", "save", "reshare"]) });

export async function POST(req: NextRequest, p: P) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const id = await idOf(p); const raw = await req.json().catch(() => null);
  const idea = (await db.query("SELECT user_id,title,symbol,tf,status FROM ideas WHERE id=$1 AND deleted_at IS NULL AND NOT hidden", [id])).rows[0];
  if (!idea) return bad("تحلیل پیدا نشد", 404);
  const a = Act.safeParse(raw);
  if (a.success) {
    if (a.data.action === "like") {
      const ins = await db.query("INSERT INTO likes(user_id,kind,ref_id) VALUES($1,'idea',$2) ON CONFLICT DO NOTHING RETURNING 1", [m.id, id]);
      if (ins.rowCount) {
        await db.query("UPDATE ideas SET likes=likes+1 WHERE id=$1", [id]);
        if (Number(idea.user_id) !== m.id) await notify(Number(idea.user_id), `${m.displayName} تحلیل «${idea.title}» را پسندید`, `/ideas/${id}`);
        return NextResponse.json({ liked: true });
      }
      await db.query("DELETE FROM likes WHERE user_id=$1 AND kind='idea' AND ref_id=$2", [m.id, id]);
      await db.query("UPDATE ideas SET likes=greatest(0,likes-1) WHERE id=$1", [id]);
      return NextResponse.json({ liked: false });
    }
    if (a.data.action === "reshare") { // shows the idea in the resharer's followers' feed; the author's own idea is not reshared
      if (Number(idea.user_id) === m.id) return bad("تحلیل خودتان را نمی‌توانید بازنشر کنید");
      if (m.banned || m.mutedUntil) return bad("امکان بازنشر برای حساب شما بسته است", 403);
      const ins = await db.query("INSERT INTO reshares(user_id,idea_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1", [m.id, id]);
      if (ins.rowCount) { await db.query("UPDATE ideas SET reshares=reshares+1 WHERE id=$1", [id]); await notify(Number(idea.user_id), `${m.displayName} تحلیل «${idea.title}» را بازنشر کرد`, `/ideas/${id}`); }
      else { await db.query("DELETE FROM reshares WHERE user_id=$1 AND idea_id=$2", [m.id, id]); await db.query("UPDATE ideas SET reshares=greatest(0,reshares-1) WHERE id=$1", [id]); }
      return NextResponse.json({ reshared: !!ins.rowCount });
    }
    const ins = await db.query("INSERT INTO saves(user_id,idea_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING 1", [m.id, id]);
    if (!ins.rowCount) await db.query("DELETE FROM saves WHERE user_id=$1 AND idea_id=$2", [m.id, id]);
    return NextResponse.json({ saved: !!ins.rowCount });
  }
  const u = Update.safeParse(raw);
  if (u.success) { // dated follow-up by the author; the original stays as published
    if (Number(idea.user_id) !== m.id) return bad("فقط نویسنده می‌تواند به‌روزرسانی بنویسد", 403);
    const v = scan(u.data.update); if (v.action === "block") return bad(v.message!, 422);
    const s = await getSeries(idea.symbol, idea.tf as Timeframe, 2).catch(() => null);
    await db.query("INSERT INTO idea_updates(idea_id,body,price) VALUES($1,$2,$3)", [id, u.data.update, s?.candles.at(-1)?.c ?? null]);
    if (v.action === "review") await autoReport("idea", id, "advice", `به‌روزرسانی: ${v.flags.join(", ")}`, 2);
    return NextResponse.json({ ok: true });
  }
  return bad("ورودی نامعتبر");
}

/** Text edits only: direction, target, stop and entry are fixed at publish. Every version is kept. */
export async function PATCH(req: NextRequest, p: P) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const id = await idOf(p); const e = Edit.safeParse(await req.json().catch(() => null)); if (!e.success) return bad("ورودی نامعتبر");
  const v = scan(`${e.data.title}\n${e.data.body}`); if (v.action === "block") return bad(v.message!, 422);
  const c = await db.connect();
  try {
    await c.query("BEGIN");
    const r = await c.query("UPDATE ideas SET title=$3, body=$4, edits=edits+1, updated_at=now() WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL RETURNING edits", [id, m.id, e.data.title, e.data.body]);
    if (!r.rows[0]) { await c.query("ROLLBACK"); return bad("تحلیل پیدا نشد", 404); }
    await c.query("INSERT INTO idea_revisions(idea_id,n,title,body) VALUES($1,$2,$3,$4)", [id, r.rows[0].edits, e.data.title, e.data.body]);
    await c.query("COMMIT");
  } catch (x) { await c.query("ROLLBACK"); throw x; } finally { c.release(); }
  if (v.action === "review") await autoReport("idea", id, "advice", `ویرایش: ${v.flags.join(", ")}`, 2);
  return NextResponse.json({ ok: true });
}

/** Author delete hides the idea but keeps it in the author's record (so deleting misses changes nothing). */
export async function DELETE(req: NextRequest, p: P) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!m) return bad("وارد شوید", 401);
  const id = await idOf(p);
  const r = await db.query("UPDATE ideas SET deleted_at=now() WHERE id=$1 AND user_id=$2 AND deleted_at IS NULL", [id, m.id]);
  if (r.rowCount) await modLog(m.id, "author-delete", "idea", id);
  return NextResponse.json({ ok: !!r.rowCount });
}
