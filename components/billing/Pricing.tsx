"use client";
import { Icon } from "@/components/icons";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
type PlanId = string;
type Catalog = { plans: { id: string; fa: string; monthlyToman: number; perks: string[]; buyable: boolean; prices: Record<string, number | null> }[]; periods: { months: number; fa: string; discount: number }[]; vatPct: number; open: boolean; freeForAll: boolean; names: Record<string, string> };
import type { Limits } from "@/lib/billing/plans";
import FreeForAll from "./FreeForAll";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtDateTime } from "@/lib/fmt";

type Me = { plan: PlanId; expiresAt: string | null; payments: { plan: PlanId; months: number; amount_rial: string; status: string; ref_id: string | null; created_at: string }[] };
const STATUS: Record<string, string> = { paid: "موفق", pending: "نیمه‌کاره", failed: "ناموفق" };

export default function Pricing({ signedIn, free }: { signedIn: boolean; /** open limits while everything is free */ free: Limits | null }) {
  const p = usePrefs(); const sp = useSearchParams();
  const me = useJson<Me>("/api/billing/me"); const cat = useJson<Catalog>("/api/billing/plans");
  const [months, setMonths] = useState(1);
  const PLANS = cat.data?.plans ?? []; const PERIODS = cat.data?.periods ?? []; const nameOf = (id: string) => cat.data?.names[id] ?? id;
  const top = PLANS.filter((x) => x.buyable).sort((a, b) => b.monthlyToman - a.monthlyToman)[1]?.id; // highlight the second-highest tier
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
  const notice = <>
    {pay === "ok" && <div className="panel up" style={{ marginBottom: 12 }}>پرداخت تأیید شد و اشتراک فعال است.</div>}
    {pay === "failed" && <div className="panel down" style={{ marginBottom: 12 }}>پرداخت تأیید نشد. اگر مبلغی کم شده، بانک ظرف ۷۲ ساعت آن را برمی‌گرداند.</div>}
    {pay === "cancelled" && <div className="panel muted" style={{ marginBottom: 12 }}>پرداخت لغو شد.</div>}
  </>;
  if (free) return <>{notice}<FreeForAll limits={free} signedIn={signedIn} p={p} /><History me={me.data} nameOf={nameOf} p={p} /></>;
  return (
    <>
      <h1 className="page-title">اشتراک نماگر</h1>
      <p className="page-sub">همه‌ی محدودیت‌ها روی سرور اعمال می‌شوند. پرداخت از درگاه بانکی زرین‌پال؛ اطلاعات کارت به سرور نماگر نمی‌رسد.</p>
      {notice}
      {me.data && signedIn && <div className="panel" style={{ marginBottom: 16 }}>اشتراک فعلی: <b>{nameOf(me.data!.plan)}</b>{me.data.expiresAt && <> · تا {fmtDateTime(new Date(me.data.expiresAt).getTime() / 1000, p)}</>}</div>}
      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
        {PERIODS.map((x) => <button key={x.months} className="pill" style={{ padding: "6px 14px", fontSize: 13, ...(months === x.months ? { background: "var(--accent)", color: "#fff" } : {}) }} onClick={() => setMonths(x.months)}>{x.fa}{x.discount ? ` (${fmtNum(x.discount * 100, p, 0)}٪ تخفیف)` : ""}</button>)}
      </div>
      {orgId && <div className="panel" style={{ marginBottom: 12 }}>خرید اشتراک برای سازمان: قیمت هر طرح × تعداد صندلی‌ها. اشتراک برای همه‌ی اعضا فعال می‌شود.</div>}
      {signedIn && <div style={{ display: "flex", gap: 6, marginBottom: 12, alignItems: "center", flexWrap: "wrap" }}>
        <input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setQuote(null); }} placeholder="کد تخفیف" dir="ltr" style={{ width: 160, height: 32 }} maxLength={30} />
        {code && PLANS.filter((x) => x.buyable).map((x) => x.id).map((pl) => <button key={pl} className="pill" style={{ padding: "6px 10px", fontSize: 12 }} onClick={() => checkCode(pl)}>قیمت {nameOf(pl)}</button>)}
        {quote && <span>{nameOf(quote.plan)}: <s className="muted">{fmtNum(quote.listToman, p, 0)}</s> <b>{fmtNum(quote.toman, p, 0)} تومان</b> ({fmtNum(quote.percent, p, 0)}٪ تخفیف{quote.seats > 1 ? `، ${fmtNum(quote.seats, p, 0)} صندلی` : ""})</span>}
      </div>}
      {err && <div className="err">{err}</div>}
      <div className="grid g4">
        {PLANS.map((pl) => {
          const price = pl.prices[months] ?? null; const current = me.data?.plan === pl.id;
          return (
            <div key={pl.id} className="panel" style={{ display: "flex", flexDirection: "column", borderColor: pl.id === top ? "var(--accent)" : undefined }}>
              <h2 style={{ fontSize: 18 }}>{pl.fa} {pl.id === top && <span className="pill" style={{ background: "var(--accent)", color: "#fff" }}>پیشنهادی</span>}</h2>
              <div style={{ fontSize: 24, fontWeight: 800, margin: "4px 0 2px" }}>{price ? fmtNum(price, p, 0) : "رایگان"}</div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 12 }}>{price ? `تومان برای ${fmtNum(months, p, 0)} ماه${cat.data?.vatPct ? ` + ${fmtNum(cat.data.vatPct, p, 0)}٪ مالیات` : ""}` : pl.monthlyToman ? "فعلاً فروخته نمی‌شود" : "برای همیشه"}</div>
              <ul style={{ padding: 0, margin: "0 0 16px", listStyle: "none", fontSize: 13, lineHeight: 2, flex: 1 }}>{pl.perks.map((x) => <li key={x}><Icon n="check" size={14} /> {x}</li>)}</ul>
              {!pl.buyable ? <button className="btn" disabled>{current ? "اشتراک فعلی" : "پیش‌فرض"}</button>
                : <button className="btn primary-b" disabled={!!busy || cat.data?.open === false} onClick={() => buy(pl.id)}>{busy === pl.id ? "…" : current ? "تمدید" : "خرید"}</button>}
            </div>);
        })}
      </div>
      <p className="note">با تغییر سطح در میانه‌ی دوره، ارزش روزهای باقی‌مانده به روزهای سطح جدید تبدیل می‌شود. تمدید خودکار نیست.</p>
      <History me={me.data} nameOf={nameOf} p={p} />
    </>
  );
}
function History({ me, nameOf, p }: { me: Me | null | undefined; nameOf: (id: string) => string; p: ReturnType<typeof usePrefs> }) {
  if (!me?.payments.length) return null;
  return (
        <div className="panel scroll-x" style={{ marginTop: 16 }}>
          <h2>سابقه‌ی پرداخت</h2>
          <table className="t"><thead><tr><th>تاریخ</th><th>اشتراک</th><th className="num">مبلغ (تومان)</th><th>وضعیت</th><th>کد پیگیری</th></tr></thead>
            <tbody>{me.payments.map((x, i) => <tr key={i}><td>{fmtDateTime(new Date(x.created_at).getTime() / 1000, p)}</td><td>{nameOf(x.plan)} · {fmtNum(x.months, p, 0)} ماه</td>
              <td className="num">{fmtNum(Number(x.amount_rial) / 10, p, 0)}</td><td className={x.status === "paid" ? "up" : x.status === "failed" ? "down" : "muted"}>{STATUS[x.status]}</td><td className="ltr">{x.ref_id ?? "—"}</td></tr>)}</tbody></table>
        </div>
  );
}
