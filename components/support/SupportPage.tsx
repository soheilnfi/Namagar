"use client";
import Select from "@/components/ui/Select";
import { Icon } from "@/components/icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import RichText from "@/components/social/RichText";

type Faq = { id: number; category: string; q: string; a: string };
type Ticket = { id: number; subject: string; category: string; status: string; rating: number | null; created_at: string; updated_at: string };
type Data = { faq: Faq[]; tickets: Ticket[]; categories: Record<string, string>; status: Record<string, string>; contact: { email: string; telegram: string; phone: string; hours: string; slaHours: number }; signedIn: boolean };
type Thread = { ticket: Ticket; messages: { id: number; staff: boolean; body: string; created_at: string; author: string }[] };
const when = (s: string) => new Date(s).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" });
const norm = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase();

export default function SupportPage() {
  const sp = useSearchParams();
  const [d, setD] = useState<Data | null>(null); const [q, setQ] = useState(""); const [open, setOpen] = useState<number | null>(Number(sp.get("t")) || null);
  const [creating, setCreating] = useState(false); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => fetch("/api/support").then((r) => r.json()).then(setD), []);
  useEffect(() => { load(); }, [load]);
  const faq = useMemo(() => { const n = norm(q.trim()); return (d?.faq ?? []).filter((f) => !n || norm(f.q).includes(n) || norm(f.a).includes(n)); }, [d, q]);
  const cats = [...new Set(faq.map((f) => f.category))];
  if (!d) return <div className="page"><p className="muted">…</p></div>;
  const post = async (body: object) => { setErr(null); const r = await fetch("/api/support", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) { setErr(j.error ?? "خطا"); return null; } return j; };

  return (
    <div className="page trade support" style={{ maxWidth: 900 }}>
      <h1 className="page-title">پشتیبانی</h1>
      {open ? <ThreadView id={open} post={post} statusFa={d.status} onBack={() => { setOpen(null); load(); }} err={err} /> : <>
        <section className="panel sec">
          <div className="panel-head"><h3>سؤالات متداول</h3><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو در پرسش‌ها…" style={{ flex: 1, maxWidth: 320 }} /></div>
          {cats.map((c) => <div key={c} style={{ marginBottom: 12 }}><h4>{c}</h4>{faq.filter((f) => f.category === c).map((f) => <details key={f.id} className="faq"><summary>{f.q}</summary><RichText text={f.a} /></details>)}</div>)}
          {!faq.length && <p className="muted">{q ? "پرسشی پیدا نشد؛ برای ما تیکت بفرستید." : "هنوز پرسشی ثبت نشده."}</p>}
        </section>
        <section className="panel sec">
          <div className="panel-head"><h3>تیکت‌های من</h3>{d.signedIn && !creating && <button className="btn sm primary" onClick={() => setCreating(true)}>تیکت تازه</button>}</div>
          {!d.signedIn ? <p>برای ارسال تیکت <a href="/login?next=/support">وارد شوید</a>.</p> : <>
            {creating && <form className="stack" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const j = await post({ act: "new", subject: f.get("s"), category: f.get("c"), body: f.get("b") }); if (j) { setCreating(false); setOpen(j.id); } }}>
              <div className="row"><input name="s" placeholder="موضوع" required minLength={4} maxLength={150} style={{ flex: 1 }} /><Select name="c">{Object.entries(d.categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
              <textarea name="b" required minLength={10} maxLength={5000} rows={6} placeholder="مشکل را با جزئیات بنویسید: چه کردید، چه انتظار داشتید و چه دیدید. رمز یا کد تأیید را هرگز ننویسید." />
              {err && <div className="note err">{err}</div>}
              <div className="row"><button className="btn primary">ارسال</button><button type="button" className="btn" onClick={() => setCreating(false)}>انصراف</button></div>
            </form>}
            <table className="tbl"><tbody>{d.tickets.map((t) => <tr key={t.id} onClick={() => setOpen(t.id)} style={{ cursor: "pointer" }}><td>#{t.id}</td><td>{t.subject}</td><td>{d.categories[t.category]}</td>
              <td className={t.status === "answered" ? "pos" : ""}>{d.status[t.status]}</td><td className="muted">{when(t.updated_at)}</td></tr>)}</tbody></table>
            {!d.tickets.length && !creating && <p className="muted">تیکتی ندارید.</p>}
          </>}
        </section>
        {(d.contact.email || d.contact.telegram || d.contact.phone) && <section className="panel sec"><div className="panel-head"><h3>راه‌های دیگر</h3></div>
          {d.contact.email && <div>ایمیل: <a href={`mailto:${d.contact.email}`} dir="ltr">{d.contact.email}</a></div>}
          {d.contact.telegram && <div>تلگرام: <span dir="ltr">{d.contact.telegram}</span></div>}
          {d.contact.phone && <div>تلفن: <span dir="ltr">{d.contact.phone}</span></div>}
          <p className="muted">ساعت پاسخ‌گویی: {d.contact.hours}. معمولاً تا {d.contact.slaHours} ساعت پاسخ می‌دهیم.</p></section>}
      </>}
    </div>
  );
}

function ThreadView({ id, post, statusFa, onBack, err }: { id: number; post: (b: object) => Promise<unknown>; statusFa: Record<string, string>; onBack: () => void; err: string | null }) {
  const [t, setT] = useState<Thread | null>(null); const [body, setBody] = useState("");
  const load = useCallback(() => fetch(`/api/support?id=${id}`).then((r) => r.ok ? r.json() : null).then(setT), [id]);
  useEffect(() => { load(); }, [load]);
  if (!t) return <p className="muted">…</p>;
  return (
    <section className="panel sec">
      <div className="panel-head"><button className="btn sm" onClick={onBack}><Icon n="right" size={14} /> بازگشت</button><h3>#{t.ticket.id} — {t.ticket.subject}</h3><span className="muted">{statusFa[t.ticket.status]}</span></div>
      <div className="thread">{t.messages.map((m) => <div key={m.id} className={`msg ${m.staff ? "staff" : "me"}`}><div className="muted" style={{ fontSize: 12 }}>{m.author} · {when(m.created_at)}</div><RichText text={m.body} /></div>)}</div>
      {t.ticket.status !== "closed" ? <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (await post({ act: "reply", id, body })) { setBody(""); load(); } }}>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} required maxLength={5000} placeholder="پاسخ شما…" />
        {err && <div className="note err">{err}</div>}
        <div className="row"><button className="btn primary">ارسال</button><button type="button" className="btn" onClick={async () => { if (await post({ act: "close", id })) load(); }}>مشکل حل شد؛ بستن تیکت</button></div>
      </form> : <p className="muted">این تیکت بسته است. برای موضوع تازه، تیکت تازه بفرستید.</p>}
      {(t.ticket.status === "closed" || t.ticket.status === "answered") && <div className="row" style={{ marginTop: 10 }}><span>از پاسخ راضی بودید؟</span>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} className={`btn sm ${t.ticket.rating === n ? "primary" : ""}`} onClick={async () => { if (await post({ act: "rate", id, rating: n })) load(); }}>{Array.from({ length: n }, (_, k) => <Icon key={k} n="star" size={13} />)}</button>)}</div>}
    </section>
  );
}
