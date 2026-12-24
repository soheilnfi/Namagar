// Automated check of an article before it may be scheduled: structure (one H1, heading order, direct answer, table of
// contents, FAQ), search fields (title and description length, keyword placement, uniqueness), links that resolve,
// figures that exist, Persian typography and the no-advice rule. Pure: the same code runs in tests, in the content
// loader and in the admin panel.
import { normalizeFa } from "../fmt";
import { categoryOf } from "./categories";
import { figureOk } from "./figureList";
import { faq, FAQ_HEADING, inlineText, lead, links, parse, plainText, wordCount, type Block, type Inline } from "./markdown";
import { isArticleLink, linkResolves, slugOk } from "./slug";

export type Draft = { slug: string; title: string; metaTitle: string; metaDescription: string; summary: string; keyword: string; category: string; tags: string[]; coverAlt: string; pillar: boolean; body: string };
export type Issue = { level: "error" | "warn"; code: string; msg: string };

export const LIMITS = { metaTitle: [40, 60], metaDescription: [130, 160], title: [15, 75], summary: [70, 220], lead: [120, 520], pillarWords: [1200, 2800], words: [700, 1700] } as const;

// Wording an analysis tool must not use: instructions to buy or sell, promised returns, price forecasts.
// A sentence that negates the phrase ("هیچ سودی تضمینی نیست") is not advice and passes.
const BANNED: [RegExp, string][] = [
  [/(توصیه|پیشنهاد) می‌?کنیم (که )?(این |همین )?(سهم|نماد|ارز|سکه|طلا|صندوق|رمزارز)?[^.؟!]{0,25}(بخرید|بفروشید|خرید کنید|بفروشید|وارد شوید|نگه دارید)/, "دستور خرید یا فروش"],
  [/(حتماً|حتما|همین حالا|همین الان|هرچه زودتر|فوراً|فورا) (بخرید|بفروشید|خرید کنید|وارد شوید)/, "دستور خرید یا فروش"],
  [/(الان|اکنون|امروز|حالا) (بهترین )?(وقت|زمان|فرصت) (خرید|فروش)/, "زمان‌بندی خرید یا فروش"],
  [/سیگنال (خرید|فروش) (ما|امروز|رایگان|قطعی)/, "سیگنال"],
  [/(سود|بازده|بازدهی|درآمد) (تضمینی|تضمین‌شده|قطعی|صددرصد|حتمی)/, "سود تضمینی"],
  [/تضمین (سود|بازده|بازدهی)/, "سود تضمینی"],
  // «نرخ بدون ریسک» is the textbook name of a rate (Sharpe, Black–Scholes), not a promise
  [/(?<!نرخ (بهره‌ی )?)(بدون|بی) ?ریسک/, "ادعای بدون ریسک"],
  [/(قطعاً|قطعا|حتماً|حتما|بی‌تردید|بدون شک) (رشد|گران|بالا|صعود|سقوط|ریزش|ارزان)/, "پیش‌بینی قطعی"],
  [/(قیمت|دلار|طلا|سکه|بیت‌کوین|شاخص)[^.؟!]{0,30}(خواهد رسید|می‌رسد به|تا پایان سال به)/, "پیش‌بینی قیمت"],
  [/پیش‌بینی (ما|می‌کنیم|می‌شود که قیمت)/, "پیش‌بینی قیمت"],
  [/بهترین (سهم|سهام|نماد|ارز|رمزارز|صندوق|کوین)[^.؟!]{0,15}برای (خرید|سرمایه‌گذاری)/, "معرفی دارایی برای خرید"],
  [/(پولدار|ثروتمند) (شدن|شوید|می‌شوید)|یک‌شبه|سود (نجومی|رویایی|میلیونی)/, "وعده‌ی ثروت"],
];
const NEGATION = /(نیست|نیستند|نمی‌|نباید|هیچ|نه |ندارد|ندارند|وجود ندارد|نخواهد|ادعا|وعده|فریب|کلاهبردار|هشدار|مراقب|دروغ|غلط|اشتباه|نشانه‌ی)/;

