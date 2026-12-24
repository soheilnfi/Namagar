import { serviceStatus, type Level } from "@/lib/server/status";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/status");
export const dynamic = "force-dynamic";
const FA: Record<Level, string> = { up: "عادی", degraded: "اختلال جزئی", down: "قطع", unknown: "نامشخص" };
const SEV: Record<string, string> = { minor: "اختلال جزئی", major: "اختلال جدی", maintenance: "به‌روزرسانی برنامه‌ریزی‌شده" };
const when = (d: string | Date) => new Date(d).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" });
/** Provider names stay in the admin panel. */
const plain = (fa: string) => fa.replace(/ \(.*\)$/, "");
export default async function Page() {
  const s = await serviceStatus().catch(() => null);
  if (!s) return <div className="page"><h1 className="page-title">وضعیت سرویس</h1><p>اطلاعات وضعیت در دسترس نیست.</p></div>;
  const open = s.incidents.filter((i) => !i.resolved_at); const past = s.incidents.filter((i) => i.resolved_at);
  return (
    <div className="page status-page" style={{ maxWidth: 820 }}>
      <h1 className="page-title">وضعیت سرویس</h1>
      <div className={`st-overall ${s.overall}`}>{s.overall === "up" ? "همه‌ی سرویس‌ها عادی کار می‌کنند" : s.overall === "degraded" ? "بخشی از سرویس‌ها با اختلال روبه‌روست" : s.overall === "down" ? "بخشی از سرویس‌ها از دسترس خارج است" : "هنوز داده‌ای ثبت نشده"}</div>
      {open.map((i) => <div key={i.id} className={`panel st-inc ${i.severity}`}><b>{i.title}</b> <span className="muted">· {SEV[i.severity]} · از {when(i.started_at)}</span>{i.body && <p>{i.body}</p>}</div>)}
      <h2>منابع داده</h2>
      <div className="panel st-list">{s.providers.map((p, i, all) => <div key={p.id} className="st-row"><span>{plain(p.fa)}{all.slice(0, i).some((x) => plain(x.fa) === plain(p.fa)) && " (پشتیبان)"}</span><span className={`st-dot ${p.level}`}>{FA[p.level]}</span><span className="muted">{(p.successRate * 100).toFixed(1)}٪ موفق</span></div>)}
        {!s.providers.length && <p className="muted">هنوز درخواستی ثبت نشده.</p>}</div>
      <h2>سرویس‌های پس‌زمینه</h2>
      <div className="panel st-list">{s.workers.map((w) => <div key={w.id} className="st-row"><span>{w.fa}</span><span className={`st-dot ${w.level}`}>{FA[w.level]}</span><span className="muted">آخرین اجرا {when(w.lastRun)}</span></div>)}
        {!s.workers.length && <p className="muted">هیچ سرویس پس‌زمینه‌ای گزارش نداده.</p>}</div>
      {!!past.length && <><h2>رخدادهای ۳۰ روز اخیر</h2>{past.map((i) => <div key={i.id} className="panel st-inc"><b>{i.title}</b> <span className="muted">· {SEV[i.severity]} · {when(i.started_at)} تا {when(i.resolved_at!)}</span>{i.body && <p>{i.body}</p>}</div>)}</>}
    </div>
  );
}
