"use client";
import { Bars, Err, Section, Tile, fa, useApi } from "./ui";

type D = {
  users: { total: number; d1: number; d7: number; d30: number; totp: number; phone: number; dau: number; wau: number; mau: number };
  subs: number; payers: number; conversion: number; churn30: number; pendingPayments: number; reports: number;
  revenue: { today: number; d7: number; d30: number; month: number; total: number; mrr: number; arpu: number };
  tickets: { open: number; answered: number; rating: number }; referrals: { n: number; days: number }; discounts: { given: number; n: number };
  signups: { day: string; n: number }[]; revenueDaily: { day: string; n: number }[]; byPlan: { id: string; fa: string; n: number }[];
};
const t = (n: number) => `${fa(n)} تومان`;
export default function Dashboard({ go }: { go: (s: string) => void }) {
  const { data: d, error } = useApi<D>("/api/admin/overview");
  if (!d) return <Err e={error} />;
  const totalSubs = d.byPlan.reduce((a, b) => a + b.n, 0) || 1;
  return <>
    <div className="adm-tiles">
      <Tile label="درآمد امروز" value={t(d.revenue.today)} />
      <Tile label="درآمد این ماه" value={t(d.revenue.month)} sub={`۳۰ روز: ${t(d.revenue.d30)}`} />
      <Tile label="درآمد ماهانه‌ی تکرارشونده (MRR)" value={t(d.revenue.mrr)} />
      <Tile label="میانگین درآمد هر مشتری" value={t(d.revenue.arpu)} sub={`کل: ${t(d.revenue.total)}`} />
      <Tile label="کاربران" value={fa(d.users.total)} sub={`امروز +${fa(d.users.d1)} · ۷ روز +${fa(d.users.d7)} · ۳۰ روز +${fa(d.users.d30)}`} />
      <Tile label="فعال روزانه / هفتگی / ماهانه" value={`${fa(d.users.dau)} / ${fa(d.users.wau)} / ${fa(d.users.mau)}`} />
      <Tile label="اشتراک فعال" value={fa(d.subs)} sub={`نرخ تبدیل ${fa(d.conversion * 100, 1)}٪ · ${fa(d.payers)} خریدار`} />
      <Tile label="اشتراک منقضی‌شده (۳۰ روز)" value={fa(d.churn30)} tone={d.churn30 ? "down" : undefined} />
    </div>
    <div className="adm-grid2">
      <Section title="ثبت‌نام روزانه (۳۰ روز)"><Bars data={d.signups} fmt={(n) => `${fa(n)} نفر`} /></Section>
      <Section title="درآمد روزانه (۳۰ روز)"><Bars data={d.revenueDaily} fmt={t} /></Section>
    </div>
    <div className="adm-grid2">
      <Section title="مشترکان بر اساس پلن">
        {d.byPlan.map((p) => <div key={p.id} className="adm-share"><span>{p.fa}</span><div><i style={{ width: `${(p.n / totalSubs) * 100}%` }} /></div><b>{fa(p.n)}</b></div>)}
      </Section>
      <Section title="کارهای منتظر">
        <div className="adm-todo">
          <button onClick={() => go("tickets")}><b>{fa(d.tickets.open)}</b> تیکت منتظر پاسخ</button>
          <button onClick={() => go("finance")}><b>{fa(d.pendingPayments)}</b> پرداخت نیمه‌کاره (۲۴ ساعت)</button>
          <a href="/mod"><b>{fa(d.reports)}</b> گزارش تخلف</a>
          <span><b>{fa(d.tickets.rating, 1)}</b> میانگین رضایت پشتیبانی</span>
          <span><b>{fa(d.referrals.n)}</b> پاداش معرفی ({fa(d.referrals.days)} روز)</span>
          <span><b>{t(d.discounts.given)}</b> تخفیف داده‌شده ({fa(d.discounts.n)} خرید)</span>
          <span><b>{fa(d.users.totp)}</b> کاربر با ورود دومرحله‌ای · <b>{fa(d.users.phone)}</b> موبایل تأییدشده</span>
        </div>
      </Section>
    </div>
  </>;
}
