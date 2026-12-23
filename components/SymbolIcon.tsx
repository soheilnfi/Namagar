// Round symbol logos drawn in SVG (no third-party images): coin glyphs in each coin's colour, flags for currencies,
// gold and silver medallions, and a lettered badge for Tehran stocks. Pairs show the quote as a small second circle.
// A logo uploaded in the admin panel covers the drawing (rules from /api/logos).
// Safe in server and client components (no hooks, no clip-path ids).
import { splitSymbol } from "@/lib/symbols/split";
export { splitSymbol };
type Art = { bg: string; fg?: string; glyph?: string; draw?: React.ReactNode };

const COINS: Record<string, Art> = {
  BTC: { bg: "#f7931a", glyph: "₿" }, ETH: { bg: "#627eea", draw: <g fill="#fff"><path d="M16 5l-6 11 6 3.5 6-3.5z" opacity=".95" /><path d="M16 20.6l-6-3.5 6 9.4 6-9.4z" opacity=".8" /></g> },
  USDT: { bg: "#26a17b", glyph: "₮" }, USDC: { bg: "#2775ca", glyph: "$" }, BNB: { bg: "#f3ba2f", draw: <g fill="#fff" transform="rotate(45 16 16)"><rect x="13.5" y="13.5" width="5" height="5" /><rect x="8" y="13.5" width="3" height="5" /><rect x="21" y="13.5" width="3" height="5" /><rect x="13.5" y="8" width="5" height="3" /><rect x="13.5" y="21" width="5" height="3" /></g> },
  SOL: { bg: "#111", draw: <g><rect x="9" y="9" width="14" height="3" rx="1" fill="#14f195" transform="skewX(-20) translate(4 0)" /><rect x="9" y="14.5" width="14" height="3" rx="1" fill="#80ecff" transform="skewX(20) translate(-4 0)" /><rect x="9" y="20" width="14" height="3" rx="1" fill="#9945ff" transform="skewX(-20) translate(7 0)" /></g> },
  XRP: { bg: "#23292f", glyph: "✕" }, TON: { bg: "#0098ea", draw: <path d="M10 10h12l-6 13z M16 10v13" stroke="#fff" strokeWidth="2" fill="none" strokeLinejoin="round" /> },
  DOGE: { bg: "#c2a633", glyph: "Ð" }, ADA: { bg: "#0033ad", glyph: "₳" }, TRX: { bg: "#ef0027", glyph: "T" }, LTC: { bg: "#345d9d", glyph: "Ł" },
  DOT: { bg: "#e6007a", glyph: "●" }, AVAX: { bg: "#e84142", glyph: "A" }, SHIB: { bg: "#ffa409", glyph: "S" }, LINK: { bg: "#2a5ada", glyph: "⬡" }, NOT: { bg: "#000", glyph: "N" },
};
const FLAGS: Record<string, React.ReactNode> = {
  USD: <g><rect width="32" height="32" fill="#fff" />{[0, 2, 4, 6, 8, 10, 12].map((i) => <rect key={i} y={i * 2.47} width="32" height="2.47" fill="#b22234" />)}<rect width="15" height="17.3" fill="#3c3b6e" /></g>,
  EUR: <g><rect width="32" height="32" fill="#003399" />{Array.from({ length: 12 }, (_, i) => <circle key={i} cx={16 + 8 * Math.cos((i * Math.PI) / 6)} cy={16 + 8 * Math.sin((i * Math.PI) / 6)} r="1.3" fill="#ffcc00" />)}</g>,
  IRT: <g><rect width="32" height="11" fill="#239f40" /><rect y="11" width="32" height="10" fill="#fff" /><rect y="21" width="32" height="11" fill="#da0000" /><circle cx="16" cy="16" r="2.6" fill="none" stroke="#da0000" strokeWidth="1.2" /></g>,
  GBP: <g><rect width="32" height="32" fill="#012169" /><path d="M0 0L32 32M32 0L0 32" stroke="#fff" strokeWidth="5" /><path d="M0 0L32 32M32 0L0 32" stroke="#c8102e" strokeWidth="2" /><path d="M16 0v32M0 16h32" stroke="#fff" strokeWidth="8" /><path d="M16 0v32M0 16h32" stroke="#c8102e" strokeWidth="4.5" /></g>,
  AED: <g><rect width="32" height="32" fill="#fff" /><rect width="32" height="10.7" fill="#00732f" /><rect y="21.3" width="32" height="10.7" fill="#000" /><rect width="9" height="32" fill="#f00" /></g>,
  TRY: <g><rect width="32" height="32" fill="#e30a17" /><circle cx="13" cy="16" r="7" fill="#fff" /><circle cx="15" cy="16" r="5.6" fill="#e30a17" /><circle cx="21" cy="16" r="2" fill="#fff" /></g>,
  CNY: <g><rect width="32" height="32" fill="#de2910" /><circle cx="10" cy="10" r="4" fill="#ffde00" /></g>,
  JPY: <g><rect width="32" height="32" fill="#fff" /><circle cx="16" cy="16" r="7" fill="#bc002d" /></g>,
};
const METAL = (c1: string, c2: string, coin = false): Art => ({ bg: `url(#none)`, draw: <g>
  <circle cx="16" cy="16" r="16" fill={c1} /><circle cx="16" cy="16" r="16" fill={c2} opacity=".35" />
  {coin ? <><circle cx="16" cy="16" r="9.5" fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="1.6" /><circle cx="16" cy="16" r="4" fill="#fff" fillOpacity=".75" /></>
    : <path d="M8 21l3-9h10l3 9z" fill="#fff" fillOpacity=".85" stroke="#fff" strokeOpacity=".4" />}
</g> });
const GOLD = METAL("#d4a72c", "#f7d774"), GOLD_COIN = METAL("#d4a72c", "#f7d774", true), SILVER = METAL("#a7acb4", "#e5e7eb");

