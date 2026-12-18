import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "نماگر — چارت و تحلیل بازارهای مالی",
  description: "چارت، اندیکاتور و ابزار رسم برای رمزارز، طلا و ارز. ابزار تحلیل است، نه توصیه‌ی خرید و فروش.",
};
export const viewport: Viewport = { themeColor: "#131722", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" data-theme="dark">
      <head><link rel="preload" href="/fonts/IRANYekanXVF.ttf" as="font" type="font/ttf" crossOrigin="" /></head>
      <body>{children}</body>
    </html>
  );
}
