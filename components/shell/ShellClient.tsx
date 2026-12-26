"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/icons";
import NotificationBell from "./NotificationBell";
import SearchOverlay from "./SearchOverlay";

export type NavGroup = { fa: string; items: { href: string; ic: string; fa: string; sub?: string }[] };

function setTheme(t: "dark" | "light") {
  document.documentElement.dataset.theme = t;
  try { const p = JSON.parse(localStorage.getItem("ng.prefs") || "{}"); localStorage.setItem("ng.prefs", JSON.stringify({ ...p, theme: t })); } catch {}
}

export default function ShellClient({ free, nav, user }: { free: boolean; nav: NavGroup[]; user: { displayName: string; staff?: boolean } | null }) {
  const path = usePathname(); const router = useRouter();
  const [open, setOpen] = useState<string | null>(null); const [theme, setT] = useState<"dark" | "light">("dark"); const [drawer, setDrawer] = useState(false);
  useEffect(() => { try { const p = JSON.parse(localStorage.getItem("ng.prefs") || "{}"); if (p.theme) { document.documentElement.dataset.theme = p.theme; setT(p.theme); } } catch {} }, []);
  useEffect(() => { setOpen(null); setDrawer(false); }, [path]);
  useEffect(() => { const c = () => setOpen(null); addEventListener("click", c); return () => removeEventListener("click", c); }, []);
  const isOn = (href: string) => path.startsWith(href.startsWith("/chart") ? "/chart" : href);
  const toggle = () => { const t = theme === "dark" ? "light" : "dark"; setT(t); setTheme(t); };
  return (
    <>
      <SearchOverlay />
      <nav className="hnav" onClick={(e) => e.stopPropagation()}>
        {nav.map((g) => (
          <div key={g.fa} className={`hnav-g ${g.items.some((i) => isOn(i.href)) ? "on" : ""}`} onMouseEnter={() => setOpen(g.fa)} onMouseLeave={() => setOpen(null)}>
            <button aria-expanded={open === g.fa} onClick={() => setOpen(open === g.fa ? null : g.fa)}>{g.fa}</button>
            {open === g.fa && (
              <div className={`hnav-pop ${g.items.length > 10 ? "wide" : ""}`}>
                {g.items.map((i) => <Link key={i.href} href={i.href} className={`nv ${isOn(i.href) ? "on" : ""}`}><Icon n={i.ic} size={18} /><b>{i.fa}</b>{i.sub && <span>{i.sub}</span>}</Link>)}
              </div>
            )}
          </div>
        ))}
      </nav>
      <span className="grow" />
      <button className="icon-btn theme-btn" onClick={toggle} title={theme === "dark" ? "پوسته‌ی روشن" : "پوسته‌ی تیره"} aria-label="تغییر پوسته">
        <Icon n={theme === "dark" ? "sun" : "moon"} size={18} />
      </button>
      {user ? (
        <>
          <NotificationBell />
          <div className="hnav-g" onClick={(e) => e.stopPropagation()}>
            <button className="avatar" aria-label="حساب" onClick={() => setOpen(open === "me" ? null : "me")}>{user.displayName.trim().charAt(0) || "؟"}</button>
            {open === "me" && (
              <div className="hnav-pop end">
                <div className="pop-head">{user.displayName}</div>
                {user.staff && <Link href="/admin"><b>پنل مدیریت</b></Link>}
                <Link href="/account"><b>حساب و امنیت</b></Link>
                <Link href="/support"><b>پشتیبانی</b></Link>
                <Link href="/profile"><b>پروفایل عمومی</b></Link>
                <Link href="/ideas?feed=saved"><b>تحلیل‌های ذخیره‌شده</b></Link>
                <Link href="/portfolio"><b>پرتفوی</b></Link>
                <Link href="/alerts"><b>هشدارها</b></Link>
                {!free && <Link href="/pricing"><b>اشتراک</b></Link>}
                <Link href="/developers"><b>کلیدهای API</b></Link>
                <button onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); router.refresh(); }}><b>خروج</b></button>
              </div>
            )}
          </div>
        </>
      ) : <Link className="btn primary-b pill-btn" href={`/login?next=${encodeURIComponent(path)}`}>ورود</Link>}
      <button className="icon-btn burger" aria-label="منو" onClick={(e) => { e.stopPropagation(); setDrawer(true); }}>
        <svg width="20" height="20" viewBox="0 0 20 20"><path fill="currentColor" d="M2 4h16v2H2zm0 5h16v2H2zm0 5h16v2H2z" /></svg>
      </button>
      {/* rendered into <body>: the header's backdrop-filter would otherwise trap position: fixed inside the header strip */}
      {drawer && createPortal(
        <div className="drawer-bg" onClick={() => setDrawer(false)}>
          <aside className="drawer" onClick={(e) => e.stopPropagation()}>
            {nav.map((g) => <div key={g.fa}><h4>{g.fa}</h4>{g.items.map((i) => <Link key={i.href} href={i.href} className={`nv ${isOn(i.href) ? "on" : ""}`}><Icon n={i.ic} size={18} /><b>{i.fa}</b></Link>)}</div>)}
            <button className="btn theme-row" onClick={toggle}>{theme === "dark" ? "پوسته‌ی روشن" : "پوسته‌ی تیره"}</button>
          </aside>
        </div>, document.body
      )}
    </>
  );
}
