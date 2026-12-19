"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum } from "@/lib/fmt";
import type { IdeaRow } from "@/lib/server/ideas";
import RichText from "./RichText";
import { IdeaCard, FollowBtn, ReportBtn, Verified } from "./IdeaParts";

type Profile = { portfolios?: { token: string; name: string }[]; id: number; handle: string; name: string; bio: string; verified: boolean; staff: boolean; since: string; following: boolean; blocked: boolean; me: boolean;
  stats: { ideas: number; hits: number; stops: number; expired: number; open: number; hitRate: number | null; avgReturn: number | null; followers: number; following: number };
  listings: { id: number; name: string; mode: string; installs: number }[] };

export default function ProfilePage({ handle, loggedIn }: { handle: string; loggedIn: boolean }) {
  const p = usePrefs(); const d = useJson<Profile>(`/api/users/${handle}`);
  const [ideas, setIdeas] = useState<IdeaRow[]>([]); const [blocked, setBlocked] = useState<boolean | null>(null);
  useEffect(() => { if (d.data) fetch(`/api/ideas?feed=latest&user=${d.data.id}`).then((r) => r.json()).then(setIdeas); }, [d.data]);
  if (d.error) return <div className="panel">کاربر پیدا نشد.</div>;
  const u = d.data; if (!u) return <p className="muted">در حال بارگذاری…</p>;
  const s = u.stats; const isBlocked = blocked ?? u.blocked;
  return (
    <>
      <div className="profile-head">
        <div className="avatar big">{u.name.trim().charAt(0)}</div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 className="page-title" style={{ marginBottom: 2 }}>{u.name}{u.verified && <Verified />}</h1>
          <div className="muted ltr" style={{ textAlign: "start" }}>@{u.handle}{u.staff && " · تیم نماگر"}</div>
          {u.bio && <div style={{ marginTop: 8 }}><RichText text={u.bio} /></div>}
          <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>{fmtNum(s.followers, p, 0)} دنبال‌کننده · {fmtNum(s.following, p, 0)} دنبال‌شده · عضو از {new Date(u.since).toLocaleDateString("fa-IR", { year: "numeric", month: "long" })}</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {u.me ? <Link className="btn" href="/profile">ویرایش پروفایل</Link> : <>
            <FollowBtn kind="user" target={String(u.id)} initial={u.following} loggedIn={loggedIn} />
            {loggedIn && <a className="btn" href={`/messages?to=${u.handle}`}>پیام</a>}
            {loggedIn && <button className="btn" onClick={async () => { const r = await fetch("/api/social", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: "block", user: u.id }) }); const j = await r.json(); setBlocked(j.blocked); }}>{isBlocked ? "رفع مسدودی" : "مسدود کردن"}</button>}
            {loggedIn && <span className="cmt-acts"><ReportBtn kind="user" refId={String(u.id)} /></span>}
          </>}
        </div>
      </div>
      <div className="g4 grid" style={{ margin: "20px 0" }}>
        <div className="panel stat"><div className="k">تحلیل‌ها</div><div className="v">{fmtNum(s.ideas, p, 0)}</div></div>
        <div className="panel stat"><div className="k">رسیدن به هدف</div><div className="v">{s.hitRate == null ? "—" : `${fmtNum(s.hitRate * 100, p, 0)}٪`}</div><div className="note" style={{ margin: 0 }}>{fmtNum(s.hits, p, 0)} هدف · {fmtNum(s.stops, p, 0)} حد ضرر</div></div>
        <div className="panel stat"><div className="k">میانگین بازده در جهت تحلیل</div><div className={`v ${s.avgReturn == null ? "" : s.avgReturn >= 0 ? "up" : "down"}`}>{s.avgReturn == null ? "—" : `${fmtNum(s.avgReturn, p, 1)}٪`}</div></div>
        <div className="panel stat"><div className="k">باز / پایان مهلت</div><div className="v">{fmtNum(s.open, p, 0)} / {fmtNum(s.expired, p, 0)}</div></div>
      </div>
      <p className="note" style={{ marginTop: -10 }}>آمار همه‌ی تحلیل‌های منتشرشده را می‌شمارد، حتی آن‌هایی که نویسنده بعداً حذف کرده است.</p>
      {!!u.portfolios?.length && <div className="panel" style={{ marginBottom: 16 }}><h3>پرتفوی‌های عمومی (درصدی، بدون مبلغ)</h3>{u.portfolios.map((x) => <Link key={x.token} className="pill" href={`/portfolio/s/${x.token}`}>{x.name}</Link>)}</div>}
      {u.listings.length > 0 && <div className="panel" style={{ marginBottom: 16 }}><h3>اسکریپت‌ها در بازارچه</h3>{u.listings.map((l) => <Link key={l.id} href={`/market-scripts/${l.id}`} className="leader-row"><b>{l.name}</b><span className="muted">{l.mode === "open" ? "کد باز" : "فقط اجرا"}</span><span className="grow" /><span className="muted">{fmtNum(l.installs, p, 0)} نصب</span></Link>)}</div>}
      <h3>تحلیل‌ها</h3>
      {ideas.length ? <div className="ideas-grid">{ideas.map((i) => <IdeaCard key={i.id} i={i} />)}</div> : <p className="muted">هنوز تحلیلی منتشر نشده است.</p>}
    </>
  );
}

