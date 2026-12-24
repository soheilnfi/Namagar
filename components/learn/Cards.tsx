// Article cards with generated thumbnails, and the pager under a list. Server-rendered, plain links.
import Link from "next/link";
import { categoryOf } from "@/lib/learn/categories";
import { coverPath, faNum, jalali } from "@/lib/learn/seo";
import { articlePath, categoryPath } from "@/lib/learn/slug";
import type { Card } from "@/lib/learn/store";

/** `eager`: how many thumbnails are above the fold (loaded at once); the rest load lazily. `h`: heading level of the titles. */
export function ArticleCards({ rows, eager = 0, h = "h2" }: { rows: Card[]; eager?: number; h?: "h2" | "h3" }) {
  const H = h;
  return <div className="art-grid">{rows.map((a, i) => { const cat = categoryOf(a.category); return (
    <article key={a.slug} className="art-card">
      <Link href={articlePath(a.slug)} className="art-card-img" tabIndex={-1}><img src={coverPath(a.slug, 600)} alt={a.coverAlt} width={600} height={315} loading={i < eager ? "eager" : "lazy"} decoding="async" /></Link>
      <div className="art-card-body">
        <div className="art-card-meta">{cat && <Link href={categoryPath(cat.slug)} className="art-chip">{cat.fa}</Link>}{a.pillar && <span className="art-chip strong">راهنمای جامع</span>}{a.publishedAt && <time dateTime={a.publishedAt}>{jalali(a.publishedAt)}</time>}</div>
        <H className="art-card-title"><Link href={articlePath(a.slug)}>{a.title}</Link></H>
        <p>{a.summary}</p>
      </div>
    </article>); })}</div>;
}
export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  const near = [...new Set([1, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages).sort((x, y) => x - y);
  return <nav className="art-pager" aria-label="صفحه‌ها">
    {page > 1 && <Link href={href(page - 1)} rel="prev">قبلی</Link>}
    {near.map((p, i) => <span key={p} style={{ display: "contents" }}>{i > 0 && p - near[i - 1] > 1 && <span aria-hidden="true">…</span>}
      {p === page ? <span aria-current="page">{faNum(p)}</span> : <Link href={href(p)}>{faNum(p)}</Link>}</span>)}
    {page < pages && <Link href={href(page + 1)} rel="next">بعدی</Link>}
  </nav>;
}
export const PER_PAGE = 12;
export const pageOf = (v: string | string[] | undefined) => { const n = Number(Array.isArray(v) ? v[0] : v); return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1; };
