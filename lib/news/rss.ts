// RSS 2.0 / Atom parsing (no XML library: feeds are small and the fields few) and symbol tagging.
// Feed text is untrusted: tags are stripped, entities decoded, lengths capped, links must be http(s).
import { normalizeFa } from "../fmt";

export type Item = { title: string; link: string; summary: string; published: Date };
// Everything below walks the text once with indexOf: a backtracking pattern over a hostile feed of unclosed tags
// takes minutes and would freeze the worker that also sends alerts.
function unwrapCdata(s: string) {
  let out = ""; let i = 0;
  for (;;) {
    const a = s.indexOf("<![CDATA[", i); const b = a < 0 ? -1 : s.indexOf("]]>", a + 9);
    if (b < 0) return out + s.slice(i);
    out += s.slice(i, a) + s.slice(a + 9, b); i = b + 3;
  }
}
function stripTags(s: string) {
  let out = ""; let i = 0;
  for (;;) {
    const a = s.indexOf("<", i); const b = a < 0 ? -1 : s.indexOf(">", a + 1);
    if (b < 0) return out + s.slice(i);
    out += s.slice(i, a) + " "; i = b + 1;
  }
}
const char = (n: number) => (n <= 0x10ffff ? String.fromCodePoint(n) : "");
const decode = (s: string) => unwrapCdata(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => char(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => char(parseInt(n, 16))).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const text = (s: string) => stripTags(decode(stripTags(decode(s.slice(0, 20_000))))).replace(/\s+/g, " ").trim();
/** The first `max` elements of one name: their attributes and inner text. */
function elements(xml: string, name: string, max: number) {
  const low = xml.replace(/[A-Z]+/g, (x) => x.toLowerCase()); // ASCII only, so positions stay the same
  const open = `<${name.toLowerCase()}`; const close = `</${name.toLowerCase()}>`; const out: { attrs: string; body: string }[] = [];
  for (let at = 0; out.length < max; ) {
    const i = low.indexOf(open, at); if (i < 0) break;
    const next = low[i + open.length] ?? ""; if (next !== ">" && next !== "/" && !/\s/.test(next)) { at = i + open.length; continue; }
    const gt = low.indexOf(">", i + open.length); if (gt < 0) break;
    const attrs = xml.slice(i + open.length, gt);
    if (attrs.endsWith("/")) { out.push({ attrs, body: "" }); at = gt + 1; continue; }
    const end = low.indexOf(close, gt + 1); if (end < 0) { out.push({ attrs, body: "" }); break; }
    out.push({ attrs, body: xml.slice(gt + 1, end) }); at = end + close.length;
  }
  return out;
}
const tag = (block: string, name: string) => elements(block, name, 1)[0]?.body ?? "";

export function parseFeed(xml: string, max = 50): Item[] {
  const out: Item[] = [];
  const rss = elements(xml, "item", max); const blocks = rss.length ? rss : elements(xml, "entry", max);
  for (const { body: b } of blocks) {
    const title = text(tag(b, "title")).slice(0, 300);
    let link = decode(tag(b, "link").slice(0, 4000)).trim();
    if (!link) link = elements(b, "link", 10).map((l) => /href="([^"]+)"/i.exec(l.attrs)?.[1]).find(Boolean) ?? "";
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const summary = text(tag(b, "description") || tag(b, "summary") || tag(b, "content")).slice(0, 500);
    const d = new Date(text(tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date")));
    out.push({ title, link: link.slice(0, 1000), summary, published: Number.isFinite(d.getTime()) && d.getTime() < Date.now() + 3600_000 ? d : new Date() });
  }
  return out;
}

/** Words that stand for a curated symbol in Persian news. */
export const KEYWORDS: [RegExp, string][] = [
  [/دلار/, "USDIRT"], [/یورو/, "EURIRT"], [/تتر/, "USDTIRT"], [/بیت\s?کوین|بیت‌کوین/, "BTCUSDT"], [/اتریوم/, "ETHUSDT"],
  [/سکه(\s|‌)?(امامی|طرح جدید)?/, "SEKKEH"], [/طلای\s?۱۸|طلا/, "GERAM18"], [/انس(\s|‌)?طلا|اونس/, "XAUUSD"], [/نقره/, "XAGUSD"],
];
/** Symbols mentioned in a text: curated keywords, then Tehran tickers written as whole words (e.g. «فولاد»). */
export function tagSymbols(t: string, tickers: Map<string, string>): string[] {
  const s = normalizeFa(t); const out = new Set<string>();
  for (const [re, sym] of KEYWORDS) if (re.test(s)) out.add(sym);
  for (const w of s.split(/[\s،,.:؛;«»()"'!?؟\-–—/]+/)) { const sym = w.length >= 3 ? tickers.get(w) : undefined; if (sym) out.add(sym); }
  return [...out].slice(0, 8);
}
