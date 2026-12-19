import { syncInstruments } from "../market/instrumentsServer";
// Read-only tools the model may call. None of them can trade, send messages or change an account; the
// only user data reachable is the caller's own watchlist symbols (enforced here, not by prompt).
// Every number the assistant quotes should come from these results, not from the model's memory.
import type { ToolDef } from "./provider";
import { INSTRUMENTS, findInstrument, tseCode, tseSymbol } from "../market/instruments";
import { getQuote, getSeries } from "../market/registry";
import { watch, queueOf, breadth, indices, statements, monthly, instrumentInfo, codal } from "../tse/server";
import { keyFigures } from "../tse/fundamental";
import { sma, rsi } from "../chart/indicators";
import { normalizeFa } from "../fmt";
import { db } from "../server/db";

export const TOOLS: ToolDef[] = [
  { type: "function", function: { name: "search_symbols", description: "Find instruments by Persian or English name/ticker. Returns symbol ids to use with other tools.", parameters: { type: "object", properties: { query: { type: "string" } }, required: ["query"] } } },
  { type: "function", function: { name: "price_summary", description: "Latest price and technical summary (changes, 52-week range, moving averages, RSI, volatility) for a symbol.", parameters: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] } } },
  { type: "function", function: { name: "tse_board", description: "Tehran Stock Exchange board for a stock: price, % change, volume, value, P/E, queue, individual (حقیقی) money flow.", parameters: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] } } },
  { type: "function", function: { name: "tse_fundamentals", description: "Latest financial statements key figures (revenue, profit, margins, ROE, P/E, P/B) and monthly sales from Codal for a TSE stock.", parameters: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] } } },
  { type: "function", function: { name: "codal_letters", description: "Latest Codal announcements (title, date, link) for a TSE stock.", parameters: { type: "object", properties: { symbol: { type: "string" } }, required: ["symbol"] } } },
  { type: "function", function: { name: "market_overview", description: "Tehran exchange breadth, indices, biggest movers and money flow; plus main crypto/gold/dollar quotes.", parameters: { type: "object", properties: {} } } },
  { type: "function", function: { name: "my_watchlist", description: "Symbols in the current user's own watchlist (no amounts).", parameters: { type: "object", properties: {} } } },
];

export type Source = { label: string; href: string };
const cap = (o: unknown) => { const s = JSON.stringify(o); return s.length > 6000 ? s.slice(0, 6000) + "…(truncated)" : s; };
const r2 = (x: number) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);

/** A TSE row by insCode, TSE_ id, curated id or Persian ticker. */
async function tseRow(sym: string) {
  const s = await watch(); const code = tseCode(sym) ?? (/^\d{5,20}$/.test(sym) ? sym : null);
  if (code) return s.byCode.get(code) ?? null;
  const n = normalizeFa(sym.trim()); return s.rows.find((r) => r.kind === "stock" && normalizeFa(r.symbol) === n) ?? null;
}

