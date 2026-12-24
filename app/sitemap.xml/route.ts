// Sitemap: public pages, published static pages, and only the articles, categories and tags that are live right now.
import { siteUrl } from "@/lib/server/site";
import { sitemapXml } from "@/lib/learn/seo";
import { sitemapEntries } from "@/lib/learn/feeds";
export const dynamic = "force-dynamic";
export async function GET() { return new Response(sitemapXml(await siteUrl(), await sitemapEntries()), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=600" } }); }
