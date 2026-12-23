"use client";
import { askYes } from "@/components/ui/Dialog";
import { Icon } from "@/components/icons";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChartEngine, CARD_DARK, LIGHT, type ChartType, type Drawing, type Overlay, type Study } from "@/lib/chart/engine";
import type { Candle } from "@/lib/market/types";
import { DEFAULT_PREFS, fmtNum, fmtTime, fmtDateTime, autoDecimals, type Prefs } from "@/lib/fmt";
import { usePrefs } from "@/lib/client/usePrefs";
import type { IdeaRow } from "@/lib/server/ideas";
import RichText from "./RichText";

export const DIR_FA: Record<string, string> = { long: "صعودی", short: "نزولی", neutral: "خنثی" };
export const STATUS_FA: Record<string, string> = { open: "باز", target: "به هدف رسید", stop: "حد ضرر خورد", expired: "پایان مهلت" };
export const TF_FA: Record<string, string> = { "1m": "۱ دقیقه", "5m": "۵ دقیقه", "15m": "۱۵ دقیقه", "1h": "۱ ساعت", "4h": "۴ ساعت", "1D": "روزانه", "1W": "هفتگی" };
const ago = (iso: string) => { const s = (Date.now() - Date.parse(iso)) / 1000; return s < 3600 ? `${Math.max(1, Math.round(s / 60))} دقیقه پیش` : s < 86400 ? `${Math.round(s / 3600)} ساعت پیش` : s < 2592000 ? `${Math.round(s / 86400)} روز پیش` : new Date(iso).toLocaleDateString("fa-IR"); };
export { ago };

export function DirBadge({ d }: { d: string }) { return <span className={`dir-badge ${d}`}>{d === "long" ? "▲" : d === "short" ? "▼" : "◆"} {DIR_FA[d]}</span>; }
export function StatusBadge({ s }: { s: string }) { return <span className={`st-badge ${s}`}>{STATUS_FA[s] ?? s}</span>; }
export function Verified() { return <span className="verified" title="حساب تأییدشده"><Icon n="check" size={10} /></span>; }

function Thumb({ v, dir }: { v: number[]; dir: string }) {
  if (v.length < 2) return <div className="idea-thumb" />;
  const min = Math.min(...v), max = Math.max(...v), w = 300, h = 120; const y = (x: number) => h - 8 - ((x - min) / (max - min || 1)) * (h - 16);
  const d = v.map((x, i) => `${i ? "L" : "M"}${((i / (v.length - 1)) * w).toFixed(1)},${y(x).toFixed(1)}`).join("");
  const col = dir === "short" ? "var(--down)" : dir === "long" ? "var(--up)" : "var(--accent)";
  return (
    <svg className="idea-thumb" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <path d={`${d}L${w},${h}L0,${h}Z`} fill={col} opacity=".12" /><path d={d} fill="none" stroke={col} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function IdeaCard({ i }: { i: IdeaRow }) {
  const p = usePrefs(); const dec = autoDecimals(i.entry);
  return (
    <Link href={`/ideas/${i.id}`} className="idea-card">
      <Thumb v={i.thumb} dir={i.direction} />
      <div className="idea-body">
        <div className="idea-meta"><b className="ltr">{i.symbol_name || i.symbol}</b><span className="muted">{TF_FA[i.tf]}</span><DirBadge d={i.direction} />{i.status !== "open" && <StatusBadge s={i.status} />}</div>
        <h3>{i.title}</h3>
        {i.direction !== "neutral" && <div className="idea-levels muted">ورود {fmtNum(i.entry, p, dec)} · هدف {fmtNum(i.target!, p, dec)} · حد ضرر {fmtNum(i.stop!, p, dec)}</div>}
        <div className="idea-foot"><span>{i.author.name}{i.author.verified && <Verified />}</span><span className="muted">{ago(i.created_at)}</span><span className="grow" /><span className="muted"><Icon n="heart" size={13} /> {fmtNum(i.likes, p, 0)}</span><span className="muted"><Icon n="chat" size={13} /> {fmtNum(i.comments, p, 0)}</span></div>
      </div>
    </Link>
  );
}

/** Interactive chart of an idea: the author's drawings, target/stop lines and the publish point. */
export function IdeaChart({ symbol, tf, chart, publishedAt, target, stop, direction }: { symbol: string; tf: string; chart: { type?: ChartType; overlays?: Overlay[]; studies?: Study[]; drawings?: Drawing[] }; publishedAt: number; target: number | null; stop: number | null; direction: string }) {
  const ref = useRef<HTMLCanvasElement>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let prefs: Prefs = DEFAULT_PREFS; try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem("ng.prefs") || "{}") }; } catch {}
    const e = new ChartEngine(ref.current!, { theme: prefs.theme === "light" ? LIGHT : CARD_DARK, formatPrice: (x) => fmtNum(x, prefs, autoDecimals(x)), formatTime: (t, w) => fmtTime(t, prefs, w) });
    e.type = chart.type ?? "candles"; e.overlays = chart.overlays ?? []; e.studies = chart.studies ?? [];
    const lines: Drawing[] = [];
    if (target) lines.push({ id: "target", tool: "hline", a: { t: publishedAt, p: target }, b: { t: publishedAt, p: target }, color: "#089981", dash: true });
    if (stop) lines.push({ id: "stop", tool: "hline", a: { t: publishedAt, p: stop }, b: { t: publishedAt, p: stop }, color: "#f23645", dash: true });
    e.setDrawings([...(chart.drawings ?? []), ...lines]);
    e.markers = [{ t: publishedAt, kind: direction === "short" ? "sell" : direction === "long" ? "buy" : "exit", label: "انتشار" }];
    fetch(`/api/candles?symbol=${symbol}&tf=${tf}&limit=500`).then((r) => r.json()).then((s) => {
      if (!s.candles) { setErr(s.error ?? "دیتای چارت در دسترس نیست"); return; }
      const iv: Record<string, number> = { "1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1D": 86400, "1W": 604800 };
      const c = s.candles as Candle[]; const at = c.findIndex((x) => x.t >= publishedAt);
      e.markers = e.markers.map((m) => ({ ...m, t: at >= 0 ? c[Math.max(0, at - (c[at].t > publishedAt ? 1 : 0))].t : c[c.length - 1]?.t ?? m.t }));
      e.setData(c, iv[tf] ?? 86400);
    }).catch(() => setErr("دیتای چارت در دسترس نیست"));
    return () => e.destroy();
  }, [symbol, tf, chart, publishedAt, target, stop, direction]);
  return <div className="idea-chart">{err ? <div className="muted" style={{ padding: 20 }}>{err}</div> : null}<canvas ref={ref} /></div>;
}

