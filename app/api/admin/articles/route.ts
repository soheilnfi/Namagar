// Articles in the admin panel (content role): list with filters, one article with its automated check, the topic map,
// and the workflow actions: save, schedule, publish now, unpublish. Every change goes to the append-only admin_log.
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { staff, isErr, adminLog } from "@/lib/server/admin";
import { bad } from "@/lib/server/http";
import { CATEGORIES, categoryOf } from "@/lib/learn/categories";
import { ARTICLES } from "@/lib/learn/content";
import { slugOk } from "@/lib/learn/slug";
import { invalidateLive } from "@/lib/learn/store";
import { errorsOf, validate, type Draft } from "@/lib/learn/validate";

const WORDS = "coalesce(array_length(regexp_split_to_array(btrim(a.body), '\\s+'), 1), 0)";
const draftOf = (r: Record<string, unknown>): Draft => ({ slug: r.slug as string, title: r.title as string, metaTitle: r.meta_title as string, metaDescription: r.meta_description as string, summary: r.summary as string, keyword: r.keyword as string,
  category: r.category as string, tags: r.tags as string[], coverAlt: r.cover_alt as string, pillar: r.pillar as boolean, body: r.body as string });
/** Automated check of one article against every other article and planned topic. */
async function issuesOf(d: Draft) {
  const [all, topics] = await Promise.all([db.query("SELECT slug, title, meta_title, meta_description, keyword FROM articles WHERE slug <> $1", [d.slug]), db.query("SELECT slug FROM content_topics")]);
  const slugs = new Set<string>([...all.rows.map((x) => x.slug), ...topics.rows.map((x) => x.slug), ...ARTICLES.map((a) => a.slug), d.slug]);
  return validate(d, { slugs, others: all.rows.map((x) => ({ slug: x.slug, title: x.title, metaTitle: x.meta_title, metaDescription: x.meta_description, keyword: x.keyword })) });
}

export async function GET(req: NextRequest) {
  const s = await staff(req, "content"); if (isErr(s)) return s;
  const q = req.nextUrl.searchParams;
  if (q.get("view") === "topics") {
    const rows = (await db.query(`SELECT t.*, a.status, a.scheduled_at, a.published_at FROM content_topics t LEFT JOIN articles a ON a.slug = t.slug ORDER BY t.id`)).rows;
    return NextResponse.json({ rows, categories: CATEGORIES.map((c) => ({ key: c.key, fa: c.fa })) });
  }
  const slug = q.get("slug");
  if (slug) {
    const r = (await db.query(`SELECT a.*, ${WORDS} AS words, u.display_name AS editor FROM articles a LEFT JOIN users u ON u.id = a.updated_by WHERE a.slug = $1`, [slug])).rows[0];
    if (!r) return bad("مقاله پیدا نشد", 404);
    return NextResponse.json({ article: { ...r, id: Number(r.id) }, issues: await issuesOf(draftOf(r)) });
  }
  const text = (q.get("q") ?? "").trim().slice(0, 80); const status = q.get("status") ?? ""; const category = q.get("category") ?? "";
  const rows = (await db.query(`SELECT a.id, a.slug, a.title, a.status, a.category, a.keyword, a.pillar, a.scheduled_at, a.published_at, a.updated_at, a.views, ${WORDS} AS words, a.source_hash IS NULL AS edited
    FROM articles a WHERE ($1 = '' OR a.title ILIKE '%' || $1 || '%' OR a.slug ILIKE '%' || $1 || '%' OR a.keyword ILIKE '%' || $1 || '%') AND ($2 = '' OR a.status = $2) AND ($3 = '' OR a.category = $3)
    ORDER BY CASE a.status WHEN 'scheduled' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, coalesce(a.scheduled_at, a.published_at, a.created_at), a.id LIMIT 500`, [text, status, category])).rows;
  const stats = (await db.query("SELECT status, count(*)::int AS n FROM articles GROUP BY 1")).rows;
  const next = (await db.query("SELECT min(scheduled_at) AS first, max(scheduled_at) AS last FROM articles WHERE status = 'scheduled'")).rows[0];
  return NextResponse.json({ rows: rows.map((r) => ({ ...r, id: Number(r.id) })), stats: Object.fromEntries(stats.map((x) => [x.status, x.n])), next, categories: CATEGORIES.map((c) => ({ key: c.key, fa: c.fa })) });
}

