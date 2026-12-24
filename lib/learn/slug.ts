// Article addresses: short Persian slugs (letters, digits, hyphens; Latin is allowed for terms like rsi). One rule for
// the article page, the comments API, the admin panel and the content loader.
const FA = "آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهیئءأؤ";
export const SLUG_RE = new RegExp(`^[a-z0-9${FA}]+(?:-[a-z0-9${FA}]+)*$`);
/** First path segments under /learn that are pages of their own. */
export const RESERVED = ["glossary", "write", "category", "tag", "cover", "feed", "page", "md"];
export const slugOk = (s: string) => s.length >= 3 && s.length <= 80 && SLUG_RE.test(s) && !RESERVED.includes(s);
/** Route params arrive percent-encoded for non-Latin text. */
export const decodeSlug = (s: string) => { try { return decodeURIComponent(s).normalize("NFC"); } catch { return s; } };
export const articlePath = (slug: string) => `/learn/${encodeURIComponent(slug)}`;
export const tagSlug = (tag: string) => tag.trim().replace(/[\s\u200c]+/g, "-");
export const tagPath = (tag: string) => `/learn/tag/${encodeURIComponent(tagSlug(tag))}`;
export const categoryPath = (slug: string) => `/learn/category/${encodeURIComponent(slug)}`;

// Product pages an article may link to. A link is accepted when it is one of these (or under one that ends with "/").
export const CHART_SYMBOLS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "TONUSDT", "XAUUSD", "BTCIRT", "USDTIRT", "XAUIRT", "SEKKEH", "SEKKEB", "NIM", "ROB", "GERAMI",
  "GERAM18", "GERAM24", "SILVER999", "XAGUSD", "MESGHAL", "USDIRT", "EURIRT", "FOOLAD", "FAMELI", "SHAPNA", "KHODRO", "VABEMELLAT"];
export const PRODUCT_PATHS = ["/", "/market", "/market/report", "/screener", "/script", "/paper", "/portfolio", "/alerts", "/funds", "/options", "/codal", "/tools/gold", "/tools/crypto",
  // analysis pages added on main (67b81c7); they exist once that commit is merged with this branch
  "/tools/derivatives", "/tools/orderflow", "/tools/crypto-map", "/tools/position", "/tools/breadth", "/tools/rotation", "/tools/intermarket",
  "/charts", "/ideas", "/market-scripts", "/assistant", "/learn", "/learn/glossary", "/pricing", "/calendar", "/news", "/trade", "/help", "/developers", "/rules"];
/** Does an internal link lead somewhere? Article links are checked against the known slugs. */
export function linkResolves(href: string, slugs: ReadonlySet<string>): boolean {
  const path = href.split(/[?#]/)[0].replace(/\/$/, "") || "/";
  if (PRODUCT_PATHS.includes(path)) return true;
  const sym = /^\/(?:chart|symbols)\/([A-Z0-9_]+)$/.exec(path); if (sym) return CHART_SYMBOLS.includes(sym[1]);
  const cat = /^\/learn\/category\/([^/]+)$/.exec(path); if (cat) return true;
  const art = /^\/learn\/([^/]+)$/.exec(path); if (art) return slugs.has(decodeSlug(art[1]));
  return false;
}
export const isArticleLink = (href: string) => { const m = /^\/learn\/([^/?#]+)/.exec(href); return m && !RESERVED.includes(m[1]) ? decodeSlug(m[1]) : null; };
