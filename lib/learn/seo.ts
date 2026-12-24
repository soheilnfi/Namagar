// Search and AI-assistant plumbing, as pure builders: JSON-LD, robots.txt, sitemap, RSS, llms.txt and the plain
// Markdown form of an article. Routes only fetch rows and call these, so tests cover the exact output.
import { brand } from "../brand";
import { categoryOf } from "./categories";
import { faq, inlineText, parse, type Block, type Inline } from "./markdown";
import { articlePath, categoryPath } from "./slug";

export type Pub = { slug: string; title: string; summary: string; metaTitle: string; metaDescription: string; category: string; tags: string[]; keyword: string; coverAlt: string; author: string; publishedAt: string; updatedAt: string; body: string };

export const TEAM = "تحریریه‌ی نماگر";
export const DISCLAIMER = "این مقاله آموزشی است و توصیه‌ی خرید یا فروش هیچ دارایی نیست. نماگر ابزار تحلیل است؛ تصمیم و مسئولیت هر معامله با خود شماست و نتیجه‌ی گذشته تضمینی برای آینده نیست.";
export const abs = (base: string, path: string) => base.replace(/\/$/, "") + path;
export const coverPath = (slug: string, w: 1200 | 600 = 1200) => `/learn/cover/${encodeURIComponent(slug)}/${w}.png`;
/** JSON for a <script type="application/ld+json">: "<", ">", "&" and the line separators are escaped so the text can never close the tag. */
export const ldJson = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

const publisher = (base: string) => ({ "@type": "Organization", "@id": abs(base, "/#organization"), name: brand.name, url: abs(base, "/"), logo: { "@type": "ImageObject", url: abs(base, "/icon.svg") } });
export const orgLd = (base: string) => ({ "@context": "https://schema.org", ...publisher(base), description: "پلتفرم تحلیل بازارهای مالی ایران: بورس تهران، طلا و سکه، دلار و رمزارز در یک چارت." });
export const websiteLd = (base: string) => ({ "@context": "https://schema.org", "@type": "WebSite", "@id": abs(base, "/#website"), name: brand.name, url: abs(base, "/"), inLanguage: "fa-IR", publisher: { "@id": abs(base, "/#organization") } });
export function articleLd(base: string, a: Pub) {
  const url = abs(base, articlePath(a.slug)); const cat = categoryOf(a.category);
  return {
    "@context": "https://schema.org", "@type": "Article", "@id": url + "#article", mainEntityOfPage: { "@type": "WebPage", "@id": url }, url,
    headline: a.title, description: a.metaDescription || a.summary, inLanguage: "fa-IR",
    image: { "@type": "ImageObject", url: abs(base, coverPath(a.slug)), width: 1200, height: 630 },
    author: a.author && a.author !== TEAM ? { "@type": "Person", name: a.author } : { "@type": "Organization", name: TEAM, url: abs(base, "/about") },
    publisher: publisher(base), datePublished: a.publishedAt, dateModified: a.updatedAt > a.publishedAt ? a.updatedAt : a.publishedAt,
    ...(cat ? { articleSection: cat.fa } : {}), ...(a.tags.length ? { keywords: a.tags.join("، ") } : {}), isAccessibleForFree: true,
  };
}
export const breadcrumbLd = (base: string, trail: { name: string; path: string }[]) => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: abs(base, t.path) })),
});
/** FAQPage from the questions that are visible in the article (same text, nothing added). */
export function faqLd(blocks: Block[]) {
  const f = faq(blocks); if (!f.length) return null;
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: f.map((x) => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) };
}
export const articleTrail = (a: Pick<Pub, "slug" | "title" | "category">) => {
  const cat = categoryOf(a.category);
  return [{ name: brand.name, path: "/" }, { name: "آموزش", path: "/learn" }, ...(cat ? [{ name: cat.fa, path: categoryPath(cat.slug) }] : []), { name: a.title, path: articlePath(a.slug) }];
};