export async function runTool(name: string, args: Record<string, unknown>, ctx: { userId: number; sources: Source[] }): Promise<string> {
  await syncInstruments();
  const sym = String(args.symbol ?? "").slice(0, 40);
  try {
    switch (name) {
      case "search_symbols": {
        const q = normalizeFa(String(args.query ?? "").trim()).toUpperCase(); if (!q) return "[]";
        const cur = INSTRUMENTS.filter((i) => i.symbol.includes(q) || normalizeFa(i.nameFa).toUpperCase().includes(q)).slice(0, 8).map((i) => ({ symbol: i.symbol, name: i.nameFa, market: i.market }));
        const t = await watch().then((s) => s.rows.filter((r) => r.kind === "stock" && (normalizeFa(r.symbol).includes(q) || normalizeFa(r.name).includes(q))).slice(0, 8).map((r) => ({ symbol: tseSymbol(r.insCode), name: `${r.symbol} — ${r.name}`, market: "stock" }))).catch(() => []);
        return cap([...cur, ...t]);
      }
      case "price_summary": {
        const inst = findInstrument(sym) ?? (await tseRow(sym).then((r) => (r ? findInstrument(tseSymbol(r.insCode)) : undefined))); if (!inst) return cap({ error: "unknown symbol" });
        const s = await getSeries(inst.symbol, "1D", 400); const c = s.candles.map((x) => x.c); const n = c.length; const last = c[n - 1];
        const ch = (k: number) => (n > k ? r2((last / c[n - 1 - k] - 1) * 100) : null);
        const yr = c.slice(-Math.min(n, inst.market === "stock" ? 240 : 365)); const rets = c.slice(-31).map((x, i, a) => (i ? Math.log(x / a[i - 1]) : 0)).slice(1);
        const vol = Math.sqrt(rets.reduce((a, r) => a + r * r, 0) / Math.max(1, rets.length)) * Math.sqrt(inst.market === "stock" ? 240 : 365) * 100;
        ctx.sources.push({ label: `چارت ${inst.nameFa}`, href: `/chart/${inst.symbol}` });
        return cap({ symbol: inst.symbol, name: inst.nameFa, quote: inst.quote, last, asOf: new Date(s.asOf * 1000).toISOString(), source: s.source, freshness: s.freshness,
          changePct: { "1d": ch(1), "1w": ch(inst.market === "stock" ? 5 : 7), "1m": ch(inst.market === "stock" ? 21 : 30), "3m": ch(inst.market === "stock" ? 63 : 90), "1y": ch(yr.length - 1) },
          high52w: Math.max(...yr), low52w: Math.min(...yr), sma20: r2(sma(c, 20)[n - 1]), sma50: r2(sma(c, 50)[n - 1]), sma200: r2(sma(c, 200)[n - 1]), rsi14: r2(rsi(c, 14)[n - 1]), volatility30dAnnualPct: r2(vol) });
      }
      case "tse_board": {
        const r = await tseRow(sym); if (!r) return cap({ error: "TSE symbol not found" });
        ctx.sources.push({ label: `تابلوی ${r.symbol}`, href: `/symbol/${r.insCode}` });
        return cap({ symbol: r.symbol, name: r.name, sector: r.sectorName, last: r.last, close: r.close, lastPct: r2(r.lastPct), closePct: r2(r.closePct), volume: r.volume, valueToman: r.value, trades: r.trades,
          eps: r.eps, pe: r.pe, marketCapToman: r.marketCap, queue: queueOf(r), allowedRange: [r.minAllowed, r.maxAllowed], individualNetInflowToman: r.netIndividual, buyerPower: r.buyerPower == null ? null : r2(r.buyerPower), unit: "toman" });
      }
      case "tse_fundamentals": {
        const r = await tseRow(sym); if (!r) return cap({ error: "TSE symbol not found" });
        const [st, ma, info] = await Promise.all([statements(r.symbol).catch(() => null), monthly(r.symbol).catch(() => []), instrumentInfo(r.insCode).catch(() => null)]);
        ctx.sources.push({ label: `بنیادی ${r.symbol}`, href: `/symbol/${r.insCode}?tab=fundamental` });
        return cap({ symbol: r.symbol, price: r.close || r.last, statementsTitle: st?.title ?? null, figures: st ? keyFigures(st, r.close || r.last, info?.totalShares || r.shares) : null, monthlySales: ma, sectorPE: info?.sectorPE ?? null, unit: "toman" });
      }
      case "codal_letters": {
        const r = await tseRow(sym); if (!r) return cap({ error: "TSE symbol not found" });
        const l = await codal(r.symbol); ctx.sources.push({ label: `اطلاعیه‌های کدال ${r.symbol}`, href: `/codal?symbol=${encodeURIComponent(r.symbol)}` });
        return cap(l.slice(0, 10).map((x) => ({ title: x.title, published: x.published, url: x.url })));
      }
      case "market_overview": {
        const s = await watch().catch(() => null); const out: Record<string, unknown> = {};
        if (s) {
          const st = s.rows.filter((r) => r.kind === "stock" && r.trades > 0);
          out.tse = { at: s.at, breadth: breadth(s.rows), indices: (await indices().catch(() => [])).slice(0, 6),
            topGainers: [...st].sort((a, b) => b.closePct - a.closePct).slice(0, 5).map((r) => ({ s: r.symbol, pct: r2(r.closePct) })),
            topLosers: [...st].sort((a, b) => a.closePct - b.closePct).slice(0, 5).map((r) => ({ s: r.symbol, pct: r2(r.closePct) })),
            mostValue: [...st].sort((a, b) => b.value - a.value).slice(0, 5).map((r) => ({ s: r.symbol, valueToman: r.value })),
            individualInflow: [...st].sort((a, b) => b.netIndividual - a.netIndividual).slice(0, 5).map((r) => ({ s: r.symbol, toman: r.netIndividual })),
            individualOutflow: [...st].sort((a, b) => a.netIndividual - b.netIndividual).slice(0, 5).map((r) => ({ s: r.symbol, toman: r.netIndividual })) };
          ctx.sources.push({ label: "دیده‌بان بازار", href: "/market" });
        }
        out.quotes = await Promise.all(["BTCUSDT", "XAUUSD", "USDTIRT", "SEKKEH", "USDIRT"].map((x) => getQuote(x).then((q) => ({ symbol: x, last: q.last, changePct: r2(q.changePct), source: q.source })).catch(() => ({ symbol: x, error: "unavailable" }))));
        return cap(out);
      }
      case "my_watchlist": return cap((await db.query("SELECT symbol FROM watchlist_items WHERE user_id=$1 ORDER BY position LIMIT 30", [ctx.userId])).rows.map((r) => r.symbol));
    }
    return cap({ error: "unknown tool" });
  } catch (e) { return cap({ error: (e as Error).message.slice(0, 200) }); }
}
