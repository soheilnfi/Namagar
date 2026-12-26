"use client";
import { useEffect, useRef, useState } from "react";
import { act, Err, Num, Section, Switch, useApi } from "./ui";

type S = Record<string, Record<string, unknown>>;
type Lnk = { fa: string; href: string }; type Col = { title: string; links: Lnk[] };
/** A list edited as lines of text. The text is kept as typed (parsing on every key would eat spaces and half-written
 *  lines) and is rebuilt only when the value changes from outside, such as after a save. */
function Lines<T>({ value, onChange, toText, parse, rows = 4, ltr, placeholder }: { value: T; onChange: (v: T) => void; toText: (v: T) => string; parse: (t: string) => T; rows?: number; ltr?: boolean; placeholder?: string }) {
  const [t, setT] = useState(() => toText(value)); const mine = useRef(JSON.stringify(value));
  useEffect(() => { const j = JSON.stringify(value); if (j !== mine.current) { mine.current = j; setT(toText(value)); } }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <textarea rows={rows} dir={ltr ? "ltr" : undefined} placeholder={placeholder} value={t} onChange={(e) => { setT(e.target.value); const v = parse(e.target.value); mine.current = JSON.stringify(v); onChange(v); }} />;
}
const pair = (l: string) => { const [a, ...b] = l.split("|"); return [(a ?? "").trim(), b.join("|").trim()] as const; };
const linksText = (v: Lnk[]) => v.map((l) => `${l.fa} | ${l.href}`).join("\n");
const parseLinks = (t: string): Lnk[] => t.split("\n").map(pair).filter(([fa, href]) => fa && href).map(([fa, href]) => ({ fa, href }));
const colsText = (v: Col[]) => v.map((c) => [`# ${c.title}`, ...c.links.map((l) => `${l.fa} | ${l.href}`)].join("\n")).join("\n\n");
const parseCols = (t: string): Col[] => { const out: Col[] = []; for (const l of t.split("\n")) { if (/^\s*#/.test(l)) out.push({ title: l.replace(/^\s*#\s*/, "").trim(), links: [] }); else { const [fa, href] = pair(l); if (fa && href && out.length) out[out.length - 1].links.push({ fa, href }); } } return out.filter((c) => c.title && c.links.length); };
const symbols = (t: string) => [...new Set(t.toUpperCase().split(/[\s,،]+/).filter((x) => /^[A-Z0-9_]{2,24}$/.test(x)))];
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
        <Switch on={!!s.signup.verifyEmail} onChange={(v) => set("signup", "verifyEmail", v)} label="دستیار، کلید API و پیامک فقط پس از تأیید ایمیل" />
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
        <Switch on={!!s.billing.freeForAll} onChange={(v) => set("billing", "freeForAll", v)} label="همه‌چیز برای همه رایگان است" />
        <Switch on={!!s.billing.gatewayOpen} onChange={(v) => set("billing", "gatewayOpen", v)} label="خرید اشتراک باز است" />
        <label>مالیات بر ارزش افزوده (٪)<Num value={Number(s.billing.vatPct)} max={30} onChange={(v) => set("billing", "vatPct", v)} width={80} /></label>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>تا وقتی «همه‌چیز برای همه رایگان است» روشن باشد، خرید بسته است، سقف هر امکان برای همه برابر بیشترین مقدار آن در پلن‌هاست و پرسش‌های متداول دسته‌ی اشتراک نشان داده نمی‌شوند. اشتراک‌های خریده‌شده دست نمی‌خورند. دوره‌ها و تخفیف دوره‌ای در بخش «پلن‌ها» ویرایش می‌شوند.</p>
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
    <Section title="نام و متن‌های سایت" actions={<Save k="site" />}>
      <div className="adm-form">
        <label>نام سایت (خالی = نام پیش‌فرض)<input value={String(s.site.name)} onChange={(e) => set("site", "name", e.target.value)} maxLength={40} /></label>
        <label>شعار کوتاه (خالی = پیش‌فرض)<input value={String(s.site.tagline)} onChange={(e) => set("site", "tagline", e.target.value)} maxLength={120} /></label>
        <label style={{ gridColumn: "1/-1" }}>سلب مسئولیت (پانویس همه‌ی صفحه‌ها و کنار چارت)<textarea rows={2} value={String(s.site.disclaimer)} onChange={(e) => set("site", "disclaimer", e.target.value)} maxLength={500} /></label>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>نام در سربرگ، پانویس و عنوان پیش‌فرض صفحه‌ها می‌آید. عنوان صفحه‌هایی که نام را در متن خودشان دارند با این تنظیم عوض نمی‌شود.</p>
    </Section>
    <Section title="سئو و موتورهای جست‌وجو" actions={<Save k="seo" />}>
      <div className="adm-form">
        <label style={{ gridColumn: "1/-1" }}>عنوان پیش‌فرض صفحه (خالی = «نام سایت — شعار»)<input value={String(s.seo.title)} onChange={(e) => set("seo", "title", e.target.value)} maxLength={70} /><small className="muted">{String(s.seo.title).length.toLocaleString("fa-IR")} از ۷۰ نویسه؛ گوگل حدود ۶۰ نویسه را نشان می‌دهد.</small></label>
        <label style={{ gridColumn: "1/-1" }}>توضیح پیش‌فرض (برای صفحه‌هایی که توضیح خودشان را ندارند)<textarea rows={2} value={String(s.seo.description)} onChange={(e) => set("seo", "description", e.target.value)} maxLength={200} /><small className="muted">{String(s.seo.description).length.toLocaleString("fa-IR")} از ۲۰۰ نویسه؛ گوگل حدود ۱۵۵ نویسه را نشان می‌دهد.</small></label>
        <label style={{ gridColumn: "1/-1" }}>تصویر پیش‌فرض اشتراک‌گذاری (نشانی فایل در سایت یا https؛ خالی = بدون تصویر)<input value={String(s.seo.ogImage)} onChange={(e) => set("seo", "ogImage", e.target.value.trim())} dir="ltr" placeholder="/og.png" maxLength={300} /></label>
        <Switch on={!!s.seo.noindex} onChange={(v) => set("seo", "noindex", v)} label="کل سایت از موتورهای جست‌وجو پنهان بماند (فقط برای نسخه‌ی آزمایشی)" />
      </div>
      {!!s.seo.noindex && <p className="note err">با این کلید همه‌ی صفحه‌ها سرتیتر «noindex» می‌گیرند و سایت از نتایج گوگل حذف می‌شود. روی سایت اصلی روشن نشود.</p>}
    </Section>
    <Section title="پانویس" actions={<Save k="footer" />}>
      <div className="adm-form">
        <label style={{ gridColumn: "1/-1" }}>پیوندهای پایین صفحه (هر خط: نام | نشانی صفحه در همین سایت)<Lines value={s.footer.links as Lnk[]} onChange={(v) => set("footer", "links", v)} toText={linksText} parse={parseLinks} rows={4} /></label>
        <label style={{ gridColumn: "1/-1" }}>ستون‌های پانویس سایت (خالی = همان ستون‌های منوی سایت). هر ستون با یک خط «# عنوان» شروع می‌شود و زیرش هر خط: نام | نشانی
          <Lines value={s.footer.columns as Col[]} onChange={(v) => set("footer", "columns", v)} toText={colsText} parse={parseCols} rows={6} placeholder={"# محصول\nچارت | /chart/BTCUSDT\nفیلتر | /screener"} /></label>
        <label style={{ gridColumn: "1/-1" }}>شبکه‌های اجتماعی (هر خط: نام | نشانی https)<Lines value={s.footer.social as { name: string; url: string }[]} onChange={(v) => set("footer", "social", v)} ltr rows={3}
          toText={(v) => v.map((x) => `${x.name} | ${x.url}`).join("\n")} parse={(t) => t.split("\n").map(pair).filter(([n, u]) => n && u).map(([name, url]) => ({ name, url }))} placeholder="Telegram | https://t.me/..." /></label>
        <label style={{ gridColumn: "1/-1" }}>خط اضافه‌ی پانویس (مثلاً شماره‌ی ثبت یا مجوز)<input value={String(s.footer.note)} onChange={(e) => set("footer", "note", e.target.value)} maxLength={300} /></label>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>صفحه‌های ثابتی که «در پانویس» دارند خودکار اضافه می‌شوند. پیوند بخشی که با فیچرفلگ خاموش است نمایش داده نمی‌شود. ترتیب و نام منوها در بخش «منوها» است.</p>
    </Section>
    <Section title="ابزارهای تحلیل" actions={<Save k="analysis" />}>
      <div className="adm-form">
        <label>دفتر سفارش: فاصله‌ی دریافت (ثانیه)<Num value={Number(s.analysis.bookEverySec)} min={10} max={120} onChange={(v) => set("analysis", "bookEverySec", v)} width={80} /></label>
        <label>دفتر سفارش: نمادهای هم‌زمان<Num value={Number(s.analysis.bookMaxWatched)} min={1} max={10} onChange={(v) => set("analysis", "bookMaxWatched", v)} width={80} /></label>
        <label>دفتر سفارش: نماد تازه در دقیقه<Num value={Number(s.analysis.bookMaxStarts)} min={1} max={8} onChange={(v) => set("analysis", "bookMaxStarts", v)} width={80} /></label>
        <label>نقشه‌ی گرمایی: ستون‌های نگه‌داشته<Num value={Number(s.analysis.bookKeep)} min={30} max={720} onChange={(v) => set("analysis", "bookKeep", v)} width={80} /></label>
        <label>رها کردن نماد بی‌بیننده پس از (ثانیه)<Num value={Number(s.analysis.bookIdleSec)} min={30} max={600} onChange={(v) => set("analysis", "bookIdleSec", v)} width={80} /></label>
        <label>نقشه‌ی بازار رمزارز: تعداد رمزارز<Num value={Number(s.analysis.mapCoins)} min={20} max={150} onChange={(v) => set("analysis", "mapCoins", v)} width={80} /></label>
        <label>پهنای بازار: سهم لازم از پرنمادترین روز<Num value={Number(s.analysis.breadthShare)} min={0.1} max={0.95} step={0.05} onChange={(v) => set("analysis", "breadthShare", v)} width={80} /></label>
        <label>پهنای بازار: حداقل نماد در یک روز<Num value={Number(s.analysis.breadthFloor)} min={1} max={500} onChange={(v) => set("analysis", "breadthFloor", v)} width={80} /></label>
        <label style={{ gridColumn: "1/-1" }}>نمادهای بازار آتی رمزارز (با فاصله یا خط تازه جدا شوند؛ خالی = همه‌ی رمزارزهایی که بازار آتی دارند)<Lines value={s.analysis.derivSymbols as string[]} onChange={(v) => set("analysis", "derivSymbols", v)} toText={(v) => v.join(" ")} parse={symbols} rows={2} ltr placeholder="BTCUSDT ETHUSDT SOLUSDT" /></label>
      </div>
      {(() => { const w = Math.round((Number(s.analysis.bookMaxWatched) * 60 / Math.max(1, Number(s.analysis.bookEverySec))) * 250); const over = w > 2400;
        return <p className={over ? "note err" : "muted"} style={{ fontSize: 12 }}>مصرف دفتر سفارش با این اعداد: {w.toLocaleString("fa-IR")} واحد در دقیقه از سقف مجاز ۲٬۴۰۰ (سقف صرافی برای هر نشانی ۶٬۰۰۰ است و بقیه‌اش سهم چارت و قیمت‌هاست).{over && " ذخیره نمی‌شود: فاصله را بیشتر یا تعداد نماد را کمتر کنید."}</p>; })()}
      <p className="muted" style={{ fontSize: 12 }}>نماد تازه‌ی دفتر سفارش از نمایش بعدی اعمال می‌شود؛ نمادهایی که هم‌اکنون دنبال می‌شوند با فاصله‌ی قبلی ادامه می‌دهند تا بیننده‌شان برود. فهرست بازار آتی را جمع‌آور پس‌زمینه در نوبت بعدی (حداکثر ۵ دقیقه) می‌خواند.</p>
    </Section>
    <Section title="پیش‌فرض‌ها" actions={<Save k="defaults" />}>
      <div className="adm-form">
        <label style={{ gridColumn: "1/-1" }}>واچ‌لیست پیش‌فرض (برای بازدیدکننده و کاربری که هنوز واچ‌لیست ندارد؛ نمادها با فاصله)<Lines value={s.defaults.watchlist as string[]} onChange={(v) => set("defaults", "watchlist", v)} toText={(v) => v.join(" ")} parse={symbols} rows={2} ltr /></label>
      </div>
      <p className="muted" style={{ fontSize: 12 }}>نمادی که در فهرست نمادهای سایت نباشد نادیده گرفته می‌شود.</p>
    </Section>
  </>;
}
