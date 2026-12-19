import Link from "next/link";
import { currentUser } from "@/lib/server/auth";
import ShellClient, { type NavGroup } from "./ShellClient";
import { brand } from "@/lib/brand";
import { db } from "@/lib/server/db";
import { activeBanners, getSetting } from "@/lib/server/settings";
import { FEATURE_PATHS, pathOff } from "@/lib/featurePaths";
import { staffMember } from "@/lib/server/admin";
import { userPlan } from "@/lib/billing/server";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import Banners from "./Banners";
import Rail from "./Rail";

export const NAV: NavGroup[] = [
  { fa: "محصولات", items: [
    { href: "/chart/BTCUSDT", fa: "چارت", sub: "چارت پیشرفته با اندیکاتور و ابزار رسم" },
    { href: "/screener", fa: "فیلتر", sub: "غربال سهم‌ها با شرط‌های دلخواه" },
    { href: "/script", fa: "اسکریپت و بک‌تست", sub: "نماگراسکریپت، آزمون گذشته و بهینه‌سازی" },
    { href: "/paper", fa: "معامله‌ی کاغذی", sub: "تمرین بی‌ریسک، ربات و مسابقه" },
    { href: "/trade", fa: "معامله", sub: "اتصال به صرافی، سفارش شرطی، الگوریتم و کپی" },
    { href: "/assistant", fa: "دستیار هوش مصنوعی", sub: "پرسش، خلاصه‌ی کدال، ساخت اسکریپت" },
    { href: "/portfolio", fa: "پرتفوی", sub: "دارایی‌ها و بازده" },
    { href: "/alerts", fa: "هشدارها", sub: "قیمت، اندیکاتور، اسکریپت" },
  ] },
  { fa: "بازارها", items: [
    { href: "/market", fa: "دیده‌بان بورس", sub: "نقشه‌ی بازار، صنایع، جریان پول" },
    { href: "/funds", fa: "صندوق و اوراق", sub: "صندوق‌های طلا و درآمد ثابت، بازده اوراق" },
    { href: "/options", fa: "آپشن", sub: "زنجیره‌ی قراردادها و استراتژی" },
    { href: "/codal", fa: "کدال", sub: "اطلاعیه‌ها و صورت‌های مالی" },
    { href: "/tools/gold", fa: "طلا و سکه", sub: "حباب سکه و دلار ضمنی" },
    { href: "/tools/crypto", fa: "رمزارز و تتر", sub: "مقایسه‌ی صرافی‌ها و پرمیوم تتر" },
  ] },
  { fa: "جامعه", items: [
    { href: "/ideas", fa: "تحلیل‌ها", sub: "تحلیل‌های کاربران با کارنامه‌ی واقعی" },
    { href: "/market-scripts", fa: "بازارچه‌ی اسکریپت", sub: "اندیکاتور و استراتژی آماده" },
    { href: "/messages", fa: "پیام‌ها", sub: "گفت‌وگوی خصوصی با تحلیلگران" },
    { href: "/room/BTCUSDT", fa: "گفت‌وگوی نمادها", sub: "اتاق زنده برای هر نماد" },
    { href: "/learn", fa: "آموزش", sub: "مقاله‌ها و واژه‌نامه" },
    { href: "/rules", fa: "قواعد انتشار", sub: "چه چیزی مجاز نیست" },
  ] },
  { fa: "بیشتر", items: [
    { href: "/help", fa: "مرکز راهنما", sub: "پاسخ پرسش‌ها" },
    { href: "/downloads", fa: "دانلودها", sub: "نصب وب‌اپ و ربات‌ها" },
    { href: "/business", fa: "برای کسب‌وکارها", sub: "سفیدبرچسب، API، ویجت" },
    { href: "/pricing", fa: "اشتراک", sub: "پلن‌ها و امکانات" },
    { href: "/news", fa: "اخبار", sub: "خبرهای بازار با برچسب نماد" },
    { href: "/calendar", fa: "تقویم اقتصادی", sub: "رویدادهای مهم پیش رو" },
    { href: "/widgets", fa: "همه‌ی ویجت‌ها", sub: "برای سایت شما" },
    { href: "/developers", fa: "API و مستندات", sub: "کلید API و وب‌هوک" },
    { href: "/brokers", fa: "اتصال کارگزاری", sub: "سفارش از روی چارت" },
    { href: "/partners", fa: "برنامه‌ی همکاری", sub: "دعوت دوستان، اشتراک هدیه" },
    { href: "/education", fa: "برنامه‌ی آموزشی", sub: "برای دانشگاه و مدرس" },
    { href: "/advertising", fa: "تبلیغات", sub: "جایگاه‌های تبلیغاتی" },
    { href: "/about", fa: "درباره‌ی ما", sub: "" },
    { href: "/blog", fa: "وبلاگ و اخبار نماگر", sub: "" },
    { href: "/careers", fa: "فرصت‌های شغلی", sub: "" },
    { href: "/media-kit", fa: "کیت رسانه", sub: "" },
    { href: "/accessibility", fa: "بیانیه‌ی دسترس‌پذیری", sub: "" },
  ] },
];

