"use client";
// Chart page side column: the symbol card (price, change, latest headline), performance tiles and the
// technicals gauge, all from daily candles. Stacked cards, like the rest of the site.
import { Icon } from "@/components/icons";
import { useEffect, useMemo, useState } from "react";
import SymbolIcon from "@/components/SymbolIcon";
import { Gauge } from "@/components/symbols/SymbolParts";
import { oscillators, movingAverages, summarize, perf, ytd } from "@/lib/symbols/analysis";
import { fmtPct, fmtDateTime, type Prefs } from "@/lib/fmt";
import type { Candle, Instrument } from "@/lib/market/types";

const MARKET_FA: Record<string, string> = { crypto: "رمزارز", gold: "طلا و سکه", fx: "ارز", metal: "فلزات", commodity: "کالا و انرژی", stock: "بورس تهران" };
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - +new Date(iso)) / 60000)); return m < 60 ? `${m.toLocaleString("fa-IR")} دقیقه پیش` : m < 1440 ? `${Math.round(m / 60).toLocaleString("fa-IR")} ساعت پیش` : `${Math.round(m / 1440).toLocaleString("fa-IR")} روز پیش`; };

export default function SideCards({ inst, prefs, price, changePct, change, asOf, fmt }: { inst: Instrument; prefs: Prefs; price: number | null; changePct: number | null; change: number | null; asOf: number | null; fmt: (n: number) => string }) {
  const [daily, setDaily] = useState<Candle[] | null>(null); const [news, setNews] = useState<{ title: string; link: string; published_at: string } | null>(null);
  const formula = inst.symbol.startsWith("=");
  useEffect(() => {
    setDaily(null); setNews(null); if (formula) return;
    fetch(`/api/candles?symbol=${encodeURIComponent(inst.symbol)}&tf=1D&limit=1000`).then((r) => (r.ok ? r.json() : null)).then((j) => setDaily(j?.candles ?? [])).catch(() => setDaily([]));
    fetch(`/api/news?symbol=${encodeURIComponent(inst.symbol)}&limit=1`).then((r) => (r.ok ? r.json() : null)).then((j) => setNews(j?.items?.[0] ?? null)).catch(() => {});
  }, [inst.symbol, formula]);
  const tiles = daily && daily.length > 5 ? [["۱ هفته", perf(daily, 7)], ["۱ ماه", perf(daily, 30)], ["۳ ماه", perf(daily, 91)], ["۶ ماه", perf(daily, 182)], ["امسال", ytd(daily)], ["۱ سال", perf(daily, 365)]] as [string, number | null][] : null;
  // live: today's daily bar follows the latest price, so the gauge moves with every tick
  const tech = useMemo(() => {
    if (!daily || daily.length < 60) return null;
    const c = daily.slice(); const t = c[c.length - 1];
    if (price != null && price > 0) c[c.length - 1] = { ...t, c: price, h: Math.max(t.h, price), l: Math.min(t.l, price) };
    return summarize([...oscillators(c), ...movingAverages(c)]);
  }, [daily, price]);
  const up = (changePct ?? 0) >= 0;
  return <>
    <section className="scd sc-sym">
      <div className="scd-sym-h">{!formula && <SymbolIcon symbol={inst.symbol} name={inst.nameFa} market={inst.market} size={26} />}<b className="ltr">{inst.symbol.startsWith("TSE_") ? inst.nameFa.split(" — ")[0] : inst.symbol}</b>
        {!formula && <a className="scd-link" href={`/symbols/${encodeURIComponent(inst.symbol)}`} title="صفحه‌ی نماد"><Icon n="sympage" size={17} /></a>}</div>
      <div className="scd-name">{inst.nameFa}</div>
      <div className="scd-meta">{MARKET_FA[inst.market] ?? inst.market} · {inst.quote === "IRT" ? "تومان" : inst.quote}</div>
      <div className="scd-price"><b className="ltr">{price != null ? fmt(price) : "…"}</b><span>{inst.quote === "IRT" ? "تومان" : inst.quote}</span></div>
      {changePct != null && <div className={`scd-chg ${up ? "up" : "down"}`}><span className="ltr">{change != null ? `${up ? "+" : ""}${fmt(change)}` : ""}</span> ({fmtPct(changePct, prefs)})</div>}
      {asOf && <div className="scd-meta">آخرین به‌روزرسانی {fmtDateTime(asOf, prefs)}</div>}
      {news && <a className="scd-news" href={news.link} target="_blank" rel="noopener nofollow"><span className="scd-bolt">⚡</span><span><em>{ago(news.published_at)}</em> · {news.title}</span><span className="scd-arr"><Icon n="left" size={14} /></span></a>}
    </section>
    {tiles && <section className="scd">
      <h3>عملکرد</h3>
      <div className="scd-perf">{tiles.map(([k, v]) => <div key={k} className={v == null ? "" : v >= 0 ? "pos" : "neg"}><b>{v == null ? "—" : fmtPct(v, prefs)}</b><span>{k}</span></div>)}</div>
    </section>}
    {tech && <section className="scd scd-tech">
      <h3>تکنیکال <span className="muted">روزانه</span></h3>
      <Gauge score={tech.score} label={tech.label} size={220} tick={price} />
      <div className="scd-votes">{([["down", "فروش", tech.sell], ["muted", "خنثی", tech.neutral], ["up", "خرید", tech.buy]] as const).map(([c, fa, n]) => <span key={fa} className={c}>{fa} <b key={n} className="vote-n">{n.toLocaleString("fa-IR")}</b></span>)}</div>
    </section>}
  </>;
}
