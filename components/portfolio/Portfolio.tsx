"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtDateTime } from "@/lib/fmt";

type Inst = { symbol: string; nameFa: string; quote: string };
type Row = { symbol: string; nameFa: string; quote: string; qty: number; avgCost: number; last: number; value: number; unrealized: number; realizedToman: number; costToman: number; dayChangePct: number | null };
type Tx = { id: string; symbol: string; side: "buy" | "sell"; qty: number; price: number; fee: number; at: number; note?: string };
type Detail = { name: string; rows: Row[]; txs: Tx[]; total: { toman: number; usd: number | null; gold18Grams: number | null; cost: number; unrealized: number; realized: number }; asOf: number };
const toNum = (s: string) => Number(s.replace(/[٬,\s]/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace("٫", "."));

export default function Portfolio({ instruments }: { instruments: Inst[] }) {
  const p = usePrefs();
  const list = useJson<{ portfolios: { id: string; name: string }[]; limit: number }>("/api/portfolios");
  const [pid, setPid] = useState<string | null>(null);
  useEffect(() => { if (!pid && list.data?.portfolios[0]) setPid(list.data.portfolios[0].id); }, [list.data, pid]);
  const d = useJson<Detail>(pid ? `/api/portfolios/${pid}` : null, 60_000);
  const [f, setF] = useState({ symbol: "BTCUSDT", side: "buy" as "buy" | "sell", qty: "", price: "", fee: "0", date: new Date().toISOString().slice(0, 10), note: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const N = (n: number | null | undefined, dd?: number) => (n == null || !Number.isFinite(n) ? "—" : fmtNum(n, p, dd));
  const quoteOf = (s: string) => instruments.find((i) => i.symbol === s)?.quote;

  const create = async () => {
    const name = prompt("نام پرتفوی:", "پرتفوی من"); if (!name) return;
    const r = await fetch("/api/portfolios", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
    const j = await r.json(); if (!r.ok) return setMsg(j.error); setPid(j.id); list.reload();
  };
  const remove = async () => {
    if (!pid) return; const password = prompt("برای حذف این پرتفوی و همه‌ی معاملاتش، رمز حساب را وارد کنید:"); if (!password) return;
    const r = await fetch("/api/portfolios", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: pid, password }) });
    if (!r.ok) return setMsg((await r.json()).error); setPid(null); list.reload();
  };
  const addTx = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    const body = { symbol: f.symbol, side: f.side, qty: toNum(f.qty), price: toNum(f.price), fee: toNum(f.fee || "0"), at: Math.floor(new Date(f.date + "T12:00:00Z").getTime() / 1000), note: f.note || undefined };
    if (!(body.qty > 0) || !(body.price > 0)) return setMsg("مقدار و قیمت را درست وارد کنید");
    const r = await fetch(`/api/portfolios/${pid}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!r.ok) return setMsg((await r.json()).error);
    setF({ ...f, qty: "", price: "", note: "" }); d.reload();
  };
  const delTx = async (id: string) => { if (!confirm("این معامله حذف شود؟")) return; await fetch(`/api/portfolios/${pid}?tx=${id}`, { method: "DELETE" }); d.reload(); };

  if (list.data && !list.data.portfolios.length) return (
    <div className="panel" style={{ textAlign: "center", padding: 40 }}>
      <h1 className="page-title">پرتفوی</h1>
      <p className="page-sub">دارایی‌هایتان را ثبت کنید تا ارزش کل، سود و زیان و ترکیب آن را ببینید. داده‌ی پرتفوی رمزگذاری‌شده ذخیره می‌شود و فقط شما به آن دسترسی دارید.</p>
      <button className="btn primary-b" onClick={create}>ساخت اولین پرتفوی</button>{msg && <div className="err">{msg}</div>}
    </div>);
  const t = d.data?.total; const pnlPct = t && t.cost ? (t.unrealized / t.cost) * 100 : 0;
  return (
    <>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
        <h1 className="page-title" style={{ margin: 0 }}>پرتفوی</h1>
        <select className="inp" value={pid ?? ""} onChange={(e) => setPid(e.target.value)}>{list.data?.portfolios.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button className="btn" onClick={create}>+ پرتفوی</button>
        <span style={{ flex: 1 }} />
        {pid && <a className="btn" href={`/api/portfolios/${pid}?format=csv`}>خروجی CSV</a>}
        {pid && <button className="btn" style={{ color: "var(--down)" }} onClick={remove}>حذف پرتفوی</button>}
      </div>
      {msg && <div className="panel err" style={{ marginBottom: 12 }}>{msg} {msg.includes("اشتراک") && <Link href="/pricing">ارتقا</Link>}</div>}
      {t && (
        <div className="grid g4" style={{ marginBottom: 16 }}>
          <div className="panel stat"><div className="k">ارزش کل (تومان)</div><div className="v">{N(t.toman, 0)}</div><div className="note">≈ {N(t.usd, 0)} دلار · {N(t.gold18Grams, 1)} گرم طلای ۱۸</div></div>
          <div className="panel stat"><div className="k">سود و زیان باز</div><div className={`v ${t.unrealized >= 0 ? "up" : "down"}`}>{N(t.unrealized, 0)}</div><div className="note">{fmtPct(pnlPct, p)} روی بهای تمام‌شده</div></div>
          <div className="panel stat"><div className="k">سود و زیان محقق‌شده</div><div className={`v ${t.realized >= 0 ? "up" : "down"}`}>{N(t.realized, 0)}</div></div>
          <div className="panel stat"><div className="k">بهای تمام‌شده</div><div className="v">{N(t.cost, 0)}</div><div className="note">روش میانگین · {fmtDateTime(d.data!.asOf, p)}</div></div>
        </div>)}
      <div className="panel scroll-x" style={{ marginBottom: 16 }}>
        <h2>دارایی‌ها</h2>
        <table className="t">
          <thead><tr><th>نماد</th><th className="num">مقدار</th><th className="num">میانگین خرید</th><th className="num">قیمت روز</th><th className="num">تغییر روز</th><th className="num">ارزش (تومان)</th><th className="num">وزن</th><th className="num">سود و زیان (تومان)</th></tr></thead>
          <tbody>{d.data?.rows.filter((r) => r.qty > 0).map((r) => (
            <tr key={r.symbol}><td><Link href={`/chart/${r.symbol}`}>{r.nameFa}</Link></td><td className="num">{N(r.qty)}</td><td className="num">{N(r.avgCost)}</td><td className="num">{N(r.last)}</td>
              <td className={`num ${(r.dayChangePct ?? 0) >= 0 ? "up" : "down"}`}>{r.dayChangePct == null ? "—" : fmtPct(r.dayChangePct, p)}</td>
              <td className="num">{N(r.value, 0)}</td><td className="num">{t?.toman ? fmtPct((r.value / t.toman) * 100, p).replace("+", "") : "—"}</td>
              <td className={`num ${r.unrealized >= 0 ? "up" : "down"}`}>{N(r.unrealized, 0)}</td></tr>))}
            {d.data && !d.data.rows.some((r) => r.qty > 0) && <tr><td colSpan={8} className="muted">هنوز دارایی‌ای ثبت نشده. اولین معامله را از فرم زیر اضافه کنید.</td></tr>}
          </tbody>
        </table>
        <p className="note">دارایی‌های دلاری و تتری با نرخ دلار آزاد به تومان تبدیل می‌شوند. این صفحه گزارش مالیاتی رسمی نیست.</p>
      </div>
      <div className="grid g2">
        <form className="panel" onSubmit={addTx}>
          <h2>ثبت معامله</h2>
          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label className="field">نماد<select className="inp" value={f.symbol} onChange={(e) => setF({ ...f, symbol: e.target.value })}>{instruments.map((i) => <option key={i.symbol} value={i.symbol}>{i.nameFa}</option>)}</select></label>
            <label className="field">نوع<select className="inp" value={f.side} onChange={(e) => setF({ ...f, side: e.target.value as "buy" | "sell" })}><option value="buy">خرید</option><option value="sell">فروش</option></select></label>
            <label className="field">مقدار<input className="inp" dir="ltr" inputMode="decimal" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></label>
            <label className="field">قیمت هر واحد ({quoteOf(f.symbol) === "IRT" ? "تومان" : quoteOf(f.symbol)})<input className="inp" dir="ltr" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
            <label className="field">کارمزد<input className="inp" dir="ltr" inputMode="decimal" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></label>
            <label className="field">تاریخ<input className="inp" type="date" dir="ltr" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          </div>
          <label className="field">یادداشت (ژورنال)<input className="inp" maxLength={500} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="دلیل ورود یا خروج" /></label>
          <button className="btn primary-b">ثبت</button>
        </form>
        <div className="panel scroll-x">
          <h2>معاملات</h2>
          <table className="t"><tbody>{d.data?.txs.map((x) => (
            <tr key={x.id}><td>{fmtDateTime(x.at, p).split("،")[0]}</td><td className={x.side === "buy" ? "up" : "down"}>{x.side === "buy" ? "خرید" : "فروش"}</td><td className="ltr">{x.symbol}</td>
              <td className="num">{N(x.qty)} × {N(x.price)}</td><td className="muted" style={{ maxWidth: 160, overflow: "hidden", textOverflow: "ellipsis" }}>{x.note}</td><td><button className="muted" onClick={() => delTx(x.id)}>×</button></td></tr>))}
            {d.data && !d.data.txs.length && <tr><td className="muted">معامله‌ای ثبت نشده.</td></tr>}</tbody></table>
        </div>
      </div>
    </>
  );
}
