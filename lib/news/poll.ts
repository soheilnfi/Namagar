// Fetch the admin's RSS feeds every 15 minutes and store new items tagged with symbols.
import { db } from "../server/db";
import { getSetting } from "../server/settings";
import { watch } from "../tse/server";
import { normalizeFa } from "../fmt";
import { parseFeed, tagSymbols } from "./rss";

let last = 0;
export async function pollNews(force = false) {
  if (!force && Date.now() - last < 15 * 60_000) return 0; last = Date.now();
  const cfg = await getSetting("news"); if (!cfg.enabled || !cfg.feeds.length) return 0;
  const tickers = new Map<string, string>();
  const snap = await watch().catch(() => null);
  for (const r of snap?.rows ?? []) if (r.kind === "stock" && r.symbol.length >= 3) tickers.set(normalizeFa(r.symbol), `TSE_${r.insCode}`);
  let n = 0;
  for (const f of cfg.feeds) {
    const xml = await fetch(f.url, { signal: AbortSignal.timeout(10_000), headers: { "User-Agent": "NamagarNewsBot/1.0" } }).then((r) => (r.ok ? r.text() : "")).catch(() => "");
    if (!xml || xml.length > 3_000_000) continue;
    for (const it of parseFeed(xml)) {
      const syms = tagSymbols(`${it.title} ${it.summary}`, tickers);
      const r = await db.query("INSERT INTO news_items(source,title,link,summary,symbols,published_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT (link) DO NOTHING", [f.name, it.title, it.link, it.summary, syms, it.published]).catch(() => ({ rowCount: 0 }));
      n += r.rowCount ?? 0;
    }
  }
  await db.query("DELETE FROM news_items WHERE published_at < now() - interval '180 days'").catch(() => 0);
  return n;
}
