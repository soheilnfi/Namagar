import { Icon } from "@/components/icons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/server/db";
import { ARTICLES } from "@/lib/learn/content";
import { currentUser } from "@/lib/server/auth";
import RichText from "@/components/social/RichText";
import { Comments } from "@/components/social/IdeaParts";

async function find(slug: string) {
  const b = ARTICLES.find((a) => a.slug === slug); if (b) return { ...b, author: "تیم نماگر" };
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  const r = await db.query("SELECT a.slug,a.title,a.summary,a.body,a.level,a.tags,u.display_name AS author FROM articles a LEFT JOIN users u ON u.id=a.author_id WHERE a.slug=$1 AND a.status='published'", [slug]).catch(() => null);
  if (r?.rows[0]) await db.query("UPDATE articles SET views=views+1 WHERE slug=$1", [slug]);
  return r?.rows[0] ?? null;
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) { const a = await find((await params).slug); return { title: a ? `${a.title} | آموزش نماگر` : "آموزش | نماگر", description: a?.summary }; }
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const a = await find(slug); if (!a) notFound(); const u = await currentUser();
  return (
    <article style={{ maxWidth: 780, margin: "0 auto" }}>
      <Link href="/learn" className="muted"><Icon n="right" size={14} /> آموزش</Link>
      <h1 className="page-title" style={{ marginTop: 12 }}>{a.title}</h1>
      <p className="page-sub">{a.summary} · {a.author ?? "نویسنده"}</p>
      <div className="panel"><RichText text={a.body} headings /></div>
      <p className="note">این مقاله آموزشی است و توصیه‌ی سرمایه‌گذاری نیست.</p>
      <div style={{ marginTop: 16 }}><Comments kind="article" refId={a.slug} loggedIn={!!u} title="پرسش و نظر" /></div>
    </article>
  );
}
