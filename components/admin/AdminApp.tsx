"use client";
import { useEffect, useState } from "react";
import Dashboard from "./Dashboard";
import Users from "./Users";
import Plans from "./Plans";
import Symbols from "./Symbols";
import Settings from "./Settings";
import { Banners, Pages, Faqs } from "./Content";
import Articles from "./Articles";
import Tickets, { Canned } from "./Tickets";
import Leads, { EconCalendar } from "./Leads";
import Health from "./Health";
import Finance from "./Finance";
import Subscriptions from "./Subscriptions";
import Broadcast from "./Broadcast";
import Community from "./Community";
import Integrations from "./Integrations";
import Staff from "./Staff";
import Menu from "./Menu";
import { Err, Section, Toaster, useApi, when } from "./ui";

const TABS: { id: string; fa: string; area: string }[] = [
  { id: "dashboard", fa: "داشبورد", area: "dashboard" }, { id: "users", fa: "کاربران", area: "users" }, { id: "subscriptions", fa: "اشتراک‌ها و سازمان‌ها", area: "subscriptions" },
  { id: "tickets", fa: "پشتیبانی", area: "tickets" }, { id: "leads", fa: "درخواست‌های سایت", area: "tickets" }, { id: "broadcast", fa: "اعلان همگانی", area: "broadcast" },
  { id: "finance", fa: "گزارش مالی", area: "finance" }, { id: "plans", fa: "پلن‌ها و تخفیف", area: "plans" }, { id: "symbols", fa: "نمادها", area: "symbols" },
  { id: "community", fa: "محتوای کاربران و بازارچه", area: "community" }, { id: "integrations", fa: "API و اتصال‌ها", area: "integrations" },
  { id: "settings", fa: "تنظیمات و فیچرها", area: "settings" }, { id: "menu", fa: "منوها", area: "settings" }, { id: "articles", fa: "مقاله‌ها و نقشه‌ی محتوا", area: "content" }, { id: "content", fa: "بنرها و صفحه‌ها", area: "content" }, { id: "faq", fa: "سؤالات متداول", area: "faq" }, { id: "calendar", fa: "تقویم اقتصادی", area: "content" },
  { id: "health", fa: "سلامت داده و وضعیت", area: "health" }, { id: "staff", fa: "کارکنان و نقش‌ها", area: "staff" }, { id: "log", fa: "گزارش فعالیت", area: "log" },
];

export default function AdminApp({ areas, role, roleFa }: { areas: string[]; role: string; roleFa: string }) {
  const tabs = TABS.filter((t) => areas.includes(t.area));
  const [tab, setTab] = useState(tabs[0]?.id ?? "");
  const [userId, setUserId] = useState<number | null>(null);
  useEffect(() => { const f = () => { const h = location.hash.slice(1); if (tabs.some((t) => t.id === h)) setTab(h); }; f(); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (t: string) => { setTab(t); history.replaceState(null, "", `#${t}`); window.scrollTo(0, 0); };
  const plansApi = useApi<{ names: Record<string, string> }>(["plans", "users", "finance", "subscriptions"].some((a) => areas.includes(a)) ? "/api/billing/plans" : null);
  // a name in another section opens that person's page, when this staff member may see users at all
  const openUser = (id: number) => { if (areas.includes("users")) { setUserId(id); go("users"); } };
  const plans = Object.entries(plansApi.data?.names ?? {}).map(([id, fa]) => ({ id, fa }));
  return (
    <div className="admin">
      <Toaster />
      <aside className="adm-side">
        <div className="adm-who">پنل مدیریت<small className="muted">{roleFa}</small></div>
        {tabs.map((t) => <button key={t.id} className={tab === t.id ? "on" : ""} onClick={() => go(t.id)}>{t.fa}</button>)}
        {(role === "admin" || role === "mod") && <a href="/mod">صف نظارت محتوا ↗</a>}
      </aside>
      <div className="adm-main trade">
        {tab === "dashboard" && <Dashboard go={go} />}
        {tab === "users" && <Users key={userId ?? 0} initial={userId} canWrite={areas.includes("usersWrite")} plans={plans} />}
        {tab === "leads" && <Leads />}
        {tab === "calendar" && <EconCalendar />}
        {tab === "tickets" && <><Tickets openUser={openUser} /><Canned /></>}
        {tab === "subscriptions" && <Subscriptions plans={plans} canWrite openUser={openUser} />}
        {tab === "broadcast" && <Broadcast />}
        {tab === "community" && <Community openUser={openUser} />}
        {tab === "integrations" && <Integrations openUser={openUser} />}
        {tab === "staff" && <Staff openUser={openUser} />}
        {tab === "menu" && <Menu />}
        {tab === "finance" && <Finance plans={plans} />}
        {tab === "plans" && <Plans />}
        {tab === "symbols" && <Symbols />}
        {tab === "settings" && <Settings />}
        {tab === "articles" && <Articles />}
        {tab === "content" && <><Banners /><Pages /></>}
        {tab === "faq" && <Faqs />}
        {tab === "health" && <Health />}
        {tab === "log" && <Log />}
      </div>
    </div>
  );
}

function Log() {
  const [q, setQ] = useState("");
  const { data, error } = useApi<{ rows: { id: number; action: string; target: string | null; before: unknown; after: unknown; ip: string | null; created_at: string; admin: string | null }[] }>(`/api/admin/log?q=${encodeURIComponent(q)}`);
  return (
    <Section title="گزارش فعالیت مدیران (غیرقابل‌تغییر)">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="عمل یا هدف، مثلاً user. یا plan:pro" style={{ width: "100%", marginBottom: 8 }} />
      <Err e={error} />
      <div className="scroll-x"><table className="tbl"><thead><tr><th>زمان</th><th>مدیر</th><th>عمل</th><th>هدف</th><th>جزئیات</th><th>IP</th></tr></thead><tbody>
        {data?.rows.map((r) => <tr key={r.id}><td>{when(r.created_at)}</td><td>{r.admin}</td><td dir="ltr">{r.action}</td><td dir="ltr">{r.target}</td>
          <td><details><summary className="muted">نمایش</summary><pre dir="ltr" style={{ fontSize: 11, whiteSpace: "pre-wrap", maxWidth: 480 }}>{r.before ? `قبل: ${JSON.stringify(r.before, null, 1)}\n` : ""}{r.after ? `بعد: ${JSON.stringify(r.after, null, 1)}` : ""}</pre></details></td><td dir="ltr">{r.ip}</td></tr>)}
      </tbody></table></div>
    </Section>
  );
}