type C = { id: number; parent: number | null; body: string; deleted: boolean; likes: number; liked: boolean; at: string; author: { id: number; handle: string; name: string; verified: boolean }; mine: boolean };
/** Comment thread for any target (idea, symbol room, article, marketplace script). Polls every 20 s. */
export function Comments({ kind, refId, loggedIn, canModerate = false, title = "نظرها" }: { kind: string; refId: string; loggedIn: boolean; canModerate?: boolean; title?: string }) {
  const [items, setItems] = useState<C[]>([]); const [text, setText] = useState(""); const [reply, setReply] = useState<C | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = () => fetch(`/api/comments?kind=${kind}&ref=${encodeURIComponent(refId)}`).then((r) => (r.ok ? r.json() : [])).then(setItems).catch(() => 0);
  useEffect(() => { load(); const t = setInterval(load, 20_000); return () => clearInterval(t); }, [kind, refId]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    setErr(null);
    const r = await fetch("/api/comments", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ref: refId, body: text, parent: reply?.id }) });
    const j = await r.json(); if (!r.ok) { setErr(j.error); return; } setText(""); setReply(null); load();
  };
  const top = items.filter((c) => !c.parent); const kids = (id: number) => items.filter((c) => c.parent === id);
  const one = (c: C, nested = false) => (
    <div key={c.id} className={`cmt ${nested ? "nested" : ""}`}>
      <div className="cmt-head">{c.author.handle ? <Link href={`/u/${c.author.handle}`}><b>{c.author.name}</b></Link> : <b>{c.author.name}</b>}{c.author.verified && <Verified />}<span className="muted">{ago(c.at)}</span></div>
      {c.deleted ? <div className="muted">این نظر حذف شده است.</div> : <RichText text={c.body} />}
      {!c.deleted && <div className="cmt-acts">
        <button className={c.liked ? "on" : ""} disabled={!loggedIn} onClick={() => fetch(`/api/comments?like=${c.id}`, { method: "PUT" }).then(load)}><Icon n="heart" size={13} /> {c.likes || ""}</button>
        {loggedIn && !nested && <button onClick={() => setReply(c)}>پاسخ</button>}
        {(c.mine || canModerate) && <button onClick={async () => (await askYes("نظر حذف شود؟")) && fetch(`/api/comments?id=${c.id}`, { method: "DELETE" }).then(load)}>حذف</button>}
        {loggedIn && !c.mine && <ReportBtn kind="comment" refId={String(c.id)} />}
      </div>}
      {!nested && kids(c.id).map((k) => one(k, true))}
    </div>
  );
  return (
    <div className="panel">
      <h3>{title} <span className="muted" style={{ fontWeight: 400, fontSize: 14 }}>{items.filter((c) => !c.deleted).length.toLocaleString("fa-IR")}</span></h3>
      {loggedIn ? (
        <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
          {reply && <div className="muted" style={{ fontSize: 13 }}>پاسخ به {reply.author.name} <button className="linkish" onClick={() => setReply(null)}>لغو</button></div>}
          <textarea className="inp" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="نظر خود را بنویسید. توصیه‌ی خرید و فروش، تبلیغ کانال و شماره‌ی تماس مجاز نیست." />
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}><button className="btn primary-b" disabled={text.trim().length < 2} onClick={send}>ارسال</button>{err && <span className="down" style={{ fontSize: 13 }}>{err}</span>}</div>
        </div>
      ) : <p className="muted">برای نوشتن نظر <a href="/login">وارد شوید</a>.</p>}
      {top.length ? top.map((c) => one(c)) : <p className="muted">هنوز نظری نیست.</p>}
    </div>
  );
}

