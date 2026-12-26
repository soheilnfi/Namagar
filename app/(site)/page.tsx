// Public website home: hero, data sources, product bento, markets, security, pricing, FAQ, final call to action.
// Prices and plans come from the platform itself (admin panel); nothing here is hard-coded marketing data.
import { Icon } from "@/components/icons";
import Link from "next/link";
import RichText from "@/components/social/RichText";
import { brand } from "@/lib/brand";
import SymbolIcon from "@/components/SymbolIcon";
import HeroCanvas from "@/components/site/HeroCanvas";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { getSetting } from "@/lib/server/settings";
import { freeForAll } from "@/lib/billing/server";
import { publicFaqs } from "@/lib/server/faqs";
import { getPlans, periods } from "@/lib/billing/catalog";
import { getQuote, getSeries } from "@/lib/market/registry";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { findInstrument } from "@/lib/market/instruments";
import { siteUrl } from "@/lib/server/site";
import { orgLd, websiteLd } from "@/lib/learn/seo";
import JsonLd from "@/components/learn/JsonLd";
import { pageMeta } from "@/lib/server/pageMeta";

export const dynamic = "force-dynamic";
export const generateMetadata = () => pageMeta("/");
const TICKER = ["USDTIRT", "USDIRT", "GERAM18", "SEKKEH", "XAUUSD", "BTCUSDT", "ETHUSDT", "EURIRT"];
const COVERED = ["بورس تهران", "فرابورس", "کدال", "صندوق‌ها", "اختیار معامله", "رمزارز", "طلا و سکه", "دلار و ارزها"];
const f = (n: number, d = 0) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: d }).format(n);

function Spark({ c, w = 260, h = 70 }: { c: number[]; w?: number; h?: number }) {
  if (c.length < 2) return null; const hi = Math.max(...c), lo = Math.min(...c), s = hi - lo || 1; const up = c[c.length - 1] >= c[0];
  const d = c.map((v, i) => `${i ? "L" : "M"}${((i / (c.length - 1)) * w).toFixed(1)},${(h - ((v - lo) / s) * (h - 6) - 3).toFixed(1)}`).join("");
  return <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" aria-hidden><path d={`${d}L${w},${h}L0,${h}Z`} fill={up ? "rgba(8,153,129,.14)" : "rgba(242,54,69,.14)"} /><path d={d} fill="none" stroke={up ? "#089981" : "#f23645"} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>;
}

// what the pricing band lists while everything is free
const OPEN: [string, string[]][] = [
  ["چارت و بازار", ["همه‌ی اندیکاتورها و ابزارهای رسم", "چند چارت و بازپخش", "دیده‌بان، صندوق‌ها، آپشن و کدال"]],
  ["هشدار و فیلتر", ["هشدار با همه‌ی کانال‌ها", "فیلتر چندشرطی و فیلتر با کد", "اجرای فیلتر روی گذشته"]],
  ["اسکریپت و آزمون", ["بک‌تست و بهینه‌سازی", "آزمون پیش‌رونده", "معامله‌ی کاغذی و ربات کاغذی"]],
  ["پرتفوی، دستیار و API", ["چند پرتفوی با بازده و ریسک", "دستیار هوش مصنوعی", "کلید API برای توسعه‌دهندگان"]],
];

