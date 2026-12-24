"use client";
// Order flow of one crypto symbol: footprint, delta, depth and the order-book heat map.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtDateTime } from "@/lib/fmt";
import Select from "@/components/ui/Select";
import Footprint from "./Footprint";
import { BookHeat, DepthChart, type DepthPoint, type HeatCol } from "./BookViews";
import type { FootBar } from "@/lib/market/orderflow";

type Foot = { tf: string; step: number; sub: string; bars: FootBar[] };
type Book = { at: number; stale: boolean; mid: number; pct: number; spreadPct: number; bids: DepthPoint[]; asks: DepthPoint[]; bidQty: number; askQty: number; imbalance: number; step: number; walls: { bids: { p: number; q: number }[]; asks: { p: number; q: number }[] }; heat: HeatCol[] };
const TFS: [string, string, number][] = [["1m", "۱ دقیقه", 60], ["5m", "۵ دقیقه", 300], ["15m", "۱۵ دقیقه", 900], ["1h", "۱ ساعت", 3600], ["4h", "۴ ساعت", 14400], ["1D", "روزانه", 86400]];
const SUB_FA: Record<string, string> = { "1s": "یک‌ثانیه‌ای", "1m": "یک‌دقیقه‌ای", "5m": "پنج‌دقیقه‌ای", "15m": "پانزده‌دقیقه‌ای", "1h": "یک‌ساعته", "4h": "چهارساعته" };

