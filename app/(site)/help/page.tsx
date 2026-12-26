import Link from "next/link";
import RichText from "@/components/social/RichText";
import { Hero, Band, Cards } from "@/components/site/Page";
import { db } from "@/lib/server/db";
import HelpSearch from "@/components/site/HelpSearch";
import { freeForAll } from "@/lib/billing/server";
import { publicFaqs } from "@/lib/server/faqs";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/help");
export const dynamic = "force-dynamic";
export default async function Page() {
  const [free, faqs, arts] = await Promise.all([freeForAll(), publicFaqs().catch(() => []),
    db.query("SELECT slug, title, summary FROM articles WHERE status='published' ORDER BY views DESC LIMIT 6").then((r) => r.rows as { slug: string; title: string; summary: string }[]).catch(() => [])]);
  return <>
    <Hero art="help" eyebrow="مرکز راهنما" a="چطور می‌توانیم" b="کمک کنیم؟"><HelpSearch faqs={faqs} /></Hero>
    <Band title={<span>راهنمای شروع</span>}><Cards items={[
      { t: "چارت و اندیکاتورها", d: "افزودن اندیکاتور، رسم خط، ذخیره‌ی چیدمان و چند چارت هم‌زمان.", href: "/chart/BTCUSDT" },
      { t: "هشدارها", d: "ساخت هشدار قیمت، اندیکاتور و خط روی چارت، و وصل کردن پیامک و پیام‌رسان‌ها.", href: "/alerts" },
      { t: "پرتفوی", d: "ثبت معامله، ورود فایل کارگزاری، سود نقدی و افزایش سرمایه.", href: "/portfolio" },
      { t: "فیلتر بازار", d: "ساخت فیلتر بصری یا با کد و اجرای آن روی گذشته.", href: "/screener" },
      free ? { t: "همه‌چیز رایگان است", d: "فهرست امکانات باز و سقف‌های فنی.", href: "/pricing" } : { t: "اشتراک و پرداخت", d: "مقایسه‌ی پلن‌ها، تمدید و فاکتور.", href: "/pricing" },
      { t: "امنیت حساب", d: "ورود دومرحله‌ای، نشست‌ها و رمز عبور.", href: "/account" }]} /></Band>
    {faqs.length > 0 && <Band alt title={<span>همه‌ی پرسش‌ها</span>}>
      {[...new Set(faqs.map((f) => f.category))].map((c) => <div key={c} style={{ marginBottom: 30 }}><div className="st-eyebrow" style={{ padding: "0 0 6px" }}>{c}</div>
        <div className="st-faq">{faqs.filter((f) => f.category === c).map((f) => <details key={f.q} id={encodeURIComponent(f.q)}><summary>{f.q}</summary><RichText text={f.a} /></details>)}</div></div>)}</Band>}
    {arts.length > 0 && <Band title={<span>مقاله‌های آموزشی</span>}><Cards items={arts.map((a) => ({ t: a.title, d: a.summary, href: `/learn/${a.slug}` }))} /></Band>}
    <Band tone="dark" title={<span>جوابتان را پیدا نکردید؟</span>} sub="تیکت پشتیبانی بفرستید؛ معمولاً همان روز پاسخ می‌دهیم."><Link className="st-btn solid" href="/support">ارسال تیکت</Link></Band>
  </>;
}
