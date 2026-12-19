"use client";
import { useState } from "react";
import Link from "next/link";
import Bars from "@/components/Bars";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtInt, fmtPct, fmtCompact, normalizeFa, digits } from "@/lib/fmt";
import { dcf, type Grid, type keyFigures, type Statements } from "@/lib/tse/fundamental";

type Peer = { c: string; s: string; n: string; close: number; cp: number; cap: number; pe: number | null; eps: number | null; val: number };
type D = { symbol: string; price: number; shares: number; statements: (Statements & { url: string }) | null; figures: ReturnType<typeof keyFigures> | null;
  monthly: { period: string; sales: number; ytd: number | null; ytdLastYear: number | null; url: string }[]; peers: Peer[]; sectorPE: number | null };
const on = { background: "var(--accent)", color: "#fff" };

export default function Fundamental({ code }: { code: string }) {
  const p = usePrefs();
  const { data, error } = useJson<D>(`/api/tse/fundamental/${code}`);
  const [sheet, setSheet] = useState<"income" | "balance" | "cashflow">("income");
  if (error) return <div className="panel down">{error}</div>;
  if (!data) return <div className="panel muted">در حال دریافت صورت‌های مالی از کدال…</div>;
  const f = data.figures; const st = data.statements;
  const C = (n: number | null) => (n == null ? "—" : fmtCompact(n, p)); const X = (n: number | null, d = 2) => (n == null ? "—" : fmtNum(n, p, d));
  const P = (n: number | null) => (n == null ? "—" : fmtPct(n, p).replace("+", ""));
  const stat = (k: string, v: React.ReactNode, note?: string) => <div title={note}><div className="muted" style={{ fontSize: 12 }}>{k}</div><div className="num" style={{ textAlign: "start", fontWeight: 600 }}>{v}</div></div>;
  const MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];
  const ms = data.monthly.map((m) => ({ label: `${MONTHS[+m.period.split("/")[1] - 1] ?? ""} ${digits(m.period.slice(2, 4), p)}`, v: m.sales / 1e4 })); // million rial → billion toman
  const last = data.monthly[data.monthly.length - 1];
  return (
    <>
      {!st ? <div className="panel muted" style={{ marginBottom: 16 }}>صورت مالی ساختاریافته‌ای در کدال برای این نماد پیدا نشد.</div> : <>
        <div className="panel" style={{ marginBottom: 16 }}>
          <h2>{digits(st.title, p)} {st.audited ? <span className="pill">حسابرسی‌شده</span> : <span className="pill">حسابرسی‌نشده</span>} <a href={st.url} target="_blank" rel="noopener noreferrer nofollow" style={{ fontSize: 12, fontWeight: 400 }}>متن کدال</a></h2>
          {f && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 14 }}>
            {stat("درآمد عملیاتی", C(f.revenue))}{stat("سود ناخالص", C(f.grossProfit))}{stat("سود عملیاتی", C(f.operatingProfit))}{stat("سود خالص", C(f.netProfit))}
            {stat("EPS دوره (تومان)", X(f.eps, 1))}{stat("حاشیه‌ی ناخالص", P(f.grossMargin))}{stat("حاشیه‌ی عملیاتی", P(f.operatingMargin))}{stat("حاشیه‌ی خالص", P(f.netMargin))}
            {stat("ROE سالانه", P(f.roe), "سود دوره به سال تعمیم داده شده")}{stat("ROA سالانه", P(f.roa))}{stat("بدهی به حقوق مالکانه", X(f.debtToEquity))}{stat("جریان نقد عملیاتی", C(f.operatingCashFlow))}
            {stat("P/E (تعمیم‌یافته)", X(f.pe), "ارزش بازار ÷ سود خالص سالانه‌شده")}{stat("P/S", X(f.ps))}{stat("P/B", X(f.pb))}{stat("P/E گروه", X(data.sectorPE))}
          </div>}
          <p className="note">ارقام به تومان. نسبت‌های سالانه از سود {fmtInt(st.months, p)} ماهه با ضرب در {fmtNum(12 / st.months, p, 1)} ساخته شده‌اند؛ فصلی بودن فروش را در نظر نمی‌گیرند.</p>
        </div>
        <div className="panel scroll-x" style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
            {(["income", "balance", "cashflow"] as const).map((k) => <button key={k} className="pill" style={sheet === k ? on : undefined} onClick={() => setSheet(k)}>{k === "income" ? "سود و زیان" : k === "balance" ? "وضعیت مالی" : "جریان نقد"}</button>)}
          </div>
          <Sheet g={st[sheet]} />
          <p className="note">ارقام همان‌طور که در کدال منتشر شده‌اند (میلیون ریال).</p>
        </div>
      </>}
      <div className="grid g2" style={{ marginBottom: 16 }}>
        <div className="panel">
          <h2>فروش ماهانه (میلیارد تومان)</h2>
          {ms.length > 0 ? <Bars data={ms} fmt={(n) => fmtInt(Math.round(n), p)} /> : <div className="muted">گزارش فعالیت ماهانه‌ی ساختاریافته پیدا نشد.</div>}
          {last && <p className="note">آخرین ماه ({digits(last.period, p)}): {fmtCompact(last.sales * 1e5, p)} تومان{last.ytd != null && last.ytdLastYear ? <> · فروش از ابتدای سال نسبت به مدت مشابه پارسال: <b className={last.ytd >= last.ytdLastYear ? "up" : "down"}>{fmtPct((last.ytd / last.ytdLastYear - 1) * 100, p)}</b></> : null}</p>}
        </div>
        <Dcf f={f} shares={data.shares} price={data.price} />
      </div>
      <div className="panel scroll-x">
        <h2>هم‌گروه‌ها</h2>
        <table className="t"><thead><tr><th>نماد</th><th className="num">پایانی</th><th className="num">تغییر</th><th className="num">ارزش بازار</th><th className="num">P/E</th><th className="num">EPS</th><th className="num">ارزش معاملات</th></tr></thead>
          <tbody>{data.peers.map((x) => (
            <tr key={x.c} className={x.s === data.symbol ? "sel" : undefined}><td><Link href={`/symbol/${x.c}`}><b>{x.s}</b></Link> <span className="muted" style={{ fontSize: 11 }}>{x.n}</span></td>
              <td className="num">{fmtInt(x.close, p)}</td><td className={`num ${x.cp >= 0 ? "up" : "down"}`}>{fmtPct(x.cp, p)}</td><td className="num">{fmtCompact(x.cap, p)}</td>
              <td className="num">{X(x.pe)}</td><td className="num">{x.eps == null ? "—" : fmtInt(x.eps, p)}</td><td className="num">{fmtCompact(x.val, p)}</td></tr>))}</tbody></table>
        <p className="note">P/E و EPS هم‌گروه‌ها همان ارقام منتشرشده‌ی بورس است.</p>
      </div>
    </>
  );
}

