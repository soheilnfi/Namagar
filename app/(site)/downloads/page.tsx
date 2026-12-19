import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
export const metadata = { title: "دانلودها | نماگر" };
export default function Page() {
  const tg = process.env.TELEGRAM_BOT_NAME, bale = process.env.BALE_BOT_NAME;
  return <>
    <Hero eyebrow="دانلودها" a="نماگر روی هر دستگاه،" b="بدون فروشگاه برنامه." lead="نماگر وب‌اپ نصب‌شدنی است: روی موبایل و دسکتاپ مثل یک برنامه نصب می‌شود، اعلان می‌فرستد و با اتصال ضعیف هم کار می‌کند." />
    <Band title={<span>نصب وب‌اپ</span>}><Cards items={[
      { chip: "اندروید", t: "Chrome یا Samsung Internet", d: "سایت را باز کنید، از منوی ⋮ گزینه‌ی «نصب برنامه» یا «افزودن به صفحه‌ی اصلی» را بزنید." },
      { chip: "آیفون و آیپد", t: "Safari", d: "دکمه‌ی اشتراک‌گذاری را بزنید و «Add to Home Screen» را انتخاب کنید. برای اعلان، iOS ۱۶٫۴ یا بالاتر لازم است." },
      { chip: "ویندوز، مک، لینوکس", t: "Chrome یا Edge", d: "روی آیکون نصب در نوار آدرس بزنید تا نماگر در پنجره‌ی جدا باز شود." }]} /></Band>
    <Band alt title={<span>ربات‌ها و دیگر راه‌ها</span>}><Cards items={[
      { chip: "بله", t: "ربات بله", d: bale ? <>قیمت سریع و هشدار در بله: <a href={`https://ble.ir/${bale}`}>@{bale}</a></> : "به‌زودی." },
      { chip: "تلگرام", t: "ربات تلگرام", d: tg ? <>قیمت سریع و هشدار در تلگرام: <a href={`https://t.me/${tg}`}>@{tg}</a></> : "به‌زودی." },
      { chip: "به‌زودی", t: "برنامه‌ی اندروید و افزونه‌ی مرورگر", d: "نسخه‌ی بومی اندروید با ویجت صفحه‌ی اصلی و افزونه‌ی مرورگر در برنامه‌ی ماست." }]} /></Band>
  </>;
}