export default async function Home() {
  await syncInstruments();
  const [open, u, site, plans, per, faqs, quotes, btc] = await Promise.all([
    freeForAll(), currentUser(), getSetting("site"), getPlans(), periods(),
    publicFaqs("position").then((r) => r.slice(0, 6)).catch(() => []),
    Promise.all(TICKER.map(async (s) => { const q = await getQuote(s).catch(() => null); const i = findInstrument(s); return q && i ? { s, fa: i.nameFa.split(/[(/]/)[0].trim(), last: q.last, ch: q.changePct, dec: i.decimals, market: i.market } : null; })),
    getSeries("BTCUSDT", "1D", 90).then((x) => x.candles.map((k) => k.c)).catch(() => [] as number[]),
  ]);
  const name = site.name || brand.name;
  const shown = plans.filter((p) => p.active !== false && p.public !== false);
  const yearly = per.find((x) => x.months === 12);
  const qs = quotes.filter(Boolean) as NonNullable<(typeof quotes)[number]>[];
  const primary = u ? { href: "/market", fa: "ورود به پنل" } : { href: "/register", fa: "شروع رایگان" };
  const base = await siteUrl();
  return <>
    <JsonLd data={[orgLd(base), websiteLd(base)]} />
    {/* hero */}
    <section className="st-hero" data-tone="dark">
      <HeroCanvas />
      <div className="st-wrap st-hero-in">
        <div className="st-hero-txt">
          <h1 className="st-h1" data-reveal><span>همه‌ی بازارها، یک نما.</span><span className="dim">تصمیم بهتر، سریع‌تر.</span></h1>
          <p className="st-lead" data-reveal>{name} بورس تهران، طلا و سکه، ارز و رمزارز را <b>در یک‌جا</b> می‌آورد: چارت حرفه‌ای، تابلوخوانی، فیلتر، هشدار، پرتفوی و بک‌تست — فارسی، دقیق و با زمان روشن برای هر عدد.</p>
          <div className="st-ctas" data-reveal><Link className="st-btn ghost" href="/chart/BTCUSDT">دیدن چارت</Link><Link className="st-btn solid" href={primary.href}>{primary.fa}</Link></div>
        </div>
      </div>
    </section>

    {/* sources marquee */}
    <section className="st-band dark st-logos" data-tone="dark">
      <p className="st-muted st-center" data-reveal>همه‌ی بازارها در یک‌جا، با زمان به‌روزرسانی</p>
      <div className="st-marquee" aria-label="بازارها"><div>{[...COVERED, ...COVERED].map((s, i) => <span key={i}>{s}</span>)}</div></div>
      {qs.length > 0 && <div className="st-wrap st-ticker" data-reveal>{qs.map((q) => <Link key={q.s} href={`/symbols/${q.s}`} className="st-tick">
        <SymbolIcon symbol={q.s} name={q.fa} market={q.market} size={28} /><span><b>{q.fa}</b><span dir="ltr">{f(q.last, q.last < 100 ? 2 : q.dec)} <i className={q.ch >= 0 ? "up" : "down"}>{q.ch >= 0 ? "+" : ""}{f(q.ch, 2)}٪</i></span></span></Link>)}</div>}
      <div className="st-ctas st-center" data-reveal><Link className="st-btn ghost" href="/market">دیده‌بان بازار <Icon n="left" size={15} /></Link><Link className="st-btn solid" href={primary.href}>{primary.fa}</Link></div>
    </section>

    {/* product bento */}
    <section className="st-band light" data-tone="light" id="features">
      <div className="st-wrap">
        <h2 className="st-h2" data-reveal><span>ابزارهای حرفه‌ای،</span><span className="dim">روی همه‌ی آن‌چه بازار می‌داند.</span></h2>
        <p className="st-p" data-reveal>فراتر از یک چارت: تابلو و کدال، جریان پول حقیقی، حباب سکه، صورت‌های مالی و هزاران نماد، همه در یک محیط که با شما هماهنگ می‌شود.</p>
        <div className="st-bento">
          <Link href="/chart/BTCUSDT" className="st-card span2" data-reveal>
            <span className="st-chip">چارت</span><h3>صدها اندیکاتور، ابزار رسم کامل</h3><p>چند چارت هم‌زمان، تایم‌فریم دلخواه، الگوهای کندلی و ذخیره‌ی چیدمان.</p>
            <div className="st-mock chart"><div className="st-mock-bar"><SymbolIcon symbol="BTCUSDT" size={18} /><b>BTCUSDT</b><span className="st-muted">۱ روز</span></div><Spark c={btc} w={520} h={120} /></div>
            <span className="st-more">ورود به چارت <Icon n="left" size={15} /></span></Link>
          <Link href="/alerts" className="st-card" data-reveal>
            <span className="st-chip">هشدار</span><h3>لحظه‌ای که مهم است</h3><p>قیمت، اندیکاتور، خط روی چارت، کدال و پرتفوی.</p>
            <div className="st-mock list">{[["SEKKEH", "سکه امامی از ۹۰ میلیون عبور کرد", "پیامک"], ["FOOLAD", "اطلاعیه‌ی تازه در کدال", "بله"], ["BTCUSDT", "RSI زیر ۳۰ رفت", "تلگرام"]].map(([s, t, c]) =>
              <div key={s}><SymbolIcon symbol={s} size={20} /><span>{t}</span><i>{c}</i></div>)}</div>
            <span className="st-more">ساخت هشدار <Icon n="left" size={15} /></span></Link>
          <Link href="/screener" className="st-card" data-reveal>
            <span className="st-chip">فیلتر</span><h3>بازار را غربال کنید</h3><p>بصری یا با کد، با اجرای تاریخی و کتابخانه‌ی فیلترهای آماده.</p>
            <div className="st-mock code" dir="ltr"><span className="k">pl</span> &gt; <span className="k">py</span> * 1.03 <span className="k">and</span><br /><span className="k">ct.Buy_I_Volume</span> / <span className="k">ct.Buy_CountI</span> &gt; 2 * …</div>
            <span className="st-more">اجرای فیلتر <Icon n="left" size={15} /></span></Link>
          <Link href="/portfolio" className="st-card" data-reveal>
            <span className="st-chip">پرتفوی</span><h3>بازده واقعی، نه تخمینی</h3><p>بازده وزنی زمانی و پولی، ریسک، مقایسه با دلار، طلا و تورم.</p>
            <div className="st-mock donut"><svg viewBox="0 0 42 42" width="96" height="96"><circle cx="21" cy="21" r="15.9" fill="none" stroke="#e7e4dd" strokeWidth="6" />
              {[[40, "#2962ff", 0], [25, "#d4a72c", 40], [20, "#089981", 65], [15, "#f7931a", 85]].map(([p, c, o]) => <circle key={String(c)} cx="21" cy="21" r="15.9" fill="none" stroke={String(c)} strokeWidth="6" strokeDasharray={`${p} ${100 - Number(p)}`} strokeDashoffset={25 - Number(o)} />)}</svg>
              <ul><li><i style={{ background: "#2962ff" }} />سهام ۴۰٪</li><li><i style={{ background: "#d4a72c" }} />طلا ۲۵٪</li><li><i style={{ background: "#089981" }} />درآمد ثابت ۲۰٪</li><li><i style={{ background: "#f7931a" }} />رمزارز ۱۵٪</li></ul></div>
            <span className="st-more">ساخت پرتفوی <Icon n="left" size={15} /></span></Link>
          <Link href="/script" className="st-card" data-reveal>
            <span className="st-chip">بک‌تست</span><h3>استراتژی را قبل از پول واقعی بیازمایید</h3><p>زبان اسکریپت ساده، بک‌تست با کارمزد واقعی بازار ایران، بهینه‌سازی و آزمون پیش‌رونده، و معامله‌ی کاغذی بدون ریسک.</p>
            <div className="st-mock stats">{[["بازده", "+۴۲٫۸٪", "up"], ["بیشترین افت", "−۱۱٫۲٪", "down"], ["نرخ برد", "۵۸٪", ""], ["ضریب سود", "۱٫۹", ""]].map(([k, v, c]) => <div key={k}><span>{k}</span><b className={c}>{v}</b></div>)}</div>
            <span className="st-more">نوشتن استراتژی <Icon n="left" size={15} /></span></Link>
        </div>
      </div>
    </section>

    {/* markets */}
    <section className="st-band light alt" data-tone="light" id="markets">
      <div className="st-wrap st-split">
        <div data-reveal>
          <div className="st-eyebrow">برای بازار ایران ساخته شده</div>
          <h2 className="st-h2"><span>صف، حقیقی و حقوقی، حباب سکه —</span><span className="dim">همان چیزی که بازار ایران لازم دارد.</span></h2>
          <p className="st-p">ساعت معاملات بورس، دامنه‌ی نوسان، تعطیلات رسمی، کارمزد کارگزاری و تاریخ شمسی همه در محاسبات هست. قیمت‌های بازار آزاد با زمان دقیق نمایش داده می‌شوند.</p>
          <div className="st-ctas"><Link className="st-btn dark" href="/market">دیده‌بان بورس</Link><Link className="st-btn ghost-d" href="/symbols/SEKKEH">صفحه‌ی سکه</Link></div>
        </div>
        <div className="st-tiles" data-reveal>{[["FOOLAD", "بورس و فرابورس", "/market"], ["SEKKEH", "طلا و سکه", "/symbols/SEKKEH"], ["USDIRT", "دلار و ارز", "/symbols/USDIRT"], ["BTCUSDT", "رمزارز", "/symbols/BTCUSDT"], ["XAUUSD", "انس و فلزات", "/symbols/XAUUSD"], ["TSE_FUNDS", "صندوق و اوراق", "/funds"]].map(([s, t, h]) =>
          <Link key={t} href={h} className="st-tile"><SymbolIcon symbol={s === "TSE_FUNDS" ? "FUND" : s} name={t} market={s === "FOOLAD" ? "stock" : undefined} size={36} /><b>{t}</b></Link>)}</div>
      </div>
    </section>

    {/* dark band: trust */}
    <section className="st-band dark" data-tone="dark">
      <div className="st-wrap">
        <h2 className="st-h2 st-center" data-reveal><span>دیتای بیشتر، حدس کمتر.</span></h2>
        <p className="st-p st-center" data-reveal>هر عدد زمان به‌روزرسانی دارد، هر تحلیل کارنامه‌ی واقعی دارد و حساب شما پشت چند لایه‌ی امنیتی است.</p>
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
        {open ? <>
          <h2 className="st-h2 st-center" data-reveal><span>همه‌چیز، برای همه، رایگان.</span></h2>
          <p className="st-p st-center" data-reveal>فعلاً همه‌ی امکانات {name} بدون اشتراک و بدون کارت بانکی باز است.</p>
          <div className="st-plans">{OPEN.map(([t, items], i) => <div key={t} className="st-plan" data-reveal style={{ transitionDelay: `${i * 70}ms` }}><h3>{t}</h3><ul>{items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}</div>
          <div className="st-ctas st-center" data-reveal style={{ marginTop: 24 }}><Link className="st-btn dark" href={primary.href}>{primary.fa}</Link></div>
          <p className="st-center" style={{ marginTop: 18 }}><Link href="/pricing" className="st-link-d">فهرست کامل امکانات <Icon n="left" size={15} /></Link></p>
        </> : <>
        <h2 className="st-h2 st-center" data-reveal><span>قیمت‌ها</span></h2>
        <p className="st-p st-center" data-reveal>با نسخه‌ی رایگان شروع کنید؛ هر وقت لازم شد ارتقا دهید.{yearly?.discount ? ` خرید سالانه ${f(Math.round(yearly.discount * 100))}٪ تخفیف دارد.` : ""}</p>
        <div className="st-plans">{shown.map((p, i) => <div key={p.id} className={`st-plan ${i === Math.min(2, shown.length - 1) && shown.length > 2 ? "hl" : ""}`} data-reveal style={{ transitionDelay: `${i * 70}ms` }}>
          <h3>{p.fa}</h3>
          <div className="st-price">{p.monthlyToman ? <><b>{f(p.monthlyToman)}</b> تومان / ماه</> : <><b>۰</b> تومان، برای همیشه</>}</div>
          <ul>{p.perks.slice(0, 7).map((x) => <li key={x}>{x}</li>)}</ul>
          <Link className={`st-btn ${p.monthlyToman ? "dark" : "ghost-d"}`} href={u ? "/pricing" : `/register?next=${encodeURIComponent("/pricing")}`}>{p.monthlyToman ? "انتخاب" : "شروع رایگان"}</Link>
        </div>)}</div>
        <p className="st-center" style={{ marginTop: 18 }}><Link href="/pricing" className="st-link-d">مقایسه‌ی کامل اشتراک‌ها <Icon n="left" size={15} /></Link></p>
        </>}
      </div>
    </section>

    {faqs.length > 0 && <section className="st-band light alt" data-tone="light" id="faq">
      <div className="st-wrap st-narrow">
        <h2 className="st-h2 st-center" data-reveal><span>پرسش‌های پرتکرار</span></h2>
        <div className="st-faq">{faqs.map((x) => <details key={x.q} data-reveal><summary>{x.q}</summary><RichText text={x.a} /></details>)}</div>
        <p className="st-center"><Link href="/help" className="st-link-d">مرکز راهنما <Icon n="left" size={15} /></Link></p>
      </div>
    </section>}

    <section className="st-band dark st-final" data-tone="dark">
      <div className="st-wrap st-center">
        <h2 className="st-h2" data-reveal><span>همین حالا شروع کنید.</span><span className="dim">رایگان، بدون کارت بانکی.</span></h2>
        <div className="st-ctas st-center" data-reveal><Link className="st-btn ghost" href="/chart/BTCUSDT">دیدن چارت</Link><Link className="st-btn solid" href={primary.href}>{primary.fa}</Link></div>
      </div>
    </section>
  </>;
}
