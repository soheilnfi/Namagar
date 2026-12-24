import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import LeadForm from "@/components/site/LeadForm";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/advertising");
export default function Page() {
  return <>
    <Hero art="advertising" eyebrow="تبلیغات" a="مخاطب شما" b="این‌جا تصمیم می‌گیرد." lead="جایگاه‌های تبلیغاتی در نماگر برای کارگزاری‌ها، صندوق‌ها، صرافی‌های دارای مجوز و آموزشگاه‌ها."><div className="st-ctas"><a className="st-btn solid" href="#contact">درخواست همکاری</a></div></Hero>
    <Band title={<span>چه چیزی ارائه می‌دهیم</span>}><Cards items={[{ t: "بنر و معرفی محصول", d: "نمایش در بخش‌های مرتبط با هدف‌گیری بر اساس بازار و علاقه، بدون ردیابی بیرونی." },
  { t: "محتوای حمایت‌شده", d: "مقاله و وبینار با برچسب روشن «حمایت‌شده»." },
  { t: "قواعد روشن", d: "تبلیغ سیگنال‌فروشی، کانال‌های بیرونی، وعده‌ی سود تضمینی و نهادهای بدون مجوز پذیرفته نمی‌شود." }]} /></Band>
    <Band alt id="contact" title={<span>درخواست تبلیغ</span>}><div style={{ maxWidth: 720 }}><LeadForm kind="ads" placeholder="نام کسب‌وکار، شماره‌ی مجوز (اگر دارید) و بودجه‌ی تقریبی…" /></div></Band>
  </>;
}
