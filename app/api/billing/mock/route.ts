import { NextRequest, NextResponse } from "next/server";
import { mockMode } from "@/lib/billing/zarinpal";

// Development-only stand-in for the gateway page. Disabled in production and when a merchant id is set.
export async function GET(req: NextRequest) {
  if (!mockMode()) return new NextResponse("not found", { status: 404 });
  const a = req.nextUrl.searchParams.get("authority") || "";
  const html = `<!DOCTYPE html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>درگاه آزمایشی</title>
<body style="font-family:system-ui;background:#131722;color:#d1d4dc;display:grid;place-items:center;min-height:100vh;margin:0">
<div style="text-align:center"><h2>درگاه پرداخت آزمایشی</h2><p>این صفحه فقط در محیط توسعه است. پولی جابه‌جا نمی‌شود.</p>
<a href="/api/billing/callback?Authority=${encodeURIComponent(a)}&Status=OK" style="background:#089981;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">پرداخت موفق</a>
&nbsp;<a href="/api/billing/callback?Authority=${encodeURIComponent(a)}&Status=NOK" style="background:#f23645;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">انصراف</a></div></body></html>`;
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
