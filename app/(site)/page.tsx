// Public website home: hero, data sources, product bento, markets, security, pricing, FAQ, final call to action.
// Prices and plans come from the platform itself (admin panel); nothing here is hard-coded marketing data.
import Link from "next/link";
import { brand } from "@/lib/brand";
import SymbolIcon from "@/components/SymbolIcon";
import HeroCanvas from "@/components/site/HeroCanvas";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { getSetting } from "@/lib/server/settings";
import { getPlans, periods } from "@/lib/billing/catalog";
import { getQuote, getSeries } from "@/lib/market/registry";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { findInstrument } from "@/lib/market/instruments";

export const dynamic = "force-dynamic";
const TICKER = ["USDTIRT", "USDIRT", "GERAM18", "SEKKEH", "XAUUSD", "BTCUSDT", "ETHUSDT", "EURIRT"];
const SOURCES = ["بورس تهران (TSETMC)", "کدال", "فرابورس", "Binance", "نوبیتکس", "والکس", "TGJU", "بازار طلا و سکه"];
const f = (n: number, d = 0) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: d }).format(n);

function Spark({ c, w = 260, h = 70 }: { c: number[]; w?: number; h?: number }) {
  if (c.length < 2) return null; const hi = Math.max(...c), lo = Math.min(...c), s = hi - lo || 1; const up = c[c.length - 1] >= c[0];
  const d = c.map((v, i) => `${i ? "L" : "M"}${((i / (c.length - 1)) * w).toFixed(1)},${(h - ((v - lo) / s) * (h - 6) - 3).toFixed(1)}`).join("");
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" aria-hidden><path d={`${d}L${w},${h}L0,${h}Z`} fill={up ? "rgba(8,153,129,.14)" : "rgba(242,54,69,.14)"} /><path d={d} fill="none" stroke={up ? "#089981" : "#f23645"} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}

import { getLang } from "@/lib/i18n/server";
import { tr } from "@/lib/i18n";
export default async function Home() {
  const lang = await getLang(); const t = (x: string) => tr(lang, x);
  await syncInstruments();
  const [u, site, plans, per, faqs, quotes, btc] = await Promise.all([
    currentUser(), getSetting("site"), getPlans(), periods(),
    db.query("SELECT q, a FROM faqs WHERE published ORDER BY position, id LIMIT 6").then((r) => r.rows as { q: string; a: string }[]).catch(() => []),
    Promise.all(TICKER.map(async (s) => { const q = await getQuote(s).catch(() => null); const i = findInstrument(s); return q && i ? { s, fa: i.nameFa.split(/[(/]/)[0].trim(), last: q.last, ch: q.changePct, dec: i.decimals, market: i.market } : null; })),
    getSeries("BTCUSDT", "1D", 90).then((x) => x.candles.map((k) => k.c)).catch(() => [] as number[]),
  ]);
  const name = site.name || brand.name;
  const shown = plans.filter((p) => p.active !== false && p.public !== false);
  const yearly = per.find((x) => x.months === 12);
  const qs = quotes.filter(Boolean) as NonNullable<(typeof quotes)[number]>[];
  const primary = u ? { href: "/market", fa: "ورود به پنل" } : { href: "/register", fa: "شروع رایگان" };
  return <>
    {/* hero */}
    <section className="st-hero" data-tone="dark">
      <HeroCanvas />
      <div className="st-wrap st-hero-in">
        <div className="st-hero-txt">
          <h1 className="st-h1" data-reveal><span>{t("همه‌ی بازارها، یک نما.")}</span><span className="dim">{t("تصمیم بهتر، سریع‌تر.")}</span></h1>
          <div className="st-rule" data-reveal />
          <p className="st-lead" data-reveal>{lang === "en" ? <>{name} brings Tehran stocks, gold and coins, currencies and crypto <b>together</b>: pro charts, order books, screeners, alerts, portfolio and backtests, with a clear source for every number.</> : <>{name} بورس تهران، طلا و سکه، ارز و رمزارز را <b>در یک‌جا</b> می‌آورد: چارت حرفه‌ای، تابلوخوانی، فیلتر، هشدار، پرتفوی و بک‌تست — فارسی، دقیق و با منبع روشن برای هر عدد.</>}</p>
          <div className="st-ctas" data-reveal><Link className="st-btn ghost" href="/chart/BTCUSDT">{t("دیدن چارت")}</Link><Link className="st-btn solid" href={primary.href}>{t(primary.fa)}</Link></div>
        </div>
      </div>
    </section>

    {/* sources marquee */}
    <section className="st-band dark st-logos" data-tone="dark">
      <p className="st-muted st-center" data-reveal>دیتا از منابع رسمی و صرافی‌های معتبر، با زمان و منبع کنار هر عدد</p>
      <div className="st-marquee" aria-label="منابع دیتا"><div>{[...SOURCES, ...SOURCES].map((s, i) => <span key={i}>{s}</span>)}</div></div>
      {qs.length > 0 && <div className="st-wrap st-ticker" data-reveal>{qs.map((q) => <Link key={q.s} href={`/symbols/${q.s}`} className="st-tick">
        <SymbolIcon symbol={q.s} name={q.fa} market={q.market} size={28} /><span><b>{q.fa}</b><span dir="ltr">{f(q.last, q.last < 100 ? 2 : q.dec)} <i className={q.ch >= 0 ? "up" : "down"}>{q.ch >= 0 ? "+" : ""}{f(q.ch, 2)}٪</i></span></span></Link>)}</div>}
      <div className="st-ctas st-center" data-reveal><Link className="st-btn ghost" href="/market">{t("دیده‌بان بازار ←")}</Link><Link className="st-btn solid" href={primary.href}>{t(primary.fa)}</Link></div>
    </section>

    {/* product bento */}
    <section className="st-band light" data-tone="light" id="features">
      <div className="st-wrap">
        <h2 className="st-h2" data-reveal><span>{t("ابزارهای حرفه‌ای،")}</span><span className="dim">{t("روی همه‌ی آن‌چه بازار می‌داند.")}</span></h2>
        <p className="st-p" data-reveal>فراتر از یک چارت: تابلو و کدال، جریان پول حقیقی، حباب سکه، صورت‌های مالی و هزاران نماد، همه در یک محیط که با شما هماهنگ می‌شود.</p>
        <div className="st-bento">
          <Link href="/chart/BTCUSDT" className="st-card span2" data-reveal>
            <span className="st-chip">چارت</span><h3>صدها اندیکاتور، ابزار رسم کامل</h3><p>چند چارت هم‌زمان، تایم‌فریم دلخواه، الگوهای کندلی و ذخیره‌ی چیدمان.</p>
            <div className="st-mock chart"><div className="st-mock-bar"><SymbolIcon symbol="BTCUSDT" size={18} /><b>BTCUSDT</b><span className="st-muted">۱ روز</span></div><Spark c={btc} w={520} h={120} /></div>
            <span className="st-more">ورود به چارت ←</span></Link>
          <Link href="/alerts" className="st-card" data-reveal>
            <span className="st-chip">هشدار</span><h3>لحظه‌ای که مهم است</h3><p>قیمت، اندیکاتور، خط روی چارت، کدال و پرتفوی.</p>
            <div className="st-mock list">{[["SEKKEH", "سکه امامی از ۹۰ میلیون عبور کرد", "پیامک"], ["FOOLAD", "اطلاعیه‌ی تازه در کدال", "بله"], ["BTCUSDT", "RSI زیر ۳۰ رفت", "تلگرام"]].map(([s, t, c]) =>
              <div key={s}><SymbolIcon symbol={s} size={20} /><span>{t}</span><i>{c}</i></div>)}</div>
            <span className="st-more">ساخت هشدار ←</span></Link>
          <Link href="/screener" className="st-card" data-reveal>
            <span className="st-chip">فیلتر</span><h3>بازار را غربال کنید</h3><p>بصری یا با کد، با اجرای تاریخی و کتابخانه‌ی فیلترهای آماده.</p>
            <div className="st-mock code" dir="ltr"><span className="k">pl</span> &gt; <span className="k">py</span> * 1.03 <span className="k">and</span><br /><span className="k">ct.Buy_I_Volume</span> / <span className="k">ct.Buy_CountI</span> &gt; 2 * …</div>
            <span className="st-more">اجرای فیلتر ←</span></Link>
          <Link href="/portfolio" className="st-card" data-reveal>
            <span className="st-chip">پرتفوی</span><h3>بازده واقعی، نه تخمینی</h3><p>بازده وزنی زمانی و پولی، ریسک، مقایسه با دلار، طلا و تورم.</p>
            <div className="st-mock donut"><svg viewBox="0 0 42 42" width="96" height="96"><circle cx="21" cy="21" r="15.9" fill="none" stroke="#e7e4dd" strokeWidth="6" />
              {[[40, "#2962ff", 0], [25, "#d4a72c", 40], [20, "#089981", 65], [15, "#f7931a", 85]].map(([p, c, o]) => <circle key={String(c)} cx="21" cy="21" r="15.9" fill="none" stroke={String(c)} strokeWidth="6" strokeDasharray={`${p} ${100 - Number(p)}`} strokeDashoffset={25 - Number(o)} />)}</svg>
              <ul><li><i style={{ background: "#2962ff" }} />سهام ۴۰٪</li><li><i style={{ background: "#d4a72c" }} />طلا ۲۵٪</li><li><i style={{ background: "#089981" }} />درآمد ثابت ۲۰٪</li><li><i style={{ background: "#f7931a" }} />رمزارز ۱۵٪</li></ul></div>
            <span className="st-more">ساخت پرتفوی ←</span></Link>
          <Link href="/script" className="st-card" data-reveal>
            <span className="st-chip">بک‌تست</span><h3>استراتژی را قبل از پول واقعی بیازمایید</h3><p>زبان اسکریپت ساده، بک‌تست با کارمزد واقعی بازار ایران، بهینه‌سازی و آزمون پیش‌رونده، و معامله‌ی کاغذی بدون ریسک.</p>
            <div className="st-mock stats">{[["بازده", "+۴۲٫۸٪", "up"], ["بیشترین افت", "−۱۱٫۲٪", "down"], ["نرخ برد", "۵۸٪", ""], ["ضریب سود", "۱٫۹", ""]].map(([k, v, c]) => <div key={k}><span>{k}</span><b className={c}>{v}</b></div>)}</div>
            <span className="st-more">نوشتن استراتژی ←</span></Link>
        </div>
      </div>
    </section>

    {/* markets */}
    <section className="st-band light alt" data-tone="light" id="markets">
      <div className="st-wrap st-split">
        <div data-reveal>
          <div className="st-eyebrow">{t("برای بازار ایران ساخته شده")}</div>
          <h2 className="st-h2"><span>{t("صف، حقیقی و حقوقی، حباب سکه —")}</span><span className="dim">{t("همان چیزی که بازار ایران لازم دارد.")}</span></h2>
          <p className="st-p">ساعت معاملات بورس، دامنه‌ی نوسان، تعطیلات رسمی، کارمزد کارگزاری و تاریخ شمسی همه در محاسبات هست. قیمت‌های بازار آزاد با منبع و زمان دقیق نمایش داده می‌شوند.</p>
          <div className="st-ctas"><Link className="st-btn dark" href="/market">{t("دیده‌بان بورس")}</Link><Link className="st-btn ghost-d" href="/symbols/SEKKEH">{t("صفحه‌ی سکه")}</Link></div>
        </div>
        <div className="st-tiles" data-reveal>{[["FOOLAD", "بورس و فرابورس", "/market"], ["SEKKEH", "طلا و سکه", "/symbols/SEKKEH"], ["USDIRT", "دلار و ارز", "/symbols/USDIRT"], ["BTCUSDT", "رمزارز", "/symbols/BTCUSDT"], ["XAUUSD", "انس و فلزات", "/symbols/XAUUSD"], ["TSE_FUNDS", "صندوق و اوراق", "/funds"]].map(([s, t, h]) =>
          <Link key={t} href={h} className="st-tile"><SymbolIcon symbol={s === "TSE_FUNDS" ? "FUND" : s} name={t} market={s === "FOOLAD" ? "stock" : undefined} size={36} /><b>{t}</b></Link>)}</div>
      </div>
    </section>

    {/* dark band: trust */}
    <section className="st-band dark" data-tone="dark">
      <div className="st-wrap">
        <h2 className="st-h2 st-center" data-reveal><span>{t("دیتای بیشتر، حدس کمتر.")}</span></h2>
        <p className="st-p st-center" data-reveal>هر عدد منبع و زمان دارد، هر تحلیل کارنامه‌ی واقعی دارد و حساب شما پشت چند لایه‌ی امنیتی است.</p>
        <div className="st-duo">
          <div className="st-dcard" data-reveal><h3>امنیت از روز اول</h3><p>ورود دومرحله‌ای، رمزگذاری داده‌ی پرتفوی و کلیدهای صرافی، و ثبت همه‌ی رویدادهای حساس. خروجی کامل پرتفوی فقط با تکرار رمز.</p>
            <ul className="st-checks"><li>ورود دومرحله‌ای (TOTP)</li><li>رمزگذاری داده‌ی حساس</li><li>کلید صرافی بدون دسترسی برداشت</li></ul></div>
          <div className="st-dcard" data-reveal><h3>جامعه‌ای با کارنامه</h3><p>تحلیل‌ها با قیمت لحظه‌ی انتشار ثبت و خودکار با بازار مقایسه می‌شوند؛ رتبه‌ی تحلیلگران بر پایه‌ی دقت واقعی است، نه شمار دنبال‌کننده.</p>
            <ul className="st-checks"><li>ثبت قیمت ورود توسط سرور</li><li>سابقه‌ی ویرایش ماندگار</li><li>منع سیگنال‌فروشی و تبلیغ کانال</li></ul></div>
        </div>
      </div>
    </section>

    {/* pricing */}
    <section className="st-band light" data-tone="light" id="pricing">
      <div className="st-wrap">
        <h2 className="st-h2 st-center" data-reveal><span>{t("قیمت‌ها")}</span></h2>
        <p className="st-p st-center" data-reveal>با نسخه‌ی رایگان شروع کنید؛ هر وقت لازم شد ارتقا دهید.{yearly?.discount ? ` خرید سالانه ${f(Math.round(yearly.discount * 100))}٪ تخفیف دارد.` : ""}</p>
        <div className="st-plans">{shown.map((p, i) => <div key={p.id} className={`st-plan ${i === Math.min(2, shown.length - 1) && shown.length > 2 ? "hl" : ""}`} data-reveal style={{ transitionDelay: `${i * 70}ms` }}>
          <h3>{p.fa}</h3>
          <div className="st-price">{p.monthlyToman ? <><b>{f(p.monthlyToman)}</b> تومان / ماه</> : <><b>۰</b> تومان، برای همیشه</>}</div>
          <ul>{p.perks.slice(0, 7).map((x) => <li key={x}>{x}</li>)}</ul>
          <Link className={`st-btn ${p.monthlyToman ? "dark" : "ghost-d"}`} href={u ? "/pricing" : `/register?next=${encodeURIComponent("/pricing")}`}>{t(p.monthlyToman ? "انتخاب" : "شروع رایگان")}</Link>
        </div>)}</div>
        <p className="st-center" style={{ marginTop: 18 }}><Link href="/pricing" className="st-link-d">مقایسه‌ی کامل اشتراک‌ها ←</Link></p>
      </div>
    </section>

    {faqs.length > 0 && <section className="st-band light alt" data-tone="light" id="faq">
      <div className="st-wrap st-narrow">
        <h2 className="st-h2 st-center" data-reveal><span>{t("پرسش‌های پرتکرار")}</span></h2>
        <div className="st-faq">{faqs.map((x) => <details key={x.q} data-reveal><summary>{x.q}</summary><p>{x.a}</p></details>)}</div>
        <p className="st-center"><Link href="/help" className="st-link-d">مرکز راهنما ←</Link></p>
      </div>
    </section>}

    <section className="st-band dark st-final" data-tone="dark">
      <div className="st-wrap st-center">
        <h2 className="st-h2" data-reveal><span>{t("همین حالا شروع کنید.")}</span><span className="dim">{t("رایگان، بدون کارت بانکی.")}</span></h2>
        <div className="st-ctas st-center" data-reveal><Link className="st-btn ghost" href="/chart/BTCUSDT">{t("دیدن چارت")}</Link><Link className="st-btn solid" href={primary.href}>{t(primary.fa)}</Link></div>
      </div>
    </section>
  </>;
}
