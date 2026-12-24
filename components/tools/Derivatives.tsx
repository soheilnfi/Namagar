"use client";
// Crypto futures at a glance: open interest, funding, long/short and liquidations per coin, and the history of one.
import { useState } from "react";
import Link from "next/link";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtCompact, fmtDateTime, fmtTime } from "@/lib/fmt";
import SymbolIcon from "@/components/SymbolIcon";
import TimeChart from "@/components/TimeChart";

type Row = { symbol: string; nameFa: string; mark: number; basisPct: number; fundingPct: number; fundingYearlyPct: number; nextFunding: number; oiUsd: number; oiChgPct: number | null;
  lsRatio: number | null; longPct: number | null; topRatio: number | null; takerRatio: number | null; liqLong: number; liqShort: number; liqMax: number };
type Overview = { rows: Row[]; liqSince: number | null; asOf: number };
type Detail = { symbol: string; period: string; oi: { t: number; usd: number }[]; ls: { t: number; ratio: number }[]; top: { t: number; ratio: number }[]; taker: { t: number; ratio: number }[];
  funding: { t: number; pct: number }[]; liq: { t: number; long: number; short: number }[] };
const PERIODS: [string, string][] = [["15m", "۱۵ دقیقه"], ["1h", "۱ ساعت"], ["4h", "۴ ساعت"], ["1d", "روزانه"]];

