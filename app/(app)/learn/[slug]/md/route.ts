// Plain-Markdown form of a published article, served at /learn/<slug>.md (rewrite in next.config.mjs) for AI
// assistants and other readers that prefer text. The canonical address stays the article page.
import { NextResponse } from "next/server";
import { siteUrl } from "@/lib/server/site";
import { abs, articleMarkdown } from "@/lib/learn/seo";
import { articlePath, decodeSlug, slugOk } from "@/lib/learn/slug";
import { getLive, liveSlugs, toPub } from "@/lib/learn/store";

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = decodeSlug((await params).slug); const a = slugOk(slug) ? await getLive(slug) : null;
  if (!a) return new NextResponse("not found", { status: 404 });
  const base = await siteUrl();
  return new NextResponse(articleMarkdown(base, toPub(a), await liveSlugs()), { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=600",
    link: `<${abs(base, articlePath(a.slug))}>; rel="canonical"`, "x-robots-tag": "noindex, follow" } });
}
