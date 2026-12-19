"use client";
import MiniChart from "@/components/MiniChart";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtInt, fmtCompact, fmtTime } from "@/lib/fmt";
import type { Trade } from "@/lib/tse/extra";
import type { BookEvent } from "@/lib/tse/intraday";

type D = { trades: Trade[] | null; tradeCount: number; large: Trade[]; queue: { t: number; v: number }[]; speed: number | null; events: BookEvent[]; snapshots: number };

/** Trade-by-trade and order-book behaviour (from the intraday collector). */
export default function Intraday({ code }: { code: string }) {
  const p = usePrefs();
  const { data } = useJson<D>(`/api/tse/intraday/${code}`, 30_000);
  if (!data) return null;
  const C = (n: number) => fmtCompact(n, p); const N = (n: number) => fmtInt(n, p);
  const big = new Set(data.large.map((t) => t.n));
  const hasQueue = data.queue.some((x) => x.v !== 0);
  return (
    <div className="grid g2" style={{ marginBottom: 16 }}>
      <div className="panel">
        <h2>ریز معاملات {data.tradeCount > 0 && <span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>{N(data.tradeCount)} معامله امروز</span>}</h2>
        {data.trades == null ? <div className="muted">ریز معاملات در دسترس نیست.</div> : data.trades.length === 0 ? <div className="muted">امروز معامله‌ای ثبت نشده است.</div> : (
          <div style={{ maxHeight: 320, overflowY: "auto" }}>
            <table className="t"><thead><tr><th>زمان</th><th className="num">حجم</th><th className="num">قیمت</th></tr></thead>
              <tbody>{data.trades.map((t) => (
                <tr key={t.n} style={t.canceled ? { opacity: 0.4, textDecoration: "line-through" } : big.has(t.n) ? { background: "rgba(41,98,255,.12)" } : undefined}>
                  <td className="num" style={{ textAlign: "start" }}>{t.time}</td><td className="num">{C(t.qty)}{big.has(t.n) ? " ●" : ""}</td><td className="num">{N(t.price)}</td>
                </tr>))}</tbody></table>
          </div>)}
        <p className="note">● معامله‌ای با حجم دست‌کم ۵ برابر میانگین حجم معاملات امروز این نماد.</p>
      </div>
      <div className="panel">
        <h2>رفتار صف و سفارش‌ها</h2>
        {data.snapshots < 2 ? <div className="muted">برای این نماد هنوز عکس‌برداری درون‌روز ثبت نشده است (جمع‌آوری فقط در ساعت بازار و از سرور داخل ایران انجام می‌شود).</div> : <>
          {hasQueue ? <><MiniChart points={data.queue.map((x) => ({ t: x.t, v: x.v }))} type="columns" interval={30} />
            <p className="note">حجم صف در طول روز: مثبت صف خرید، منفی صف فروش.{data.speed != null && <> سرعت صف در ۵ دقیقه‌ی اخیر: <b className={data.speed >= 0 ? "up" : "down"}>{data.speed >= 0 ? "+" : "−"}{C(Math.abs(data.speed))}</b> سهم در دقیقه.</>}</p></>
            : <p className="muted">امروز صفی در این نماد ثبت نشد.</p>}
          {data.events.length > 0 && <div style={{ maxHeight: 200, overflowY: "auto" }}><table className="t"><tbody>{data.events.map((e, i) => (
            <tr key={i}><td className="num" style={{ textAlign: "start" }}>{fmtTime(e.t, p, true)}</td>
              <td className={e.side === "buy" ? "up" : "down"}>{e.kind === "large_order" ? "سفارش بزرگ" : "برداشته شدن سفارش"} {e.side === "buy" ? "خرید" : "فروش"}</td>
              <td className="num">{C(e.qty)} سهم @ {N(e.price)}</td></tr>))}</tbody></table></div>}
          <p className="note">«سفارش بزرگ»: حجمی که یک‌باره به یک ردیف اضافه شد و دست‌کم ۵ برابر میانه‌ی ردیف‌هاست. «برداشته شدن»: کاهش حجم ردیف اول بیش از حجم معامله‌شده در همان فاصله. این‌ها آمار تغییرات دفتر سفارش است و چیزی درباره‌ی هویت یا نیت سفارش‌دهنده نمی‌گوید.</p>
        </>}
      </div>
    </div>
  );
}