export default function Derivatives() {
  const p = usePrefs();
  const { data, error } = useJson<Overview>("/api/tools/derivs", 30_000);
  const [sym, setSym] = useState("BTCUSDT"); const [period, setPeriod] = useState("1h");
  const d = useJson<Detail>(`/api/tools/derivs?symbol=${sym}&period=${period}`, 60_000);
  const N = (n: number | null, dec?: number) => (n == null ? "—" : fmtNum(n, p, dec)); const P = (n: number | null) => (n == null ? "—" : fmtPct(n, p));
  const usd = (n: number) => (!n ? "—" : p.digits === "fa" ? fmtCompact(n, p).replace("\u2069", " دلار\u2069") : `$${fmtCompact(n, p)}`);
  const when = (t: number) => fmtTime(t, p, period !== "1d");
  const sign = (n: number | null, mid = 0) => (n == null ? "" : n > mid ? "up" : n < mid ? "down" : "");
  const tot = data?.rows.reduce((a, r) => ({ oi: a.oi + r.oiUsd, l: a.l + r.liqLong, s: a.s + r.liqShort }), { oi: 0, l: 0, s: 0 });
  const det = d.data?.symbol === sym && d.data.period === period ? d.data : null;
  return (
    <>
      <h1 className="page-title">بازار آتی رمزارز</h1>
      <p className="page-sub">موقعیت‌های باز، نرخ فاندینگ، نسبت لانگ به شورت و لیکوییدیشن‌ها برای هر رمزارز. این‌ها آمار منتشرشده‌ی بازار آتی جهانی‌اند و نشان می‌دهند بازار کجا شلوغ است، نه این‌که قیمت کجا می‌رود.</p>
      {error && !data && <div className="panel down">آمار بازار آتی در دسترس نیست: {error}</div>}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
      {data && tot && <>
        <div className="grid g4" style={{ marginBottom: 12 }}>
          <div className="panel stat"><div className="k">مجموع موقعیت‌های باز</div><div className="v ltr">{usd(tot.oi)}</div></div>
          <div className="panel stat"><div className="k">لیکوییدیشن لانگ، ۲۴ ساعت</div><div className="v ltr down">{usd(tot.l)}</div></div>
          <div className="panel stat"><div className="k">لیکوییدیشن شورت، ۲۴ ساعت</div><div className="v ltr up">{usd(tot.s)}</div></div>
          <div className="panel stat"><div className="k">میانگین فاندینگ سالانه</div><div className={`v ltr ${sign(data.rows.reduce((a, r) => a + r.fundingYearlyPct, 0))}`}>{P(data.rows.reduce((a, r) => a + r.fundingYearlyPct, 0) / data.rows.length)}</div></div>
        </div>
        <div className="panel scroll-x">
          <table className="t">
            <thead><tr><th>رمزارز</th><th className="num">قیمت مبنا</th><th className="num">موقعیت‌های باز</th><th className="num">تغییر ۲۴ ساعت</th><th className="num">فاندینگ</th><th className="num">سالانه</th>
              <th className="num">لانگ به شورت</th><th className="num">حساب‌های بزرگ</th><th className="num">خرید به فروش تهاجمی</th><th className="num">لیکوییدیشن لانگ</th><th className="num">لیکوییدیشن شورت</th><th /></tr></thead>
            <tbody>{data.rows.map((r) => (
              <tr key={r.symbol} className={r.symbol === sym ? "on" : ""} onClick={() => setSym(r.symbol)} style={{ cursor: "pointer" }}>
                <td><span className="sym-cell"><SymbolIcon symbol={r.symbol} name={r.nameFa} market="crypto" size={24} /><span><b>{r.nameFa.split(" / ")[0]}</b></span></span></td>
                <td className="num">{N(r.mark)}</td><td className="num">{usd(r.oiUsd)}</td><td className={`num ${sign(r.oiChgPct)}`}>{P(r.oiChgPct)}</td>
                <td className={`num ${sign(r.fundingPct)}`}>{N(r.fundingPct, 4)}٪</td><td className={`num ${sign(r.fundingYearlyPct)}`}>{P(r.fundingYearlyPct)}</td>
                <td className={`num ${sign(r.lsRatio, 1)}`} title={r.longPct == null ? undefined : `${fmtNum(r.longPct, p, 1)}٪ حساب‌ها لانگ`}>{N(r.lsRatio, 2)}</td><td className={`num ${sign(r.topRatio, 1)}`}>{N(r.topRatio, 2)}</td><td className={`num ${sign(r.takerRatio, 1)}`}>{N(r.takerRatio, 2)}</td>
                <td className="num down">{usd(r.liqLong)}</td><td className="num up">{usd(r.liqShort)}</td>
                <td><Link href={`/chart/${r.symbol}`} onClick={(e) => e.stopPropagation()}>چارت</Link></td>
              </tr>))}</tbody>
          </table>
          <p className="note">فاندینگ مثبت یعنی دارندگان لانگ به دارندگان شورت می‌پردازند. نسبت لانگ به شورت شمار حساب‌هاست نه حجم پول؛ ستون «حساب‌های بزرگ» نسبت موقعیت بیست درصد بالایی حساب‌هاست.
            {data.liqSince ? <> لیکوییدیشن‌ها از <bdi>{fmtDateTime(data.liqSince, p)}</bdi> ثبت می‌شوند و فقط سفارش‌هایی را دارند که صرافی در جریان زنده‌اش منتشر کرده است.</> : " ثبت لیکوییدیشن‌ها هنوز شروع نشده است."} آخرین به‌روزرسانی: {fmtDateTime(data.asOf, p)}.</p>
        </div>
        <div className="tabs-row" style={{ marginTop: 18 }}>
          <b style={{ marginInlineEnd: 8 }}>{data.rows.find((r) => r.symbol === sym)?.nameFa.split(" / ")[0] ?? sym}</b>
          <span className="segbar">{PERIODS.map(([k, fa]) => <button key={k} className={period === k ? "on" : ""} onClick={() => setPeriod(k)}>{fa}</button>)}</span>
        </div>
        {d.error && !det && <div className="panel down">{d.error}</div>}
        {!det && !d.error && <div className="panel muted">در حال دریافت…</div>}
        {det && <div className="grid g2">
          <div className="panel"><h2>موقعیت‌های باز (میلیون دلار)</h2><TimeChart series={[{ key: "oi", fa: "موقعیت‌های باز", color: "#ff9800", pts: det.oi.map((x) => ({ t: x.t, v: x.usd / 1e6 })), bold: true }]} fmt={(n) => fmtNum(n, p, 0)} when={when} /></div>
          <div className="panel"><h2>نرخ فاندینگ (٪ در هر دوره)</h2><TimeChart series={[{ key: "f", fa: "فاندینگ", color: "#00bcd4", pts: det.funding.map((x) => ({ t: x.t, v: x.pct })), bars: true }]} fmt={(n) => fmtNum(n, p, 4)} when={(t) => fmtTime(t, p, true)} baseline={0} unit="٪" /></div>
          <div className="panel"><h2>نسبت لانگ به شورت</h2><TimeChart series={[{ key: "all", fa: "همه‌ی حساب‌ها", color: "#26a69a", pts: det.ls.map((x) => ({ t: x.t, v: x.ratio })), bold: true }, { key: "top", fa: "حساب‌های بزرگ", color: "#e91e63", pts: det.top.map((x) => ({ t: x.t, v: x.ratio })) }]} fmt={(n) => fmtNum(n, p, 2)} when={when} baseline={1} /></div>
          <div className="panel"><h2>خرید به فروش تهاجمی</h2><TimeChart series={[{ key: "tk", fa: "نسبت", color: "#9c27b0", pts: det.taker.map((x) => ({ t: x.t, v: x.ratio })), bold: true }]} fmt={(n) => fmtNum(n, p, 2)} when={when} baseline={1} /></div>
          <div className="panel" style={{ gridColumn: "1/-1" }}><h2>لیکوییدیشن‌ها (هزار دلار)</h2>
            {det.liq.length > 1 ? <TimeChart series={[{ key: "s", fa: "شورت", color: "var(--up)", pts: det.liq.map((x) => ({ t: x.t, v: x.short / 1e3 })), bars: true }, { key: "l", fa: "لانگ", color: "var(--down)", pts: det.liq.map((x) => ({ t: x.t, v: -x.long / 1e3 })), bars: true }]} fmt={(n) => fmtNum(Math.abs(n), p, 0)} when={when} baseline={0} />
              : <p className="muted" style={{ fontSize: 12.5 }}>در این بازه لیکوییدیشنی برای این رمزارز ثبت نشده است.</p>}</div>
        </div>}
      </>}
    </>
  );
}
