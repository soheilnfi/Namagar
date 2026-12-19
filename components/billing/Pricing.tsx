"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { PLANS, PERIODS, priceToman, type PlanId } from "@/lib/billing/plans";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtDateTime } from "@/lib/fmt";

type Me = { plan: PlanId; expiresAt: string | null; payments: { plan: PlanId; months: number; amount_rial: string; status: string; ref_id: string | null; created_at: string }[] };
const STATUS: Record<string, string> = { paid: "موفق", pending: "نیمه‌کاره", failed: "ناموفق" };

export default function Pricing({ signedIn }: { signedIn: boolean }) {
  const p = usePrefs(); const sp = useSearchParams();
  const me = useJson<Me>("/api/billing/me");
  const [months, setMonths] = useState<1 | 3 | 12>(1);
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const pay = sp.get("pay"); const orgId = Number(sp.get("org")) || undefined;
  const [code, setCode] = useState(""); const [quote, setQuote] = useState<{ plan: PlanId; toman: number; listToman: number; percent: number; seats: number } | null>(null);
  const checkCode = async (plan: PlanId) => {
    setErr(null); const r = await fetch("/api/billing/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan, months, discount: code || undefined, orgId, preview: true }) });
    const j = await r.json(); if (!r.ok) { setQuote(null); return setErr(j.error); } setQuote({ plan, ...j });
  };
  const buy = async (plan: PlanId) => {
    if (!signedIn) { location.href = "/login?next=/pricing"; return; }
    setBusy(plan); setErr(null);
    const r = await fetch("/api/billing/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan, months, discount: code || undefined, orgId }) });
    const j = await r.json(); setBusy(null);
    if (!r.ok) return setErr(j.error); location.href = j.payUrl;
  };
  return (
    <>
      <h1 className="page-title">اشتراک نماگر</h1>
      <p className="page-sub">همه‌ی محدودیت‌ها روی سرور اعمال می‌شوند. پرداخت از درگاه بانکی زرین‌پال؛ اطلاعات کارت به سرور نماگر نمی‌رسد.</p>
      {pay === "ok" && <div className="panel up" style={{ marginBottom: 12 }}>پرداخت تأیید شد و اشتراک فعال است.</div>}
      {pay === "failed" && <div className="panel down" style={{ marginBottom: 12 }}>پرداخت تأیید نشد. اگر مبلغی کم شده، بانک ظرف ۷۲ ساعت آن را برمی‌گرداند.</div>}
      {pay === "cancelled" && <div className="panel muted" style={{ marginBottom: 12 }}>پرداخت لغو شد.</div>}
      {me.data && signedIn && <div className="panel" style={{ marginBottom: 16 }}>اشتراک فعلی: <b>{PLANS.find((x) => x.id === me.data!.plan)?.fa}</b>{me.data.expiresAt && <> · تا {fmtDateTime(new Date(me.data.expiresAt).getTime() / 1000, p)}</>}</div>}
      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
        {PERIODS.map((x) => <button key={x.months} className="pill" style={{ padding: "6px 14px", fontSize: 13, ...(months === x.months ? { background: "var(--accent)", color: "#fff" } : {}) }} onClick={() => setMonths(x.months)}>{x.fa}{x.discount ? ` (${fmtNum(x.discount * 100, p, 0)}٪ تخفیف)` : ""}</button>)}
      </div>
      {orgId && <div className="panel" style={{ marginBottom: 12 }}>خرید اشتراک برای سازمان: قیمت هر طرح × تعداد صندلی‌ها. اشتراک برای همه‌ی اعضا فعال می‌شود.</div>}
      {signedIn && <div style={{ display: "flex", gap: 6, marginBottom: 12, alignItems: "center", flexWrap: "wrap" }}>
        <input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setQuote(null); }} placeholder="کد تخفیف" dir="ltr" style={{ width: 160, height: 32 }} maxLength={30} />
        {code && (["basic", "pro", "premium"] as PlanId[]).map((pl) => <button key={pl} className="pill" style={{ padding: "6px 10px", fontSize: 12 }} onClick={() => checkCode(pl)}>قیمت {PLANS.find((x) => x.id === pl)?.fa}</button>)}
        {quote && <span>{PLANS.find((x) => x.id === quote.plan)?.fa}: <s className="muted">{fmtNum(quote.listToman, p, 0)}</s> <b>{fmtNum(quote.toman, p, 0)} تومان</b> ({fmtNum(quote.percent, p, 0)}٪ تخفیف{quote.seats > 1 ? `، ${fmtNum(quote.seats, p, 0)} صندلی` : ""})</span>}
      </div>}
      {err && <div className="err">{err}</div>}
      <div className="grid g4">
        {PLANS.map((pl) => {
          const price = priceToman(pl.id, months); const current = me.data?.plan === pl.id;
          return (
            <div key={pl.id} className="panel" style={{ display: "flex", flexDirection: "column", borderColor: pl.id === "pro" ? "var(--accent)" : undefined }}>
              <h2 style={{ fontSize: 18 }}>{pl.fa} {pl.id === "pro" && <span className="pill" style={{ background: "var(--accent)", color: "#fff" }}>پیشنهادی</span>}</h2>
              <div style={{ fontSize: 24, fontWeight: 800, margin: "4px 0 2px" }}>{price ? fmtNum(price, p, 0) : "رایگان"}</div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>{price ? `تومان برای ${PERIODS.find((x) => x.months === months)!.fa === "ماهانه" ? "یک ماه" : PERIODS.find((x) => x.months === months)!.fa === "سه‌ماهه" ? "سه ماه" : "یک سال"}` : "برای همیشه"}</div>
              <ul style={{ padding: 0, margin: "0 0 16px", listStyle: "none", fontSize: 13, lineHeight: 2, flex: 1 }}>{pl.perks.map((x) => <li key={x}>✓ {x}</li>)}</ul>
              {pl.id === "free" ? <button className="btn" disabled>{current ? "اشتراک فعلی" : "پیش‌فرض"}</button>
                : <button className="btn primary-b" disabled={!!busy} onClick={() => buy(pl.id)}>{busy === pl.id ? "…" : current ? "تمدید" : "خرید"}</button>}
            </div>);
        })}
      </div>
      <p className="note">با تغییر سطح در میانه‌ی دوره، ارزش روزهای باقی‌مانده به روزهای سطح جدید تبدیل می‌شود. تمدید خودکار نیست.</p>
      {!!me.data?.payments.length && (
        <div className="panel scroll-x" style={{ marginTop: 16 }}>
          <h2>سابقه‌ی پرداخت</h2>
          <table className="t"><thead><tr><th>تاریخ</th><th>اشتراک</th><th className="num">مبلغ (تومان)</th><th>وضعیت</th><th>کد پیگیری</th></tr></thead>
            <tbody>{me.data.payments.map((x, i) => <tr key={i}><td>{fmtDateTime(new Date(x.created_at).getTime() / 1000, p)}</td><td>{PLANS.find((y) => y.id === x.plan)?.fa} · {fmtNum(x.months, p, 0)} ماه</td>
              <td className="num">{fmtNum(Number(x.amount_rial) / 10, p, 0)}</td><td className={x.status === "paid" ? "up" : x.status === "failed" ? "down" : "muted"}>{STATUS[x.status]}</td><td className="ltr">{x.ref_id ?? "—"}</td></tr>)}</tbody></table>
        </div>)}
    </>
  );
}
