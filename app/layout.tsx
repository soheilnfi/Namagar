import type { Metadata, Viewport } from "next";
import Dialogs from "@/components/ui/Dialog";
import Tooltips from "@/components/ui/Tooltips";
import "./globals.css";
import RegisterSW from "@/components/pwa/RegisterSW";
import { brand } from "@/lib/brand";

export const metadata: Metadata = {
  // absolute addresses for link previews and canonical links; set PUBLIC_URL in production
  metadataBase: new URL(process.env.PUBLIC_URL || "http://localhost:3300"),
  openGraph: { siteName: brand.name, locale: "fa_IR", type: "website" },
  title: `${brand.name} — ${brand.tagline}`,
  appleWebApp: { capable: true, title: brand.name, statusBarStyle: "black-translucent" },
  description: "چارت، اندیکاتور و ابزار رسم برای رمزارز، طلا و ارز. ابزار تحلیل است، نه توصیه‌ی خرید و فروش.",
};
export const viewport: Viewport = { themeColor: "#0f0f0f", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" data-theme="dark" suppressHydrationWarning>
      <head><link rel="icon" href={brand.icon} />
        <link rel="apple-touch-icon" href={brand.icon} />
        {brand.accent !== "#2962ff" && <style>{`:root,[data-theme]{--accent:${brand.accent};--accent-h:${brand.accentHover}}`}</style>}
        <link rel="stylesheet" href="/api/logos" />
        {/* apply the saved theme before first paint (no flash) */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=JSON.parse(localStorage.getItem("ng.prefs")||"{}").theme;if(t)document.documentElement.dataset.theme=t}catch(e){}` }} />
        <link rel="preload" href="/fonts/IRANYekanXVF.ttf" as="font" type="font/ttf" crossOrigin="" /></head>
      <body>{children}<RegisterSW /><Tooltips /><Dialogs /></body>
    </html>
  );
}
