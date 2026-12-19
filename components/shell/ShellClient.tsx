"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import NotificationBell from "./NotificationBell";
import SearchOverlay from "./SearchOverlay";
import { LangSwitch, useT } from "@/components/i18n/Lang";

export type NavGroup = { fa: string; items: { href: string; fa: string; sub?: string }[] };

function setTheme(t: "dark" | "light") {
  document.documentElement.dataset.theme = t;
  try { const p = JSON.parse(localStorage.getItem("ng.prefs") || "{}"); localStorage.setItem("ng.prefs", JSON.stringify({ ...p, theme: t })); } catch {}
}

export default function ShellClient({ nav, user }: { nav: NavGroup[]; user: { displayName: string; staff?: boolean } | null }) {
  const t = useT(); const path = usePathname(); const router = useRouter();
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
            <button aria-expanded={open === g.fa} onClick={() => setOpen(open === g.fa ? null : g.fa)}>{t(g.fa)}</button>
            {open === g.fa && (
              <div className={`hnav-pop ${g.items.length > 10 ? "wide" : ""}`}>
                {g.items.map((i) => <Link key={i.href} href={i.href} className={isOn(i.href) ? "on" : ""}><b>{t(i.fa)}</b>{i.sub && <span>{t(i.sub)}</span>}</Link>)}
              </div>
            )}
          </div>
        ))}
      </nav>
      <span className="grow" />
      <LangSwitch className="icon-btn" />
      <button className="icon-btn theme-btn" onClick={toggle} title={theme === "dark" ? "پوسته‌ی روشن" : "پوسته‌ی تیره"} aria-label="تغییر پوسته">
        {theme === "dark" ? <svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10Zm0-12V2h0M11 1h2v3h-2zm0 19h2v3h-2zM1 11h3v2H1zm19 0h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zm12.1 12.1 1.4-1.4 2.1 2.1-1.4 1.4zM4.2 18.4l2.1-2.1 1.4 1.4-2.1 2.1zM16.3 6.3l2.1-2.1 1.4 1.4-2.1 2.1z" /></svg>
          : <svg width="18" height="18" viewBox="0 0 24 24"><path fill="currentColor" d="M21 14.5A9 9 0 0 1 9.5 3a9 9 0 1 0 11.5 11.5Z" /></svg>}
      </button>
      {user ? (
        <>
          <NotificationBell />
          <div className="hnav-g" onClick={(e) => e.stopPropagation()}>
            <button className="avatar" aria-label="حساب" onClick={() => setOpen(open === "me" ? null : "me")}>{user.displayName.trim().charAt(0) || "؟"}</button>
            {open === "me" && (
              <div className="hnav-pop end">
                <div className="pop-head">{user.displayName}</div>
                {user.staff && <Link href="/admin"><b>{t("پنل مدیریت")}</b></Link>}
                <Link href="/account"><b>{t("حساب و امنیت")}</b></Link>
                <Link href="/support"><b>{t("پشتیبانی")}</b></Link>
                <Link href="/profile"><b>{t("پروفایل عمومی")}</b></Link>
                <Link href="/ideas?feed=saved"><b>{t("تحلیل‌های ذخیره‌شده")}</b></Link>
                <Link href="/portfolio"><b>{t("پرتفوی")}</b></Link>
                <Link href="/alerts"><b>{t("هشدارها")}</b></Link>
                <Link href="/pricing"><b>{t("اشتراک")}</b></Link>
                <Link href="/developers"><b>{t("کلیدهای API")}</b></Link>
                <button onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); router.refresh(); }}><b>{t("خروج")}</b></button>
              </div>
            )}
          </div>
        </>
      ) : <Link className="btn primary-b pill-btn" href={`/login?next=${encodeURIComponent(path)}`}>{t("ورود")}</Link>}
      <button className="icon-btn burger" aria-label="منو" onClick={(e) => { e.stopPropagation(); setDrawer(true); }}>
        <svg width="20" height="20" viewBox="0 0 20 20"><path fill="currentColor" d="M2 4h16v2H2zm0 5h16v2H2zm0 5h16v2H2z" /></svg>
      </button>
      {drawer && (
        <div className="drawer-bg" onClick={() => setDrawer(false)}>
          <aside className="drawer" onClick={(e) => e.stopPropagation()}>
            {nav.map((g) => <div key={g.fa}><h4>{t(g.fa)}</h4>{g.items.map((i) => <Link key={i.href} href={i.href} className={isOn(i.href) ? "on" : ""}>{t(i.fa)}</Link>)}</div>)}
            <button className="btn theme-row" onClick={toggle}>{theme === "dark" ? "پوسته‌ی روشن" : "پوسته‌ی تیره"}</button>
          </aside>
        </div>
      )}
    </>
  );
}
