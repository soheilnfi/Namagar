import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import { db } from "@/lib/server/db";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/blog");
export const dynamic = "force-dynamic";
export default async function Page() {
  const r = await db.query(`SELECT a.slug,a.title,a.summary,a.tags,a.published_at,u.display_name FROM articles a LEFT JOIN users u ON u.id=a.author_id WHERE a.status='published'
    ORDER BY ('blog' = ANY(a.tags)) DESC, a.published_at DESC NULLS LAST LIMIT 40`).catch(() => ({ rows: [] }));
  const rows = r.rows as { slug: string; title: string; summary: string; tags: string[]; published_at: string; display_name: string | null }[];
  return <>
    <Hero art="blog" eyebrow="وبلاگ" a="تازه‌های نماگر" b="و نوشته‌هایی درباره‌ی بازار." />
    <Band>{rows.length ? <div className="st-grid3">{rows.map((a) => <Link key={a.slug} href={`/learn/${a.slug}`} className="st-card" data-reveal>
      <span className="st-chip">{a.tags.includes("blog") ? "اخبار نماگر" : "آموزش"}</span><h3>{a.title}</h3><p>{a.summary}</p>
      <span className="st-more" style={{ fontWeight: 400, color: "var(--st-gray)" }}>{a.display_name ?? "نماگر"} · {a.published_at ? new Date(a.published_at).toLocaleDateString("fa-IR") : ""}</span></Link>)}</div>
      : <p className="st-p">هنوز نوشته‌ای منتشر نشده است.</p>}</Band>
  </>;
}