function Sheet({ g }: { g: Grid | null }) {
  const p = usePrefs();
  if (!g) return <div className="muted">این صورت منتشر نشده است.</div>;
  const head = g.head[0] ?? [];
  const cols = head.map((h, i) => ({ h, i })).filter(({ h, i }) => i > 0 && !/درصد/.test(h)); // percentage columns duplicate the figures
  return (
    <table className="t">
      <thead><tr><th>{head[0]}</th>{cols.map(({ h, i }) => <th key={i} className="num">{digits(h, p)}{g.head[1]?.[i] ? <div className="muted" style={{ fontSize: 10, fontWeight: 400 }}>{g.head[1][i]}</div> : null}</th>)}</tr></thead>
      <tbody>{g.rows.map((r, k) => {
        const total = /^(جمع|سود|جریان خالص)/.test(normalizeFa(r.label));
        return <tr key={k} style={total ? { fontWeight: 600 } : undefined}><td>{r.label}</td>{cols.map(({ i }) => { const v = r.values[i - 1]; return <td key={i} className={`num ${typeof v === "number" && v < 0 ? "down" : ""}`}>{typeof v === "number" ? fmtInt(v, p) : v ?? ""}</td>; })}</tr>;
      })}</tbody>
    </table>
  );
}

function Dcf({ f, shares, price }: { f: ReturnType<typeof keyFigures> | null; shares: number; price: number }) {
  const p = usePrefs();
  const base0 = f?.netProfit != null && f.annualisedFrom ? f.netProfit * (12 / f.annualisedFrom) : 0;
  const [v, setV] = useState({ base: base0 ? String(Math.round(base0 / 1e9)) : "", g1: "25", years: "5", g2: "15", r: "35" });
  const n = (s: string) => Number(normalizeFa(s).replace(/[٬,]/g, ""));
  const total = v.base ? dcf(n(v.base) * 1e9, n(v.g1), Math.min(20, Math.max(1, n(v.years))), n(v.g2), n(v.r)) : null;
  const per = total != null && shares ? total / shares : null;
  const inp = (k: keyof typeof v, label: string) => <label className="field">{label}<input className="inp" dir="ltr" inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>;
  return (
    <div className="panel">
      <h2>ارزش‌گذاری تنزیل جریان سود (DCF)</h2>
      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {inp("base", "سود سالانه‌ی پایه (میلیارد تومان)")}{inp("r", "نرخ تنزیل ٪")}{inp("g1", "رشد سالانه در دوره‌ی اول ٪")}{inp("years", "طول دوره‌ی اول (سال)")}{inp("g2", "رشد بلندمدت ٪")}
      </div>
      <p style={{ fontSize: 15, marginTop: 10 }}>ارزش هر سهم: <b className="num">{per == null ? "—" : fmtInt(Math.round(per), p)}</b> تومان
        {per != null && price > 0 && <> · قیمت فعلی {fmtInt(price, p)} ({fmtPct((price / per - 1) * 100, p)} نسبت به این برآورد)</>}</p>
      <p className="note">مدل دو مرحله‌ای ساده روی سود خالص، فرض می‌کند همه‌ی سود قابل توزیع است. نتیجه کاملاً به فرض‌های شما وابسته است و توصیه‌ی سرمایه‌گذاری نیست. نرخ تنزیل باید از رشد بلندمدت بیشتر باشد.</p>
    </div>
  );
}
