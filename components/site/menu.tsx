// Website menu and logo (server-safe; used by the header and the footer).
import Link from "next/link";

export const SITE_MENU: { fa: string; cols: { title?: string; items: { href: string; fa: string; sub?: string }[] }[] }[] = [
  { fa: "محصول", cols: [{ title: "تحلیل", items: [
    { href: "/chart/BTCUSDT", fa: "چارت پیشرفته", sub: "صدها اندیکاتور و ابزار رسم" }, { href: "/screener", fa: "فیلتر بازار", sub: "بصری یا با کد" },
    { href: "/script", fa: "اسکریپت و بک‌تست", sub: "آزمون استراتژی روی گذشته" }, { href: "/assistant", fa: "دستیار هوش مصنوعی", sub: "پرسش فارسی درباره‌ی بازار" }] },
    { title: "پیگیری", items: [{ href: "/alerts", fa: "هشدارها", sub: "پیامک، ایمیل، بله، ایتا، تلگرام" }, { href: "/portfolio", fa: "پرتفوی و ژورنال", sub: "بازده واقعی و ریسک" },
      { href: "/paper", fa: "معامله‌ی کاغذی", sub: "تمرین بی‌ریسک" }, { href: "/trade", fa: "اتصال به صرافی", sub: "سفارش از روی چارت" }] }] },
  { fa: "بازارها", cols: [{ items: [{ href: "/market", fa: "بورس و فرابورس", sub: "دیده‌بان، نقشه‌ی بازار، جریان پول" }, { href: "/symbols/GERAM18", fa: "طلا و سکه", sub: "حباب سکه و صندوق‌های طلا" },
    { href: "/symbols/USDIRT", fa: "دلار و ارزها", sub: "بازار آزاد" }, { href: "/symbols/BTCUSDT", fa: "رمزارزها", sub: "صرافی‌های داخلی و جهانی" },
    { href: "/funds", fa: "صندوق‌ها و اوراق", sub: "درآمد ثابت، طلا، اهرمی" }, { href: "/options", fa: "اختیار معامله", sub: "زنجیره و استراتژی" }] }] },
  { fa: "منابع", cols: [{ items: [{ href: "/help", fa: "مرکز راهنما", sub: "پاسخ پرسش‌ها" }, { href: "/blog", fa: "وبلاگ و اخبار", sub: "تازه‌های نماگر" },
    { href: "/learn", fa: "آموزش", sub: "مقاله و واژه‌نامه" }, { href: "/ideas", fa: "تحلیل‌های کاربران", sub: "با کارنامه‌ی واقعی" }] },
    { title: "توسعه‌دهندگان", items: [{ href: "/widgets", fa: "ویجت‌ها", sub: "برای سایت شما" }, { href: "/developers", fa: "API و مستندات", sub: "دیتا، وب‌هوک، کلید" }, { href: "/downloads", fa: "دانلودها", sub: "وب‌اپ و ربات‌ها" }] }] },
  { fa: "شرکت", cols: [{ items: [{ href: "/about", fa: "درباره‌ی ما" }, { href: "/business", fa: "برای کسب‌وکارها" }, { href: "/careers", fa: "فرصت‌های شغلی" }, { href: "/media-kit", fa: "کیت رسانه" }, { href: "/accessibility", fa: "دسترس‌پذیری" }] },
    { title: "همکاری", items: [{ href: "/brokers", fa: "اتصال کارگزاری" }, { href: "/partners", fa: "برنامه‌ی همکاری در فروش" }, { href: "/education", fa: "برنامه‌ی آموزشی" }, { href: "/advertising", fa: "تبلیغات" }] }] },
];

export function Logo({ name }: { name: string }) {
  return <Link href="/" className="st-logo"><svg width="28" height="28" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="8" fill="currentColor" /><path d="M7 22l6-7 4 4 8-9" stroke="var(--st-bg)" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>{name}</Link>;
}

