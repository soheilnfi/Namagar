"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtInt, fmtPct, fmtCompact, fmtDateTime, normalizeFa, digits } from "@/lib/fmt";
import { FUND_FA, ytm, type Fund, type Bond, type FundKind } from "@/lib/tse/extra";

type D = { funds: Fund[]; bonds: Bond[]; at: number };
const on = { background: "var(--accent)", color: "#fff" };

export default function FundsPage() {
  const p = usePrefs();
  const { data, error } = useJson<D>("/api/tse/funds", 60_000);
  const [tab, setTab] = useState<"funds" | "bonds">("funds");
  return (
    <>
      <h1 className="page-title">صندوق‌ها و اوراق بدهی</h1>
      <p className="page-sub">صندوق‌های قابل معامله با NAV ابطال و حباب، و اوراق با بازده تا سررسید. قیمت‌ها به تومان. {data && <>به‌روزرسانی: {fmtDateTime(data.at / 1000, p)}</>}</p>
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button className="btn" style={tab === "funds" ? on : undefined} onClick={() => setTab("funds")}>صندوق‌ها</button>
        <button className="btn" style={tab === "bonds" ? on : undefined} onClick={() => setTab("bonds")}>اوراق بدهی</button>
      </div>
      {error && <div className="panel down">{error}</div>}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
      {data && (tab === "funds" ? <Funds rows={data.funds} /> : <Bonds rows={data.bonds} />)}
      {tab === "bonds" && <YtmCalc />}
    </>
  );
}

