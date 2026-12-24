// RSS 2.0 feed of the newest published articles.
import { siteUrl } from "@/lib/server/site";
import { rssXml } from "@/lib/learn/seo";
import { liveArticles } from "@/lib/learn/feeds";
import { toPub } from "@/lib/learn/store";
export const dynamic = "force-dynamic";
export async function GET() { return new Response(rssXml(await siteUrl(), (await liveArticles()).slice(0, 50).map(toPub)), { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=600" } }); }
