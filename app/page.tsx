// Public website home (marketing): what the product is, features, markets, prices, FAQ, sign-in.
// The analysis workspace lives at /market and /chart; logged-in users get a "go to panel" button.
import Link from "next/link";
import { brand } from "@/lib/brand";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { getSetting } from "@/lib/server/settings";
import { getPlans, periods } from "@/lib/billing/catalog";
import { getQuote } from "@/lib/market/registry";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { findInstrument } from "@/lib/market/instruments";

export const dynamic = "force-dynamic";
const TICKER = ["USDTIRT", "USDIRT", "GERAM18", "SEKKEH", "BTCUSDT", "ETHUSDT", "XAUUSD"];
const FEATURES: [string, string, string, string][] = [
  ["📈", "چارت حرفه‌ای", "بیش از صد اندیکاتور، ابزار رسم کامل، چند چارت هم‌زمان، تایم‌فریم دلخواه و ذخیره‌ی چیدمان.", "/chart/BTCUSDT"],
  ["🧭", "تابلوخوانی بورس", "دیده‌بان زنده، نقشه‌ی بازار، صف‌ها، ورود و خروج پول حقیقی، سرانه‌ها و کدال.", "/market"],
  ["🔎", "فیلتر و اسکرینر", "ساخت بصری یا با کد (سازگار با سبک فیلترهای تابلو)، اجرای تاریخی و کتابخانه‌ی فیلترهای آماده.", "/screener"],
  ["⏰", "هشدار هوشمند", "قیمت، اندیکاتور، خط روی چارت، کدال و پرتفوی؛ با پیامک، ایمیل، بله، ایتا و تلگرام.", "/alerts"],
  ["💼", "پرتفوی و ژورنال", "بازده واقعی (وزنی زمانی و پولی)، ریسک، مقایسه با دلار و طلا، ورود فایل کارگزاری.", "/portfolio"],
  ["🧪", "اسکریپت و بک‌تست", "زبان اختصاصی فارسی‌پسند، بک‌تست، بهینه‌سازی و معامله‌ی کاغذی بدون ریسک.", "/script"],
  ["⚖️", "اختیار معامله", "زنجیره‌ی آپشن، یونانی‌ها، نمودار سود و زیان استراتژی‌ها و اسکرینر کاورد کال.", "/options"],
  ["🪙", "طلا، سکه و ارز", "حباب سکه و صندوق‌های طلا، دلار آزاد و تتر، ماشین‌حساب‌های کاربردی.", "/tools"],
  ["🤖", "دستیار هوش مصنوعی", "پرسش فارسی درباره‌ی نماد و بازار، خلاصه‌ی کدال و تبدیل متن به فیلتر و اسکریپت.", "/assistant"],
  ["👥", "تحلیل‌ها و جامعه", "انتشار تحلیل با پیگیری خودکار نتیجه و رتبه‌بندی تحلیلگران بر اساس دقت واقعی.", "/ideas"],
];
const MARKETS = ["بورس و فرابورس", "صندوق‌ها و اوراق", "اختیار معامله", "طلا و سکه", "دلار و ارزها", "رمزارزها", "انس جهانی و فلزات"];

