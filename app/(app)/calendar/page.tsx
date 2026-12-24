import { db } from "@/lib/server/db";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/calendar");
export const dynamic = "force-dynamic";
export default async function Page() {
  const r = await db.query("SELECT id,at,country,title,importance,actual,forecast,previous,note FROM econ_events WHERE at > now()-interval '7 days' AND at < now()+interval '60 days' ORDER BY at").catch(() => ({ rows: [] }));
  const day = (d: Date) => d.toLocaleDateString("fa-IR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Tehran" });
  const groups = new Map<string, typeof r.rows>(); for (const e of r.rows) { const k = day(new Date(e.at)); groups.set(k, [...(groups.get(k) ?? []), e]); }
  return <div style={{ maxWidth: 980 }}>
    <h1 className="page-title">تقویم اقتصادی</h1>
    <p className="muted">رویدادهای مهم اقتصادی ایران و جهان؛ زمان‌ها به وقت تهران.</p>
    {groups.size ? [...groups.entries()].map(([d, evs]) => <div key={d} className="panel" style={{ marginBottom: 12 }}><h3 style={{ marginTop: 0 }}>{d}</h3>
      <table className="t"><thead><tr><th>ساعت</th><th>کشور</th><th>رویداد</th><th>اهمیت</th><th className="num">واقعی</th><th className="num">پیش‌بینی</th><th className="num">قبلی</th></tr></thead>
        <tbody>{evs.map((e) => <tr key={e.id} style={new Date(e.at) < new Date() ? { opacity: 0.6 } : undefined}><td>{new Date(e.at).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" })}</td><td>{e.country}</td>
          <td>{e.title}{e.note && <div className="muted" style={{ fontSize: 11 }}>{e.note}</div>}</td><td className="down" style={{ letterSpacing: 2 }}>{"●".repeat(e.importance)}</td><td className="num"><b>{e.actual || "—"}</b></td><td className="num">{e.forecast || "—"}</td><td className="num">{e.previous || "—"}</td></tr>)}</tbody></table></div>)
      : <p className="muted">رویدادی ثبت نشده است.</p>}
  </div>;
}
