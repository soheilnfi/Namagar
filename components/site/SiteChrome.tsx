"use client";
// Public website chrome: header with mega menus that adapts to the dark or light band under it, footer,
// a floating call-to-action pill after the hero, and scroll reveal for [data-reveal] blocks.
import { Icon } from "@/components/icons";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ScrambleHover from "./ScrambleHover";
import { usePathname } from "next/navigation";
import { Logo } from "./menu";
import type { SiteMenu } from "@/lib/shell/nav";

export default function SiteChrome({ free, name, user, children, footer, menu: items }: { free: boolean; name: string; user: boolean; children: React.ReactNode; footer: React.ReactNode; menu: SiteMenu }) {
  const [tone, setTone] = useState<"dark" | "light">("dark"); const [menu, setMenu] = useState<string | null>(null); const [cta, setCta] = useState(false); const [mob, setMob] = useState(false);
  const path = usePathname(); const head = useRef<HTMLElement>(null);
  useEffect(() => { setMenu(null); setMob(false); }, [path]);
  useEffect(() => {
    const bands = [...document.querySelectorAll<HTMLElement>("[data-tone]")];
    const onScroll = () => {
      const y = 36; let t: "dark" | "light" = "light";
      for (const b of bands) { const r = b.getBoundingClientRect(); if (r.top <= y && r.bottom > y) { t = b.dataset.tone as "dark" | "light"; break; } }
      setTone(t); setCta(scrollY > innerHeight * 0.8 && innerHeight + scrollY < document.body.scrollHeight - 300);
    };
    onScroll(); addEventListener("scroll", onScroll, { passive: true }); addEventListener("resize", onScroll);
    // reveal on scroll (respects reduced motion through CSS)
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); io.disconnect(); };
  }, [path]);
  return <div className="st"><ScrambleHover />
    <header ref={head} className={`st-head ${tone}`} onMouseLeave={() => setMenu(null)}>
      <Logo name={name} />
      <nav className="st-nav">{items.map((m) => <div key={m.fa} className="st-nav-g" onMouseEnter={() => setMenu(m.fa)}>
        <button aria-expanded={menu === m.fa} onClick={() => setMenu(menu === m.fa ? null : m.fa)}>{m.fa}<span className="st-car"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M2.5 4.25 6 7.75l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span></button>
        {menu === m.fa && <div className="st-mega">{m.cols.map((c, i) => <div key={i} className="st-col">{c.title && <div className="st-eyebrow">{c.title}</div>}
          {c.items.map((it) => <Link key={it.href} href={it.href}><b>{it.fa}</b>{it.sub && <span>{it.sub}</span>}</Link>)}</div>)}</div>}
      </div>)}<Link href="/#pricing" className="st-nav-a">{free ? "رایگان برای همه" : "قیمت‌ها"}</Link></nav>
      <span style={{ flex: 1 }} />
      {user ? <Link className="st-btn solid" href="/market">ورود به پنل</Link> : <><Link className="st-link" href="/login">ورود</Link><Link className="st-btn solid" href="/register">شروع رایگان</Link></>}
      <button className="st-burger" onClick={() => setMob(!mob)} aria-label={mob ? "بستن منو" : "منو"} aria-expanded={mob}><Icon n={mob ? "close" : "menu"} size={22} /></button>
    </header>
    {mob && <div className="st-mob">{items.map((m) => <div key={m.fa}><div className="st-eyebrow">{m.fa}</div>{m.cols.flatMap((c) => c.items).map((it) => <Link key={it.href} href={it.href}>{it.fa}</Link>)}</div>)}</div>}
    <main>{children}</main>
    {footer}
    <div className={`st-float ${cta ? "on" : ""}`} aria-hidden={!cta}>
      <span className="st-float-ic"><svg width="22" height="22" viewBox="0 0 32 32"><path d="M7 22l6-7 4 4 8-9" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <Link href="/chart/BTCUSDT" className="st-float-a">دیدن چارت</Link>
      <Link href={user ? "/market" : "/register"} className="st-float-b">{user ? "ورود به پنل" : "شروع رایگان"} <Icon n="left" size={15} /></Link>
    </div>
  </div>;
}