// --- robots.txt ---------------------------------------------------------------------------------------------------
/** Crawlers named one by one so the permission is explicit: search engines and the AI crawlers that read and cite pages. */
export const CRAWLERS = ["Googlebot", "bingbot", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "Google-Extended", "PerplexityBot", "Perplexity-User", "Applebot", "Applebot-Extended", "DuckDuckBot", "YandexBot"];
/** Private, account and machine paths: nothing here belongs in an index. */
export const DISALLOW = ["/admin", "/api/", "/account", "/login", "/register", "/mod", "/messages", "/portfolio", "/alerts", "/paper", "/trade", "/support", "/profile", "/r/", "/s/", "/embed/", "/learn/write", "/*?preview="];
export function robotsTxt(base: string) {
  const rules = (agents: string[]) => [...agents.map((a) => `User-agent: ${a}`), "Allow: /", ...DISALLOW.map((d) => `Disallow: ${d}`), ""];
  return [...rules(CRAWLERS), ...rules(["*"]), `Sitemap: ${abs(base, "/sitemap.xml")}`, ""].join("\n");
}

// --- sitemap, feed --------------------------------------------------------------------------------------------------
const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
export type SitemapEntry = { path: string; lastmod?: string; image?: { path: string; title: string } };
export function sitemapXml(base: string, entries: SitemapEntry[]) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` + entries.map((e) =>
    `<url><loc>${xml(abs(base, e.path))}</loc>${e.lastmod ? `<lastmod>${xml(new Date(e.lastmod).toISOString())}</lastmod>` : ""}${e.image ? `<image:image><image:loc>${xml(abs(base, e.image.path))}</image:loc><image:title>${xml(e.image.title)}</image:title></image:image>` : ""}</url>`).join("\n") + `\n</urlset>\n`;
}
export function rssXml(base: string, items: Pub[]) {
  const last = items.reduce((m, a) => (a.updatedAt > m ? a.updatedAt : m), items[0]?.publishedAt ?? new Date(0).toISOString());
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">\n<channel>\n<title>${xml(`آموزش ${brand.name}`)}</title>\n<link>${xml(abs(base, "/learn"))}</link>\n`
    + `<description>${xml("مقاله‌های آموزشی نماگر درباره‌ی بورس تهران، تحلیل تکنیکال و بنیادی، طلا و سکه، دلار و رمزارز.")}</description>\n<language>fa-IR</language>\n<lastBuildDate>${new Date(last).toUTCString()}</lastBuildDate>\n`
    + `<atom:link href="${xml(abs(base, "/feed.xml"))}" rel="self" type="application/rss+xml"/>\n`
    + items.map((a) => `<item><title>${xml(a.title)}</title><link>${xml(abs(base, articlePath(a.slug)))}</link><guid isPermaLink="true">${xml(abs(base, articlePath(a.slug)))}</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>`
      + `<dc:creator>${xml(a.author || TEAM)}</dc:creator>${categoryOf(a.category) ? `<category>${xml(categoryOf(a.category)!.fa)}</category>` : ""}<description>${xml(a.metaDescription || a.summary)}</description>`
      + `<enclosure url="${xml(abs(base, coverPath(a.slug)))}" type="image/png" length="0"/></item>`).join("\n") + `\n</channel>\n</rss>\n`;
}

// --- plain Markdown (for /llms-full.txt and <article>.md) -------------------------------------------------------------
const mdInline = (c: Inline[], base: string): string => c.map((x) => x.t === "text" ? x.v : x.t === "code" ? `\`${x.v}\`` : x.t === "b" ? `**${mdInline(x.c, base)}**`
  : `[${mdInline(x.c, base)}](${x.href.startsWith("/") ? abs(base, encodeURI(x.href)) : x.href})`).join("");