const REASONS: [string, string][] = [["advice", "توصیه‌ی خرید/فروش یا سیگنال‌فروشی"], ["manipulation", "تبلیغ هماهنگ یا دست‌کاری بازار"], ["channel", "تبلیغ کانال یا گروه بیرونی"], ["spam", "هرزنامه"], ["abuse", "توهین یا آزار"], ["impersonation", "جعل هویت"], ["other", "دیگر"]];
export function ReportBtn({ kind, refId, label = "گزارش" }: { kind: string; refId: string; label?: string }) {
  const [open, setOpen] = useState(false); const [done, setDone] = useState(false); const [reason, setReason] = useState("advice"); const [note, setNote] = useState("");
  if (done) return <span className="muted" style={{ fontSize: 12 }}>گزارش ثبت شد</span>;
  return (
    <>
      <button onClick={() => setOpen(true)}>{label}</button>
      {open && (
        <div className="modal-bg" onClick={() => setOpen(false)}>
          <div className="modal" style={{ padding: 18 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>گزارش تخلف</h3>
            {REASONS.map(([k, fa]) => <label key={k} style={{ display: "flex", gap: 8, padding: "5px 0", fontSize: 14 }}><input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} />{fa}</label>)}
            <textarea className="inp" style={{ width: "100%", marginTop: 8 }} rows={2} maxLength={500} placeholder="توضیح (اختیاری)" value={note} onChange={(e) => setNote(e.target.value)} />
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <button className="btn primary-b" onClick={async () => { await fetch("/api/social", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: "report", kind, ref: refId, reason, note }) }); setDone(true); setOpen(false); }}>ارسال گزارش</button>
              <button className="btn" onClick={() => setOpen(false)}>انصراف</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function FollowBtn({ kind, target, initial, loggedIn }: { kind: "user" | "symbol"; target: string; initial: boolean; loggedIn: boolean }) {
  const [on, setOn] = useState(initial); useEffect(() => setOn(initial), [initial]);
  if (!loggedIn) return <a className="btn" href="/login">دنبال کردن</a>;
  return <button className={`btn ${on ? "" : "primary-b"}`} onClick={async () => { const r = await fetch("/api/social", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act: "follow", kind, target }) }); const j = await r.json(); if (r.ok) setOn(j.following); }}>{on ? <>دنبال می‌کنید <Icon n="check" size={14} /></> : "دنبال کردن"}</button>;
}

export function Revisions({ revs }: { revs: { n: number; title: string; body: string; created_at: string }[] }) {
  const p = usePrefs(); const [open, setOpen] = useState<number | null>(null);
  if (revs.length < 2) return null;
  return (
    <details className="revs"><summary>سابقه‌ی ویرایش ({revs.length - 1})</summary>
      {revs.map((r) => <div key={r.n}><button className="linkish" onClick={() => setOpen(open === r.n ? null : r.n)}>{r.n === 0 ? "متن اصلی" : `ویرایش ${r.n}`} · {fmtDateTime(Date.parse(r.created_at) / 1000, p)}</button>{open === r.n && <div className="rev-body"><b>{r.title}</b><RichText text={r.body} /></div>}</div>)}
    </details>
  );
}
