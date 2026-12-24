"use client";
// Chart page side column: the symbol card (price, change, latest headline), performance tiles and the
// technicals gauge, all from daily candles. Stacked cards, like the rest of the site.
import { Icon } from "@/components/icons";
import { useEffect, useMemo, useState } from "react";
import SymbolIcon from "@/components/SymbolIcon";
import { Gauge } from "@/components/symbols/SymbolParts";
import { oscillators, movingAverages, summarize, perf, ytd } from "@/lib/symbols/analysis";
import { fmtPct, fmtDateTime, type Prefs } from "@/lib/fmt";
import { TF_FA, tfAvailable, type Candle, type Instrument, type Timeframe } from "@/lib/market/types";

const MARKET_FA: Record<string, string> = { crypto: "رمزارز", gold: "طلا و سکه", fx: "ارز", metal: "فلزات", commodity: "کالا و انرژی", stock: "بورس تهران" };
/** Timeframes of the technicals gauge, shortest first; a symbol only offers the ones its source serves. */
const GAUGE_TFS: [Timeframe, string][] = [["1m", "۱د"], ["5m", "۵د"], ["15m", "۱۵د"], ["30m", "۳۰د"], ["1h", "۱س"], ["2h", "۲س"], ["4h", "۴س"], ["1D", "روز"], ["1W", "هفته"], ["1M", "ماه"]];
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - +new Date(iso)) / 60000)); return m < 60 ? `${m.toLocaleString("fa-IR")} دقیقه پیش` : m < 1440 ? `${Math.round(m / 60).toLocaleString("fa-IR")} ساعت پیش` : `${Math.round(m / 1440).toLocaleString("fa-IR")} روز پیش`; };

export default function SideCards({ inst, prefs, price, changePct, change, asOf, fmt }: { inst: Instrument; prefs: Prefs; price: number | null; changePct: number | null; change: number | null; asOf: number | null; fmt: (n: number) => string }) {
  const [daily, setDaily] = useState<Candle[] | null>(null); const [news, setNews] = useState<{ title: string; link: string; published_at: string } | null>(null);
  const formula = inst.symbol.startsWith("=");
  // technicals timeframe: remembered across symbols; falls back to daily when the symbol has no such bars
  const [gtfRaw, setGtf] = useState<Timeframe>("1D"); const [bars, setBars] = useState<Candle[] | null>(null);
  useEffect(() => { try { const v = localStorage.getItem("ng.gaugeTf") as Timeframe | null; if (v && GAUGE_TFS.some(([t]) => t === v)) setGtf(v); } catch {} }, []);
  const tfs = useMemo(() => GAUGE_TFS.filter(([t]) => tfAvailable(inst, t)), [inst]);
  const gtf: Timeframe = tfs.some(([t]) => t === gtfRaw) ? gtfRaw : "1D";
  useEffect(() => {
    setBars(null); if (formula || gtf === "1D") return;
    let dead = false; const load = () => fetch(`/api/candles?symbol=${encodeURIComponent(inst.symbol)}&tf=${gtf}&limit=300`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!dead) setBars(j?.candles ?? []); }).catch(() => { if (!dead) setBars((b) => b ?? []); });
    load(); const id = setInterval(load, 60_000); // a new bar opens every period; the live price below only moves the last one
    return () => { dead = true; clearInterval(id); };
  }, [inst.symbol, formula, gtf]);
  useEffect(() => {
    setDaily(null); setNews(null); if (formula) return;
    fetch(`/api/candles?symbol=${encodeURIComponent(inst.symbol)}&tf=1D&limit=1000`).then((r) => (r.ok ? r.json() : null)).then((j) => setDaily(j?.candles ?? [])).catch(() => setDaily([]));
    fetch(`/api/news?symbol=${encodeURIComponent(inst.symbol)}&limit=1`).then((r) => (r.ok ? r.json() : null)).then((j) => setNews(j?.items?.[0] ?? null)).catch(() => {});
  }, [inst.symbol, formula]);
  const tiles = daily && daily.length > 5 ? [["۱ هفته", perf(daily, 7)], ["۱ ماه", perf(daily, 30)], ["۳ ماه", perf(daily, 91)], ["۶ ماه", perf(daily, 182)], ["امسال", ytd(daily)], ["۱ سال", perf(daily, 365)]] as [string, number | null][] : null;
  // live: today's daily bar follows the latest price, so the gauge moves with every tick
  const src = gtf === "1D" ? daily : bars;
  const tech = useMemo(() => {
    if (!src || src.length < (gtf === "1D" ? 60 : 30)) return null;
    const c = src.slice(); const t = c[c.length - 1];
    if (price != null && price > 0) c[c.length - 1] = { ...t, c: price, h: Math.max(t.h, price), l: Math.min(t.l, price) };
    return summarize([...oscillators(c), ...movingAverages(c)]);
  }, [src, gtf, price]);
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
    {!formula && (tech || (gtf !== "1D" && daily && daily.length >= 60)) && <section className="scd scd-tech">
      <h3>تکنیکال <span className="muted">{TF_FA[gtf]}</span></h3>
      {tfs.length > 1 && <div className="scd-tfs" role="tablist" aria-label="بازه‌ی زمانی تکنیکال">{tfs.map(([t, fa]) => <button key={t} role="tab" aria-selected={t === gtf} title={TF_FA[t]} className={t === gtf ? "on" : ""}
        onClick={() => { setGtf(t); try { localStorage.setItem("ng.gaugeTf", t); } catch {} }}>{fa}</button>)}</div>}
      {tech ? <>
        <Gauge score={tech.score} label={tech.label} size={220} tick={price} />
        <div className="scd-votes">{([["down", "فروش", tech.sell], ["muted", "خنثی", tech.neutral], ["up", "خرید", tech.buy]] as const).map(([c, fa, n]) => <span key={fa} className={c}>{fa} <b key={n} className="vote-n">{n.toLocaleString("fa-IR")}</b></span>)}</div>
      </> : <p className="scd-tech-empty muted">{src == null ? "در حال محاسبه…" : `داده‌ی کافی برای بازه‌ی ${TF_FA[gtf]} در دسترس نیست.`}</p>}
    </section>}
  </>;
}
