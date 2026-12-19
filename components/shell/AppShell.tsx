import Link from "next/link";
import { currentUser } from "@/lib/server/auth";
import ShellClient, { type NavGroup } from "./ShellClient";
import { brand } from "@/lib/brand";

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
    { href: "/learn", fa: "آموزش", sub: "مقاله‌ها و واژه‌نامه" },
    { href: "/rules", fa: "قواعد انتشار", sub: "چه چیزی مجاز نیست" },
  ] },
  { fa: "بیشتر", items: [
    { href: "/pricing", fa: "اشتراک", sub: "پلن‌ها و امکانات" },
    { href: "/developers", fa: "API برای توسعه‌دهندگان", sub: "کلید API و وب‌هوک" },
  ] },
];

export default async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <div className="shell">
      <header className="shell-top">
        <Link href="/" className="brand" style={{ color: "var(--text)" }}>{brand.logo ? <img src={brand.logo} alt="" width={26} height={26} /> : <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden><rect width="32" height="32" rx="8" fill="var(--accent)" /><path d="M7 22l6-7 4 4 8-9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>}{brand.name}</Link>
        <ShellClient nav={NAV.map((g) => ({ ...g, items: g.items.filter((i) => !brand.hidden.some((h) => i.href === h || i.href.startsWith(h + "/"))) })).filter((g) => g.items.length)} user={user ? { displayName: user.displayName } : null} />
      </header>
      <main className="shell-main">{children}</main>
      <footer className="shell-foot">{brand.name} ابزار تحلیل است و هیچ عدد یا نمودار آن توصیه‌ی خرید یا فروش نیست. قیمت‌های بازار آزاد برآوردی‌اند.
        {brand.operator && <div>ارائه‌دهنده: {brand.operator}{brand.support && <> · پشتیبانی: {brand.support}</>}</div>}
        {brand.poweredBy && <div className="muted">با فناوری نماگر</div>}</footer>
    </div>
  );
}
