// Index of the learning section: categories, the newest articles with their covers, pagination (?page=N).
import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand";
import { siteUrl } from "@/lib/server/site";
import { member, isMod } from "@/lib/server/social";
import { CATEGORIES } from "@/lib/learn/categories";
import { abs, breadcrumbLd, faNum } from "@/lib/learn/seo";
import { categoryPath, tagPath } from "@/lib/learn/slug";
import { counts, listLive } from "@/lib/learn/store";
import { ArticleCards, Pager, PER_PAGE, pageOf } from "@/components/learn/Cards";
import JsonLd from "@/components/learn/JsonLd";

type Props = { searchParams: Promise<{ page?: string }> };
const href = (p: number) => (p > 1 ? `/learn?page=${p}` : "/learn");
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = pageOf((await searchParams).page); const base = await siteUrl();
  const title = `آموزش بورس، تحلیل تکنیکال، طلا و رمزارز${page > 1 ? ` (صفحه‌ی ${faNum(page)})` : ""} | ${brand.name}`;
  const description = "مقاله‌های آموزشی نماگر: بورس تهران و تابلوخوانی، تحلیل تکنیکال و اندیکاتورها، تحلیل بنیادی و کدال، طلا و سکه، دلار و تتر، رمزارز، صندوق‌ها و اختیار معامله.";
  return { title, description, alternates: { canonical: abs(base, href(page)), types: { "application/rss+xml": abs(base, "/feed.xml") } },
    openGraph: { type: "website", url: abs(base, href(page)), title, description, siteName: brand.name, locale: "fa_IR", images: ["/og/learn.png"] }, twitter: { card: "summary_large_image", title, description, images: ["/og/learn.png"] } };
}
export default async function Page({ searchParams }: Props) {
  const page = pageOf((await searchParams).page);
  const [{ rows, total }, c, base, m] = await Promise.all([listLive({ limit: PER_PAGE, offset: (page - 1) * PER_PAGE }), counts(), siteUrl(), member()]);
  return (
    <div className="art-index">
      <JsonLd data={[breadcrumbLd(base, [{ name: brand.name, path: "/" }, { name: "آموزش", path: "/learn" }])]} />
      <div className="art-index-head">
        <div><h1 className="page-title">آموزش</h1><p className="page-sub" style={{ marginBottom: 0 }}>مقاله‌هایی درباره‌ی خواندن چارت، قواعد بازارهای ایران و ابزارهای نماگر. هدف فهمیدن بازار است، نه سیگنال.</p></div>
        <div className="art-index-acts"><Link className="btn" href="/learn/glossary">واژه‌نامه</Link>{isMod(m) && <Link className="btn primary-b" href="/learn/write">نوشتن مقاله</Link>}</div>
      </div>
      <nav className="art-cats" aria-label="دسته‌ها">{CATEGORIES.filter((x) => c.categories[x.key]).map((x) => <Link key={x.key} href={categoryPath(x.slug)}>{x.fa}<span>{faNum(c.categories[x.key])}</span></Link>)}</nav>
      {rows.length ? <ArticleCards rows={rows} eager={3} /> : <p className="muted">هنوز مقاله‌ای منتشر نشده است.</p>}
      <Pager page={page} pages={Math.ceil(total / PER_PAGE)} href={href} />
      {c.tags.length > 0 && <section className="art-tagcloud" aria-labelledby="art-tags-h"><h2 id="art-tags-h">برچسب‌ها</h2><ul className="art-tags">{c.tags.slice(0, 40).map(([t]) => <li key={t}><Link href={tagPath(t)}>#{t}</Link></li>)}</ul></section>}
    </div>
  );
}
