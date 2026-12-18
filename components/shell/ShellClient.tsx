"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import NotificationBell from "./NotificationBell";

export default function ShellClient({ nav, user }: { nav: { href: string; fa: string }[]; user: { displayName: string } | null }) {
  const path = usePathname(); const router = useRouter();
  useEffect(() => { try { const p = JSON.parse(localStorage.getItem("ng.prefs") || "{}"); if (p.theme) document.documentElement.dataset.theme = p.theme; } catch {} }, []);
  return (
    <>
      <nav className="shell-nav">
        {nav.map((n) => { const base = n.href.startsWith("/chart") ? "/chart" : n.href; return <Link key={n.href} href={n.href} className={path.startsWith(base) ? "on" : ""}>{n.fa}</Link>; })}
      </nav>
      <span style={{ flex: 1 }} />
      {user ? (
        <>
          <NotificationBell />
          <span className="muted" style={{ fontSize: 13 }}>{user.displayName}</span>
          <button className="tb-btn" onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); router.refresh(); }}>خروج</button>
        </>
      ) : <Link className="tb-btn" href={`/login?next=${encodeURIComponent(path)}`} style={{ background: "var(--accent)", color: "#fff" }}>ورود</Link>}
    </>
  );
}
