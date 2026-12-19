"use client";
import { useEffect, useState } from "react";
import { act, Err, Num, Section, Switch, useApi } from "./ui";

type S = Record<string, Record<string, unknown>>;
const DAYS = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"];

export default function Settings() {
  const { data, error, reload } = useApi<{ settings: S; features: Record<string, string> }>("/api/admin/settings");
  const [s, setS] = useState<S | null>(null); useEffect(() => { if (data) setS(structuredClone(data.settings)); }, [data]);
  if (!data || !s) return <Err e={error} />;
  const set = (k: string, f: string, v: unknown) => setS({ ...s, [k]: { ...s[k], [f]: v } });
  const save = (k: string) => act("/api/admin/settings", { key: k, value: s[k] }, "ذخیره شد", reload);
  const changed = (k: string) => JSON.stringify(s[k]) !== JSON.stringify(data.settings[k]);
  const Save = ({ k }: { k: string }) => <button className="btn sm primary" disabled={!changed(k)} onClick={() => save(k)}>ذخیره</button>;
  const f = s.features as Record<string, boolean>; const m = s.market as { tseOpen: string; tseClose: string; tseDays: number[]; holidays: string[] };
  return <>
    <Section title="فیچرفلگ‌ها: روشن و خاموش کردن بخش‌ها" actions={<Save k="features" />}>
      <p className="muted" style={{ fontSize: 13 }}>بخش خاموش از منو حذف می‌شود، صفحه‌اش به خانه برمی‌گردد و API آن پاسخ ۵۰۳ می‌دهد. اثر تا ۱۵ ثانیه.</p>
      <div className="adm-flags">{Object.entries(data.features).map(([k, label]) => <Switch key={k} on={!!f[k]} onChange={(v) => set("features", k, v)} label={label} />)}</div>
    </Section>
    <Section title="حالت به‌روزرسانی (Maintenance)" actions={<Save k="maintenance" />}>
      <div className="adm-form">
        <Switch on={!!s.maintenance.enabled} onChange={(v) => set("maintenance", "enabled", v)} label="فعال" />
        <Switch on={!!s.maintenance.readOnly} onChange={(v) => set("maintenance", "readOnly", v)} label="فقط‌خواندنی (سایت باز، ثبت تغییرات بسته)" />
        <label style={{ gridColumn: "1/-1" }}>پیام<input value={String(s.maintenance.message)} onChange={(e) => set("maintenance", "message", e.target.value)} maxLength={300} /></label>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>ورود، پنل مدیریت و صفحه‌ی وضعیت همیشه در دسترس می‌مانند.</p>
    </Section>
    <Section title="ثبت‌نام و ورود" actions={<Save k="signup" />}>
      <div className="adm-form">
        <Switch on={!!s.signup.open} onChange={(v) => set("signup", "open", v)} label="ثبت‌نام باز است" />
        <Switch on={!!s.signup.smsLogin} onChange={(v) => set("signup", "smsLogin", v)} label="ورود با پیامک" />
      </div>
    </Section>
    <Section title="معرفی دوستان" actions={<Save k="referral" />}>
      <div className="adm-form">
        <Switch on={!!s.referral.enabled} onChange={(v) => set("referral", "enabled", v)} label="فعال" />
        <label>روز هدیه برای معرف<Num value={Number(s.referral.rewardDays)} max={365} onChange={(v) => set("referral", "rewardDays", v)} width={80} /></label>
        <label>پلن هدیه (اگر معرف اشتراک ندارد)<input value={String(s.referral.rewardPlan)} onChange={(e) => set("referral", "rewardPlan", e.target.value)} dir="ltr" style={{ width: 120 }} /></label>
        <Switch on={!!s.referral.firstPaymentOnly} onChange={(v) => set("referral", "firstPaymentOnly", v)} label="فقط برای اولین خرید دوست" />
      </div>
    </Section>
    <Section title="پرداخت" actions={<Save k="billing" />}>
      <div className="adm-form">
        <Switch on={!!s.billing.gatewayOpen} onChange={(v) => set("billing", "gatewayOpen", v)} label="خرید اشتراک باز است" />
        <label>مالیات بر ارزش افزوده (٪)<Num value={Number(s.billing.vatPct)} max={30} onChange={(v) => set("billing", "vatPct", v)} width={80} /></label>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>دوره‌ها و تخفیف دوره‌ای در بخش «پلن‌ها» ویرایش می‌شوند.</p>
    </Section>
    <Section title="قوانین بازار بورس تهران" actions={<Save k="market" />}>
      <div className="adm-form">
        <label>شروع معاملات<input type="time" value={m.tseOpen} onChange={(e) => set("market", "tseOpen", e.target.value)} /></label>
        <label>پایان معاملات<input type="time" value={m.tseClose} onChange={(e) => set("market", "tseClose", e.target.value)} /></label>
        <label style={{ gridColumn: "1/-1" }}>روزهای باز<span className="row">{[6, 0, 1, 2, 3, 4, 5].map((d) => <label key={d} className="row" style={{ gap: 4 }}><input type="checkbox" checked={m.tseDays.includes(d)} onChange={(e) => set("market", "tseDays", e.target.checked ? [...m.tseDays, d] : m.tseDays.filter((x) => x !== d))} />{DAYS[d]}</label>)}</span></label>
        <label style={{ gridColumn: "1/-1" }}>تعطیلات رسمی (هر خط یک تاریخ میلادی YYYY-MM-DD)<textarea rows={4} dir="ltr" value={m.holidays.join("\n")} onChange={(e) => set("market", "holidays", e.target.value.split(/\s+/).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)))} /></label>
      </div>
    </Section>
    <Section title="معیارهای مقایسه‌ی پرتفوی (درصد سالانه)" actions={<Save k="benchmarks" />}>
      <div className="adm-form">
        <label>تورم<Num value={Number(s.benchmarks.inflationPct)} max={500} onChange={(v) => set("benchmarks", "inflationPct", v)} width={80} /></label>
        <label>صندوق درآمد ثابت<Num value={Number(s.benchmarks.fixedIncomePct)} max={500} onChange={(v) => set("benchmarks", "fixedIncomePct", v)} width={80} /></label>
      </div>
    </Section>
    <Section title="هشدارها: سقف ارسال روزانه برای هر کاربر" actions={<Save k="alerts" />}>
      <div className="adm-form">
        <label>پیامک<Num value={Number(s.alerts.smsDailyCap)} max={500} onChange={(v) => set("alerts", "smsDailyCap", v)} width={80} /></label>
        <label>تماس صوتی<Num value={Number(s.alerts.callDailyCap)} max={50} onChange={(v) => set("alerts", "callDailyCap", v)} width={80} /></label>
        <label>ایمیل<Num value={Number(s.alerts.emailDailyCap)} max={2000} onChange={(v) => set("alerts", "emailDailyCap", v)} width={80} /></label>
        <label>پیام‌رسان‌ها<Num value={Number(s.alerts.messengerDailyCap)} max={5000} onChange={(v) => set("alerts", "messengerDailyCap", v)} width={80} /></label>
        <label>حداقل فاصله‌ی دو ارسال (دقیقه)<Num value={Number(s.alerts.minCooldownMin)} min={1} max={1440} onChange={(v) => set("alerts", "minCooldownMin", v)} width={80} /></label>
      </div>
    </Section>
    <Section title="ویجت‌های جاسازی‌شدنی" actions={<Save k="widgets" />}>
      <div className="adm-form">
        <Switch on={!!s.widgets.enabled} onChange={(v) => set("widgets", "enabled", v)} label="سایت‌های دیگر بتوانند ویجت بگذارند" />
        <label style={{ gridColumn: "1/-1" }}>دامنه‌های مجاز (هر خط یکی؛ خالی یعنی همه‌ی سایت‌ها)<textarea rows={3} dir="ltr" value={(s.widgets.domains as string[]).join("\n")} onChange={(e) => set("widgets", "domains", e.target.value.split("\n").map((x) => x.trim().toLowerCase()).filter(Boolean))} placeholder="example.com" /></label>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>زیردامنه‌ها هم مجازند. ویجت‌ها به حساب کاربر دسترسی ندارند.</p>
    </Section>
    <Section title="شبکه‌ی اجتماعی: پیام خصوصی و گفت‌وگوی نماد" actions={<Save k="social" />}>
      <div className="adm-form">
        <label>پیام به غریبه‌ها در روز<Num value={Number(s.social.dmStrangerPerDay)} max={100} onChange={(v) => set("social", "dmStrangerPerDay", v)} width={80} /></label>
        <label>پیام خصوصی در ساعت<Num value={Number(s.social.dmPerHour)} min={1} max={1000} onChange={(v) => set("social", "dmPerHour", v)} width={80} /></label>
        <label>پیام در اتاق نماد در دقیقه<Num value={Number(s.social.roomPerMinute)} min={1} max={60} onChange={(v) => set("social", "roomPerMinute", v)} width={80} /></label>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>«غریبه» کسی است که شما را دنبال نمی‌کند. پیوند به سایت‌های خارج از فهرست مجاز در پیام خصوصی پذیرفته نمی‌شود.</p>
    </Section>
    <Section title="فرصت‌های شغلی (صفحه‌ی همکاری با ما)" actions={<Save k="careers" />}>
      <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>هر خط یک موقعیت: عنوان | تیم | نوع همکاری | توضیح
        <textarea rows={5} value={(s.careers.roles as { title: string; team: string; type: string; desc: string }[]).map((r) => [r.title, r.team, r.type, r.desc].join(" | ")).join("\n")}
          onChange={(e) => set("careers", "roles", e.target.value.split("\n").map((l) => { const [title = "", team = "", type = "", ...d] = l.split("|").map((x) => x.trim()); return { title, team, type, desc: d.join(" | ") }; }).filter((r) => r.title))} /></label>
      <p className="muted" style={{ fontSize: 12 }}>خالی بماند تا صفحه بگوید موقعیت بازی نیست و فقط فرم درخواست عمومی نمایش داده شود.</p>
    </Section>
    <Section title="منابع خبر (RSS)" actions={<Save k="news" />}>
      <div className="adm-form">
        <Switch on={!!s.news.enabled} onChange={(v) => set("news", "enabled", v)} label="دریافت خبر فعال" />
        <label style={{ gridColumn: "1/-1" }}>هر خط: نام | نشانی https فید<textarea rows={4} dir="ltr" value={(s.news.feeds as { name: string; url: string }[]).map((f) => `${f.name} | ${f.url}`).join("\n")} onChange={(e) => set("news", "feeds", e.target.value.split("\n").map((l) => { const [n, ...u] = l.split("|"); return { name: (n ?? "").trim(), url: u.join("|").trim() }; }).filter((f) => f.name || f.url))} /></label>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>کارگر پس‌زمینه هر ۱۵ دقیقه فیدها را می‌خواند و خبرها را با نماد برچسب می‌زند.</p>
    </Section>
    <Section title="اطلاعات پشتیبانی" actions={<Save k="support" />}>
      <div className="adm-form">
        <label>ایمیل<input value={String(s.support.email)} onChange={(e) => set("support", "email", e.target.value)} dir="ltr" /></label>
        <label>تلگرام<input value={String(s.support.telegram)} onChange={(e) => set("support", "telegram", e.target.value)} dir="ltr" /></label>
        <label>تلفن<input value={String(s.support.phone)} onChange={(e) => set("support", "phone", e.target.value)} dir="ltr" /></label>
        <label>ساعت کاری<input value={String(s.support.hours)} onChange={(e) => set("support", "hours", e.target.value)} /></label>
        <label>زمان پاسخ‌گویی تعهدی (ساعت)<Num value={Number(s.support.slaHours)} min={1} max={240} onChange={(v) => set("support", "slaHours", v)} width={80} /></label>
      </div>
    </Section>
    <Section title="متن‌های سایت" actions={<Save k="site" />}>
      <div className="adm-form"><label style={{ gridColumn: "1/-1" }}>سلب مسئولیت پانویس<textarea rows={2} value={String(s.site.disclaimer)} onChange={(e) => set("site", "disclaimer", e.target.value)} maxLength={500} /></label></div>
    </Section>
  </>;
}