function hue(s: string) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; }
function art(code: string, name?: string, market?: string): Art {
  if (COINS[code]) return COINS[code];
  if (FLAGS[code]) return { bg: "#fff", draw: FLAGS[code] };
  if (/^(XAU|GERAM|MESGHAL|GOLD)/.test(code)) return GOLD;
  if (/^(SEKKE|NIM|ROB|GERAMI)/.test(code)) return GOLD_COIN;
  if (/^(XAG|SILVER)/.test(code)) return SILVER;
  if (code === "USOIL" || code === "BRENT") return { bg: "#111", draw: <path d="M16 7c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z" fill="#fff" /> };
  // Tehran stocks and anything else: the first letter of the name (Persian ticker) on a stable colour
  const label = (name ?? code).split(/[\s—\-/(]/)[0] || code;
  const h = hue(code);
  return { bg: market === "stock" ? `hsl(${h} 45% 38%)` : `hsl(${h} 55% 45%)`, glyph: [...label.replace(/^TSE_/, "")][0] ?? "?" };
}

function Disc({ a, size }: { a: Art; size: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden style={{ borderRadius: "50%", flex: "none", display: "block" }}>
    {a.draw ? <>{a.bg.startsWith("#") || a.bg.startsWith("hsl") ? <rect width="32" height="32" fill={a.bg} /> : null}{a.draw}</>
      : <><rect width="32" height="32" fill={a.bg} /><text x="16" y="17" textAnchor="middle" dominantBaseline="central" fontSize={a.glyph && a.glyph.length > 1 ? 11 : 17} fontWeight={700} fill={a.fg ?? "#fff"} fontFamily="IRANYekanX, system-ui, sans-serif">{a.glyph}</text></>}
  </svg>;
}

export default function SymbolIcon({ symbol, name, market, size = 24, pair = true }: { symbol: string; name?: string; market?: string; size?: number; pair?: boolean }) {
  const [base, quote] = splitSymbol(symbol);
  const main = art(base, name, market);
  // the quote badge only where it tells something: fiat/crypto crosses (not every coin/USDT pair)
  const showQuote = pair && quote && (FLAGS[base] || FLAGS[quote] && !COINS[base] || base === "USDT" || /^(XAU|XAG)/.test(base));
  if (!showQuote) return <span className="sym-ic" style={{ width: size, height: size }}><Disc a={main} size={size} /><i className={`sym-logo sl-${symbol}`} /></span>;
  const small = Math.round(size * 0.62);
  return <span className="sym-ic pair" style={{ width: size, height: size }}>
    <span style={{ position: "absolute", insetInlineStart: 0, bottom: 0 }}><Disc a={main} size={small + 2} /></span>
    <span style={{ position: "absolute", insetInlineEnd: 0, top: 0 }}><Disc a={art(quote!)} size={small} /></span>
  </span>;
}
