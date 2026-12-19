"use client";
import { useState } from "react";
import Link from "next/link";
import Intraday from "./Intraday";
import Fundamental from "./Fundamental";
import MiniChart from "@/components/MiniChart";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtInt, fmtPct, fmtCompact, fmtDateTime, fmtTime } from "@/lib/fmt";
import type { Row } from "@/lib/tse/server";
import type { ClientDay, CodalLetter } from "@/lib/tse/parse";
import type { Holder, InstrumentInfo, ShareChange } from "@/lib/tse/extra";

type D = { at: number; row: Row; history: ClientDay[]; codal: CodalLetter[]; chart: string | null; holders: Holder[]; info: InstrumentInfo | null; capital?: ShareChange[] };
const on = { background: "var(--accent)", color: "#fff" };

export default function SymbolBoard({ code }: { code: string }) {
  const p = usePrefs();
  const { data, error } = useJson<D>(`/api/tse/symbol/${code}`, 30_000);
  const [tab, setTab] = useState<"board" | "fund">("board");
  const N = (n: number, d?: number) => d == null ? fmtInt(n, p) : fmtNum(n, p, d); const C = (n: number) => fmtCompact(n, p);
  if (error) return <div className="panel down">{error}</div>;
  if (!data) return <div className="panel muted">در حال دریافت…</div>;
  const r = data.row; const maxQ = Math.max(1, ...r.levels.flatMap((l) => [l.bidQty, l.askQty]));
  const totI = r.buyIVol + r.buyNVol || 1;
  const hist = data.history.map((h) => ({ t: Date.parse(h.date) / 1000, v: (h.buyIValue - h.sellIValue) / 1e9 }));
  const stat = (k: string, v: React.ReactNode, cls = "") => <div><div className="muted" style={{ fontSize: 12 }}>{k}</div><div className={`num ${cls}`} style={{ textAlign: "start", fontWeight: 600 }}>{v}</div></div>;
  return (
    <>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
        <h1 className="page-title">{r.symbol}</h1>
        <span className="muted">{r.name} · {r.sectorName} · {r.market === "bourse" ? "بورس" : r.market === "farabourse" ? "فرابورس" : "سایر"}</span>
        <span style={{ flex: 1 }} />
        {data.chart && <Link className="btn" href={`/chart/${data.chart}`}>چارت</Link>}
        {data.chart && <Link className="btn" href={`/alerts?symbol=${data.chart}`}>هشدار</Link>}
        <Link className="btn" href={`/codal?symbol=${encodeURIComponent(r.symbol)}`}>اطلاعیه‌های کدال</Link>
      </div>
      <p className="page-sub">به‌روزرسانی: {fmtDateTime(data.at / 1000, p)} · قیمت‌ها به تومان{data.info?.board ? ` · ${data.info.board}` : ""}</p>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button className="btn" style={tab === "board" ? on : undefined} onClick={() => setTab("board")}>تابلو</button>
        {r.kind === "stock" && <button className="btn" style={tab === "fund" ? on : undefined} onClick={() => setTab("fund")}>بنیادی</button>}
      </div>
      {tab === "fund" ? <Fundamental code={code} /> : <>

      <div className="panel" style={{ marginBottom: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 14 }}>
        {stat("آخرین", <>{N(r.last)} <small>({fmtPct(r.lastPct, p)})</small></>, r.lastPct >= 0 ? "up" : "down")}
        {stat("پایانی", <>{N(r.close)} <small>({fmtPct(r.closePct, p)})</small></>, r.closePct >= 0 ? "up" : "down")}
        {stat("دیروز", N(r.yesterday))}{stat("اولین", N(r.first))}
        {stat("بازه‌ی روز", `${N(r.low)} – ${N(r.high)}`)}{stat("دامنه‌ی مجاز", `${N(r.minAllowed)} – ${N(r.maxAllowed)}`)}
        {stat("حجم", C(r.volume))}{stat("ارزش", C(r.value))}{stat("تعداد معامله", N(r.trades))}
        {stat("ارزش بازار", C(r.marketCap))}{stat("EPS", r.eps == null ? "—" : N(r.eps))}{stat("P/E", r.pe == null ? "—" : N(r.pe, 2))}
        {data.info && <>{stat("بازه‌ی هفته", `${N(data.info.minWeek)} – ${N(data.info.maxWeek)}`)}{stat("بازه‌ی سال", `${N(data.info.minYear)} – ${N(data.info.maxYear)}`)}
          {stat("میانگین حجم ۳ ماه", C(data.info.avgVol3m))}{stat("حجم مبنا", C(data.info.baseVol))}{stat("P/E گروه", data.info.sectorPE ? N(data.info.sectorPE, 2) : "—")}{stat("تعداد سهام", C(data.info.totalShares))}</>}
      </div>

      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="panel">
          <h2>عرضه و تقاضا</h2>
          <table className="t" style={{ tableLayout: "fixed" }}>
            <thead><tr><th className="num">تعداد</th><th className="num">حجم خرید</th><th className="num">قیمت خرید</th><th className="num">قیمت فروش</th><th className="num">حجم فروش</th><th className="num">تعداد</th></tr></thead>
            <tbody>{r.levels.map((l, i) => (
              <tr key={i}>
                <td className="num">{N(l.bidCount)}</td>
                <td className="num" style={{ background: `linear-gradient(to left, rgba(8,153,129,.18) ${(l.bidQty / maxQ) * 100}%, transparent 0)` }}>{C(l.bidQty)}</td>
                <td className="num up">{l.bid ? N(l.bid) : "—"}</td><td className="num down">{l.ask ? N(l.ask) : "—"}</td>
                <td className="num" style={{ background: `linear-gradient(to right, rgba(242,54,69,.18) ${(l.askQty / maxQ) * 100}%, transparent 0)` }}>{C(l.askQty)}</td>
                <td className="num">{N(l.askCount)}</td>
              </tr>))}</tbody>
          </table>
          {r.levels[0] && r.levels[0].ask === 0 && r.levels[0].bid >= r.maxAllowed && <p className="note up">صف خرید: {C(r.levels[0].bidQty)} سهم، معادل {C(r.levels[0].bidQty * r.levels[0].bid)} تومان</p>}
          {r.levels[0] && r.levels[0].bid === 0 && r.levels[0].ask <= r.minAllowed && r.minAllowed > 0 && <p className="note down">صف فروش: {C(r.levels[0].askQty)} سهم، معادل {C(r.levels[0].askQty * r.levels[0].ask)} تومان</p>}
        </div>
        <div className="panel">
          <h2>حقیقی و حقوقی امروز</h2>
          <table className="t">
            <thead><tr><th /><th className="num">خرید</th><th className="num">فروش</th></tr></thead>
            <tbody>
              <tr><td>حجم حقیقی</td><td className="num">{C(r.buyIVol)}</td><td className="num">{C(r.sellIVol)}</td></tr>
              <tr><td>حجم حقوقی</td><td className="num">{C(r.buyNVol)}</td><td className="num">{C(r.sellNVol)}</td></tr>
              <tr><td>تعداد حقیقی</td><td className="num">{N(r.buyICount)}</td><td className="num">{N(r.sellICount)}</td></tr>
              <tr><td>تعداد حقوقی</td><td className="num">{N(r.buyNCount)}</td><td className="num">{N(r.sellNCount)}</td></tr>
              <tr><td>سرانه‌ی حقیقی (تومان)</td><td className="num">{C(r.perBuyI)}</td><td className="num">{C(r.perSellI)}</td></tr>
            </tbody>
          </table>
          <div style={{ display: "flex", gap: 24, marginTop: 12, flexWrap: "wrap" }}>
            {stat("قدرت خریدار حقیقی", r.buyerPower == null ? "—" : N(r.buyerPower, 2), r.buyerPower != null && r.buyerPower >= 1 ? "up" : "down")}
            {stat("ورود پول حقیقی (تومان)", C(r.netIndividual), r.netIndividual >= 0 ? "up" : "down")}
            {stat("سهم حقیقی از خرید", fmtPct((r.buyIVol / totI) * 100, p).replace("+", ""))}
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 16 }}>
        <h2>خالص ورود پول حقیقی روزانه (میلیارد تومان)</h2>
        {hist.length ? <MiniChart points={hist} type="columns" /> : <div className="muted">تاریخچه در دسترس نیست.</div>}
        <p className="note">منبع: آمار تجمعی حقیقی/حقوقی بورس که پس از هر روز معاملاتی منتشر می‌شود؛ کد معاملاتی افراد در آن نیست.</p>
      </div>

      <Intraday code={code} />

      <div className="grid g2">
      <div className="panel scroll-x">
        <h2>سهامداران عمده</h2>
        {data.holders.length === 0 ? <div className="muted">فهرستی منتشر نشده است.</div> : <table className="t"><thead><tr><th>سهامدار</th><th className="num">درصد</th><th className="num">سهم</th><th className="num">تغییر</th></tr></thead>
          <tbody>{data.holders.map((h, i) => <tr key={i}><td>{h.name}</td><td className="num">{N(h.pct, 2)}</td><td className="num">{C(h.shares)}</td><td className={`num ${h.change > 0 ? "up" : h.change < 0 ? "down" : ""}`}>{h.change ? C(h.change) : "—"}</td></tr>)}</tbody></table>}
        <p className="note">سهامداران بالای ۱٪ طبق آخرین فهرست بورس.</p>
        {!!data.capital?.length && <><h2 style={{ marginTop: 16 }}>افزایش سرمایه</h2>
          <table className="t"><thead><tr><th>تاریخ</th><th className="num">تعداد سهام قبل</th><th className="num">بعد</th><th className="num">افزایش</th></tr></thead>
            <tbody>{data.capital.slice(0, 8).map((c) => <tr key={c.date}><td>{fmtTime(Date.parse(c.date) / 1000, p, false)}</td><td className="num">{C(c.before)}</td><td className="num">{C(c.after)}</td><td className="num up">{N(c.pct, 0)}٪</td></tr>)}</tbody></table>
          <p className="note">قیمت‌های چارت این نماد برای افزایش سرمایه و سود نقدی تعدیل شده‌اند.</p></>}
      </div>
      <div className="panel">
        <h2>آخرین اطلاعیه‌های کدال</h2>
        {data.codal.length === 0 ? <div className="muted">اطلاعیه‌ای پیدا نشد.</div> : <ul className="letters">{data.codal.map((l) => (
          <li key={l.tracingNo}><a href={l.url} target="_blank" rel="noopener noreferrer nofollow">{l.title}</a><div className="muted num" style={{ textAlign: "start", fontSize: 11 }}>{l.published} · {l.code}</div></li>
        ))}</ul>}
      </div>
      </div>
      </>}
    </>
  );
}