export default async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  await syncInstruments();
  const [features, maint, banners, pages, isStaff, plan, site] = await Promise.all([
    getSetting("features"), getSetting("maintenance"), activeBanners(),
    db.query("SELECT slug, title FROM pages WHERE published AND in_footer ORDER BY position, slug").then((r) => r.rows as { slug: string; title: string }[]).catch(() => []),
    user ? staffMember().then((x) => !!x) : false, user ? userPlan(user.id) : null, getSetting("site"),
  ]);
  const off = Object.entries(features).filter(([, on]) => !on).flatMap(([k]) => FEATURE_PATHS[k] ?? []);
  const paid = !!plan && !!plan.expiresAt;
  const shown = banners.filter((b) => b.audience === "all" || (b.audience === "guests" && !user) || (b.audience === "users" && !!user) || (b.audience === "free" && !!user && !paid) || (b.audience === "paid" && paid));
  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => !brand.hidden.some((h) => i.href === h || i.href.startsWith(h + "/")) && !pathOff(i.href.split("?")[0].replace(/\/[A-Z0-9_]+$/, ""), off)) })).filter((g) => g.items.length);
  return (
    <div className="shell">
      <header className="shell-top">
        <Link href="/market" className="brand" style={{ color: "var(--text)" }}>{brand.logo ? <img src={brand.logo} alt="" width={26} height={26} /> : <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="8" fill="var(--accent)" /><path d="M7 22l6-7 4 4 8-9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>}{brand.name}</Link>
        <ShellClient nav={nav} user={user ? { displayName: user.displayName, staff: isStaff } : null} />
      </header>
      <Banners items={[...(maint.enabled ? [{ id: "maintenance", text: maint.message, kind: "warn" as const, dismissible: false }] : []), ...shown]} />
      <main className="shell-main">{children}</main>
      <Rail nav={nav} user={!!user} />
      <footer className="shell-foot">
        <nav className="foot-links">{pages.map((p) => <Link key={p.slug} href={`/p/${p.slug}`}>{p.title}</Link>)}{features.support && <Link href="/support">پشتیبانی و سؤالات متداول</Link>}<Link href="/status">وضعیت سرویس</Link></nav>
        {site.disclaimer || `${brand.name} ابزار تحلیل است و هیچ عدد یا نمودار آن توصیه‌ی خرید یا فروش نیست.`} قیمت‌های بازار آزاد برآوردی‌اند.
        {brand.operator && <div>ارائه‌دهنده: {brand.operator}{brand.support && <> · پشتیبانی: {brand.support}</>}</div>}
        {brand.poweredBy && <div className="muted">با فناوری نماگر</div>}</footer>
    </div>
  );
}
