import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/accessibility");
export default function Page() {
  return <>
    <Hero art="accessibility" eyebrow="دسترس‌پذیری" a="نماگر برای همه" b="قابل استفاده باشد." />
    <Band><div className="st-prose st-narrow" style={{ margin: 0 }} data-reveal>
      <h2>آن‌چه انجام داده‌ایم</h2>
      <ul><li>ناوبری کامل با صفحه‌کلید و میان‌بر جست‌وجو (Ctrl+K یا /).</li><li>برچسب‌های قابل خواندن برای صفحه‌خوان روی دکمه‌ها و نمادها.</li><li>تضاد رنگ کافی در پوسته‌های روشن و تیره.</li><li>احترام به تنظیم «کاهش حرکت» سیستم‌عامل: انیمیشن‌ها خاموش می‌شوند.</li><li>نمایش عدد کنار رنگ (صعود و نزول) تا رنگ تنها نشانه نباشد.</li></ul>
      <h2>در دست کار</h2>
      <ul><li>حالت ویژه‌ی کوررنگی برای چارت.</li><li>جدول‌های جایگزین برای نمودارها.</li></ul>
      <h2>گزارش مشکل</h2>
      <p>اگر بخشی از نماگر برای شما قابل استفاده نیست، از <a href="/support">پشتیبانی</a> به ما بگویید؛ این گزارش‌ها در اولویت بررسی‌اند.</p>
    </div></Band>
  </>;
}
