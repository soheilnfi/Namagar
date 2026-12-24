import { notFound } from "next/navigation";
import { db } from "@/lib/server/db";
import RichText from "@/components/social/RichText";
import { metaFor } from "@/lib/server/pageMeta";

async function get(slug: string) {
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return null;
  return (await db.query("SELECT title, body, updated_at FROM pages WHERE slug=$1 AND published", [slug])).rows[0] ?? null;
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug; const p = await get(slug); if (!p) return { title: "نماگر" };
  // the page's own opening words, without markup
  const lead = String(p.body).replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*`>_-]+/g, " ").replace(/\s+/g, " ").trim();
  return metaFor(`/p/${slug}`, `${p.title} | نماگر`, lead.length > 155 ? `${lead.slice(0, lead.lastIndexOf(" ", 150))}…` : lead || p.title, "/og/about.png");
}
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const p = await get((await params).slug); if (!p) notFound();
  return (
    <article className="page static-page" style={{ maxWidth: 820 }}>
      <h1 className="page-title">{p.title}</h1>
      <RichText text={p.body} headings />
      <p className="muted" style={{ fontSize: 12, marginTop: 24 }}>آخرین به‌روزرسانی: {new Date(p.updated_at).toLocaleDateString("fa-IR", { dateStyle: "long" })}</p>
    </article>
  );
}
