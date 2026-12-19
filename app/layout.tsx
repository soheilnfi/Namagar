import type { Metadata, Viewport } from "next";
import "./globals.css";
import RegisterSW from "@/components/pwa/RegisterSW";

export const metadata: Metadata = {
  title: "نماگر — چارت و تحلیل بازارهای مالی",
  appleWebApp: { capable: true, title: "نماگر", statusBarStyle: "black-translucent" },
  description: "چارت، اندیکاتور و ابزار رسم برای رمزارز، طلا و ارز. ابزار تحلیل است، نه توصیه‌ی خرید و فروش.",
};
export const viewport: Viewport = { themeColor: "#0f0f0f", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" data-theme="dark" suppressHydrationWarning>
      <head><link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/icon.svg" />
        {/* apply the saved theme before first paint (no flash) */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=JSON.parse(localStorage.getItem("ng.prefs")||"{}").theme;if(t)document.documentElement.dataset.theme=t}catch(e){}` }} />
        <link rel="preload" href="/fonts/IRANYekanXVF.ttf" as="font" type="font/ttf" crossOrigin="" /></head>
      <body>{children}<RegisterSW /></body>
    </html>
  );
}
