"use client";
// The pricing page while the platform is free for everyone: what is open, and nothing to buy.
import Link from "next/link";
import { Icon } from "@/components/icons";
import { fmtNum, type Prefs } from "@/lib/fmt";
import type { Limits } from "@/lib/billing/plans";

export default function FreeForAll({ limits: l, signedIn, p }: { limits: Limits; signedIn: boolean; p: Prefs }) {
  const n = (v: number) => fmtNum(v, p, 0);
  const groups: [string, string[]][] = [
    ["چارت و بازار", ["همه‌ی اندیکاتورها و ابزارهای رسم", "چند چارت، بازپخش و جریان سفارش", "دیده‌بان، صندوق‌ها، آپشن و کدال"]],
    ["هشدار و فیلتر", [`تا ${n(l.alerts)} هشدار فعال`, "همه‌ی کانال‌ها: مرورگر، ایمیل، پیامک، تماس، تلگرام، بله و ایتا", `فیلتر با ${n(l.screenerConditions)} شرط و ${n(l.screenerSaved)} فیلتر ذخیره‌شده`]],
    ["اسکریپت و آزمون", [`${n(l.scripts)} اسکریپت و بک‌تست تا ${n(l.backtestBars)} کندل`, `بهینه‌سازی تا ${n(l.optimizeCombos)} ترکیب${l.walkForward ? " و آزمون پیش‌رونده" : ""}`, `${n(l.paperAccounts)} حساب کاغذی و ${n(l.bots)} ربات کاغذی`]],
    ["پرتفوی، دستیار و API", [`${n(l.portfolios)} پرتفوی`, `${n(l.aiPerDay)} پرسش در روز از دستیار`, `${n(l.apiKeys)} کلید API، هر کدام ${n(l.apiPerMin)} درخواست در دقیقه`]],
  ];
  return (
    <>
      <h1 className="page-title">همه‌چیز برای همه رایگان است</h1>
      <p className="page-sub">فعلاً نماگر چیزی نمی‌فروشد. همه‌ی امکانات برای همه‌ی کاربران باز است و کارت بانکی لازم نیست.</p>
      <div className="grid g4">
        {groups.map(([t, items]) => (
          <div key={t} className="panel"><h2 style={{ fontSize: 16 }}>{t}</h2>
            <ul style={{ padding: 0, margin: 0, listStyle: "none", fontSize: 13, lineHeight: 2 }}>{items.map((x) => <li key={x}><Icon n="check" size={14} /> {x}</li>)}</ul></div>))}
      </div>
      <p style={{ margin: "16px 0" }}>{signedIn ? <Link className="btn primary-b" href="/market">رفتن به بازار</Link> : <Link className="btn primary-b" href="/register">ساخت حساب رایگان</Link>}</p>
      <p className="note">این عددها سقف فنی‌اند تا سرویس برای همه پایدار بماند. پیامک و تماس هم سقف روزانه دارند.</p>
    </>
  );
}
