// Articles as the public pages, the feeds and the admin panel read them. One rule decides what the public sees:
// status 'published' with a publish time that has passed (LIVE). Drafts and scheduled articles never match it.
import { db } from "../server/db";
import { ARTICLES } from "./content";
import { parse, wordCount } from "./markdown";
import { TEAM, type Pub } from "./seo";

export type Article = {
  id: number | null; slug: string; title: string; summary: string; body: string; tags: string[]; level: string; status: string; category: string;
  metaTitle: string; metaDescription: string; keyword: string; keywords: string[]; coverAlt: string; author: string; pillar: boolean; productLink: string;
  publishedAt: string | null; updatedAt: string; scheduledAt: string | null; builtin?: boolean;
};
export type Card = Pick<Article, "slug" | "title" | "summary" | "category" | "tags" | "coverAlt" | "publishedAt" | "pillar" | "level">;

export const LIVE = "a.status = 'published' AND a.published_at <= now()";
const CARD = "a.slug, a.title, a.summary, a.category, a.tags, a.cover_alt, a.published_at, a.pillar, a.level";
const FULL = `a.id, ${CARD}, a.body, a.status, a.meta_title, a.meta_description, a.keyword, a.keywords, coalesce(nullif(a.author_name, ''), u.display_name, '') AS author, a.product_link, a.updated_at, a.scheduled_at`;
const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
type R = Record<string, unknown>;
const card = (r: R): Card => ({ slug: r.slug as string, title: r.title as string, summary: r.summary as string, category: r.category as string, tags: r.tags as string[], coverAlt: (r.cover_alt as string) || `کاور مقاله‌ی «${r.title}»`, publishedAt: iso(r.published_at), pillar: !!r.pillar, level: r.level as string });
const full = (r: R): Article => ({ ...card(r), id: Number(r.id), body: r.body as string, status: r.status as string, metaTitle: (r.meta_title as string) || `${r.title} | آموزش نماگر`, metaDescription: (r.meta_description as string) || (r.summary as string),
  keyword: r.keyword as string, keywords: r.keywords as string[], author: (r.author as string) || TEAM, productLink: r.product_link as string, updatedAt: iso(r.updated_at)!, scheduledAt: iso(r.scheduled_at) });

// The four starter articles that ship with the code. Each steps aside (permanent redirect) once the article that covers
// its subject in depth is live, so two pages never compete for one query.
const BUILTIN_DATE = "2026-12-19T06:30:00.000Z";
const BUILTIN_META: Record<string, { category: string; replacedBy: string }> = {
  "candles-and-timeframes": { category: "technical", replacedBy: "کندل-چیست" }, "tse-trading-rules": { category: "bourse", replacedBy: "قوانین-معاملات-بورس" },
  "gold-coin-bubble": { category: "gold", replacedBy: "حباب-سکه" }, "honest-backtest": { category: "algo", replacedBy: "بک-تست-چیست" },
};
export const builtins = (): Article[] => ARTICLES.map((b) => ({ id: null, slug: b.slug, title: b.title, summary: b.summary, body: b.body, tags: b.tags, level: b.level, status: "published", category: BUILTIN_META[b.slug]?.category ?? "",
  metaTitle: `${b.title} | آموزش نماگر`, metaDescription: b.summary, keyword: "", keywords: [], coverAlt: `کاور مقاله‌ی «${b.title}»`, author: TEAM, pillar: false, productLink: "", publishedAt: BUILTIN_DATE, updatedAt: BUILTIN_DATE, scheduledAt: null, builtin: true }));
export const replacementOf = (slug: string) => BUILTIN_META[slug]?.replacedBy ?? null;

let slugsAt = 0; let slugs = new Set<string>();
/** Slugs of everything a reader can open right now (cached 30 s): article links to anything else are shown as plain text. */
export async function liveSlugs(): Promise<Set<string>> {
  if (Date.now() - slugsAt < 30_000) return slugs;
  const r = await db.query(`SELECT a.slug FROM articles a WHERE ${LIVE}`).catch(() => null);
  if (r) { slugs = new Set([...r.rows.map((x) => x.slug as string), ...ARTICLES.map((a) => a.slug)]); slugsAt = Date.now(); }
  return slugs;
}
export const invalidateLive = () => { slugsAt = 0; };
/** Starter articles still on show (not yet replaced by a live article). */
async function shownBuiltins(): Promise<Article[]> { const live = await liveSlugs(); return builtins().filter((b) => !live.has(replacementOf(b.slug) ?? "")); }

