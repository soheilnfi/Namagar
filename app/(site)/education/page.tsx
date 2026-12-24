import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import LeadForm from "@/components/site/LeadForm";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/education");
export default function Page() {
  return <>
    <Hero art="education" eyebrow="برنامه‌ی آموزشی" a="کلاس بازار سرمایه،" b="با ابزار واقعی." lead="برای دانشگاه‌ها، آموزشگاه‌ها و مدرسان: حساب‌های آموزشی، معامله‌ی کاغذی، مسابقه‌ی کلاسی و انتشار دوره."><div className="st-ctas"><a className="st-btn solid" href="#contact">درخواست همکاری</a></div></Hero>
    <Band title={<span>چه چیزی ارائه می‌دهیم</span>}><Cards items={[{ t: "حساب آموزشی", d: "دسترسی گروهی برای دانشجویان با تخفیف آموزشی و مدیریت از یک پنل." },
  { t: "مسابقه و معامله‌ی کاغذی", d: "تمرین بی‌ریسک با قواعد واقعی بازار ایران و جدول رتبه‌بندی کلاس." },
  { t: "انتشار دوره و مقاله", d: "مدرسان می‌توانند مقاله و دوره منتشر کنند و در بازارچه‌ی اسکریپت اندیکاتور بفروشند." }]} /></Band>
    <Band alt id="contact" title={<span>درخواست همکاری آموزشی</span>}><div style={{ maxWidth: 720 }}><LeadForm kind="education" placeholder="نام مؤسسه، تعداد دانشجو و دوره‌ای که برگزار می‌کنید…" /></div></Band>
  </>;
}
