"use client";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtDateTime } from "@/lib/fmt";

type Row = { ex: string; name: string; price: number | null; gapPct: number | null; netPct: number | null; feesPct: number };
type Data = {
  tether: { sources: { ex: string; name: string; price: number | null }[]; median: number; dropped: number; freeUsd: number | null; gapVsFreeUsdPct: number | null };
  coins: { coin: string; globalUsdt: number; globalToman: number; rows: Row[] }[]; asOf: number; note: string;
};
export default function CryptoTools() {
  const p = usePrefs();
  const { data, error } = useJson<Data>("/api/tools/crypto", 20_000);
  const N = (n: number | null, d = 0) => (n == null ? "—" : fmtNum(n, p, d));
  const P = (n: number | null) => (n == null ? "—" : fmtPct(n, p));
  return (
    <>
      <h1 className="page-title">تتر و اختلاف قیمت رمزارز</h1>
      <p className="page-sub">قیمت تتر در صرافی‌های ایرانی، فاصله با دلار آزاد، و اختلاف قیمت هر رمزارز با بازار جهانی پس از کارمزد. هر ۲۰ ثانیه به‌روز می‌شود.</p>
      {error && <div className="panel down">دیتا در دسترس نیست: {error}</div>}
      {data && (
        <div className="grid g2">
          <div className="panel">
            <h2>تتر (تومان)</h2>
            <table className="t"><tbody>
              {data.tether.sources.map((s) => <tr key={s.ex}><td>{s.name}</td><td className="num">{s.price ? N(s.price) : <span className="muted">در دسترس نیست</span>}</td></tr>)}
              <tr><td><b>میانه‌ی منابع</b></td><td className="num"><b>{N(data.tether.median)}</b></td></tr>
              <tr><td>دلار آزاد</td><td className="num">{N(data.tether.freeUsd)}</td></tr>
              <tr><td>فاصله‌ی تتر با دلار آزاد</td><td className={`num ${(data.tether.gapVsFreeUsdPct ?? 0) >= 0 ? "up" : "down"}`}>{P(data.tether.gapVsFreeUsdPct)}</td></tr>
            </tbody></table>
            {data.tether.dropped > 0 && <p className="note">{fmtNum(data.tether.dropped, p, 0)} منبع با فاصله‌ی غیرعادی از میانه کنار گذاشته شد.</p>}
          </div>
          {data.coins.map((c) => (
            <div key={c.coin} className="panel scroll-x">
              <h2><span className="ltr">{c.coin}</span> — جهانی {N(c.globalUsdt, 2)} تتر ≈ {N(c.globalToman)} تومان</h2>
              <table className="t">
                <thead><tr><th>صرافی</th><th className="num">قیمت (تومان)</th><th className="num">اختلاف</th><th className="num">کارمزد دو طرف</th><th className="num">اختلاف خالص</th></tr></thead>
                <tbody>{c.rows.map((r) => (
                  <tr key={r.ex}><td>{r.name}</td><td className="num">{r.price ? N(r.price) : <span className="muted">—</span>}</td>
                    <td className={`num ${(r.gapPct ?? 0) >= 0 ? "up" : "down"}`}>{P(r.gapPct)}</td><td className="num">{P(r.feesPct)}</td>
                    <td className={`num ${(r.netPct ?? 0) > 0 ? "up" : (r.netPct ?? 0) < 0 ? "down" : ""}`}>{P(r.netPct)}</td></tr>))}
                </tbody>
              </table>
            </div>
          ))}
          <p className="note" style={{ gridColumn: "1/-1" }}>{data.note} نماگر با هیچ صرافی رابطه‌ی تجاری یا لینک ارجاع ندارد. آخرین به‌روزرسانی: {fmtDateTime(data.asOf, p)}.</p>
        </div>
      )}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
    </>
  );
}
