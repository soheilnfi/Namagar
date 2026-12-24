import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import { getSetting } from "@/lib/server/settings";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/partners");
export const dynamic = "force-dynamic";
export default async function Page() {
  const r = await getSetting("referral"); const days = r.rewardDays.toLocaleString("fa-IR");
  return <>
    <Hero art="partners" eyebrow="برنامه‌ی همکاری" a="دوستان‌تان را دعوت کنید،" b="اشتراک هدیه بگیرید." lead={r.enabled ? `به ازای هر دوستی که با لینک شما ثبت‌نام کند و اشتراک بخرد، ${days} روز اشتراک هدیه می‌گیرید.` : "برنامه‌ی معرفی دوستان فعلاً متوقف است."}>
      <div className="st-ctas"><Link className="st-btn solid" href="/account">دریافت لینک دعوت</Link></div></Hero>
    <Band title={<span>چطور کار می‌کند</span>}><Cards items={[
      { chip: "۱", t: "لینک اختصاصی", d: "از صفحه‌ی حساب، لینک دعوت خود را بردارید و با دوستان یا مخاطبان‌تان به اشتراک بگذارید." },
      { chip: "۲", t: "ثبت‌نام دوست", d: "دوست شما با لینک ثبت‌نام می‌کند و از همان ابتدا حساب رایگان دارد." },
      { chip: "۳", t: "هدیه", d: r.firstPaymentOnly ? `پس از اولین خرید اشتراک دوست‌تان، ${days} روز به اشتراک شما اضافه می‌شود.` : `با هر خرید اشتراک دوست‌تان، ${days} روز به اشتراک شما اضافه می‌شود.` }]} /></Band>
    <Band alt title={<span>برای تولیدکنندگان محتوا</span>} sub="اگر کانال، وبلاگ یا دوره‌ی آموزشی دارید، برای همکاری ویژه با ما صحبت کنید.">
      <Link className="st-btn dark" href="/business#contact">تماس با ما</Link></Band>
  </>;
}
