"use client";
import { Icon } from "@/components/icons";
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
        <Icon n="bell" size={18} />{unread > 0 && <span className="badge">{unread}</span>}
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
