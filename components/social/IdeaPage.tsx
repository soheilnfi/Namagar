"use client";
import { askYes, tell } from "@/components/ui/Dialog";
import { Icon } from "@/components/icons";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtDateTime, autoDecimals } from "@/lib/fmt";
import { ideaReturn, type Dir } from "@/lib/social/outcome";
import type { IdeaRow } from "@/lib/server/ideas";
import RichText from "./RichText";
import { IdeaChart, DirBadge, StatusBadge, Verified, Comments, ReportBtn, Revisions, TF_FA, ago } from "./IdeaParts";

type Full = IdeaRow & { body: string; chart: Record<string, unknown>; hidden: boolean; deleted: boolean; mine: boolean; canModerate: boolean;
  updates: { id: number; body: string; price: number | null; created_at: string }[]; revisions: { n: number; title: string; body: string; created_at: string }[] };

export default function IdeaPage({ id, loggedIn }: { id: number; loggedIn: boolean }) {
  const p = usePrefs(); const d = useJson<Full>(`/api/ideas/${id}`);
  const [liked, setLiked] = useState<boolean | null>(null); const [saved, setSaved] = useState<boolean | null>(null); const [reshared, setReshared] = useState<boolean | null>(null); const [reshares, setReshares] = useState<number | null>(null); const [likes, setLikes] = useState<number | null>(null);
  const [edit, setEdit] = useState<{ title: string; body: string } | null>(null); const [upd, setUpd] = useState(""); const [err, setErr] = useState<string | null>(null);
  const i = d.data;
  const chart = useMemo(() => (i?.chart ?? {}) as Parameters<typeof IdeaChart>[0]["chart"], [i?.chart]);
  if (d.error) return <div className="panel">{d.error}</div>;
  if (!i) return <p className="muted">در حال بارگذاری…</p>;
  const dec = autoDecimals(i.entry); const pub = Math.floor(Date.parse(i.created_at) / 1000);
  const ret = i.resolved_price != null ? ideaReturn(i.direction as Dir, i.entry, i.resolved_price) : null;
  const act = async (action: "like" | "save" | "reshare") => {
    if (!loggedIn) { location.href = `/login?next=/ideas/${id}`; return; }
    const r = await fetch(`/api/ideas/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }); const j = await r.json();
    if (j.error) { await tell(j.error); return; }
    if (action === "reshare") { setReshared(j.reshared); setReshares((reshares ?? i.reshares ?? 0) + (j.reshared ? 1 : -1)); return; }
    if (action === "like") { setLiked(j.liked); setLikes((likes ?? i.likes) + (j.liked ? 1 : -1)); } else setSaved(j.saved);
  };
  const isLiked = liked ?? i.liked; const isSaved = saved ?? i.saved;
  return (
    <>
      {(i.hidden || i.deleted) && <div className="warn-box">{i.deleted ? "این تحلیل را نویسنده حذف کرده است؛ فقط شما می‌بینید و در آمار عملکرد باقی می‌ماند." : "این تحلیل به دلیل گزارش تخلف پنهان شده است."}</div>}
      <div className="idea-head">
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <Link href={`/ideas?symbol=${i.symbol}`} className="ltr" style={{ fontWeight: 700, fontSize: 15 }}>{i.symbol_name || i.symbol}</Link>
          <span className="muted">{TF_FA[i.tf]}</span><DirBadge d={i.direction} /><StatusBadge s={i.status} />
        </div>
        <h1 className="page-title" style={{ margin: "10px 0" }}>{i.title}</h1>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 14 }}>
          <Link href={`/u/${i.author.handle}`}><b>{i.author.name}</b></Link>{i.author.verified && <Verified />}<span className="muted">@{i.author.handle}</span>
          <span className="muted">· {fmtDateTime(pub, p)}</span>{i.edits > 0 && <span className="muted">· ویرایش‌شده</span>}
          <span className="grow" />
          <button className={`btn ${isLiked ? "primary-b" : ""}`} onClick={() => act("like")}><Icon n="heart" size={15} /> {fmtNum(likes ?? i.likes, p, 0)}</button>
          {!i.mine && <button className={`btn ${(reshared ?? i.reshared) ? "primary-b" : ""}`} title="نمایش در خوراک دنبال‌کنندگان شما" onClick={() => act("reshare")}><Icon n="replay" size={15} /> بازنشر {fmtNum(reshares ?? i.reshares ?? 0, p, 0)}</button>}
          <button className="btn" onClick={() => act("save")}>{isSaved ? <>ذخیره شد <Icon n="check" size={14} /></> : "ذخیره"}</button>
          <button className="btn" onClick={() => navigator.share ? navigator.share({ title: i.title, url: location.href }).catch(() => 0) : navigator.clipboard?.writeText(location.href)}>اشتراک</button>
          {loggedIn && !i.mine && <span className="cmt-acts"><ReportBtn kind="idea" refId={String(i.id)} /></span>}
        </div>
      </div>
      <div className="panel" style={{ padding: 0, overflow: "hidden", marginBottom: 16 }}>
        <IdeaChart symbol={i.symbol} tf={i.tf} chart={chart} publishedAt={pub} target={i.target} stop={i.stop} direction={i.direction} />
      </div>
      <div className="ideas-layout">
        <div style={{ display: "grid", gap: 16 }}>
          <div className="panel">
            {edit ? (
              <div style={{ display: "grid", gap: 8 }}>
                <input className="inp" value={edit.title} maxLength={120} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
                <textarea className="inp" rows={10} value={edit.body} maxLength={8000} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
                <p className="note" style={{ margin: 0 }}>متن قبلی در «سابقه‌ی ویرایش» برای همه می‌ماند. جهت، هدف و حد ضرر تغییر نمی‌کند؛ برای تغییر نظر، به‌روزرسانی بنویسید.</p>
                <div style={{ display: "flex", gap: 8 }}><button className="btn primary-b" onClick={async () => { const r = await fetch(`/api/ideas/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(edit) }); const j = await r.json(); if (!r.ok) setErr(j.error); else { setEdit(null); d.reload(); } }}>ذخیره</button><button className="btn" onClick={() => setEdit(null)}>انصراف</button></div>
              </div>
            ) : <RichText text={i.body} />}
            {err && <div className="down" style={{ fontSize: 13 }}>{err}</div>}
            <Revisions revs={i.revisions} />
            {i.mine && !edit && !i.deleted && <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button className="btn" onClick={() => setEdit({ title: i.title, body: i.body })}>ویرایش متن</button>
              <button className="btn" onClick={async () => { if (await askYes("تحلیل حذف شود؟ در آمار عملکرد شما باقی می‌ماند.")) { await fetch(`/api/ideas/${id}`, { method: "DELETE" }); location.href = "/ideas"; } }}>حذف</button>
            </div>}
          </div>
          {(i.updates.length > 0 || i.mine) && (
            <div className="panel">
              <h3>به‌روزرسانی‌ها</h3>
              {i.updates.map((u) => <div key={u.id} className="upd"><div className="muted" style={{ fontSize: 12 }}>{fmtDateTime(Date.parse(u.created_at) / 1000, p)}{u.price != null && ` · قیمت ${fmtNum(u.price, p, dec)}`}</div><RichText text={u.body} /></div>)}
              {i.mine && !i.deleted && <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                <textarea className="inp" rows={2} maxLength={2000} value={upd} onChange={(e) => setUpd(e.target.value)} placeholder="به‌روزرسانی تازه (با تاریخ و قیمت لحظه ثبت می‌شود)" />
                <button className="btn" style={{ justifySelf: "start" }} disabled={upd.trim().length < 5} onClick={async () => { const r = await fetch(`/api/ideas/${id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ update: upd }) }); const j = await r.json(); if (!r.ok) setErr(j.error); else { setUpd(""); d.reload(); } }}>افزودن</button>
              </div>}
            </div>
          )}
          <Comments kind="idea" refId={String(i.id)} loggedIn={loggedIn} canModerate={i.canModerate} />
        </div>
        <aside className="panel" style={{ alignSelf: "start" }}>
          <h3>جزئیات</h3>
          <dl className="kv">
            <dt>جهت</dt><dd><DirBadge d={i.direction} /></dd>
            <dt>قیمت انتشار</dt><dd className="num">{fmtNum(i.entry, p, dec)}</dd>
            {i.target != null && <><dt>هدف</dt><dd className="num up">{fmtNum(i.target, p, dec)} ({fmtNum(((i.target / i.entry) - 1) * 100, p, 1)}٪)</dd></>}
            {i.stop != null && <><dt>حد ضرر</dt><dd className="num down">{fmtNum(i.stop, p, dec)} ({fmtNum(((i.stop / i.entry) - 1) * 100, p, 1)}٪)</dd></>}
            <dt>مهلت</dt><dd>{fmtDateTime(Date.parse(i.horizon_at) / 1000, p)}</dd>
            <dt>وضعیت</dt><dd><StatusBadge s={i.status} /></dd>
            {i.resolved_at && <><dt>زمان نتیجه</dt><dd>{fmtDateTime(Date.parse(i.resolved_at) / 1000, p)}</dd></>}
            {ret != null && i.direction !== "neutral" && <><dt>بازده در جهت تحلیل</dt><dd className={`num ${ret >= 0 ? "up" : "down"}`}>{fmtNum(ret, p, 1)}٪</dd></>}
            <dt>بازدید</dt><dd>{fmtNum(i.views, p, 0)}</dd>
          </dl>
          <p className="note">نتیجه با کندل‌های {TF_FA[i.tf]} بعد از انتشار سنجیده می‌شود. اگر در یک کندل هم هدف و هم حد ضرر لمس شود، حد ضرر حساب می‌شود. این تحلیل نظر نویسنده است، نه توصیه‌ی خرید و فروش.</p>
          <p className="note">منتشرشده {ago(i.created_at)}</p>
        </aside>
      </div>
    </>
  );
}
