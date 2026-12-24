// /llms.txt: a map of the readable content for AI assistants (published articles only), each with its Markdown address.
import { siteUrl } from "@/lib/server/site";
import { llmsTxt } from "@/lib/learn/seo";
import { CATEGORIES } from "@/lib/learn/categories";
import { liveArticles } from "@/lib/learn/feeds";
import { toPub } from "@/lib/learn/store";
export const dynamic = "force-dynamic";
export async function GET() { return new Response(llmsTxt(await siteUrl(), (await liveArticles()).map(toPub), CATEGORIES), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=600" } }); }
