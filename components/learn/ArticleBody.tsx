// Article syntax tree → React elements (server-rendered, readable without JavaScript). Nothing here turns text into
// HTML: every node is an element built from data (decision 38).
// `live` is the set of article slugs a reader can open now: a link to an article that is not published yet is shown as
// plain text and becomes a link by itself once its target is out. `null` (staff preview) keeps every link.
import type { ReactNode } from "react";
import Figure from "./figures";
import { inlineText, type Block, type Inline, type TocItem } from "@/lib/learn/markdown";
import { articlePath, isArticleLink } from "@/lib/learn/slug";
import { DISALLOW } from "@/lib/learn/seo";

export function Inl({ c, live }: { c: Inline[]; live: ReadonlySet<string> | null }): ReactNode {
  return c.map((x, i) => {
    if (x.t === "text") return x.v;
    if (x.t === "code") return <code key={i} dir="ltr">{x.v}</code>;
    if (x.t === "b") return <strong key={i}><Inl c={x.c} live={live} /></strong>;
    const inner = <Inl c={x.c} live={live} />;
    if (!x.href.startsWith("/")) return /^https:\/\/\S+$/.test(x.href) ? <a key={i} href={x.href} rel="noopener noreferrer" target="_blank">{inner}</a> : <span key={i}>{inner}</span>;
    const slug = isArticleLink(x.href);
    // signed-in pages are closed to crawlers in robots.txt, so say so on the link too
    if (!slug) return <a key={i} href={encodeURI(x.href)} rel={DISALLOW.some((d) => x.href === d || x.href.startsWith(`${d}/`) || x.href.startsWith(`${d}?`)) ? "nofollow" : undefined}>{inner}</a>;
    if (live && !live.has(slug)) return <span key={i}>{inner}</span>;
    return <a key={i} href={articlePath(slug) + (live ? "" : "?preview=1")}>{inner}</a>;
  });
}

export default function ArticleBody({ blocks, live }: { blocks: Block[]; live: ReadonlySet<string> | null }) {
  return <>{blocks.map((b, i) => {
    if (b.t === "h") { const H = `h${b.level}` as "h2"; return <H key={i} id={b.id}><Inl c={b.c} live={live} /></H>; }
    if (b.t === "p") return <p key={i}><Inl c={b.c} live={live} /></p>;
    if (b.t === "list") { const L = b.ordered ? "ol" : "ul"; return <L key={i}>{b.items.map((it, j) => <li key={j}><Inl c={it} live={live} /></li>)}</L>; }
    if (b.t === "quote") return <blockquote key={i} className="art-note">{b.c.map((p, j) => <p key={j}><Inl c={p} live={live} /></p>)}</blockquote>;
    // a block written mostly in Persian is a formula in words, not program text: site font, right to left.
    // A block that is mostly Latin (MACD = EMA12 − EMA26, a filter, a script) stays left to right in a fixed-width font.
    if (b.t === "code") { const fa = !b.lang && (b.v.match(/[\u0600-\u06ff]/g)?.length ?? 0) >= Math.max(1, b.v.match(/[A-Za-z]/g)?.length ?? 0); return <pre key={i} className={fa ? "art-code art-formula" : "art-code"} dir={fa ? "rtl" : "ltr"}><code>{b.v}</code></pre>; }
    if (b.t === "figure") return <Figure key={i} name={b.name} variant={b.variant} alt={b.alt} caption={b.caption} />;
    if (b.t === "table") return <div key={i} className="art-table" tabIndex={0} role="region" aria-label={`جدول: ${b.head.map(inlineText).join("، ")}`}><table>
      <thead><tr>{b.head.map((c, j) => <th key={j} scope="col"><Inl c={c} live={live} /></th>)}</tr></thead>
      <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}><Inl c={c} live={live} /></td>)}</tr>)}</tbody></table></div>;
    return <p key={i}>{b.v}</p>;
  })}</>;
}

/** Table of contents: works without script (a <details> that starts open). */
export function Toc({ items }: { items: TocItem[] }) {
  if (items.length < 3) return null;
  const groups: { h: TocItem; sub: TocItem[] }[] = [];
  for (const it of items) { if (it.level === 2 || !groups.length) groups.push({ h: it, sub: [] }); else groups[groups.length - 1].sub.push(it); }
  return <nav className="art-toc" aria-label="فهرست مطالب"><details open><summary>فهرست مطالب</summary>
    <ol>{groups.map((g) => <li key={g.h.id}><a href={`#${encodeURIComponent(g.h.id)}`}>{g.h.text}</a>
      {g.sub.length > 0 && <ol>{g.sub.map((s) => <li key={s.id}><a href={`#${encodeURIComponent(s.id)}`}>{s.text}</a></li>)}</ol>}</li>)}</ol>
  </details></nav>;
}
