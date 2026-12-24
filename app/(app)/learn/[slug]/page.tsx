// Article page: the canonical address of every article is /learn/<slug>. Server-rendered and readable without script.
// One <h1> (the title), the direct answer under it, a table of contents, the text, the no-advice notice, related
// articles; Article, BreadcrumbList and FAQPage structured data built from the same text the reader sees.
import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { brand } from "@/lib/brand";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { staffMember } from "@/lib/server/admin";
import { siteUrl } from "@/lib/server/site";
import { categoryOf, productLabel } from "@/lib/learn/categories";
import { parse, toc, wordCount } from "@/lib/learn/markdown";
import { abs, articleLd, articleTrail, breadcrumbLd, coverPath, DISCLAIMER, faNum, faqLd, jalali, readingMinutes } from "@/lib/learn/seo";
import { articlePath, categoryPath, decodeSlug, slugOk, tagPath } from "@/lib/learn/slug";
import { getAny, getLive, liveSlugs, related, replacementOf, toPub } from "@/lib/learn/store";
import ArticleBody, { Inl, Toc } from "@/components/learn/ArticleBody";
import { ArticleCards } from "@/components/learn/Cards";
import JsonLd from "@/components/learn/JsonLd";
import Share from "@/components/learn/Share";
import { Comments } from "@/components/social/IdeaParts";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> };
const STATUS_FA: Record<string, string> = { draft: "پیش‌نویس", scheduled: "زمان‌بندی‌شده", published: "منتشرشده", hidden: "پنهان" };

/** The article for this request: the live one, or any status for content staff who asked for a preview. */
const find = cache(async (raw: string, preview: boolean) => {
  const slug = decodeSlug(raw); if (!slugOk(slug)) return null;
  if (preview) { const s = await staffMember(); if (s?.areas.includes("content")) { const a = await getAny(slug); if (a) return { a, preview: a.status !== "published" || !a.publishedAt || new Date(a.publishedAt) > new Date() }; } }
  const a = await getLive(slug); return a ? { a, preview: false } : null;
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const f = await find((await params).slug, (await searchParams).preview === "1"); if (!f) return { title: `آموزش | ${brand.name}`, robots: { index: false } };
  const { a } = f; const base = await siteUrl(); const url = abs(base, articlePath(a.slug)); const cover = abs(base, coverPath(a.slug)); const cat = categoryOf(a.category);
  return {
    title: a.metaTitle, description: a.metaDescription, authors: [{ name: a.author }], alternates: { canonical: url, types: { "text/markdown": `${url}.md` } },
    openGraph: { type: "article", url, title: a.title, description: a.metaDescription, siteName: brand.name, locale: "fa_IR", images: [{ url: cover, width: 1200, height: 630, alt: a.coverAlt, type: "image/png" }],
      ...(a.publishedAt ? { publishedTime: a.publishedAt } : {}), modifiedTime: a.updatedAt, authors: [a.author], ...(cat ? { section: cat.fa } : {}), tags: a.tags },
    twitter: { card: "summary_large_image", title: a.title, description: a.metaDescription, images: [{ url: cover, alt: a.coverAlt }] },
    robots: f.preview ? { index: false, follow: false } : { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
  };
}

export default async function Page({ params, searchParams }: Props) {
  const f = await find((await params).slug, (await searchParams).preview === "1"); if (!f) notFound();
  const { a, preview } = f;
  // a starter article steps aside for the full article on its subject
  if (a.builtin) { const next = replacementOf(a.slug); if (next && (await liveSlugs()).has(next)) permanentRedirect(articlePath(next)); }
  const [base, u, live, more] = await Promise.all([siteUrl(), currentUser(), preview ? null : liveSlugs(), related(a)]);
  if (!preview && !a.builtin) db.query("UPDATE articles SET views = views + 1 WHERE slug = $1", [a.slug]).catch(() => 0);
  const blocks = parse(a.body); const first = blocks[0]?.t === "p" ? blocks[0] : null; const rest = first ? blocks.slice(1) : blocks;
  const cat = categoryOf(a.category); const pub = toPub(a); const url = abs(base, articlePath(a.slug)); const words = wordCount(blocks);
  const updated = a.publishedAt && a.updatedAt.slice(0, 10) > a.publishedAt.slice(0, 10);
  return (
    <article className="art">
      {!preview && <JsonLd data={[articleLd(base, pub), breadcrumbLd(base, articleTrail(a)), faqLd(blocks)]} />}
      {preview && <div className="art-preview" role="status">پیش‌نمایش برای تیم محتوا · وضعیت: {STATUS_FA[a.status] ?? a.status}{a.scheduledAt && a.status === "scheduled" ? ` · انتشار در ${new Date(a.scheduledAt).toLocaleString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "long", timeStyle: "short" })} به وقت تهران` : ""}. این صفحه برای دیگران باز نمی‌شود.</div>}
      <nav className="art-crumbs" aria-label="مسیر صفحه"><Link href="/learn">آموزش</Link>{cat && <><span aria-hidden="true">/</span><Link href={categoryPath(cat.slug)}>{cat.fa}</Link></>}</nav>
      <header className="art-head">
        <h1 className="art-title">{a.title}</h1>
        {first && <p className="art-lead"><Inl c={first.c} live={live} /></p>}
        <div className="art-meta">
          <span>نویسنده: <b>{a.author}</b></span>
          {a.publishedAt && <span>انتشار: <time dateTime={a.publishedAt}>{jalali(a.publishedAt)}</time></span>}
          {updated && <span>به‌روزرسانی: <time dateTime={a.updatedAt}>{jalali(a.updatedAt)}</time></span>}
          <span>زمان مطالعه: {faNum(readingMinutes(words))} دقیقه</span>
        </div>
      </header>
      <img className="art-cover" src={coverPath(a.slug)} alt={a.coverAlt} width={1200} height={630} fetchPriority="high" decoding="async" />
      <Toc items={toc(rest)} />
      <div className="art-body"><ArticleBody blocks={rest} live={live} /></div>
      {cat && <aside className="art-cta" aria-label="در نماگر"><div><b>همین موضوع را روی داده‌ی واقعی ببینید</b><span>{cat.desc}</span></div><Link className="btn primary-b" href={a.productLink || cat.link}>{productLabel(a.productLink || cat.link, cat.linkFa)}</Link></aside>}
      <p className="art-disclaimer" role="note">{DISCLAIMER}</p>
      <footer className="art-foot">
        {a.tags.length > 0 && <ul className="art-tags" aria-label="برچسب‌ها">{a.tags.map((t) => <li key={t}><Link href={tagPath(t)}>#{t}</Link></li>)}</ul>}
        <Share url={url} title={a.title} />
      </footer>
      {more.length > 0 && <section className="art-more" aria-labelledby="art-more-h"><h2 id="art-more-h">مقاله‌های مرتبط</h2><ArticleCards rows={more} h="h3" /></section>}
      {!preview && <section className="art-comments" aria-labelledby="art-cm-h"><h2 id="art-cm-h">گفت‌وگو</h2><Comments kind="article" refId={a.slug} loggedIn={!!u} title="پرسش و نظر" /></section>}
    </article>
  );
}
