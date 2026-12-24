import PositionSize from "@/components/tools/PositionSize";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/tools/position");
export default async function Page({ searchParams }: { searchParams: Promise<{ entry?: string; stop?: string; target?: string; market?: string }> }) {
  const q = await searchParams; const n = (s?: string) => (s && Number(s) > 0 ? Number(s) : undefined);
  return <>
    <h1 className="page-title">ماشین‌حساب حجم معامله</h1>
    <p className="page-sub">چند واحد بخرم تا اگر حد ضرر خورد، فقط همان درصدی از حساب که خودم تعیین کرده‌ام از دست برود؟ ورود، حد ضرر و درصد ریسک را بدهید؛ حجم، ارزش موقعیت، نسبت سود به زیان و قیمت سربه‌سر با کارمزد حساب می‌شود.</p>
    <PositionSize init={{ entry: n(q.entry), stop: n(q.stop), target: n(q.target), market: q.market === "tse" ? "tse" : "crypto" }} />
  </>;
}
