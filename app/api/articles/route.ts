// Staff and teacher articles. Only moderators/admins publish for now; selling courses needs payouts (placeholder).
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { bad, sameOrigin } from "@/lib/server/http";
import { member, isMod, modLog } from "@/lib/server/social";
import { ARTICLES } from "@/lib/learn/content";

const Body = z.object({ slug: z.string().regex(/^[a-z0-9-]{3,80}$/), title: z.string().trim().min(5).max(140), summary: z.string().trim().max(400), body: z.string().trim().min(100).max(60_000),
  tags: z.array(z.string().trim().min(1).max(30)).max(8), level: z.enum(["beginner", "intermediate", "advanced"]), status: z.enum(["draft", "published"]) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const m = await member(); if (!isMod(m)) return bad("فقط تیم محتوا", 403);
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر: " + p.error.issues[0]?.path.join("."));
  const a = p.data; if (ARTICLES.some((x) => x.slug === a.slug)) return bad("این نشانی برای مقاله‌های پایه رزرو است");
  // an existing address is updated only by its author, and never a row the content workflow manages or one a moderator hid
  const saved = await db.query(`INSERT INTO articles(slug,author_id,title,summary,body,tags,level,status,published_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $8='published' THEN now() END)
    ON CONFLICT (slug) DO UPDATE SET title=$3,summary=$4,body=$5,tags=$6,level=$7,status=$8,published_at=coalesce(articles.published_at,CASE WHEN $8='published' THEN now() END)
    WHERE articles.author_id=$2 AND articles.status IN ('draft','published') AND articles.category='' AND articles.updated_by IS NULL AND articles.source_hash IS NULL RETURNING 1`,
    [a.slug, m!.id, a.title, a.summary, a.body, a.tags, a.level, a.status]);
  if (!saved.rowCount) return bad("مقاله‌ای با این نشانی هست که از این‌جا تغییر نمی‌کند؛ نشانی دیگری انتخاب کنید", 409);
  await modLog(m!.id, `article-${a.status}`, "article", a.slug);
  return NextResponse.json({ ok: true });
}
