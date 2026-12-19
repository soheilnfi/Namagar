// RSS 2.0 / Atom parsing (no XML library: feeds are small and the fields few) and symbol tagging.
// Feed text is untrusted: tags are stripped, entities decoded, lengths capped, links must be http(s).
import { normalizeFa } from "../fmt";

export type Item = { title: string; link: string; summary: string; published: Date };
const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const text = (s: string) => decode(decode(s).replace(/<[^>]*>/g, " ")).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const tag = (block: string, name: string) => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block); return m ? m[1] : ""; };

export function parseFeed(xml: string, max = 50): Item[] {
  const out: Item[] = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  for (const b of blocks.slice(0, max)) {
    const title = text(tag(b, "title")).slice(0, 300);
    let link = decode(tag(b, "link")).trim();
    if (!link) link = /<link[^>]*href="([^"]+)"/i.exec(b)?.[1] ?? "";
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
