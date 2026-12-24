import { describe, expect, it } from "vitest";
import { anchor, faq, lead, links, parse, toc, wordCount } from "../lib/learn/markdown";
import { checkBody, errorsOf, keywordAt, validate, type Draft } from "../lib/learn/validate";
import { dueSelection, MIN_WORDS, slotAt } from "../lib/learn/schedule";
import { articleLd, articleMarkdown, breadcrumbLd, CRAWLERS, faqLd, ldJson, llmsTxt, robotsTxt, rssXml, sitemapXml, type Pub } from "../lib/learn/seo";
import { articlePath, decodeSlug, linkResolves, slugOk, tagPath } from "../lib/learn/slug";
import { parseFile, toDraft, type Topic } from "../lib/learn/contentFile";
import { CATEGORIES } from "../lib/learn/categories";

const P = "این جمله برای پر کردن متن آزمایشی نوشته شده است و معنای خاصی ندارد ولی طول مقاله را به اندازه‌ی لازم می‌رساند. ";
const BODY = `حباب سکه اختلاف قیمت بازار سکه با ارزش طلای آن است. این عدد نشان می‌دهد بازار چه مقدار بیشتر یا کمتر از ارزش ذاتی می‌پردازد. در این مقاله روش محاسبه را می‌بینید.

## حباب سکه چیست

${P.repeat(12)} برای دیدن عدد امروز به [ابزار طلا و سکه](/tools/gold) بروید.

### ارزش ذاتی

${P.repeat(10)}

| جزء | توضیح |
|---|---|
| وزن | وزن طلای خالص سکه |
| اونس | قیمت جهانی طلا |

## روش محاسبه

1. قیمت اونس را بردارید
2. در نرخ دلار ضرب کنید

${P.repeat(14)} مقاله‌ی [قیمت طلا چطور تعیین می‌شود](/learn/قیمت-طلا) را هم ببینید.

@figure(bubble) نمودار مقایسه‌ی ارزش ذاتی و قیمت بازار سکه | حباب فاصله‌ی این دو ستون است

## خطاهای رایج

> **نکته:** حباب بالا نشانه‌ی ریزش نیست.

${P.repeat(10)}

## پرسش‌های متداول

### حباب سکه یعنی چه؟

حباب سکه یعنی فاصله‌ی قیمت بازار سکه با ارزش طلای خالصی که در آن به کار رفته است.

### حباب منفی هم داریم؟

بله، وقتی قیمت بازار کمتر از ارزش ذاتی باشد حباب منفی است و این حالت در سکه‌های کم‌تقاضا دیده می‌شود.

### حباب سکه را کجا ببینم؟

در صفحه‌ی ابزار طلا و سکه‌ی نماگر عدد حباب هر قطعه با فرمول آن نمایش داده می‌شود.`;
const DRAFT: Draft = {
  slug: "حباب-سکه", title: "حباب سکه چیست و چطور محاسبه می‌شود؟", metaTitle: "حباب سکه چیست؟ روش محاسبه و خواندن آن | نماگر", keyword: "حباب سکه", category: "gold", tags: ["سکه", "حباب"], pillar: false, body: BODY,
  metaDescription: "حباب سکه اختلاف قیمت بازار با ارزش طلای سکه است. در این راهنما فرمول ارزش ذاتی، دلیل صفر نشدن حباب و روش خواندن آن را گام‌به‌گام با مثال می‌بینید.",
  summary: "حباب سکه چیست، ارزش ذاتی از کجا می‌آید و چرا حباب هیچ‌وقت دقیقاً صفر نمی‌شود.", coverAlt: "کاور مقاله‌ی حباب سکه با طرح خطی دو سکه",
};
const CTX = { slugs: new Set(["حباب-سکه", "قیمت-طلا"]) };
const codes = (d: Partial<Draft>, ctx = CTX) => errorsOf(validate({ ...DRAFT, ...d }, ctx)).map((i) => i.code);

