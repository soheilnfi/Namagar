"use client";
import { useEffect, useState } from "react";
import Link from "next/link";

type Ev = { id: number; message: string; created_at: string; read: boolean; link: string | null };
export default function NotificationBell() {
  const [items, setItems] = useState<Ev[]>([]); const [open, setOpen] = useState(false);
  useEffect(() => {
    let dead = false;
    const load = () => fetch("/api/alerts/events?limit=15").then((r) => (r.ok ? r.json() : [])).then((x) => !dead && setItems(x)).catch(() => {});
    load(); const id = setInterval(load, 20_000);
    return () => { dead = true; clearInterval(id); };
  }, []);
  const unread = items.filter((x) => !x.read).length;
  return (
    <div style={{ position: "relative" }}>
      <button className="icon-btn" style={{ position: "relative" }} aria-label="اعلان‌ها" onClick={() => { setOpen(!open); if (unread) fetch("/api/alerts/events", { method: "POST" }).then(() => setItems(items.map((x) => ({ ...x, read: true })))); }}>
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.4-2h-4.8a2.5 2.5 0 0 0 2.4 2Zm7-6V11a7 7 0 0 0-5.5-6.8V3a1.5 1.5 0 0 0-3 0v1.2A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg>{unread > 0 && <span className="badge">{unread}</span>}
      </button>
      {open && (
        <div className="menu" style={{ left: 0, width: 320, maxHeight: 400, overflow: "auto" }}>
          {items.length ? items.map((e) => <div key={e.id} style={{ padding: "8px 14px", borderBottom: "1px solid var(--border)", fontSize: 13 }}>{e.message}<div className="muted" style={{ fontSize: 11 }}>{new Date(e.created_at).toLocaleString("fa-IR", { timeZone: "Asia/Tehran" })}</div></div>)
            : <div style={{ padding: 14 }} className="muted">اعلانی نیست</div>}
          <Link href="/alerts" style={{ display: "block", padding: "8px 14px" }}>مدیریت هشدارها</Link>
        </div>
      )}
    </div>
  );
}