export default function OrderFlow({ symbols, initial }: { symbols: { symbol: string; nameFa: string }[]; initial: string }) {
  const p = usePrefs();
  const [sym, setSym] = useState(initial); const [tf, setTf] = useState("5m"); const [pct, setPct] = useState(1);
  const foot = useJson<Foot>(`/api/orderflow?symbol=${sym}&tf=${tf}`, tf === "1m" || tf === "5m" ? 5000 : 15000);
  const f = foot.data?.tf === tf ? foot.data : null;
  // the heat map is built up here: the server only sends columns newer than the last one we have
  const [book, setBook] = useState<Book | null>(null); const [heat, setHeat] = useState<HeatCol[]>([]); const [bookErr, setBookErr] = useState<string | null>(null); const since = useRef(0);
  useEffect(() => {
    let dead = false; since.current = 0; setHeat([]); setBook(null); setBookErr(null);
    const load = () => fetch(`/api/orderflow?symbol=${sym}&kind=book&pct=${pct}&since=${since.current}`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || "خطا"); if (dead) return; setBook(j); setBookErr(null);
      if (j.heat.length) { since.current = j.heat[j.heat.length - 1].t; setHeat((h) => [...h, ...j.heat].slice(-180)); } }).catch((e) => !dead && setBookErr(e.message));
    load(); const id = setInterval(load, 5000); return () => { dead = true; clearInterval(id); };
  }, [sym, pct]);
  const name = symbols.find((s) => s.symbol === sym)?.nameFa.split(" / ")[0] ?? sym; const tfSec = TFS.find((x) => x[0] === tf)?.[2] ?? 300;
  const last = f?.bars[f.bars.length - 1]; const sumDelta = f?.bars.reduce((a, b) => a + b.delta, 0) ?? 0; const sumVol = f?.bars.reduce((a, b) => a + b.v, 0) ?? 0;
  return (
    <>
      <h1 className="page-title">جریان سفارش</h1>
      <p className="page-sub">چه حجمی در هر قیمت خریده و فروخته شده، خریداران و فروشندگان تهاجمی کدام سمت بوده‌اند و سفارش‌های منتظر در دفتر کجا انباشته‌اند. این‌ها گزارش آن‌چه رخ داده‌اند، نه پیش‌بینی.</p>
      <div className="tabs-row">
        <Select className="inp" value={sym} onChange={(e) => setSym(e.target.value)} aria-label="نماد">{symbols.map((s) => <option key={s.symbol} value={s.symbol}>{s.nameFa.split(" / ")[0]}</option>)}</Select>
        <span className="segbar">{TFS.map(([k, fa]) => <button key={k} className={tf === k ? "on" : ""} onClick={() => setTf(k)}>{fa}</button>)}</span>
        <span style={{ flex: 1 }} />
        <Link className="btn" href={`/chart/${sym}`}>چارت {name}</Link>
      </div>
      <div className="grid g4" style={{ marginBottom: 12 }}>
        <div className="panel stat"><div className="k">دلتای آخرین کندل</div><div className={`v ltr ${last && last.delta >= 0 ? "up" : "down"}`}>{last ? fmtNum(last.delta, p, 2) : "—"}</div></div>
        <div className="panel stat"><div className="k">دلتای تجمعی {f ? `${fmtNum(f.bars.length, p, 0)} کندل` : ""}</div><div className={`v ltr ${sumDelta >= 0 ? "up" : "down"}`}>{f ? fmtNum(sumDelta, p, 2) : "—"}</div></div>
        <div className="panel stat"><div className="k">سهم خرید تهاجمی</div><div className="v ltr">{f && sumVol ? `${fmtNum(((sumVol + sumDelta) / 2 / sumVol) * 100, p, 1)}٪` : "—"}</div></div>
        <div className="panel stat"><div className="k">ناترازی دفتر سفارش (±{fmtNum(book?.pct ?? pct, p, 1)}٪)</div><div className={`v ltr ${book && book.imbalance >= 0 ? "up" : "down"}`}>{book ? fmtPct(book.imbalance * 100, p) : "—"}</div></div>
      </div>
      <div className="panel">
        <h2>فوت‌پرینت {name}</h2>
        {foot.error && !f && <p className="down">{foot.error}</p>}
        {!f && !foot.error && <p className="muted">در حال دریافت…</p>}
        {f && <Footprint bars={f.bars} step={f.step} prefs={p} tfSec={tfSec} />}
        <p className="note">در هر خانه عدد چپ حجم فروش تهاجمی (فروش به سفارش خرید) و عدد راست حجم خرید تهاجمی است؛ قاب نارنجی پرمعامله‌ترین قیمت کندل است و عدد پررنگ یعنی آن سمت دست‌کم سه برابر سمت روبه‌روی خود در ردیف کناری بوده. با چرخ ماوس پهنای ستون‌ها و با کشیدن، کندل‌های قبلی را ببینید.
          {f && <> این نما از کندل‌های {SUB_FA[f.sub] ?? f.sub} ساخته می‌شود و حجم هر کندل ریز میان قیمت‌های کف تا سقف همان کندل پخش شده است{f.sub === "1s" ? "؛ در این تایم‌فریم به معامله‌به‌معامله بسیار نزدیک است." : "؛ در این تایم‌فریم برآورد است، نه شمارش تک‌تک معامله‌ها."}</>}</p>
      </div>
      <div className="grid g2" style={{ marginTop: 12 }}>
        <div className="panel">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}><h2 style={{ margin: 0, flex: 1 }}>عمق بازار</h2><span className="segbar">{[0.5, 1, 2].map((x) => <button key={x} className={pct === x ? "on" : ""} onClick={() => setPct(x)}>±{fmtNum(x, p, 1)}٪</button>)}</span></div>
          {bookErr && !book && <p className="down">{bookErr}</p>}
          {book && <>
            <DepthChart bids={book.bids} asks={book.asks} mid={book.mid} prefs={p} />
            <table className="t" style={{ marginTop: 6 }}><thead><tr><th>بزرگ‌ترین سفارش‌های خرید</th><th className="num">مقدار</th><th>بزرگ‌ترین سفارش‌های فروش</th><th className="num">مقدار</th></tr></thead>
              <tbody>{book.walls.bids.map((b, i) => <tr key={i}><td className="num up">{fmtNum(b.p, p)}</td><td className="num">{fmtNum(b.q, p, 2)}</td><td className="num down">{book.walls.asks[i] ? fmtNum(book.walls.asks[i].p, p) : "—"}</td><td className="num">{book.walls.asks[i] ? fmtNum(book.walls.asks[i].q, p, 2) : "—"}</td></tr>)}</tbody></table>
            <p className="note">اسپرد: {fmtNum(book.spreadPct, p, 4)}٪ · سفارش خرید تا {fmtNum(book.pct, p, 1)}٪ زیر میانه: {fmtNum(book.bidQty, p, 2)} · سفارش فروش تا {fmtNum(book.pct, p, 1)}٪ بالای میانه: {fmtNum(book.askQty, p, 2)}{book.pct < pct - 1e-9 ? " · صرافی سطوح دورتر را در اختیار نمی‌گذارد." : ""} · {fmtDateTime(book.at, p)}{book.stale ? " (آخرین داده‌ی موجود)" : ""}</p>
          </>}
        </div>
        <div className="panel">
          <h2>نقشه‌ی گرمایی دفتر سفارش</h2>
          {heat.length > 0 && book ? <BookHeat cols={heat} step={book.step} prefs={p} /> : <p className="muted">{bookErr ?? "در حال دریافت…"}</p>}
          <p className="note">هر ستون یک عکس از دفتر سفارش است (هر ۲۰ ثانیه) و روشن‌تر یعنی سفارش منتظر بیشتر در آن قیمت؛ خط سفید قیمت میانه است. صرافی تاریخچه‌ی دفتر سفارش را نمی‌دهد، پس این نقشه از لحظه‌ای ساخته می‌شود که کسی این نماد را باز کرده است و حداکثر یک ساعت اخیر را نگه می‌دارد.</p>
        </div>
      </div>
    </>
  );
}