export async function getLive(slug: string): Promise<Article | null> {
  const b = builtins().find((x) => x.slug === slug); if (b) return b;
  const r = await db.query(`SELECT ${FULL} FROM articles a LEFT JOIN users u ON u.id = a.author_id WHERE a.slug = $1 AND ${LIVE}`, [slug]).catch(() => null);
  return r?.rows[0] ? full(r.rows[0]) : null;
}
/** Any status: for the staff preview and the admin panel only. */
export async function getAny(slug: string): Promise<Article | null> {
  const r = await db.query(`SELECT ${FULL} FROM articles a LEFT JOIN users u ON u.id = a.author_id WHERE a.slug = $1`, [slug]);
  return r.rows[0] ? full(r.rows[0]) : null;
}
export async function listLive(o: { category?: string; tag?: string; limit: number; offset: number }): Promise<{ rows: Card[]; total: number }> {
  const where = [LIVE]; const args: unknown[] = [];
  if (o.category) { args.push(o.category); where.push(`a.category = $${args.length}`); }
  if (o.tag) { args.push(o.tag); where.push(`$${args.length} = ANY(a.tags)`); }
  const r = await db.query(`SELECT ${CARD} FROM articles a WHERE ${where.join(" AND ")} ORDER BY a.published_at DESC, a.id DESC`, args).catch(() => ({ rows: [] as R[] }));
  const extra = (await shownBuiltins()).filter((b) => (!o.category || b.category === o.category) && (!o.tag || b.tags.includes(o.tag)));
  const all = [...r.rows.map(card), ...extra];
  return { rows: all.slice(o.offset, o.offset + o.limit), total: all.length };
}
/** Other live articles of the same category: the pillar first, then the ones sharing most tags. */
export async function related(a: Article, n = 6): Promise<Card[]> {
  if (!a.category) return [];
  const r = await db.query(`SELECT ${CARD} FROM articles a WHERE ${LIVE} AND a.category = $1 AND a.slug <> $2
    ORDER BY a.pillar DESC, cardinality(ARRAY(SELECT unnest(a.tags) INTERSECT SELECT unnest($3::text[]))) DESC, a.published_at DESC LIMIT $4`, [a.category, a.slug, a.tags, n]).catch(() => ({ rows: [] as R[] }));
  return r.rows.map(card);
}
export async function counts(): Promise<{ categories: Record<string, number>; tags: [string, number][]; total: number }> {
  const [c, t] = await Promise.all([
    db.query(`SELECT a.category, count(*)::int AS n FROM articles a WHERE ${LIVE} GROUP BY 1`).catch(() => ({ rows: [] as R[] })),
    db.query(`SELECT t AS tag, count(*)::int AS n FROM articles a, unnest(a.tags) t WHERE ${LIVE} GROUP BY 1 ORDER BY n DESC, t LIMIT 60`).catch(() => ({ rows: [] as R[] })),
  ]);
  const categories: Record<string, number> = {}; for (const x of c.rows) categories[x.category as string] = x.n as number;
  const tags = new Map<string, number>(t.rows.map((x) => [x.tag as string, x.n as number]));
  for (const b of await shownBuiltins()) { categories[b.category] = (categories[b.category] ?? 0) + 1; for (const g of b.tags) tags.set(g, (tags.get(g) ?? 0) + 1); }
  return { categories, tags: [...tags].sort((x, y) => y[1] - x[1]), total: Object.values(categories).reduce((s, n) => s + n, 0) };
}
/** Everything live, newest first, with text: for the sitemap, the feed and the llms files. */
export async function allLive(): Promise<Article[]> {
  const r = await db.query(`SELECT ${FULL} FROM articles a LEFT JOIN users u ON u.id = a.author_id WHERE ${LIVE} ORDER BY a.published_at DESC, a.id DESC`).catch(() => ({ rows: [] as R[] }));
  return [...r.rows.map(full), ...(await shownBuiltins())];
}
export const toPub = (a: Article): Pub => ({ slug: a.slug, title: a.title, summary: a.summary, metaTitle: a.metaTitle, metaDescription: a.metaDescription, category: a.category, tags: a.tags, keyword: a.keyword, coverAlt: a.coverAlt, author: a.author,
  publishedAt: a.publishedAt ?? a.updatedAt, updatedAt: a.updatedAt, body: a.body });
export const wordsOf = (body: string) => wordCount(parse(body));