export function EditProfile() {
  const d = useJson<{ handle: string | null; bio: string; displayName: string; blocks: { id: number; handle: string; display_name: string }[]; role: string } | null>("/api/social");
  const [f, setF] = useState<{ handle: string; bio: string; displayName: string } | null>(null); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  useEffect(() => { if (d.data && !f) setF({ handle: d.data.handle ?? "", bio: d.data.bio, displayName: d.data.displayName }); }, [d.data, f]);
  if (!d.data || !f) return <p className="muted">در حال بارگذاری…</p>;
  return (
    <>
      <h1 className="page-title">پروفایل عمومی</h1>
      <p className="page-sub">این اطلاعات کنار تحلیل‌ها و نظرهای شما نمایش داده می‌شود. ایمیل و دارایی شما هیچ‌جا نمایش داده نمی‌شود.</p>
      <div className="grid g2" style={{ alignItems: "start" }}>
        <div className="panel">
          <label className="field"><span>شناسه (لاتین)</span><input className="ltr" value={f.handle} maxLength={20} onChange={(e) => setF({ ...f, handle: e.target.value })} placeholder="ali_trader" /></label>
          <label className="field"><span>نام نمایشی</span><input value={f.displayName} maxLength={40} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></label>
          <label className="field"><span>معرفی</span><textarea rows={4} maxLength={400} value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} placeholder="سابقه و سبک تحلیل شما. پیوند به کانال و شماره‌ی تماس مجاز نیست." /></label>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button className="btn primary-b" onClick={async () => { const r = await fetch("/api/social", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: "profile", ...f }) }); const j = await r.json(); setMsg(r.ok ? { ok: true, t: "ذخیره شد" } : { ok: false, t: j.error }); }}>ذخیره</button>
            {d.data.handle && <Link href={`/u/${d.data.handle}`}>دیدن پروفایل</Link>}
            {(d.data.role === "mod" || d.data.role === "admin") && <Link href="/mod">صف نظارت</Link>}
          </div>
          {msg && <div className={msg.ok ? "up" : "down"} style={{ marginTop: 8, fontSize: 13 }}>{msg.t}</div>}
        </div>
        <div className="panel">
          <h3>کاربران مسدودشده</h3>
          {d.data.blocks.length ? d.data.blocks.map((b) => <div key={b.id} className="row-line"><span>{b.display_name} <span className="muted ltr">@{b.handle}</span></span><button className="linkish" onClick={() => fetch("/api/social", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: "block", user: b.id }) }).then(d.reload)}>رفع مسدودی</button></div>) : <p className="muted">کسی را مسدود نکرده‌اید.</p>}
          <p className="note">محتوای کاربر مسدودشده را نمی‌بینید و او نمی‌تواند زیر تحلیل‌های شما نظر بدهد.</p>
        </div>
      </div>
    </>
  );
}
