import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import LeadForm from "@/components/site/LeadForm";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/brokers");
export default function Page() {
  return <>
    <Hero art="brokers" eyebrow="اتصال کارگزاری" a="حساب کارگزاری را" b="به چارت وصل کنید." lead="کارگزاری‌ها و صرافی‌ها می‌توانند حساب مشتریان را به نماگر وصل کنند تا سفارش از روی چارت، سفارش شرطی و الگوریتمی ممکن شود."><div className="st-ctas"><a className="st-btn solid" href="#contact">درخواست همکاری</a></div></Hero>
    <Band title={<span>چه چیزی ارائه می‌دهیم</span>}><Cards items={[{ t: "سفارش از روی چارت", d: "خرید و فروش با کشیدن خط روی چارت، با پیش‌نمایش کارمزد و تأیید نهایی کاربر." },
  { t: "سفارش شرطی و الگوریتمی", d: "حد سود و ضرر، سفارش پله‌ای و تقسیم سفارش در زمان، با سقف‌های ایمنی برای هر حساب." },
  { t: "امنیت و انطباق", d: "کلید بدون دسترسی برداشت، رمزگذاری، ثبت کامل رویدادها و قطع سریع از سمت کارگزار." }]} /></Band>
    <Band alt id="contact" title={<span>درخواست اتصال</span>}><div style={{ maxWidth: 720 }}><LeadForm kind="broker" placeholder="نام کارگزاری یا صرافی، نوع API و تعداد تقریبی مشتریان…" /></div></Band>
  </>;
}
