"use client";
// Side rail (TradingView-style): icon buttons that open panels for the watchlist, alerts, calendar, news,
// notifications and messages, plus the products grid and help. On the inline-end side; hidden on phones.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import SymbolIcon from "@/components/SymbolIcon";
import type { NavGroup } from "./ShellClient";
const OnChart = createContext(false);
const useSymHref = () => { const c = useContext(OnChart); return (s: string) => (c && !s.startsWith("TSE_") ? `/chart/${s}` : `/symbols/${s}`); };

type P = "watch" | "alerts" | "hot" | "calendar" | "news" | "notes" | "chat" | "apps";
const I = (d: React.ReactNode) => <svg width="26" height="26" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const ICONS: Record<P | "help", React.ReactNode> = {
  watch: I(<><rect x="5" y="4" width="18" height="20" rx="3" /><path d="M9 10h10M9 14h10M9 18h10" /></>),
  alerts: I(<><circle cx="14" cy="15" r="8" /><path d="M14 11v4l2.5 2M5 6l3-2.5M23 6l-3-2.5" /></>),
  hot: I(<><circle cx="14" cy="14" r="10" /><circle cx="14" cy="14" r="5" /><path d="M14 14l6-6" /></>),
  calendar: I(<><rect x="4" y="6" width="20" height="18" rx="3" /><path d="M4 11h20M9 3v5M19 3v5" /></>),
  news: I(<><path d="M6 22a1 1 0 1 0 0 .1M6 15a7 7 0 0 1 7 7M6 9a13 13 0 0 1 13 13M6 3a19 19 0 0 1 19 19" /></>),
  notes: I(<><path d="M8 19V13a6 6 0 0 1 12 0v6l2 2H6zM12 23a2 2 0 0 0 4 0" /></>),
  chat: I(<><path d="M4 6h14v10H9l-5 4zM18 10h6v10l-4-3h-8v-1" /></>),
  apps: I(<>{[7, 14, 21].flatMap((x) => [7, 14, 21].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" fill="currentColor" />))}</>),
  help: I(<><circle cx="14" cy="14" r="10" /><path d="M11.5 11a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.2 1-1.2 1.9M14 19v.1" /></>),
};
const TITLE: Record<P, string> = { watch: "واچ‌لیست", alerts: "هشدارها", hot: "پرتغییرها", calendar: "تقویم اقتصادی", news: "اخبار", notes: "اعلان‌ها", chat: "پیام‌ها و گفت‌وگوها", apps: "همه‌ی محصولات" };
const GROUPS: { k: string; fa: string; m: string[] }[] = [{ k: "stock", fa: "بورس", m: ["stock"] }, { k: "gold", fa: "طلا، سکه و فلزات", m: ["gold", "metal"] }, { k: "fx", fa: "ارز", m: ["fx"] }, { k: "crypto", fa: "رمزارز", m: ["crypto"] }];
const nf = (n: number | null, d = 2) => (n == null ? "—" : n.toLocaleString("fa-IR", { maximumFractionDigits: d, minimumFractionDigits: Math.min(d, 2) }));
const dec = (n: number, d: number) => (Math.abs(n) >= 1000 ? Math.min(d, 2) : Math.abs(n) < 10 ? 4 : 2);

function useData<T>(url: string | null, every = 0) {
  const [d, setD] = useState<T | null>(null);
  const load = useCallback(() => { if (url) fetch(url).then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => setD(null)); }, [url]);
  useEffect(() => { setD(null); load(); if (!every) return; const t = setInterval(() => { if (!document.hidden) load(); }, every); return () => clearInterval(t); }, [load, every]);
  return d;
}

type W = { symbol: string; name: string; market: string; decimals: number; last: number | null; change: number | null; changePct: number | null };
function Watch() {
  const href = useSymHref();
  const d = useData<{ mine: boolean; items: W[] }>("/api/rail", 30_000); const [closed, setClosed] = useState<Record<string, boolean>>({});
  if (!d) return <p className="muted rp-empty">…</p>;
  return <>
    <div className="rw-cols"><span>نماد</span><span>آخرین</span><span>تغییر</span><span>تغییر٪</span></div>
    {GROUPS.map((g) => { const rows = d.items.filter((x) => g.m.includes(x.market)); if (!rows.length) return null;
      return <div key={g.k}>
        <button className="rw-group" onClick={() => setClosed({ ...closed, [g.k]: !closed[g.k] })}><span className={`rw-car ${closed[g.k] ? "c" : ""}`}><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M2.5 4.25 6 7.75l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span>{g.fa}</button>
        {!closed[g.k] && rows.map((r) => { const cls = r.changePct == null ? "" : r.changePct >= 0 ? "up" : "down";
          return <Link key={r.symbol} href={href(r.symbol)} className="rw-row">
            <span className="rw-sym"><SymbolIcon symbol={r.symbol} name={r.name} market={r.market} size={24} /><b>{r.market === "stock" ? r.name.split(" — ")[0] : r.symbol}</b></span>
            <span dir="ltr">{r.last == null ? "—" : nf(r.last, dec(r.last, r.decimals))}</span><span className={cls} dir="ltr">{r.change == null ? "" : nf(r.change, dec(r.last ?? 0, r.decimals))}</span>
            <span className={cls} dir="ltr">{r.changePct == null ? "" : `${nf(r.changePct)}٪`}</span></Link>; })}
      </div>; })}
    <div className="rp-foot">{d.mine ? <Link href="/chart/BTCUSDT">مدیریت واچ‌لیست در چارت</Link> : <Link href="/login">برای واچ‌لیست خودتان وارد شوید</Link>}</div>
  </>;
}
function Alerts({ user }: { user: boolean }) {
  const d = useData<{ alerts: { id: number; name: string; symbol: string; kind: string; paused: boolean; message?: string }[]; kindFa: Record<string, string> }>(user ? "/api/alerts" : null);
  if (!user) return <p className="muted rp-empty"><Link href="/login?next=/alerts">وارد شوید</Link> تا هشدارهایتان را ببینید.</p>;
  if (!d) return <p className="muted rp-empty">…</p>;
  return <>{d.alerts.length ? d.alerts.slice(0, 40).map((a) => <Link key={a.id} href="/alerts" className="rp-item"><span className="rw-sym"><SymbolIcon symbol={a.symbol} name={a.name} size={22} /><b>{a.name}</b></span><span className="muted">{d.kindFa?.[a.kind] ?? a.kind}{a.paused ? " · متوقف" : ""}</span></Link>)
    : <p className="muted rp-empty">هشداری ندارید.</p>}<div className="rp-foot"><Link href="/alerts">+ هشدار تازه</Link></div></>;
}
function Hot() {
  const href = useSymHref();
  const d = useData<{ items: W[] }>("/api/rail?hot=1", 60_000);
  const items = d ? [...d.items].filter((x) => x.changePct != null).sort((a, b) => Math.abs(b.changePct!) - Math.abs(a.changePct!)).slice(0, 12) : null;
  if (!items) return <p className="muted rp-empty">…</p>;
  return <>{items.map((r) => <Link key={r.symbol} href={href(r.symbol)} className="rp-item"><span className="rw-sym"><SymbolIcon symbol={r.symbol} name={r.name} market={r.market} size={22} /><b>{r.market === "stock" ? r.name.split(" — ")[0] : r.symbol}</b></span>
    <span className={r.changePct! >= 0 ? "up" : "down"} dir="ltr">{nf(r.changePct)}٪</span></Link>)}<div className="rp-foot"><Link href="/screener">فیلتر کامل بازار</Link> · <Link href="/market">دیده‌بان بورس</Link></div></>;
}
function Calendar() {
  const d = useData<{ items: { id: number; at: string; country: string; title: string; importance: number; actual: string; forecast: string; previous: string }[] }>("/api/calendar?days=14");
  if (!d) return <p className="muted rp-empty">…</p>;
  if (!d.items.length) return <p className="muted rp-empty">رویدادی برای دو هفته‌ی آینده ثبت نشده است.</p>;
  let day = "";
  return <>{d.items.map((e) => { const dd = new Date(e.at).toLocaleDateString("fa-IR", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Tehran" }); const head = dd !== day; day = dd;
    return <div key={e.id}>{head && <div className="rw-group">{dd}</div>}<div className="rp-ev"><span className="muted" dir="ltr">{new Date(e.at).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" })}</span>
      <span><b>{e.title}</b> <span className="rp-imp">{"●".repeat(e.importance)}</span><br /><span className="muted" style={{ fontSize: 11 }}>{e.country}{e.actual && ` · واقعی ${e.actual}`}{e.forecast && ` · پیش‌بینی ${e.forecast}`}{e.previous && ` · قبلی ${e.previous}`}</span></span></div></div>; })}
    <div className="rp-foot"><Link href="/calendar">تقویم کامل</Link></div></>;
}
function News() {
  const d = useData<{ items: { id: number; title: string; link: string; source: string; published_at: string }[] }>("/api/news?limit=30", 120_000);
  if (!d) return <p className="muted rp-empty">…</p>;
  return <>{d.items.length ? d.items.map((n) => <a key={n.id} href={n.link} target="_blank" rel="noopener nofollow" className="rp-item col"><b>{n.title}</b><span className="muted">{n.source} · {new Date(n.published_at).toLocaleString("fa-IR", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}</span></a>)
    : <p className="muted rp-empty">هنوز خبری دریافت نشده است.</p>}<div className="rp-foot"><Link href="/news">همه‌ی خبرها</Link></div></>;
}
function Notes({ user }: { user: boolean }) {
  const d = useData<{ id: number; message: string; link?: string; created_at: string }[]>(user ? "/api/alerts/events?limit=30" : null, 30_000);
  if (!user) return <p className="muted rp-empty"><Link href="/login">وارد شوید</Link>.</p>;
  if (!d) return <p className="muted rp-empty">…</p>;
  return <>{d.length ? d.map((n) => <Link key={n.id} href={n.link || "/alerts"} className="rp-item col"><span>{n.message}</span><span className="muted">{new Date(n.created_at).toLocaleString("fa-IR", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}</span></Link>) : <p className="muted rp-empty">اعلانی نیست.</p>}</>;
}
function Chat({ user }: { user: boolean }) {
  const d = useData<{ threads: { id: number; last: string; unread: number; other: { name: string; handle: string } }[] }>(user ? "/api/dm" : null, 30_000);
  return <>
    {user ? !d ? <p className="muted rp-empty">…</p> : d.threads.length ? d.threads.map((t) => <Link key={t.id} href={`/messages?t=${t.id}`} className="rp-item col"><b>{t.other.name}{t.unread > 0 && <span className="dm-badge" style={{ marginInlineStart: 6 }}>{t.unread.toLocaleString("fa-IR")}</span>}</b><span className="muted">{t.last}</span></Link>)
      : <p className="muted rp-empty">گفت‌وگوی خصوصی ندارید.</p> : <p className="muted rp-empty"><Link href="/login?next=/messages">وارد شوید</Link> تا پیام بدهید.</p>}
    <div className="rw-group">اتاق‌های گفت‌وگو</div>
    {["BTCUSDT", "USDTIRT", "GERAM18", "SEKKEH", "FOOLAD"].map((s) => <Link key={s} href={`/symbols/${s}/chat`} className="rp-item"><span className="rw-sym"><SymbolIcon symbol={s} size={22} /><b>{s}</b></span><span className="muted">ورود ›</span></Link>)}
    {user && <div className="rp-foot"><Link href="/messages">همه‌ی پیام‌ها</Link></div>}
  </>;
}
function Apps({ nav }: { nav: NavGroup[] }) {
  return <>{nav.map((g) => <div key={g.fa}><div className="rw-group">{g.fa}</div><div className="rp-apps">{g.items.map((i) => <Link key={i.href} href={i.href}><b>{i.fa}</b>{i.sub && <span className="muted">{i.sub}</span>}</Link>)}</div></div>)}</>;
}

export default function Rail({ nav, user, onChart = false }: { nav: NavGroup[]; user: boolean; onChart?: boolean }) {
  const [open, setOpen] = useState<P | null>(null);
  useEffect(() => { try { const v = localStorage.getItem("ng.rail") as P | null; if (v && v in TITLE && innerWidth > 1300) setOpen(v); } catch {} }, []);
  const pick = (p: P) => { const v = open === p ? null : p; setOpen(v); try { v ? localStorage.setItem("ng.rail", v) : localStorage.removeItem("ng.rail"); } catch {} };
  useEffect(() => { document.documentElement.classList.toggle("rail-open", !!open); return () => document.documentElement.classList.remove("rail-open"); }, [open]);
  const Btn = ({ p }: { p: P }) => <button className={`rail-b ${open === p ? "on" : ""}`} onClick={() => pick(p)} title={TITLE[p]} aria-label={TITLE[p]} aria-pressed={open === p}>{ICONS[p]}</button>;
  return <OnChart.Provider value={onChart}>
    <nav className={`rail ${onChart ? "on-chart" : ""}`} aria-label="ابزارهای کناری">
      <Btn p="watch" /><Btn p="alerts" />
      <span className="rail-gap" />
      <Btn p="hot" /><Btn p="calendar" /><Btn p="news" /><Btn p="notes" /><Btn p="chat" />
      <button className={`rail-b apps ${open === "apps" ? "on" : ""}`} onClick={() => pick("apps")} title={TITLE.apps} aria-label={TITLE.apps}>{ICONS.apps}</button>
      <span className="rail-sep" />
      <Link className="rail-b" href="/help" title="راهنما" aria-label="راهنما">{ICONS.help}</Link>
    </nav>
    {open && <aside className={`rail-panel ${onChart ? "on-chart" : ""}`} aria-label={TITLE[open]}>
      <div className="rp-head"><b>{TITLE[open]}</b><button onClick={() => pick(open)} aria-label="بستن">✕</button></div>
      <div className="rp-body">
        {open === "watch" ? <Watch /> : open === "alerts" ? <Alerts user={user} /> : open === "hot" ? <Hot /> : open === "calendar" ? <Calendar /> : open === "news" ? <News /> : open === "notes" ? <Notes user={user} /> : open === "chat" ? <Chat user={user} /> : <Apps nav={nav} />}
      </div>
    </aside>}
  </OnChart.Provider>;
}
