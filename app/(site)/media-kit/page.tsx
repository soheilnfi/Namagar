import { Icon } from "@/components/icons";
import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import { brand } from "@/lib/brand";
import LeadForm from "@/components/site/LeadForm";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/media-kit");
export default function Page() {
  return <>
    <Hero art="media" eyebrow="کیت رسانه" a="نام و نشان نماگر" b="برای رسانه‌ها و همکاران." lead="لوگو، رنگ‌ها و نکات استفاده از نام نماگر در گزارش‌ها و مطالب." />
    <Band title={<span>لوگو</span>}>
      <div className="st-grid3">
        <div className="st-card" data-reveal style={{ alignItems: "center" }}><img src={brand.icon} alt="لوگوی نماگر" width={96} height={96} /><a className="st-more" href={brand.icon} download>دانلود SVG <Icon n="left" size={15} /></a></div>
        <div className="st-card" data-reveal style={{ alignItems: "center", background: "#0a0a0b", color: "#fff" }}><img src={brand.icon} alt="" width={96} height={96} /><span className="st-more">روی زمینه‌ی تیره</span></div>
        <div className="st-card" data-reveal><h3>رنگ‌ها</h3>{[["آبی نماگر", "#2962FF"], ["سبز صعود", "#089981"], ["قرمز نزول", "#F23645"], ["زمینه‌ی تیره", "#0A0A0B"]].map(([n, c]) =>
          <div key={c} style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8 }}><span style={{ width: 28, height: 28, borderRadius: 8, background: c, border: "1px solid rgba(0,0,0,.1)" }} /><span>{n}</span><code dir="ltr" style={{ marginInlineStart: "auto" }}>{c}</code></div>)}</div>
      </div>
    </Band>
    <Band alt title={<span>نکات استفاده</span>}>
      <div className="st-prose" data-reveal><ul><li>نام را «نماگر» بنویسید؛ در متن انگلیسی Namagar.</li><li>لوگو را تغییر شکل، کشیدگی یا رنگ تازه ندهید.</li><li>از نام و لوگو برای القای تأیید یک سهم، سیگنال یا کانال استفاده نکنید.</li><li>برای اعداد و نمودارها منبع و زمان دیتا را ذکر کنید.</li></ul></div>
      <h2 className="st-h2" style={{ marginTop: 40 }} data-reveal><span>ارتباط با رسانه‌ها</span></h2>
      <div style={{ maxWidth: 720 }}><LeadForm kind="media" placeholder="نام رسانه و موضوع گزارش…" /></div>
    </Band>
  </>;
}
