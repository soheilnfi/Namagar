import type { Metadata, Viewport } from "next";
import "./globals.css";
import RegisterSW from "@/components/pwa/RegisterSW";
import { brand } from "@/lib/brand";
import { getLang } from "@/lib/i18n/server";
import { dirOf } from "@/lib/i18n";
import { LangProvider } from "@/components/i18n/Lang";

export const metadata: Metadata = {
  title: `${brand.name} — ${brand.tagline}`,
  appleWebApp: { capable: true, title: brand.name, statusBarStyle: "black-translucent" },
  description: "چارت، اندیکاتور و ابزار رسم برای رمزارز، طلا و ارز. ابزار تحلیل است، نه توصیه‌ی خرید و فروش.",
};
export const viewport: Viewport = { themeColor: "#0f0f0f", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} dir={dirOf(lang)} data-theme="dark" suppressHydrationWarning>
      <head><link rel="icon" href={brand.icon} />
        <link rel="apple-touch-icon" href={brand.icon} />
        {brand.accent !== "#2962ff" && <style>{`:root,[data-theme]{--accent:${brand.accent};--accent-h:${brand.accentHover}}`}</style>}
        {/* apply the saved theme before first paint (no flash) */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=JSON.parse(localStorage.getItem("ng.prefs")||"{}").theme;if(t)document.documentElement.dataset.theme=t}catch(e){}` }} />
        <link rel="preload" href="/fonts/IRANYekanXVF.ttf" as="font" type="font/ttf" crossOrigin="" /></head>
      <body><LangProvider lang={lang}>{children}</LangProvider><RegisterSW /></body>
    </html>
  );
}
