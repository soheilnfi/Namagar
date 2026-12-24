// Category page: what the category covers, its pillar article first, then the rest with pagination.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { brand } from "@/lib/brand";
import { siteUrl } from "@/lib/server/site";
import { categoryBySlug } from "@/lib/learn/categories";
import { abs, breadcrumbLd, faNum } from "@/lib/learn/seo";
import { categoryPath, decodeSlug } from "@/lib/learn/slug";
import { listLive } from "@/lib/learn/store";
import { ArticleCards, Pager, PER_PAGE, pageOf } from "@/components/learn/Cards";
import JsonLd from "@/components/learn/JsonLd";

type Props = { params: Promise<{ cat: string }>; searchParams: Promise<{ page?: string }> };
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const cat = categoryBySlug(decodeSlug((await params).cat)); if (!cat) return { title: `آموزش | ${brand.name}`, robots: { index: false } };
  const page = pageOf((await searchParams).page); const base = await siteUrl(); const url = abs(base, categoryPath(cat.slug) + (page > 1 ? `?page=${page}` : ""));
  const title = `آموزش ${cat.fa}: مقاله‌ها و راهنماها${page > 1 ? ` (صفحه‌ی ${faNum(page)})` : ""} | ${brand.name}`;
  return { title, description: cat.desc, alternates: { canonical: url }, openGraph: { type: "website", url, title, description: cat.desc, siteName: brand.name, locale: "fa_IR", images: ["/og/learn.png"] }, twitter: { card: "summary_large_image", title, description: cat.desc, images: ["/og/learn.png"] } };
}
export default async function Page({ params, searchParams }: Props) {
  const cat = categoryBySlug(decodeSlug((await params).cat)); if (!cat) notFound();
  const page = pageOf((await searchParams).page);
  const [{ rows, total }, base] = await Promise.all([listLive({ category: cat.key, limit: PER_PAGE, offset: (page - 1) * PER_PAGE }), siteUrl()]);
  if (page > 1 && !rows.length) notFound();
  // the pillar opens the first page
  const sorted = page === 1 ? [...rows].sort((a, b) => Number(b.pillar) - Number(a.pillar)) : rows;
  return (
    <div className="art-index">
      <JsonLd data={[breadcrumbLd(base, [{ name: brand.name, path: "/" }, { name: "آموزش", path: "/learn" }, { name: cat.fa, path: categoryPath(cat.slug) }])]} />
      <nav className="art-crumbs" aria-label="مسیر صفحه"><Link href="/learn">آموزش</Link></nav>
      <h1 className="page-title">آموزش {cat.fa}</h1>
      <p className="page-sub">{cat.desc} <Link href={cat.link}>{cat.linkFa}</Link></p>
      {sorted.length ? <ArticleCards rows={sorted} eager={3} /> : <p className="muted">هنوز مقاله‌ای در این دسته منتشر نشده است.</p>}
      <Pager page={page} pages={Math.ceil(total / PER_PAGE)} href={(p) => categoryPath(cat.slug) + (p > 1 ? `?page=${p}` : "")} />
    </div>
  );
}
