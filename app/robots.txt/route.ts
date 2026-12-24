import { siteUrl } from "@/lib/server/site";
import { robotsTxt } from "@/lib/learn/seo";
import { getSetting } from "@/lib/server/settings";
export const dynamic = "force-dynamic";
export async function GET() {
  // the panel's "noindex whole site" switch (staging): keep every crawler out, and do not let a proxy hold on to either answer for long
  const closed = (await getSetting("seo")).noindex;
  return new Response(closed ? "User-agent: *\nDisallow: /\n" : robotsTxt(await siteUrl()), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": `public, max-age=${closed ? 60 : 3600}` } });
}
