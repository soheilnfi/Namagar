// What the sitemap, the feed and the llms files are built from: the live articles, and whether the section is on.
import { getSetting } from "../server/settings";
import { db } from "../server/db";
import { CATEGORIES } from "./categories";
import { coverPath, DISALLOW, type SitemapEntry } from "./seo";
import { PAGES } from "../seo/pages";
import { FEATURE_PATHS, pathOff } from "../featurePaths";
import { INSTRUMENTS } from "../market/instruments";
import { syncInstruments } from "../market/instrumentsServer";
import { articlePath, categoryPath, tagPath } from "./slug";
import { allLive, type Article } from "./store";

export async function liveArticles(): Promise<Article[]> { return (await getSetting("features")).learn === false ? [] : allLive(); }
/** Public pages worth indexing: everything in the pages table except what needs a sign-in (robots.txt closes those). */
const STATIC = [...Object.keys(PAGES).filter((p) => !DISALLOW.some((d) => p === d || p.startsWith(`${d}/`)) && !p.startsWith("/learn") && p !== "/charts"), "/chart/BTCUSDT"];
export async function sitemapEntries(): Promise<SitemapEntry[]> {
  const [arts, pages] = await Promise.all([liveArticles(), db.query("SELECT slug, updated_at FROM pages WHERE published ORDER BY position, slug").then((r) => r.rows as { slug: string; updated_at: Date }[]).catch(() => [])]);
  // a scheduled article is last changed when it goes live, not when its text was loaded
  const mod = (a: Article) => (a.publishedAt && a.publishedAt > a.updatedAt ? a.publishedAt : a.updatedAt);
  const newest = (xs: Article[]) => xs.reduce((m, a) => (mod(a) > m ? mod(a) : m), "");
  // a section switched off in the panel must not stay listed
  const flags = await getSetting("features"); const off = Object.entries(FEATURE_PATHS).filter(([k]) => flags[k as keyof typeof flags] === false).flatMap(([, v]) => v);
  await syncInstruments();
  // the curated symbols and the ones added in the panel; the exchange's full list would be hundreds of thin pages
  const out: SitemapEntry[] = [...STATIC, ...INSTRUMENTS.map((i) => `/symbols/${encodeURIComponent(i.symbol)}`)].filter((p) => !pathOff(p, off)).map((path) => ({ path }));
  for (const p of pages) out.push({ path: `/p/${p.slug}`, lastmod: new Date(p.updated_at).toISOString() });
  if (!arts.length) return out;
  out.push({ path: "/learn", lastmod: newest(arts) }, { path: "/learn/glossary" });
  for (const c of CATEGORIES) { const xs = arts.filter((a) => a.category === c.key); if (xs.length) out.push({ path: categoryPath(c.slug), lastmod: newest(xs) }); }
  const tags = new Map<string, Article[]>(); for (const a of arts) for (const t of a.tags) tags.set(t, [...(tags.get(t) ?? []), a]);
  for (const [t, xs] of tags) if (xs.length >= 3) out.push({ path: tagPath(t), lastmod: newest(xs) }); // thinner tag pages are noindex
  for (const a of arts) out.push({ path: articlePath(a.slug), lastmod: mod(a), image: { path: coverPath(a.slug), title: a.title } });
  return out;
}