function Funds({ rows }: { rows: Fund[] }) {
  const p = usePrefs();
  const [kind, setKind] = useState<FundKind | "">(""); const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ k: keyof Fund; d: 1 | -1 }>({ k: "value", d: -1 });
  const kinds = useMemo(() => [...new Set(rows.map((r) => r.kind))], [rows]);
  const list = useMemo(() => {
    const nq = normalizeFa(q.trim());
    return rows.filter((r) => !kind || r.kind === kind).filter((r) => !nq || normalizeFa(r.symbol).includes(nq) || normalizeFa(r.name).includes(nq))
      .sort((a, b) => (((a[sort.k] as number) ?? -Infinity) - ((b[sort.k] as number) ?? -Infinity)) * sort.d);
  }, [rows, kind, q, sort]);
  const th = (k: keyof Fund, t: string) => <th className="num" style={{ cursor: "pointer" }} onClick={() => setSort({ k, d: sort.k === k ? (-sort.d as 1 | -1) : -1 })}>{t}{sort.k === k ? (sort.d < 0 ? " ▼" : " ▲") : ""}</th>;
  return (
    <div className="panel">
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        <button className="pill" style={!kind ? on : undefined} onClick={() => setKind("")}>همه</button>
        {kinds.map((k) => <button key={k} className="pill" style={kind === k ? on : undefined} onClick={() => setKind(k)}>{FUND_FA[k]}</button>)}
        <input className="inp" placeholder="جست‌وجو" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: "1 1 160px" }} />
      </div>
      <div className="scroll-x">
        <table className="t">
          <thead><tr><th>صندوق</th><th>نوع</th>{th("close", "پایانی")}{th("closePct", "تغییر")}{th("nav", "NAV ابطال")}{th("bubble", "حباب")}{th("value", "ارزش معاملات")}</tr></thead>
          <tbody>{list.slice(0, 200).map((r) => (
            <tr key={r.insCode}>
              <td><Link href={`/chart/TSE_${r.insCode}`}><b>{r.symbol}</b></Link><div className="muted" style={{ fontSize: 11 }}>{r.name}</div></td>
              <td>{FUND_FA[r.kind]}</td><td className="num">{fmtInt(r.close, p)}</td>
              <td className={`num ${r.closePct >= 0 ? "up" : "down"}`}>{fmtPct(r.closePct, p)}</td>
              <td className="num">{r.nav ? fmtInt(r.nav, p) : "—"}</td>
              <td className={`num ${r.bubble == null ? "" : r.bubble > 0 ? "down" : "up"}`}>{r.bubble == null ? "—" : fmtPct(r.bubble, p)}</td>
              <td className="num">{fmtCompact(r.value, p)}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <p className="note">حباب = قیمت پایانی ÷ NAV ابطال − ۱. NAV را خود صندوق‌ها در طول روز منتشر می‌کنند و ممکن است چند دقیقه عقب باشد. «نوع» از روی نام صندوق حدس زده شده است.</p>
    </div>
  );
}

function Bonds({ rows }: { rows: Bond[] }) {
  const p = usePrefs();
  const [type, setType] = useState(""); const [onlyYtm, setOnlyYtm] = useState(false);
  const types = useMemo(() => [...new Set(rows.map((r) => r.type))], [rows]);
  const list = rows.filter((r) => !type || r.type === type).filter((r) => !onlyYtm || r.ytm != null || r.currentYield != null)
    .sort((a, b) => (b.ytm ?? b.currentYield ?? -Infinity) - (a.ytm ?? a.currentYield ?? -Infinity) || (a.days ?? 1e9) - (b.days ?? 1e9));
  return (
    <div className="panel" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        <button className="pill" style={!type ? on : undefined} onClick={() => setType("")}>همه</button>
        {types.map((t) => <button key={t} className="pill" style={type === t ? on : undefined} onClick={() => setType(t)}>{t}</button>)}
        <label style={{ fontSize: 12, display: "flex", gap: 6 }}><input type="checkbox" checked={onlyYtm} onChange={(e) => setOnlyYtm(e.target.checked)} /> فقط با بازده معلوم</label>
      </div>
      <div className="scroll-x">
        <table className="t">
          <thead><tr><th>نماد</th><th>نوع</th><th className="num">قیمت</th><th>سررسید</th><th className="num">روز مانده</th><th className="num">کوپن</th><th className="num">بازده جاری</th><th className="num">بازده تا سررسید</th></tr></thead>
          <tbody>{list.slice(0, 200).map((r) => (
            <tr key={r.insCode}>
              <td><Link href={`/chart/TSE_${r.insCode}`}><b>{r.symbol}</b></Link><div className="muted" style={{ fontSize: 11 }}>{r.name}</div></td>
              <td>{r.type}</td><td className="num">{fmtInt(r.price, p)}</td><td className="num" style={{ textAlign: "start" }}>{r.maturity ? digits(r.maturity, p) : "—"}</td>
              <td className="num">{r.days != null ? fmtInt(r.days, p) : "—"}</td>
              <td className="num" style={{ textAlign: "start" }}>{r.couponPct != null ? `${fmtInt(r.couponPct, p)}٪${r.couponMonths ? `، هر ${fmtInt(r.couponMonths, p)} ماه` : ""}` : "—"}</td>
              <td className="num">{r.currentYield != null ? `${fmtNum(r.currentYield, p, 1)}٪` : "—"}</td>
              <td className="num">{r.ytm != null ? <b>{fmtNum(r.ytm, p, 1)}٪</b> : "—"}</td>
            </tr>))}</tbody>
        </table>
      </div>
      <p className="note">ارزش اسمی هر ورقه ۱۰۰٬۰۰۰ تومان. بازده جاری = کوپن سالانه ÷ قیمت. بازده تا سررسید فقط وقتی حساب شده که سررسید و نرخ کوپن هر دو در نام ورقه آمده باشد؛ سود متعلقه‌ی بین دو کوپن در نظر گرفته نشده. برای بقیه از ماشین‌حساب پایین با شرایط انتشار (از امیدنامه) استفاده کنید.</p>
    </div>
  );
}

function YtmCalc() {
  const p = usePrefs();
  const [f, setF] = useState({ price: "90000", days: "365", coupon: "0", months: "3" });
  const n = (s: string) => Number(normalizeFa(s).replace(/[٬,]/g, ""));
  const cp = n(f.coupon) > 0 ? { months: n(f.months) || 3, pct: n(f.coupon) } : null;
  const y = ytm(n(f.price), 100_000, n(f.days), cp);
  const inp = (k: keyof typeof f, label: string) => <label className="field">{label}<input className="inp" dir="ltr" inputMode="decimal" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>;
  return (
    <div className="panel">
      <h2>ماشین‌حساب بازده تا سررسید</h2>
      <div className="grid g4" style={{ gap: 10 }}>{inp("price", "قیمت (تومان، اسمی ۱۰۰٬۰۰۰)")}{inp("days", "روز تا سررسید")}{inp("coupon", "نرخ کوپن سالانه ٪ (۰ = بدون کوپن)")}{inp("months", "دوره‌ی پرداخت کوپن (ماه)")}</div>
      <p style={{ fontSize: 16, marginTop: 12 }}>بازده مؤثر سالانه: <b className="num">{y == null ? "—" : `${fmtNum(y, p, 2)}٪`}</b></p>
    </div>
  );
}
