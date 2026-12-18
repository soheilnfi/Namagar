"use client";
import { useState } from "react";
import Link from "next/link";
import MiniChart from "@/components/MiniChart";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtDateTime } from "@/lib/fmt";

type Item = { symbol: string; nameFa: string; price: number; changePct: number; value: number; bubblePct: number; bubbleToman: number; hiddenDollar: number; source: string; error?: boolean };
type Data = { ounce: { last: number; source: string }; usd: { last: number; source: string }; items: Item[]; ratios: { id: string; fa: string; value: number }[]; asOf: number };

export default function GoldTools() {
  const p = usePrefs();
  const { data, error } = useJson<Data>("/api/tools/gold", 60_000);
  const [sel, setSel] = useState("SEKKEH");
  const hist = useJson<{ series: { t: number; bubble: number }[] }>(`/api/tools/gold?history=${sel}`);
  const N = (n: number, d = 0) => fmtNum(n, p, d);
  const selItem = data?.items.find((i) => i.symbol === sel);
  return (
    <>
      <h1 className="page-title">حباب سکه و طلا</h1>
      <p className="page-sub">ارزش ذاتی هر قطعه از انس جهانی و دلار آزاد حساب می‌شود؛ فاصله‌ی قیمت بازار با آن «حباب» است. قیمت‌ها به تومان.</p>
      {error && <div className="panel down">دیتا در دسترس نیست: {error}</div>}
      {data && (
        <>
          <div className="grid g4" style={{ marginBottom: 16 }}>
            <div className="panel stat"><div className="k">انس طلا (دلار)</div><div className="v num" style={{ textAlign: "start" }}>{N(data.ounce.last, 2)}</div><div className="note">منبع: {data.ounce.source}</div></div>
            <div className="panel stat"><div className="k">دلار آزاد (تومان)</div><div className="v num" style={{ textAlign: "start" }}>{N(data.usd.last)}</div><div className="note">منبع: {data.usd.source} · پایان‌روز</div></div>
            {data.ratios.map((r) => <div key={r.id} className="panel stat"><div className="k">{r.fa}</div><div className="v num" style={{ textAlign: "start" }}>{N(r.value, 2)}</div></div>)}
          </div>
          <div className="panel scroll-x" style={{ marginBottom: 16 }}>
            <table className="t">
              <thead><tr><th>قطعه</th><th className="num">قیمت بازار</th><th className="num">ارزش ذاتی</th><th className="num">حباب</th><th className="num">حباب (تومان)</th><th className="num">دلار محاسباتی</th><th className="num">تغییر روز</th><th /></tr></thead>
              <tbody>
                {data.items.map((i) => i.error ? <tr key={i.symbol}><td>{i.nameFa}</td><td colSpan={7} className="muted">دیتا نرسید</td></tr> : (
                  <tr key={i.symbol} className={`click ${sel === i.symbol ? "sel" : ""}`} onClick={() => setSel(i.symbol)}>
                    <td>{i.nameFa}</td><td className="num">{N(i.price)}</td><td className="num">{N(i.value)}</td>
                    <td className={`num ${i.bubblePct >= 0 ? "down" : "up"}`}>{fmtPct(i.bubblePct, p)}</td>
                    <td className="num">{N(i.bubbleToman)}</td><td className="num">{N(i.hiddenDollar)}</td>
                    <td className={`num ${i.changePct >= 0 ? "up" : "down"}`}>{fmtPct(i.changePct, p)}</td>
                    <td><Link href={`/chart/${i.symbol}`} onClick={(e) => e.stopPropagation()}>چارت</Link></td>
                  </tr>))}
              </tbody>
            </table>
            <p className="note">
              ارزش ذاتی = انس ÷ ۳۱٫۱۰۳۵ × گرم طلای خالص × دلار آزاد. سکه‌ی تمام ۸٫۱۳۳ گرم با عیار ۹۰۰ است. «دلار محاسباتی» نرخ دلاری است که قیمت فعلی را بدون حباب توجیه می‌کند.
              آخرین محاسبه: {fmtDateTime(data.asOf, p)}.
            </p>
          </div>
          <div className="panel">
            <h2>تاریخچه‌ی حباب {selItem?.nameFa ?? sel} (درصد)</h2>
            {hist.data ? <MiniChart points={hist.data.series.map((x) => ({ t: x.t, v: x.bubble }))} suffix="٪" /> : <div className="mini-chart muted">…</div>}
          </div>
        </>
      )}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
    </>
  );
}
