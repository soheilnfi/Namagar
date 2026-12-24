import { siteUrl } from "@/lib/server/site";
import { robotsTxt } from "@/lib/learn/seo";
export const dynamic = "force-dynamic";
export async function GET() { return new Response(robotsTxt(await siteUrl()), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } }); }
