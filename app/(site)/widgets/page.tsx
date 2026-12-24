import { Icon } from "@/components/icons";
import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/widgets");
export default function Page() {
  const W = [{ t: "چارت", d: "کندل، خطی یا ناحیه‌ای؛ تایم‌فریم دلخواه، تیره یا روشن.", src: "/embed/chart/BTCUSDT?tf=1D&type=area&theme=light", h: 300 },
    { t: "کارت قیمت", d: "قیمت، تغییر و نمودار ۳۰ روزه‌ی یک نماد.", src: "/embed/quote/GERAM18?theme=light", h: 170 },
    { t: "نوار قیمت", d: "چند نماد در یک نوار باریک؛ مناسب سربرگ سایت.", src: "/embed/ticker?symbols=USDTIRT,USDIRT,GERAM18,SEKKEH,BTCUSDT&theme=light", h: 48 }];
  return <>
    <Hero art="widgets" eyebrow="ویجت‌ها" a="دیتای زنده‌ی بازار" b="روی سایت خودتان." lead="ویجت‌های رایگان نماگر را با یک خط کد در سایت، وبلاگ یا رسانه‌ی خود بگذارید. قیمت‌ها خودکار تازه می‌شوند.">
      <div className="st-ctas"><Link className="st-btn solid" href="/developers">ساخت کد ویجت</Link></div></Hero>
    <Band title={<span>همه‌ی ویجت‌ها</span>}>
      <div className="st-grid2" style={{ gridTemplateColumns: "1fr" }}>{W.map((x) => <div key={x.t} className="st-card" data-reveal><h3>{x.t}</h3><p>{x.d}</p>
        <div style={{ marginTop: 14, borderRadius: 12, overflow: "hidden", border: "1px solid rgba(0,0,0,.08)", maxWidth: x.h === 170 ? 320 : undefined }}><iframe src={x.src} width="100%" height={x.h} style={{ border: 0, display: "block" }} loading="lazy" title={x.t} /></div>
        <Link className="st-more" href="/developers">گرفتن کد <Icon n="left" size={15} /></Link></div>)}</div>
    </Band>
    <Band alt title={<span>مستندات</span>} sub="ویجت‌ها در قاب جدا اجرا می‌شوند، به حساب بازدیدکننده دسترسی ندارند و فقط روی دامنه‌های مجاز نمایش داده می‌شوند. برای دیتای خام از API استفاده کنید.">
      <Link className="st-btn dark" href="/developers">مستندات API و ویجت</Link></Band>
  </>;
}