export default async function Home() {
  await syncInstruments();
  const [u, site, plans, per, faqs, pages, quotes] = await Promise.all([
    currentUser(), getSetting("site"), getPlans(), periods(),
    db.query("SELECT q, a FROM faqs WHERE published ORDER BY position, id LIMIT 6").then((r) => r.rows as { q: string; a: string }[]).catch(() => []),
    db.query("SELECT slug, title FROM pages WHERE published AND in_footer ORDER BY position").then((r) => r.rows as { slug: string; title: string }[]).catch(() => []),
    Promise.all(TICKER.map(async (s) => { const q = await getQuote(s).catch(() => null); const i = findInstrument(s); return q && i ? { s, fa: i.nameFa.split(/[(/]/)[0].trim(), last: q.last, ch: q.changePct, dec: i.decimals } : null; })),
  ]);
  const name = site.name || brand.name; const tagline = site.tagline || brand.tagline;
  const shown = plans.filter((p) => p.active !== false && p.public !== false);
  const yearly = per.find((x) => x.months === 12);
  const f = (n: number, d = 0) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: d }).format(n);
  const cta = u ? <Link className="btn primary-b lp-cta" href="/market">ورود به پنل تحلیل</Link> : <><Link className="btn primary-b lp-cta" href="/register">ثبت‌نام رایگان</Link><Link className="btn lp-cta" href="/chart/BTCUSDT">دیدن چارت بدون ثبت‌نام</Link></>;
  return (
    <div className="lp">
      <header className="lp-head">
        <Link href="/" className="brand" style={{ color: "var(--text)" }}>{brand.logo ? <img src={brand.logo} alt="" width={28} height={28} /> : <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="8" fill="var(--accent)" /><path d="M7 22l6-7 4 4 8-9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>}{name}</Link>
        <nav className="lp-nav"><a href="#features">امکانات</a><a href="#markets">بازارها</a><a href="#pricing">قیمت‌ها</a>{faqs.length > 0 && <a href="#faq">پرسش‌ها</a>}<Link href="/ideas">تحلیل‌ها</Link></nav>
        <span style={{ flex: 1 }} />
        {u ? <Link className="btn primary-b" href="/market">پنل من</Link> : <><Link className="btn" href="/login">ورود</Link><Link className="btn primary-b" href="/register">ثبت‌نام</Link></>}
      </header>

      <section className="lp-hero">
        <h1>{name}: همه‌ی بازارهای ایران و جهان، در یک‌جا</h1>
        <p>{tagline}. چارت، تابلوخوانی، فیلتر، هشدار، پرتفوی و بک‌تست برای بورس، طلا، ارز و رمزارز — فارسی، سریع و دقیق.</p>
        <div className="lp-ctas">{cta}</div>
        {!u && <p className="lp-small">ثبت‌نام رایگان است و کارت بانکی لازم ندارد.</p>}
      </section>

      {quotes.some(Boolean) && <div className="lp-ticker" aria-label="قیمت‌های لحظه‌ای">{quotes.filter(Boolean).map((q) => <Link key={q!.s} href={`/chart/${q!.s}`} className="lp-tick">
        <span>{q!.fa}</span><b>{f(q!.last, q!.last < 100 ? 2 : q!.dec)}</b><span className={q!.ch >= 0 ? "up" : "down"} dir="ltr">{q!.ch >= 0 ? "+" : ""}{f(q!.ch, 2)}٪</span></Link>)}</div>}

      <section id="features" className="lp-sec">
        <h2>هر چه برای تصمیم بهتر لازم دارید</h2>
        <div className="lp-grid">{FEATURES.map(([ic, t, d, href]) => <Link key={t} href={href} className="lp-card"><div className="lp-ic" aria-hidden>{ic}</div><h3>{t}</h3><p>{d}</p></Link>)}</div>
      </section>

      <section id="markets" className="lp-sec lp-alt">
        <h2>بازارهای پوشش داده‌شده</h2>
        <div className="lp-chips">{MARKETS.map((m) => <span key={m} className="lp-chip">{m}</span>)}</div>
        <div className="lp-trio">
          <div><b>امنیت</b><p>ورود دومرحله‌ای، داده‌ی پرتفوی رمزگذاری‌شده و دسترسی فقط برای خودتان.</p></div>
          <div><b>روی همه‌ی دستگاه‌ها</b><p>وب‌اپ نصب‌شدنی برای موبایل و دسکتاپ، با اعلان و حالت تیره.</p></div>
          <div><b>برای توسعه‌دهنده‌ها</b><p>API داده، وب‌هوک و ویجت جاسازی‌شدنی برای سایت شما. <Link href="/developers">مستندات</Link></p></div>
        </div>
      </section>

      <section id="pricing" className="lp-sec">
        <h2>قیمت‌ها</h2>
        <p className="lp-sub">با نسخه‌ی رایگان شروع کنید؛ هر وقت لازم شد ارتقا دهید.{yearly?.discount ? ` خرید سالانه ${f(Math.round(yearly.discount * 100))}٪ تخفیف دارد.` : ""}</p>
        <div className="lp-plans">{shown.map((p, i) => <div key={p.id} className={`lp-plan ${i === Math.min(2, shown.length - 1) && shown.length > 2 ? "hl" : ""}`}>
          <h3>{p.fa}</h3>
          <div className="lp-price">{p.monthlyToman ? <><b>{f(p.monthlyToman)}</b> تومان در ماه</> : <><b>۰</b> تومان، برای همیشه</>}</div>
          <ul>{p.perks.slice(0, 7).map((x) => <li key={x}>{x}</li>)}</ul>
          <Link className={`btn ${p.monthlyToman ? "primary-b" : ""}`} href={u ? "/pricing" : `/register?next=${encodeURIComponent("/pricing")}`}>{p.monthlyToman ? "انتخاب" : "شروع رایگان"}</Link>
        </div>)}</div>
        <p className="lp-small" style={{ textAlign: "center" }}><Link href="/pricing">مقایسه‌ی کامل اشتراک‌ها</Link></p>
      </section>

      {faqs.length > 0 && <section id="faq" className="lp-sec lp-alt">
        <h2>پرسش‌های پرتکرار</h2>
        <div className="lp-faq">{faqs.map((x) => <details key={x.q}><summary>{x.q}</summary><p>{x.a}</p></details>)}</div>
        <p className="lp-small" style={{ textAlign: "center" }}><Link href="/support">پرسش‌های بیشتر و پشتیبانی</Link></p>
      </section>}

      <section className="lp-sec lp-final">
        <h2>همین حالا شروع کنید</h2>
        <div className="lp-ctas">{cta}</div>
      </section>

      <footer className="lp-foot">
        <div className="lp-foot-links">{pages.map((x) => <Link key={x.slug} href={`/p/${x.slug}`}>{x.title}</Link>)}<Link href="/pricing">قیمت‌ها</Link><Link href="/support">پشتیبانی</Link><Link href="/status">وضعیت سرویس</Link><Link href="/developers">API</Link><Link href="/rules">قوانین</Link></div>
        <p>{site.disclaimer}</p>
        {brand.operator && <p>{brand.operator}</p>}
        <p>© {f(new Date().getFullYear() - 621)} {name}</p>
      </footer>
    </div>
  );
}