describe("article text", () => {
  const blocks = parse(BODY);
  it("parses headings, lists, tables, callouts and figures", () => {
    expect(blocks.filter((b) => b.t === "h").map((b) => (b as { level: number }).level)).toEqual([2, 3, 2, 2, 2, 3, 3, 3]);
    expect(blocks.some((b) => b.t === "table" && b.head.length === 2 && b.rows.length === 2)).toBe(true);
    expect(blocks.some((b) => b.t === "list" && b.ordered && b.items.length === 2)).toBe(true);
    expect(blocks.find((b) => b.t === "figure")).toMatchObject({ name: "bubble", variant: "", caption: "حباب فاصله‌ی این دو ستون است" });
    expect(blocks.some((b) => b.t === "quote")).toBe(true);
    expect(lead(blocks)).toContain("حباب سکه اختلاف قیمت");
    expect(links(blocks)).toEqual(["/tools/gold", "/learn/قیمت-طلا"]);
    expect(wordCount(blocks)).toBeGreaterThan(700);
  });
  it("builds a table of contents with stable, unique anchors", () => {
    const t = toc(blocks); expect(t[0]).toEqual({ id: "حباب-سکه-چیست", text: "حباب سکه چیست", level: 2 });
    expect(new Set(t.map((x) => x.id)).size).toBe(t.length);
    expect(parse("## یک\n\nالف\n\n## یک\n\nب").filter((b) => b.t === "h").map((b) => (b as { id: string }).id)).toEqual(["یک", "یک-2"]);
    expect(anchor("RSI چیست؟ (شاخص قدرت)")).toBe("RSI-چیست-شاخص-قدرت");
  });
  it("reads the FAQ exactly as written", () => {
    const f = faq(blocks); expect(f.map((x) => x.q)).toEqual(["حباب سکه یعنی چه؟", "حباب منفی هم داریم؟", "حباب سکه را کجا ببینم؟"]);
    expect(f[0].a).toContain("فاصله‌ی قیمت بازار سکه");
  });
  it("never produces markup from text", () => {
    const b = parse(`<script>alert(1)</script> [x](javascript:alert(1))\n\n# تیتر یک`);
    expect(b[0]).toMatchObject({ t: "p" }); expect(JSON.stringify(b[0])).toContain("<script>"); // kept as text; the renderer prints text nodes only
    expect(b[1]).toMatchObject({ t: "bad" });
  });
});

