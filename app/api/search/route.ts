import { syncInstruments } from "@/lib/market/instrumentsServer";
import { NextRequest, NextResponse } from "next/server";
import { INSTRUMENTS } from "@/lib/market/instruments";
import type { Instrument } from "@/lib/market/types";
import { watch } from "@/lib/tse/server";
import { normalizeFa } from "@/lib/fmt";
import { limited, ip } from "@/lib/server/http";
import { db } from "@/lib/server/db";

/**
 * Site search (header overlay). tab: symbols | ideas | scripts | people; market filters symbols.
 * An empty query lists popular symbols (curated list, then the most traded Tehran stocks).
 */
export type Hit = { key: string; title: string; sub: string; badge?: string; source?: string; href: string; symbol?: string; market?: string; extra?: string };
const SOURCE: Record<string, string> = { binance: "Binance", nobitex: "نوبیتکس", wallex: "والکس", tgju: "TGJU", tsetmc: "TSETMC" };
const BADGE: Record<string, string> = { crypto: "رمزارز", gold: "طلا و سکه", fx: "ارز", metal: "فلزات", stock: "سهام", fund: "صندوق", index: "شاخص" };
const curatedHit = (i: Instrument): Hit => ({ key: i.symbol, title: i.symbol.replace(/^TSE_/, ""), sub: i.nameFa, badge: BADGE[i.market] ?? i.market, source: SOURCE[i.sources[0]?.provider] ?? i.sources[0]?.provider, href: `/symbols/${i.symbol}`, symbol: i.symbol, market: i.market });

export async function GET(req: NextRequest) {
  await syncInstruments();
  if (limited(`search:${ip(req)}`, 120, 60_000)) return NextResponse.json({ items: [] }, { status: 429 });
  const sp = req.nextUrl.searchParams;
  const q = normalizeFa((sp.get("q") || "").trim()).slice(0, 30); const up = q.toUpperCase();
  const tab = sp.get("tab") ?? "symbols"; const market = sp.get("market") ?? "all";
  let items: Hit[] = [];
  if (tab === "symbols") {
    const cur = INSTRUMENTS.filter((i) => (market === "all" || i.market === market || (market === "gold" && i.market === "metal")) && (!q || i.symbol.includes(up) || normalizeFa(i.nameFa).includes(q)));
    const curatedTse = new Set(INSTRUMENTS.flatMap((i) => i.sources.filter((s) => s.provider === "tsetmc").map((s) => s.ticker)));
    const tse = market === "all" || market === "stock" ? await watch().then((s) => s.rows
      .filter((r) => (r.kind === "stock" || r.kind === "other") && !curatedTse.has(r.insCode) && (!q || normalizeFa(r.symbol).startsWith(q) || normalizeFa(r.name).includes(q)))
      .sort((a, b) => Number(normalizeFa(b.symbol) === q) - Number(normalizeFa(a.symbol) === q) || b.value - a.value).slice(0, q ? 20 : 12)
      .map((r): Hit => ({ key: `TSE_${r.insCode}`, title: r.symbol, sub: r.name, badge: r.kind === "stock" ? "سهام" : "صندوق و سایر", source: r.market === "farabourse" ? "فرابورس" : "بورس تهران", href: `/symbols/TSE_${r.insCode}`, symbol: `TSE_${r.insCode}`, market: "stock" }))).catch(() => []) : [];
    const exact = (h: Hit) => Number(h.title === up || h.title === q);
    items = [...cur.map(curatedHit), ...tse].sort((a, b) => exact(b) - exact(a)).slice(0, 40);
  } else if (tab === "ideas") {
    const r = await db.query(`SELECT i.id,i.title,i.symbol,i.symbol_name,i.direction,u.display_name FROM ideas i JOIN users u ON u.id=i.user_id
      WHERE NOT i.hidden AND i.deleted_at IS NULL AND u.banned_at IS NULL AND ($1='' OR i.title ILIKE '%'||$1||'%' OR i.symbol ILIKE '%'||$1||'%' OR i.symbol_name ILIKE '%'||$1||'%')
      ORDER BY i.id DESC LIMIT 30`, [q]);
    const DIR: Record<string, string> = { long: "صعودی", short: "نزولی", neutral: "خنثی" };
    items = r.rows.map((x) => ({ key: `i${x.id}`, title: x.title, sub: `${x.symbol_name || x.symbol} · ${x.display_name}`, badge: DIR[x.direction], href: `/ideas/${x.id}`, symbol: x.symbol }));
  } else if (tab === "scripts") {
    const r = await db.query(`SELECT l.id,l.name,l.is_strategy,l.installs,u.display_name FROM listings l JOIN users u ON u.id=l.user_id
      WHERE NOT l.hidden AND ($1='' OR l.name ILIKE '%'||$1||'%' OR l.description ILIKE '%'||$1||'%') ORDER BY l.installs DESC, l.id DESC LIMIT 30`, [q]);
    items = r.rows.map((x) => ({ key: `l${x.id}`, title: x.name, sub: x.display_name, badge: x.is_strategy ? "استراتژی" : "اندیکاتور", extra: `${Number(x.installs).toLocaleString("fa-IR")} نصب`, href: `/market-scripts?id=${x.id}` }));
  } else if (tab === "people") {
    const r = await db.query(`SELECT u.handle,u.display_name,u.verified,(SELECT count(*) FROM follows f WHERE f.kind='user' AND f.target=u.id::text)::int AS followers
      FROM users u WHERE u.handle IS NOT NULL AND u.banned_at IS NULL AND ($1='' OR u.handle ILIKE '%'||$1||'%' OR u.display_name ILIKE '%'||$1||'%') ORDER BY followers DESC LIMIT 30`, [q]);
    items = r.rows.map((x) => ({ key: x.handle, title: x.display_name, sub: `@${x.handle}`, badge: x.verified ? "تأییدشده" : undefined, extra: `${x.followers.toLocaleString("fa-IR")} دنبال‌کننده`, href: `/u/${x.handle}` }));
  }
  return NextResponse.json({ items }, { headers: { "Cache-Control": "private, max-age=20" } });
}
