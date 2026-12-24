import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import LeadForm from "@/components/site/LeadForm";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/business");
export default function Page() {
  return <>
    <Hero art="business" eyebrow="برای کسب‌وکارها" a="زیرساخت تحلیل بازار،" b="با نام و ظاهر خودتان." lead="کارگزاری‌ها، صرافی‌ها، صندوق‌ها و رسانه‌های مالی می‌توانند چارت، دیتا، هشدار و ابزارهای نماگر را در محصول خود به کار ببرند.">
      <div className="st-ctas"><a className="st-btn solid" href="#contact">گفت‌وگو با ما</a><Link className="st-btn ghost" href="/developers">مستندات API</Link></div></Hero>
    <Band title={<span>راهکارها</span>}>
      <Cards items={[
        { chip: "سفیدبرچسب", t: "کل پلتفرم با برند شما", d: "نام، لوگو، رنگ، دامنه و بخش‌های دلخواه؛ با جداسازی کامل داده‌ی هر مشتری و نگه‌داشتن سلب مسئولیت تحلیلی." },
        { chip: "API", t: "دیتای بازار و حساب", d: "قیمت تاریخی و لحظه‌ای، تابلو، کدال و واچ‌لیست از طریق کلید API با سهمیه و دامنه‌ی دسترسی.", href: "/developers" },
        { chip: "ویجت", t: "چارت و نوار قیمت برای سایت", d: "ویجت‌های آماده که در قاب جدا اجرا می‌شوند و با فهرست دامنه‌های مجاز کنترل می‌شوند.", href: "/widgets" },
        { chip: "کارگزاری", t: "اتصال حساب معاملاتی", d: "سفارش از روی چارت، سفارش شرطی و الگوریتمی برای مشتریان کارگزاری شما.", href: "/brokers" },
        { chip: "آموزش", t: "ابزار برای کلاس و دوره", d: "حساب‌های آموزشی، معامله‌ی کاغذی و مسابقه برای دانشگاه‌ها و آموزشگاه‌ها.", href: "/education" },
        { chip: "رسانه", t: "محتوا و تبلیغات", d: "جایگاه‌های تبلیغاتی شفاف و منطبق با قواعد بازار سرمایه.", href: "/advertising" },
      ]} />
    </Band>
    <Band alt id="contact" title={<span>گفت‌وگو با تیم فروش</span>} sub="بگویید چه کاری می‌کنید و چه چیزی لازم دارید؛ ظرف یک روز کاری پاسخ می‌دهیم.">
      <div style={{ maxWidth: 720 }}><LeadForm kind="business" cta="ارسال درخواست" placeholder="مثلاً: کارگزاری هستیم و چارت و هشدار را برای مشتریان خودمان می‌خواهیم…" /></div>
    </Band>
  </>;
}