const Slug = z.string().refine(slugOk, "slug");
const Body = z.discriminatedUnion("act", [
  z.object({ act: z.literal("save"), slug: Slug, isNew: z.boolean().optional(), title: z.string().trim().min(5).max(140), summary: z.string().trim().max(400), body: z.string().trim().min(50).max(120_000),
    tags: z.array(z.string().trim().min(1).max(30)).max(8), category: z.string().max(30), metaTitle: z.string().trim().max(120), metaDescription: z.string().trim().max(300), keyword: z.string().trim().max(80),
    keywords: z.array(z.string().trim().min(1).max(80)).max(8), coverAlt: z.string().trim().max(200), authorName: z.string().trim().max(60), pillar: z.boolean(), productLink: z.string().trim().max(120).regex(/^(\/[^\s]*)?$/),
    level: z.enum(["beginner", "intermediate", "advanced"]) }),
  z.object({ act: z.literal("schedule"), slug: Slug, at: z.string().datetime(), force: z.boolean().optional() }),
  z.object({ act: z.literal("publish"), slug: Slug, force: z.boolean().optional() }),
  z.object({ act: z.literal("unpublish"), slug: Slug }),
]);
export async function POST(req: NextRequest) {
  const s = await staff(req, "content"); if (isErr(s)) return s;
  const p = Body.safeParse(await req.json().catch(() => null)); if (!p.success) return bad("ورودی نامعتبر: " + p.error.issues[0]?.path.join("."));
  const d = p.data; const target = `article:${d.slug}`;
  const cur = (await db.query("SELECT * FROM articles WHERE slug = $1", [d.slug])).rows[0];
  const brief = (r: Record<string, unknown> | undefined) => (r ? { title: r.title, status: r.status, scheduledAt: r.scheduled_at, publishedAt: r.published_at, category: r.category, keyword: r.keyword, metaTitle: r.meta_title, chars: (r.body as string).length } : null);
  if (d.act === "save") {
    if (d.category && !categoryOf(d.category)) return bad("دسته‌ی نامعتبر");
    if (!cur && ARTICLES.some((x) => x.slug === d.slug)) return bad("این نشانی برای مقاله‌های پایه رزرو است");
    if (d.isNew && cur) return bad("مقاله‌ای با این نشانی هست");
    const args = [d.slug, d.title, d.summary, d.body, d.tags, d.level, d.category, d.metaTitle, d.metaDescription, d.keyword, d.keywords, d.coverAlt, d.authorName, d.pillar, d.productLink, s.id];
    // a change of the text moves the "updated" date readers see; source_hash NULL marks the row as edited here, so the content loader leaves it alone
    const r = await db.query(`INSERT INTO articles(slug, title, summary, body, tags, level, status, category, meta_title, meta_description, keyword, keywords, cover_alt, author_name, pillar, product_link, author_id, updated_by)
      VALUES ($1,$2,$3,$4,$5,$6,'draft',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$16)
      ON CONFLICT (slug) DO UPDATE SET title=$2, summary=$3, body=$4, tags=$5, level=$6, category=$7, meta_title=$8, meta_description=$9, keyword=$10, keywords=$11, cover_alt=$12, author_name=$13, pillar=$14, product_link=$15,
        updated_by=$16, source_hash=NULL, updated_at = CASE WHEN articles.body IS DISTINCT FROM $4 OR articles.title IS DISTINCT FROM $2 THEN now() ELSE articles.updated_at END RETURNING *`, args);
    await adminLog(s, cur ? "article.save" : "article.create", target, brief(cur), brief(r.rows[0]));
    invalidateLive();
    return NextResponse.json({ ok: true, issues: await issuesOf(draftOf(r.rows[0])) });
  }
  if (!cur) return bad("مقاله پیدا نشد", 404);
  if (d.act === "unpublish") {
    if (cur.status === "draft") return bad("این مقاله پیش‌نویس است");
    await db.query("UPDATE articles SET status = 'draft', updated_by = $2 WHERE slug = $1", [d.slug, s.id]);
    await adminLog(s, "article.unpublish", target, brief(cur), { status: "draft" }); invalidateLive();
    return NextResponse.json({ ok: true });
  }
  // nothing goes out (now or later) with errors from the automated check, unless the editor insists
  const errors = errorsOf(await issuesOf(draftOf(cur)));
  if (errors.length && !d.force) return NextResponse.json({ error: `بررسی خودکار ${errors.length} خطا دارد؛ اول آن‌ها را رفع کنید یا «با وجود خطا» را بزنید`, issues: errors }, { status: 409 });
  if (d.act === "schedule") {
    const at = new Date(d.at); if (at.getTime() < Date.now() + 60_000) return bad("زمان انتشار باید در آینده باشد");
    if (cur.status === "published") return bad("مقاله منتشر شده است؛ اول انتشار را لغو کنید");
    await db.query("UPDATE articles SET status = 'scheduled', scheduled_at = $2, updated_by = $3 WHERE slug = $1", [d.slug, at, s.id]);
    await adminLog(s, "article.schedule", target, brief(cur), { status: "scheduled", scheduledAt: at.toISOString(), forced: !!d.force && errors.length > 0 });
  } else {
    await db.query("UPDATE articles SET status = 'published', published_at = coalesce(published_at, now()), updated_by = $2 WHERE slug = $1", [d.slug, s.id]);
    await adminLog(s, "article.publish", target, brief(cur), { status: "published", forced: !!d.force && errors.length > 0 });
  }
  invalidateLive();
  return NextResponse.json({ ok: true });
}