/** The article as clean Markdown with absolute links; `live` limits article links to the ones already published. */
export function articleMarkdown(base: string, a: Pub, live?: ReadonlySet<string>) {
  const keep = (c: Inline[]): Inline[] => c.flatMap((x): Inline[] => {
    if (x.t === "a") { const m = /^\/learn\/([^/?#]+)$/.exec(x.href); const s = m ? decodeURIComponent(m[1]) : null; if (live && s && !["glossary"].includes(s) && !live.has(s)) return keep(x.c); return [{ ...x, c: keep(x.c) }]; }
    return x.t === "b" ? [{ ...x, c: keep(x.c) }] : [x];
  });
  const row = (r: Inline[][]) => `| ${r.map((c) => mdInline(keep(c), base).replace(/\|/g, "\\|")).join(" | ")} |`;
  const body = parse(a.body).map((b) => b.t === "h" ? `${"#".repeat(b.level)} ${inlineText(b.c)}` : b.t === "p" ? mdInline(keep(b.c), base)
    : b.t === "list" ? b.items.map((it, i) => `${b.ordered ? `${i + 1}.` : "-"} ${mdInline(keep(it), base)}`).join("\n") : b.t === "quote" ? b.c.map((p) => `> ${mdInline(keep(p), base)}`).join("\n>\n")
    : b.t === "table" ? [row(b.head), `|${b.head.map(() => " --- |").join("")}`, ...b.rows.map(row)].join("\n") : b.t === "code" ? "```" + b.lang + "\n" + b.v + "\n```"
    : b.t === "figure" ? `*[شکل: ${b.alt}${b.caption ? ` — ${b.caption}` : ""}]*` : b.v).join("\n\n");
  const cat = categoryOf(a.category);
  return `# ${a.title}\n\n> ${a.metaDescription || a.summary}\n\n- نشانی: ${abs(base, articlePath(a.slug))}\n- نویسنده: ${a.author || TEAM}\n- انتشار: ${a.publishedAt.slice(0, 10)}${a.updatedAt.slice(0, 10) > a.publishedAt.slice(0, 10) ? `\n- به‌روزرسانی: ${a.updatedAt.slice(0, 10)}` : ""}${cat ? `\n- دسته: ${cat.fa}` : ""}\n\n${body}\n\n---\n${DISCLAIMER}\n`;
}
/** /llms.txt: what the site is and where the readable content lives (llmstxt.org layout). */
export function llmsTxt(base: string, items: Pub[], cats: { key: string }[]) {
  const by = (k: string) => items.filter((a) => a.category === k);
  const sec = cats.map((c) => categoryOf(c.key)).filter((c) => c && by(c.key).length).map((c) => `## ${c!.fa}\n\n` + by(c!.key).map((a) => `- [${a.title}](${abs(base, articlePath(a.slug))}.md): ${a.summary}`).join("\n")).join("\n\n");
  const rest = items.filter((a) => !categoryOf(a.category));
  return `# ${brand.name}\n\n> ${brand.name} پلتفرم فارسی تحلیل بازارهای مالی ایران است: چارت و اندیکاتور، دیده‌بان بورس تهران، حباب سکه و طلا، دلار و تتر، رمزارز، صندوق‌ها، اختیار معامله، فیلتر، بک‌تست و پرتفوی. ابزار تحلیل است و توصیه‌ی خرید یا فروش نمی‌دهد.\n\n`
    + `مقاله‌های آموزشی زیر به فارسی نوشته شده‌اند. نسخه‌ی Markdown هر مقاله با افزودن «.md» به نشانی آن در دسترس است و متن کامل همه‌ی مقاله‌ها در ${abs(base, "/llms-full.txt")} آمده است. هنگام نقل، به نشانی اصلی مقاله ارجاع دهید.\n\n`
    + (sec ? sec + "\n\n" : "") + (rest.length ? `## سایر\n\n${rest.map((a) => `- [${a.title}](${abs(base, articlePath(a.slug))}.md): ${a.summary}`).join("\n")}\n\n` : "")
    + `## بیشتر\n\n- [واژه‌نامه‌ی بازار](${abs(base, "/learn/glossary")}): تعریف کوتاه اصطلاح‌های بازار\n- [فهرست مقاله‌ها](${abs(base, "/learn")})\n- [خوراک RSS](${abs(base, "/feed.xml")})\n- [نقشه‌ی سایت](${abs(base, "/sitemap.xml")})\n`;
}
export const llmsFull = (base: string, items: Pub[], live?: ReadonlySet<string>) => `# ${brand.name}: متن کامل مقاله‌های آموزشی\n\n> ${items.length} مقاله. هر مقاله با نشانی اصلی خود آمده است.\n\n` + items.map((a) => articleMarkdown(base, a, live)).join("\n\n");

// --- dates ------------------------------------------------------------------------------------------------------------
/** Jalali date in Tehran time for readers ("۴ دی ۱۴۰۵"). */
export const jalali = (d: string | Date) => new Intl.DateTimeFormat("fa-IR-u-ca-persian-nu-arabext", { timeZone: "Asia/Tehran", year: "numeric", month: "long", day: "numeric" }).format(new Date(d));
export const faNum = (n: number) => new Intl.NumberFormat("fa-IR").format(n);
/** Minutes to read at a calm pace. */
export const readingMinutes = (words: number) => Math.max(1, Math.round(words / 200));