describe("article validator", () => {
  it("accepts a complete article", () => { expect(codes({})).toEqual([]); });
  it("allows only one H1: the title", () => { expect(codes({ body: BODY.replace("## روش محاسبه", "# روش محاسبه") })).toContain("syntax"); });
  it("rejects a skipped heading level", () => {
    expect(codes({ body: BODY.replace("### ارزش ذاتی", "#### ارزش ذاتی") })).toContain("heading-order");
    expect(checkBody(parse("متن.\n\n### بدون سطح دو")).some((i) => i.code === "heading-order")).toBe(true);
  });
  it("checks title and description length", () => {
    expect(codes({ metaTitle: "حباب سکه" })).toContain("meta-title");
    expect(codes({ metaTitle: DRAFT.metaTitle + " و همه‌ی نکته‌های دیگری که باید بدانید" })).toContain("meta-title");
    expect(codes({ metaDescription: "حباب سکه کوتاه." })).toContain("meta-description");
    expect(codes({ metaDescription: DRAFT.metaDescription + P })).toContain("meta-description");
  });
  it("wants the keyword in the title, the description and the H1", () => {
    expect(codes({ metaTitle: "اختلاف قیمت بازار و ارزش ذاتی را چطور بخوانیم | نماگر" })).toContain("keyword-title");
    expect(codes({ title: "اختلاف قیمت و ارزش ذاتی چیست؟" })).toContain("keyword-h1");
    expect(keywordAt("حباب‌ سکه‌ی امامی", "حباب سکه")).toBe(0);
    expect(keywordAt("اندیکاتور قدرت نسبی RSI چیست", "اندیکاتور RSI")).toBe(0); // the words in order, close together
    expect(keywordAt("سکه و طلا", "حباب سکه")).toBe(-1);
  });
  it("needs the direct answer, the FAQ and enough text", () => {
    expect(codes({ body: BODY.replace(/^[^\n]+\n\n/, "") })).toContain("lead");
    expect(codes({ body: BODY.replace(/## پرسش‌های متداول[\s\S]*$/, "") })).toContain("faq");
    expect(codes({ body: BODY.replace("### حباب سکه را کجا ببینم؟", "### حباب سکه را کجا ببینم") })).toContain("faq-q");
    expect(codes({ body: BODY.split(P).join("") })).toContain("length");
    expect(codes({ pillar: true })).toContain("length");
  });
  it("needs internal links that lead somewhere", () => {
    expect(codes({}, { slugs: new Set(["حباب-سکه"]) })).toEqual(expect.arrayContaining(["link-dead", "links"]));
    expect(codes({ body: BODY.replace("(/tools/gold)", "(/learn/قیمت-طلا)") })).toContain("link-product");
    expect(codes({ body: BODY.replace("(/tools/gold)", "(/tools/nothing)") })).toContain("link-dead");
  });
  it("needs a cover text, a known figure and a known category", () => {
    expect(codes({ coverAlt: "" })).toContain("cover");
    expect(codes({ body: BODY.replace("@figure(bubble)", "@figure(unicorn)") })).toContain("figure");
    expect(codes({ category: "misc" })).toContain("category");
  });
  it("rejects advice, promises and forecasts, but not their denial", () => {
    const withLine = (s: string) => codes({ body: BODY.replace("## خطاهای رایج", `${s}\n\n## خطاهای رایج`) });
    expect(withLine("همین حالا بخرید چون ارزان است.")).toContain("advice");
    expect(withLine("این صندوق سود تضمینی دارد.")).toContain("advice");
    expect(withLine("قیمت دلار تا پایان سال به عدد تازه‌ای خواهد رسید.")).toContain("advice");
    expect(withLine("هیچ سرمایه‌گذاری بدون ریسک نیست و سود تضمینی وجود ندارد.")).not.toContain("advice");
    expect(withLine("صندوق تضمین اصل سرمایه نوعی صندوق است.")).not.toContain("advice");
    expect(withLine("این سبد بدون ریسک است.")).toContain("advice");
    expect(withLine("در فرمول شارپ، نرخ بدون ریسک از بازده کم می‌شود.")).not.toContain("advice");
  });
  it("keeps Persian typography", () => {
    const withLine = (s: string) => codes({ body: BODY.replace("## خطاهای رایج", `${s}\n\n## خطاهای رایج`) });
    expect(withLine("سهم در 20 روز رشد کرد.")).toContain("latin-digits");
    expect(withLine("تسویه‌ی T+2 و میانگین EMA12 و کد `rsi(14)` مجازند.")).not.toContain("latin-digits");
    expect(withLine("قيمت پاياني سهم.")).toContain("arabic-letters");
    expect(withLine("دامنهٔ نوسان.")).toContain("ezafe");
  });
  it("finds duplicates across the set", () => {
    const other = { ...DRAFT, slug: "حباب-سکه-دو" };
    expect(errorsOf(validate(DRAFT, { ...CTX, others: [other] })).map((i) => i.code)).toEqual(expect.arrayContaining(["dup-title", "dup-meta-title", "dup-meta-description", "dup-keyword"]));
  });
  it("checks the slug", () => {
    expect(slugOk("حباب-سکه")).toBe(true); expect(slugOk("اندیکاتور-rsi")).toBe(true);
    for (const s of ["glossary", "حباب سکه", "حباب‌سکه", "-حباب", "Hobab", "a", "حباب--سکه", "حباب/سکه"]) expect(slugOk(s)).toBe(false);
    expect(decodeSlug(encodeURIComponent("حباب-سکه"))).toBe("حباب-سکه"); expect(decodeSlug("%E0%A4%A")).toBe("%E0%A4%A");
    expect(articlePath("حباب-سکه")).toBe("/learn/%D8%AD%D8%A8%D8%A7%D8%A8-%D8%B3%DA%A9%D9%87");
    expect(tagPath("حباب سکه")).toBe("/learn/tag/" + encodeURIComponent("حباب-سکه"));
    expect(linkResolves("/chart/BTCUSDT", new Set())).toBe(true); expect(linkResolves("/chart/NOPE", new Set())).toBe(false); expect(linkResolves("/learn/glossary#NAV", new Set())).toBe(true);
  });
});

describe("publishing schedule", () => {
  it("puts two articles a day at 09:00 and 17:00 Tehran time from 25 December 2026", () => {
    expect(slotAt(0).toISOString()).toBe("2026-12-25T05:30:00.000Z"); expect(slotAt(1).toISOString()).toBe("2026-12-25T13:30:00.000Z");
    expect(slotAt(2).toISOString()).toBe("2026-12-26T05:30:00.000Z"); expect(slotAt(199).toISOString()).toBe("2027-04-03T13:30:00.000Z");
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hour12: false });
    expect([f.format(slotAt(120)), f.format(slotAt(121))]).toEqual(["09:00", "17:00"]); // also after the March equinox: no daylight saving
  });
  it("selects only scheduled articles whose time has come, oldest first, and holds stubs back", () => {
    const now = new Date("2026-12-26T06:00:00Z");
    const rows = [
      { slug: "c", status: "scheduled", scheduledAt: "2026-12-26T05:30:00Z", words: 900 }, { slug: "a", status: "scheduled", scheduledAt: "2026-12-25T05:30:00Z", words: 1500 },
      { slug: "later", status: "scheduled", scheduledAt: "2026-12-26T13:30:00Z", words: 900 }, { slug: "draft", status: "draft", scheduledAt: "2026-12-25T05:30:00Z", words: 900 },
      { slug: "out", status: "published", scheduledAt: "2026-12-25T05:30:00Z", words: 900 }, { slug: "stub", status: "scheduled", scheduledAt: "2026-12-25T13:30:00Z", words: MIN_WORDS - 1 },
      { slug: "untimed", status: "scheduled", scheduledAt: null, words: 900 },
    ];
    const { due, held } = dueSelection(rows, now);
    expect(due.map((r) => r.slug)).toEqual(["a", "c"]); expect(held.map((r) => r.slug)).toEqual(["stub"]);
    expect(dueSelection(rows, new Date("2026-12-25T05:29:59Z")).due).toEqual([]);
    expect(dueSelection(rows, new Date("2026-12-25T05:30:00Z")).due.map((r) => r.slug)).toEqual(["a"]);
  });
});

const BASE = "https://namagar.example";
const PUB: Pub = { slug: DRAFT.slug, title: DRAFT.title, summary: DRAFT.summary, metaTitle: DRAFT.metaTitle, metaDescription: DRAFT.metaDescription, category: "gold", tags: DRAFT.tags, keyword: DRAFT.keyword, coverAlt: DRAFT.coverAlt,
  author: "تحریریه‌ی نماگر", publishedAt: "2026-12-25T05:30:00.000Z", updatedAt: "2026-12-28T10:00:00.000Z", body: BODY };
describe("structured data", () => {
  it("describes the article with what the page shows", () => {
    const ld = articleLd(BASE, PUB) as Record<string, unknown> & { image: { url: string; width: number; height: number }; author: Record<string, string>; publisher: Record<string, unknown> };
    expect(ld).toMatchObject({ "@type": "Article", headline: DRAFT.title, description: DRAFT.metaDescription, inLanguage: "fa-IR", datePublished: PUB.publishedAt, dateModified: PUB.updatedAt, articleSection: "طلا و سکه" });
    expect(ld.url).toBe(`${BASE}/learn/${encodeURIComponent("حباب-سکه")}`);
    expect(ld.image).toMatchObject({ width: 1200, height: 630 }); expect(ld.image.url).toMatch(/\/learn\/cover\/.+\/1200\.png$/);
    expect(ld.author).toMatchObject({ "@type": "Organization", name: "تحریریه‌ی نماگر" }); expect(ld.publisher).toMatchObject({ "@type": "Organization", name: "نماگر" });
    expect((articleLd(BASE, { ...PUB, author: "سارا احمدی" }) as { author: Record<string, string> }).author).toEqual({ "@type": "Person", name: "سارا احمدی" });
    expect((articleLd(BASE, { ...PUB, updatedAt: "2026-12-01T00:00:00.000Z" }) as { dateModified: string }).dateModified).toBe(PUB.publishedAt); // never before publication
  });
  it("lists breadcrumbs and the visible FAQ", () => {
    const b = breadcrumbLd(BASE, [{ name: "نماگر", path: "/" }, { name: "آموزش", path: "/learn" }]);
    expect(b.itemListElement).toEqual([{ "@type": "ListItem", position: 1, name: "نماگر", item: `${BASE}/` }, { "@type": "ListItem", position: 2, name: "آموزش", item: `${BASE}/learn` }]);
    const f = faqLd(parse(BODY))!; expect(f.mainEntity).toHaveLength(3); expect(f.mainEntity[1]).toMatchObject({ "@type": "Question", name: "حباب منفی هم داریم؟", acceptedAnswer: { "@type": "Answer" } });
    expect(faqLd(parse("متن بدون پرسش"))).toBeNull();
  });
  it("cannot break out of its script element", () => {
    const s = ldJson({ a: "</script><script>alert(1)</script>", b: "a & b", c: "x\u2028y" });
    expect(s).not.toMatch(/[<>&\u2028]/); expect(JSON.parse(s)).toEqual({ a: "</script><script>alert(1)</script>", b: "a & b", c: "x\u2028y" });
  });
});

describe("robots, sitemap, feed and llms files", () => {
  it("allows search and AI crawlers by name and keeps private paths out", () => {
    const r = robotsTxt(BASE);
    for (const bot of ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Google-Extended", "PerplexityBot", "Applebot-Extended", "bingbot", "Googlebot"]) { expect(CRAWLERS).toContain(bot); expect(r).toContain(`User-agent: ${bot}\n`); }
    expect(r).toContain("User-agent: *\nAllow: /\n"); expect(r).toContain(`Sitemap: ${BASE}/sitemap.xml`);
    for (const p of ["/admin", "/api/", "/account", "/login", "/portfolio", "/messages"]) expect(r).toContain(`Disallow: ${p}\n`);
    expect(r).not.toMatch(/Disallow: \/\n/); expect(r).not.toContain("Disallow: /learn\n");
  });
  it("writes a sitemap with encoded addresses, lastmod and the cover", () => {
    const x = sitemapXml(BASE, [{ path: "/" }, { path: articlePath(PUB.slug), lastmod: PUB.updatedAt, image: { path: "/learn/cover/x/1200.png", title: "الف & ب" } }]);
    expect(x).toContain(`<loc>${BASE}/</loc>`); expect(x).toContain(`<loc>${BASE}/learn/%D8%AD%D8%A8%D8%A7%D8%A8-%D8%B3%DA%A9%D9%87</loc><lastmod>2026-12-28T10:00:00.000Z</lastmod>`);
    expect(x).toContain("<image:title>الف &amp; ب</image:title>"); expect(x.match(/<url>/g)).toHaveLength(2);
  });
  it("writes a valid RSS channel", () => {
    const x = rssXml(BASE, [PUB]);
    expect(x).toContain("<rss version=\"2.0\""); expect(x).toContain(`<atom:link href="${BASE}/feed.xml" rel="self"`); expect(x).toContain("<pubDate>Fri, 25 Dec 2026 05:30:00 GMT</pubDate>");
    expect(x).toContain("<category>طلا و سکه</category>"); expect(x).toContain(`<guid isPermaLink="true">${BASE}/learn/%D8%AD`);
  });
  it("lists published articles in llms.txt by category with their Markdown address", () => {
    const t = llmsTxt(BASE, [PUB], CATEGORIES);
    expect(t.startsWith("# نماگر\n\n> ")).toBe(true); expect(t).toContain("## طلا و سکه\n\n- [حباب سکه چیست و چطور محاسبه می‌شود؟](" + BASE + "/learn/%D8%AD%D8%A8%D8%A7%D8%A8-%D8%B3%DA%A9%D9%87.md): ");
    expect(t).not.toContain("## بورس تهران"); expect(t).toContain(`${BASE}/llms-full.txt`);
  });
  it("turns an article into plain Markdown, linking only to what is live", () => {
    const md = articleMarkdown(BASE, PUB, new Set(["حباب-سکه"]));
    expect(md.startsWith(`# ${DRAFT.title}\n`)).toBe(true); expect(md).toContain(`[ابزار طلا و سکه](${BASE}/tools/gold)`);
    expect(md).toContain("مقاله‌ی قیمت طلا چطور تعیین می‌شود را هم ببینید"); expect(md).not.toContain("/learn/قیمت-طلا"); // target not published yet: text only
    expect(articleMarkdown(BASE, PUB, new Set(["قیمت-طلا"]))).toContain(`](${BASE}/learn/${encodeURI("قیمت-طلا")})`);
    expect(md).toContain("| جزء | توضیح |\n| --- | --- |"); expect(md).toContain("توصیه‌ی خرید یا فروش هیچ دارایی نیست");
  });
});

describe("content files", () => {
  const topic: Topic = { id: 7, cluster: "gold", pillar: true, keyword: "حباب سکه", keywords: ["محاسبه حباب سکه"], intent: "informational", title: "حباب سکه چیست؟", slug: "حباب-سکه", tags: ["سکه"], link: "/tools/gold", demand: 8, evidence: "" };
  it("reads front matter and joins it with the topic", () => {
    const f = parseFile(`---\nslug: حباب-سکه\nmeta_title: "حباب سکه: تعریف"\nsummary: خلاصه: با دونقطه\nlevel: intermediate\n---\n\nمتن.\n\n## تیتر\n`);
    expect(f.meta).toMatchObject({ slug: "حباب-سکه", meta_title: "حباب سکه: تعریف", summary: "خلاصه: با دونقطه" }); expect(f.body.startsWith("متن.")).toBe(true);
    expect(toDraft(topic, f)).toMatchObject({ slug: "حباب-سکه", title: "حباب سکه چیست؟", keyword: "حباب سکه", category: "gold", pillar: true, level: "intermediate", productLink: "/tools/gold" });
    expect(parseFile("بدون سرآیند").meta).toEqual({});
  });
});
