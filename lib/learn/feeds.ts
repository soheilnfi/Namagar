// What the sitemap, the feed and the llms files are built from: the live articles, and whether the section is on.
import { getSetting } from "../server/settings";
import { db } from "../server/db";
import { CATEGORIES } from "./categories";
import { coverPath, type SitemapEntry } from "./seo";
import { articlePath, categoryPath, tagPath } from "./slug";
import { allLive, type Article } from "./store";

export async function liveArticles(): Promise<Article[]> { return (await getSetting("features")).learn === false ? [] : allLive(); }
/** Public pages worth indexing: site and company pages, product landing pages, the learning section. */
const STATIC = ["/", "/about", "/blog", "/help", "/business", "/brokers", "/education", "/advertising", "/partners", "/careers", "/media-kit", "/accessibility", "/downloads", "/widgets", "/pricing", "/rules", "/status",
  "/market", "/screener", "/funds", "/options", "/codal", "/tools/gold", "/tools/crypto", "/chart/BTCUSDT", "/ideas", "/market-scripts", "/news", "/calendar", "/developers"];
export async function sitemapEntries(): Promise<SitemapEntry[]> {
  const [arts, pages] = await Promise.all([liveArticles(), db.query("SELECT slug, updated_at FROM pages WHERE published ORDER BY position, slug").then((r) => r.rows as { slug: string; updated_at: Date }[]).catch(() => [])]);
  // a scheduled article is last changed when it goes live, not when its text was loaded
  const mod = (a: Article) => (a.publishedAt && a.publishedAt > a.updatedAt ? a.publishedAt : a.updatedAt);
  const newest = (xs: Article[]) => xs.reduce((m, a) => (mod(a) > m ? mod(a) : m), ""); const out: SitemapEntry[] = STATIC.map((path) => ({ path }));
  for (const p of pages) out.push({ path: `/p/${p.slug}`, lastmod: new Date(p.updated_at).toISOString() });
  if (!arts.length) return out;
  out.push({ path: "/learn", lastmod: newest(arts) }, { path: "/learn/glossary" });
  for (const c of CATEGORIES) { const xs = arts.filter((a) => a.category === c.key); if (xs.length) out.push({ path: categoryPath(c.slug), lastmod: newest(xs) }); }
  const tags = new Map<string, Article[]>(); for (const a of arts) for (const t of a.tags) tags.set(t, [...(tags.get(t) ?? []), a]);
  for (const [t, xs] of tags) if (xs.length >= 3) out.push({ path: tagPath(t), lastmod: newest(xs) }); // thinner tag pages are noindex
  for (const a of arts) out.push({ path: articlePath(a.slug), lastmod: mod(a), image: { path: coverPath(a.slug), title: a.title } });
  return out;
}