const norm = (s: string) => normalizeFa(s).replace(/[\s\-‐]+/g, " ");
const sentences = (s: string) => s.split(/(?<=[.؟!])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
/** Where the keyword starts in the text (after normalising), or -1. Accepts the exact phrase, or all of its words in order close together. */
export function keywordAt(text: string, keyword: string): number {
  const t = norm(text), k = norm(keyword); if (!k) return -1;
  const i = t.indexOf(k); if (i >= 0) return i;
  const words = k.split(" "); let from = 0; let first = -1;
  for (const w of words) { const j = t.indexOf(w, from); if (j < 0) return -1; if (first < 0) first = j; from = j + w.length; }
  return from - first <= k.length + 14 ? first : -1;
}

/** Problems in the text itself (no knowledge of the other articles needed). */
export function checkBody(blocks: Block[]): Issue[] {
  const out: Issue[] = []; const err = (code: string, msg: string) => out.push({ level: "error", code, msg }); const warn = (code: string, msg: string) => out.push({ level: "warn", code, msg });
  for (const b of blocks) if (b.t === "bad") err("syntax", /^#\s/.test(b.v) ? `تیتر سطح یک در متن مجاز نیست (عنوان مقاله تنها H1 صفحه است): «${b.v.slice(0, 50)}»` : `خط نامعتبر: «${b.v.slice(0, 60)}»`);
  // heading order: starts at H2, never jumps a level down the tree
  let prev = 1;
  for (const b of blocks) if (b.t === "h") {
    if (b.level > prev + 1) err("heading-order", `تیتر «${inlineText(b.c)}» از سطح ${prev} به ${b.level} پریده است`);
    if (!inlineText(b.c).trim()) err("heading-empty", "تیتر خالی");
    prev = b.level;
  }
  const h2 = blocks.filter((b) => b.t === "h" && b.level === 2);
  if (h2.length < 3) err("toc", "برای فهرست مطالب دست‌کم سه تیتر سطح دو لازم است");
  const seen = new Set<string>(); for (const b of blocks) if (b.t === "h") { const t = norm(inlineText(b.c)); if (seen.has(t)) warn("heading-dup", `تیتر تکراری: «${inlineText(b.c)}»`); seen.add(t); }
  // the direct answer
  const l = lead(blocks);
  if (!l) err("lead", "مقاله باید با یک بند پاسخ مستقیم (پیش از اولین تیتر) شروع شود");
  else {
    const n = sentences(l).length;
    if (l.length < LIMITS.lead[0] || l.length > LIMITS.lead[1]) err("lead-length", `بند آغازین ${l.length} نویسه است (باید ${LIMITS.lead[0]} تا ${LIMITS.lead[1]} باشد)`);
    if (n < 2 || n > 4) err("lead-sentences", `بند آغازین باید ۲ تا ۳ جمله باشد (الان ${n})`);
  }
  // FAQ
  const f = faq(blocks);
  if (!h2.some((b) => b.t === "h" && inlineText(b.c).trim() === FAQ_HEADING)) err("faq", `بخش «${FAQ_HEADING}» وجود ندارد`);
  else if (f.length < 3) err("faq", "بخش پرسش‌های متداول دست‌کم سه پرسش با پاسخ می‌خواهد");
  for (const x of f) { if (!/[؟?]$/.test(x.q)) err("faq-q", `پرسش باید با «؟» تمام شود: «${x.q}»`); if (x.a.length < 60) warn("faq-a", `پاسخ کوتاه است: «${x.q}»`); if (x.a.length > 700) warn("faq-a", `پاسخ بلند است: «${x.q}»`); }
  const lastH2 = blocks.findLast((b): b is Extract<Block, { t: "h" }> => b.t === "h" && b.level === 2);
  if (f.length && lastH2 && inlineText(lastH2.c).trim() !== FAQ_HEADING) warn("faq-last", "بخش پرسش‌های متداول باید آخرین بخش مقاله باشد");
  // figures
  for (const b of blocks) if (b.t === "figure") {
    if (!figureOk(b.name, b.variant)) err("figure", `شکل ناشناخته: ${b.name}${b.variant ? ":" + b.variant : ""}`);
    if (b.alt.length < 15) err("figure-alt", `متن جایگزین شکل ${b.name} کوتاه است یا نیست`);
  }
  // tables: every row as wide as the head
  for (const b of blocks) if (b.t === "table") { if (b.head.length < 2 || !b.rows.length) err("table", "جدول ناقص"); if (b.rows.some((r) => r.length !== b.head.length)) err("table", `تعداد ستون ردیف‌های جدول «${inlineText(b.head[0])}…» یکسان نیست`); }
  // long paragraphs
  for (const b of blocks) if (b.t === "p" && inlineText(b.c).length > 900) warn("paragraph", `بند بلند (${inlineText(b.c).length} نویسه): «${inlineText(b.c).slice(0, 40)}…»`);
  // typography: Persian letters and digits (Latin digits stay inside code, links and Latin terms such as T+2 or EMA12)
  const noCode = (c: Inline[]): string => c.map((x) => (x.t === "text" ? x.v : x.t === "code" ? "" : noCode(x.c))).join("");
  const prose = blocks.flatMap((b) => (b.t === "p" || b.t === "h" ? [b.c] : b.t === "list" ? b.items : b.t === "quote" ? b.c : b.t === "table" ? [b.head, ...b.rows].flat() : [])).map(noCode).join("\n");
  if (/[يك]/.test(prose)) err("arabic-letters", "حرف «ي» یا «ك» عربی در متن هست");
  if (/[هة]ٔ/.test(prose)) err("ezafe", "برای کسره‌ی اضافه پس از «ه» از «ه‌ی» استفاده کنید، نه «هٔ»");
  const lat = prose.match(/(?<![A-Za-z0-9+\-/.×%])\d[\d.,]*(?![A-Za-z0-9+\-/×]|\.\d)/g);
  if (lat) err("latin-digits", `عدد با رقم لاتین در متن: ${[...new Set(lat)].slice(0, 6).join("، ")}`);
  if (/(?:^|\s)(?:می|نمی) (?:شود|کند|توان|دهد|گیرد|رود|آید|ماند|خواهد|کنند|شوند|دهند|کنیم|توانید)/.test(prose)) warn("half-space", "«می» و «نمی» با نیم‌فاصله به فعل می‌چسبد (می‌شود)");
  // no advice, no promises, no forecasts
  for (const s of sentences(plainText(blocks))) for (const [re, why] of BANNED) if (re.test(s) && !NEGATION.test(s)) err("advice", `${why}: «${s.slice(0, 90)}»`);
  return out;
}

/** Full check of one article against the set it belongs to. `slugs` are all planned or existing article slugs. */
export function validate(a: Draft, ctx: { slugs: ReadonlySet<string>; others?: Pick<Draft, "slug" | "title" | "metaTitle" | "metaDescription" | "keyword">[] }): Issue[] {
  const out: Issue[] = []; const err = (code: string, msg: string) => out.push({ level: "error", code, msg }); const warn = (code: string, msg: string) => out.push({ level: "warn", code, msg });
  const len = (name: string, v: string, [lo, hi]: readonly [number, number], code: string) => { if (v.length < lo || v.length > hi) err(code, `${name} ${v.length} نویسه است (باید ${lo} تا ${hi} باشد)`); };
  if (!slugOk(a.slug)) err("slug", "نشانی باید کوتاه و فقط حروف فارسی یا لاتین کوچک، رقم و خط تیره باشد");
  if (a.slug.length > 60) warn("slug", "نشانی بلندتر از ۶۰ نویسه است");
  len("عنوان", a.title, LIMITS.title, "title"); len("عنوان متا", a.metaTitle, LIMITS.metaTitle, "meta-title"); len("توضیح متا", a.metaDescription, LIMITS.metaDescription, "meta-description"); len("خلاصه", a.summary, LIMITS.summary, "summary");
  if (!categoryOf(a.category)) err("category", `دسته‌ی ناشناخته: ${a.category}`);
  if (a.tags.length < 2 || a.tags.length > 6) err("tags", "۲ تا ۶ برچسب لازم است");
  if (a.coverAlt.trim().length < 15) err("cover", "متن جایگزین کاور لازم است");
  if (!a.keyword.trim()) err("keyword", "کلمه‌ی کلیدی اصلی خالی است");
  else {
    const t = keywordAt(a.metaTitle, a.keyword), d = keywordAt(a.metaDescription, a.keyword);
    if (t < 0) err("keyword-title", "کلمه‌ی کلیدی اصلی در عنوان متا نیست"); else if (t > 22) warn("keyword-title", "کلمه‌ی کلیدی اصلی در ابتدای عنوان متا نیست");
    if (d < 0) err("keyword-description", "کلمه‌ی کلیدی اصلی در توضیح متا نیست"); else if (d > 70) warn("keyword-description", "کلمه‌ی کلیدی اصلی در ابتدای توضیح متا نیست");
    if (keywordAt(a.title, a.keyword) < 0) err("keyword-h1", "کلمه‌ی کلیدی اصلی در عنوان مقاله نیست");
  }
  const blocks = parse(a.body); out.push(...checkBody(blocks));
  if (a.keyword && keywordAt(lead(blocks), a.keyword) < 0) warn("keyword-lead", "کلمه‌ی کلیدی اصلی در بند آغازین نیست");
  const w = wordCount(blocks); const [lo, hi] = a.pillar ? LIMITS.pillarWords : LIMITS.words;
  if (w < lo) err("length", `متن ${w} واژه است (کمینه برای ${a.pillar ? "مقاله‌ی مادر" : "این نوع مقاله"} ${lo})`); else if (w > hi) warn("length", `متن ${w} واژه است (بیشینه‌ی پیشنهادی ${hi})`);
  // links
  const hrefs = links(blocks); const internal = hrefs.filter((h) => h.startsWith("/")); const external = hrefs.filter((h) => !h.startsWith("/"));
  for (const h of external) if (!/^https:\/\/[^\s]+$/.test(h)) err("link", `پیوند بیرونی نامعتبر: ${h}`);
  const dead = internal.filter((h) => !linkResolves(h, ctx.slugs)); for (const h of new Set(dead)) err("link-dead", `پیوند داخلی به جایی نمی‌رسد: ${h}`);
  const live = new Set(internal.filter((h) => linkResolves(h, ctx.slugs)).map((h) => h.split(/[?#]/)[0]));
  if (live.size < 2) err("links", "دست‌کم دو پیوند داخلی معتبر لازم است");
  if (![...live].some((h) => !isArticleLink(h))) err("link-product", "دست‌کم یک پیوند به صفحه‌ای از محصول لازم است");
  if (![...live].some((h) => isArticleLink(h) && isArticleLink(h) !== a.slug)) warn("link-article", "به هیچ مقاله‌ی دیگری پیوند داده نشده");
  if (internal.some((h) => isArticleLink(h) === a.slug)) warn("link-self", "مقاله به خودش پیوند داده است");
  // uniqueness
  for (const o of ctx.others ?? []) {
    if (o.slug === a.slug) continue;
    if (norm(o.title) === norm(a.title)) err("dup-title", `عنوان تکراری با «${o.slug}»`);
    if (o.metaTitle && norm(o.metaTitle) === norm(a.metaTitle)) err("dup-meta-title", `عنوان متای تکراری با «${o.slug}»`);
    if (o.metaDescription && norm(o.metaDescription) === norm(a.metaDescription)) err("dup-meta-description", `توضیح متای تکراری با «${o.slug}»`);
    if (o.keyword && norm(o.keyword) === norm(a.keyword)) err("dup-keyword", `کلمه‌ی کلیدی اصلی تکراری با «${o.slug}»`);
  }
  return out;
}
export const errorsOf = (issues: Issue[]) => issues.filter((i) => i.level === "error");
