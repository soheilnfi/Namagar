import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import { db } from "@/lib/server/db";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/about");
export const dynamic = "force-dynamic";
export default async function Page() {
  await syncInstruments();
  const [ideas, scripts] = await Promise.all([db.query("SELECT count(*)::int n FROM ideas WHERE NOT hidden AND deleted_at IS NULL").then((r) => r.rows[0].n).catch(() => 0), db.query("SELECT count(*)::int n FROM listings WHERE NOT hidden").then((r) => r.rows[0].n).catch(() => 0)]);
  const n = (x: number) => x.toLocaleString("fa-IR");
  return <>
    <Hero art="about" eyebrow="درباره‌ی ما" a="ما ابزاری می‌سازیم" b="که خودمان برای بازار ایران کم داشتیم." lead="نماگر از یک نیاز ساده شروع شد: دیدن بورس، طلا، ارز و رمزارز در یک‌جا، با دیتای دقیق، رابط فارسی و ابزارهایی هم‌سطح پلتفرم‌های جهانی — بدون این‌که هر عدد را از ده سایت جمع کنیم." />
    <Band title={<><span>آن‌چه به آن پایبندیم</span></>}>
      <Cards items={[
        { t: "تازگی دیتا روشن است", d: "زمان به‌روزرسانی قیمت‌ها نوشته می‌شود. اگر دیتایی تأخیر دارد یا پایان روز است، همان را می‌گوییم." },
        { t: "ابزار، نه توصیه", d: "نماگر سیگنال خرید و فروش نمی‌فروشد و پیش‌بینی قیمت نمی‌کند. کار ما ساختن ابزار برای تصمیم خود شماست." },
        { t: "امنیت پیش از سرعت", d: "ورود دومرحله‌ای، رمزگذاری داده‌ی حساس و ثبت رویدادهای مهم از روز اول در محصول بوده است." },
        { t: "فارسی، از پایه", d: "تاریخ شمسی، اعداد فارسی، قواعد بازار ایران (دامنه‌ی نوسان، صف، کارمزد) و پشتیبانی فارسی." },
        { t: "کارنامه‌ی شفاف", d: "تحلیل‌های کاربران با قیمت لحظه‌ی انتشار ثبت می‌شوند و نتیجه‌شان خودکار سنجیده می‌شود." },
        { t: "حریم خصوصی", d: "پرتفوی شما فقط برای خودتان است؛ نمایش عمومی فقط درصدی و فقط با انتخاب خودتان." },
      ]} />
    </Band>
    <Band tone="dark" title={<span>نماگر امروز</span>}>
      <div className="st-grid3">{[[n(INSTRUMENTS.length), "نماد منتخب، به‌علاوه‌ی همه‌ی سهام بورس و فرابورس"], [n(ideas), "تحلیل منتشرشده با کارنامه"], [n(scripts), "اسکریپت و اندیکاتور در بازارچه"]].map(([v, t]) =>
        <div key={t} className="st-dcard" data-reveal><b style={{ fontSize: 40 }}>{v}</b><p>{t}</p></div>)}</div>
    </Band>
    <Band alt title={<span>با ما در تماس باشید</span>} sub="برای همکاری، رسانه یا هر پرسشی:">
      <div className="st-ctas"><Link className="st-btn dark" href="/support">پشتیبانی</Link><Link className="st-btn ghost-d" href="/business">همکاری تجاری</Link><Link className="st-btn ghost-d" href="/careers">فرصت‌های شغلی</Link></div>
    </Band>
  </>;
}
