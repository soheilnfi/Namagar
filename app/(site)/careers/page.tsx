import Link from "next/link";
import { Hero, Band, Cards } from "@/components/site/Page";
import LeadForm from "@/components/site/LeadForm";
import { getSetting } from "@/lib/server/settings";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/careers");
export const dynamic = "force-dynamic";
export default async function Page() {
  const c = await getSetting("careers");
  return <>
    <Hero art="careers" eyebrow="فرصت‌های شغلی" a="با ما بسازید" b="ابزاری که میلیون‌ها تصمیم را بهتر می‌کند." lead="تیمی کوچک و دقیق که به کیفیت دیتا، امنیت و تجربه‌ی کاربر اهمیت می‌دهد." />
    <Band title={<span>موقعیت‌های باز</span>}>
      {c.roles.length ? <div className="st-grid2">{c.roles.map((r) => <div key={r.title} className="st-card" data-reveal><span className="st-chip">{r.team} · {r.type}</span><h3>{r.title}</h3><p style={{ whiteSpace: "pre-wrap" }}>{r.desc}</p></div>)}</div>
        : <p className="st-p" data-reveal>در حال حاضر موقعیت بازی اعلام نشده است؛ اما اگر فکر می‌کنید می‌توانید کمک کنید، خوشحال می‌شویم از شما بشنویم.</p>}
    </Band>
    <Band alt id="apply" title={<span>درخواست همکاری</span>} sub="درباره‌ی خودتان، تجربه‌ها و نمونه‌کارتان (لینک گیت‌هاب یا رزومه) بنویسید.">
      <div style={{ maxWidth: 720 }}><LeadForm kind="careers" cta="ارسال" placeholder="عنوان موقعیت، سابقه‌ی کاری و لینک نمونه‌کار…" /></div></Band>
  </>;
}
