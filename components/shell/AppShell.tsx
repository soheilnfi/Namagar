import Link from "next/link";
import { currentUser } from "@/lib/server/auth";
import ShellClient from "./ShellClient";

export const NAV = [
  { href: "/chart/BTCUSDT", fa: "چارت" },
  { href: "/market", fa: "دیده‌بان" },
  { href: "/funds", fa: "صندوق و اوراق" },
  { href: "/options", fa: "آپشن" },
  { href: "/codal", fa: "کدال" },
  { href: "/tools/gold", fa: "طلا و سکه" },
  { href: "/tools/crypto", fa: "رمزارز و تتر" },
  { href: "/screener", fa: "فیلتر" },
  { href: "/script", fa: "اسکریپت و بک‌تست" },
  { href: "/paper", fa: "معامله‌ی کاغذی" },
  { href: "/assistant", fa: "دستیار" },
  { href: "/portfolio", fa: "پرتفوی" },
  { href: "/alerts", fa: "هشدارها" },
  { href: "/pricing", fa: "اشتراک" },
  { href: "/developers", fa: "API" },
];

export default async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  return (
    <div className="shell">
      <header className="shell-top">
        <Link href="/" className="brand" style={{ color: "var(--text)" }}>نماگر</Link>
        <ShellClient nav={NAV} user={user ? { displayName: user.displayName } : null} />
      </header>
      <main className="shell-main">{children}</main>
      <footer className="shell-foot">نماگر ابزار تحلیل است و هیچ عدد یا نمودار آن توصیه‌ی خرید یا فروش نیست. قیمت‌های بازار آزاد برآوردی‌اند.</footer>
    </div>
  );
}
