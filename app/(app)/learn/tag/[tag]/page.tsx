// Tag page. A tag with fewer than three articles is a thin page: it works for readers but asks not to be indexed.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { brand } from "@/lib/brand";
import { siteUrl } from "@/lib/server/site";
import { abs, breadcrumbLd, faNum } from "@/lib/learn/seo";
import { decodeSlug, tagPath } from "@/lib/learn/slug";
import { listLive } from "@/lib/learn/store";
import { ArticleCards, Pager, PER_PAGE, pageOf } from "@/components/learn/Cards";
import JsonLd from "@/components/learn/JsonLd";

type Props = { params: Promise<{ tag: string }>; searchParams: Promise<{ page?: string }> };
const MIN_INDEXED = 3;
/** The tag as stored ("حباب سکه") for its address form ("حباب-سکه"): a hyphen stands for a space or a half-space. */
async function find(raw: string, page: number) {
  const s = decodeSlug(raw); if (s.length > 60 || /[/<>"']/.test(s)) return null;
  for (const tag of [...new Set([s.replace(/-/g, " "), s.replace(/-/g, "\u200c"), s])]) { const r = await listLive({ tag, limit: PER_PAGE, offset: (page - 1) * PER_PAGE }); if (r.total) return { tag, ...r }; }
  return null;
}
export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const page = pageOf((await searchParams).page); const f = await find((await params).tag, page); if (!f) return { title: `آموزش | ${brand.name}`, robots: { index: false } };
  const base = await siteUrl(); const url = abs(base, tagPath(f.tag) + (page > 1 ? `?page=${page}` : ""));
  const title = `${f.tag}: ${faNum(f.total)} مقاله‌ی آموزشی${page > 1 ? ` (صفحه‌ی ${faNum(page)})` : ""} | ${brand.name}`; const description = `مقاله‌های آموزشی نماگر با برچسب «${f.tag}»: مفاهیم، روش محاسبه و کاربرد در تحلیل بازارهای مالی ایران.`;
  return { title, description, alternates: { canonical: url }, robots: f.total < MIN_INDEXED ? { index: false, follow: true } : undefined, openGraph: { type: "website", url, title, description, siteName: brand.name, locale: "fa_IR", images: ["/og/learn.png"] } };
}
export default async function Page({ params, searchParams }: Props) {
  const page = pageOf((await searchParams).page); const f = await find((await params).tag, page); if (!f || !f.rows.length) notFound();
  const base = await siteUrl();
  return (
    <div className="art-index">
      <JsonLd data={[breadcrumbLd(base, [{ name: brand.name, path: "/" }, { name: "آموزش", path: "/learn" }, { name: f.tag, path: tagPath(f.tag) }])]} />
      <nav className="art-crumbs" aria-label="مسیر صفحه"><Link href="/learn">آموزش</Link></nav>
      <h1 className="page-title">برچسب «{f.tag}»</h1>
      <p className="page-sub">{faNum(f.total)} مقاله با این برچسب.</p>
      <ArticleCards rows={f.rows} eager={3} />
      <Pager page={page} pages={Math.ceil(f.total / PER_PAGE)} href={(p) => tagPath(f.tag) + (p > 1 ? `?page=${p}` : "")} />
    </div>
  );
}
