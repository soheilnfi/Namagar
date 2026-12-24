// /llms-full.txt: the full text of every published article as Markdown, in one file.
import { siteUrl } from "@/lib/server/site";
import { llmsFull } from "@/lib/learn/seo";
import { liveArticles } from "@/lib/learn/feeds";
import { liveSlugs, toPub } from "@/lib/learn/store";
export const dynamic = "force-dynamic";
export async function GET() { return new Response(llmsFull(await siteUrl(), (await liveArticles()).map(toPub), await liveSlugs()), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=600" } }); }
