// Generated cover of an article: /learn/cover/<slug>/1200.png (social preview, 1200×630) and /600.png (thumbnail).
// A cover is public only when its article is; staff with the content role also get covers of drafts (for the preview).
import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { staffMember } from "@/lib/server/admin";
import { coverPng } from "@/lib/learn/cover";
import { decodeSlug, slugOk } from "@/lib/learn/slug";
import { getAny, getLive } from "@/lib/learn/store";

export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string; file: string }> }) {
  const p = await params; const slug = decodeSlug(p.slug); const width = p.file === "1200.png" ? 1200 : p.file === "600.png" ? 600 : 0;
  if (!width || !slugOk(slug)) return new NextResponse("not found", { status: 404 });
  let a = await getLive(slug); let open = true;
  if (!a && (await staffMember())?.areas.includes("content")) { a = await getAny(slug); open = false; }
  if (!a) return new NextResponse("not found", { status: 404 });
  const etag = `"${createHash("sha1").update(`${width}|${a.title}|${a.category}`).digest("base64url").slice(0, 16)}"`;
  const headers = { "content-type": "image/png", etag, "cache-control": open ? "public, max-age=3600, stale-while-revalidate=604800" : "private, no-store" };
  if (req.headers.get("if-none-match") === etag) return new NextResponse(null, { status: 304, headers });
  const png = await coverPng({ slug: a.slug, title: a.title, category: a.category }, width as 1200 | 600);
  return new NextResponse(new Uint8Array(png), { headers });
}
