"use client";
import Select from "@/components/ui/Select";
import { useEffect, useState } from "react";
import RichText from "@/components/social/RichText";
import { act, ago, Err, fa, Section, useApi, when } from "./ui";

type Row = { id: number; subject: string; category: string; status: string; priority: number; rating: number | null; updated_at: string; email: string; display_name: string; assignee: string | null; msgs: number; plan: string | null; late: boolean };
type List = { rows: Row[]; staff: { id: number; name: string }[]; counts: Record<string, number>; categories: Record<string, string>; statusFa: Record<string, string>; canned: { title: string; body: string }[] };
type Thread = { ticket: Row & { user_id: number; assigned_to: number | null }; messages: { id: number; staff: boolean; internal: boolean; body: string; created_at: string; author: string; real_author: string }[] };
const PRIO: Record<number, string> = { 1: "بالا", 2: "عادی", 3: "پایین" };

export default function Tickets({ openUser }: { openUser: (id: number) => void }) {
  const [status, setStatus] = useState("open"); const [mine, setMine] = useState(false); const [q, setQ] = useState(""); const [sel, setSel] = useState<number | null>(null);
  const { data, error, reload } = useApi<List>(`/api/admin/tickets?status=${status}&mine=${mine ? 1 : 0}&q=${encodeURIComponent(q)}`);
  return (
    <div className="adm-split">
      <Section title="صف پشتیبانی">
        <div className="tseg">{["open", "answered", "closed", "all"].map((s) => <button key={s} className={status === s ? "on" : ""} onClick={() => setStatus(s)}>{s === "all" ? "همه" : data?.statusFa[s] ?? s}{s !== "all" && data?.counts[s] ? ` (${fa(data.counts[s])})` : ""}</button>)}</div>
        <div className="row" style={{ marginBottom: 8 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="موضوع، ایمیل یا شماره" style={{ flex: 1 }} /><label className="row" style={{ gap: 4 }}><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />مال من</label></div>
        <Err e={error} />
        <div className="adm-queue">{data?.rows.map((t) => <button key={t.id} className={`adm-q ${sel === t.id ? "on" : ""} ${t.late ? "late" : ""}`} onClick={() => setSel(t.id)}>
          <div><b>#{t.id}</b> {t.subject}</div>
          <div className="muted">{t.display_name} · {data.categories[t.category]} · {ago(t.updated_at)}{t.priority === 1 && <span className="chip neg">اولویت بالا</span>}{t.plan && <span className="chip">مشترک</span>}{t.late && <span className="chip neg">دیر شده</span>}{t.assignee && ` · ${t.assignee}`}</div>
        </button>)}{data && !data.rows.length && <p className="muted">تیکتی نیست.</p>}</div>
      </Section>
      {sel && data ? <TicketView id={sel} list={data} onChange={reload} openUser={openUser} /> : <Section title="—"><p className="muted">یک تیکت را انتخاب کنید.</p></Section>}
    </div>
  );
}

function TicketView({ id, list, onChange, openUser }: { id: number; list: List; onChange: () => void; openUser: (id: number) => void }) {
  const { data: t, error, reload } = useApi<Thread>(`/api/admin/tickets?id=${id}`);
  const [body, setBody] = useState(""); useEffect(() => setBody(""), [id]);
  const run = async (b: object, ok: string) => { const r = await act(`/api/admin/tickets?id=${id}`, b, ok); if (r) { reload(); onChange(); } return r; };
  if (!t) return <Err e={error} />;
  const k = t.ticket;
  return (
    <Section title={`#${k.id} — ${k.subject}`} actions={<button className="btn sm" onClick={() => openUser(k.user_id)}>پرونده‌ی کاربر</button>}>
      <div className="row" style={{ marginBottom: 10, fontSize: 13 }}>
        <span>{k.display_name} <span dir="ltr" className="muted">{k.email}</span></span>
        <Select value={k.status} onChange={(e) => run({ act: "status", status: e.target.value }, "وضعیت تغییر کرد")}>{Object.entries(list.statusFa).map(([s, v]) => <option key={s} value={s}>{v}</option>)}</Select>
        <Select value={k.priority} onChange={(e) => run({ act: "priority", priority: Number(e.target.value) }, "اولویت تغییر کرد")}>{[1, 2, 3].map((p) => <option key={p} value={p}>اولویت {PRIO[p]}</option>)}</Select>
        <Select value={k.assigned_to ?? ""} onChange={(e) => run({ act: "assign", to: e.target.value ? Number(e.target.value) : null }, "ارجاع شد")}><option value="">بدون مسئول</option>{list.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
        {k.rating && <span>رضایت: {"★".repeat(k.rating)}</span>}
      </div>
      <div className="thread">{t.messages.map((m) => <div key={m.id} className={`msg ${m.internal ? "internal" : m.staff ? "staff" : ""}`}>
        <div className="muted" style={{ fontSize: 12 }}>{m.internal ? `یادداشت داخلی — ${m.real_author}` : m.staff ? `پشتیبانی (${m.real_author})` : m.author} · {when(m.created_at)}</div><RichText text={m.body} /></div>)}</div>
      {!!list.canned.length && <div className="row" style={{ marginBottom: 6 }}><span className="muted">پاسخ آماده:</span>{list.canned.map((c) => <button key={c.title} className="btn sm" onClick={() => setBody((b) => (b ? b + "\n\n" : "") + c.body.replace("{name}", k.display_name))}>{c.title}</button>)}</div>}
      <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="پاسخ به کاربر یا یادداشت داخلی…" />
      <div className="row" style={{ marginTop: 6 }}>
        <button className="btn sm primary" disabled={!body.trim()} onClick={async () => { if (await run({ act: "reply", body }, "پاسخ فرستاده شد")) setBody(""); }}>ارسال پاسخ</button>
        <button className="btn sm" disabled={!body.trim()} onClick={async () => { if (await run({ act: "reply", body, close: true }, "پاسخ فرستاده و بسته شد")) setBody(""); }}>ارسال و بستن</button>
        <button className="btn sm" disabled={!body.trim()} onClick={async () => { if (await run({ act: "note", body }, "یادداشت ثبت شد")) setBody(""); }}>یادداشت داخلی</button>
      </div>
    </Section>
  );
}

export function Canned() {
  const { data, reload } = useApi<{ value: { title: string; body: string }[] }>("/api/admin/settings?key=cannedReplies");
  const [l, setL] = useState<{ title: string; body: string }[]>([]); useEffect(() => { if (data) setL(data.value); }, [data]);
  return (
    <Section title="پاسخ‌های آماده" actions={<><button className="btn sm" onClick={() => setL([...l, { title: "", body: "" }])}>+ پاسخ</button><button className="btn sm primary" onClick={() => act("/api/admin/settings", { key: "cannedReplies", value: l }, "ذخیره شد", reload)}>ذخیره</button></>}>
      <p className="muted" style={{ fontSize: 12 }}>{"{name}"} با نام کاربر جایگزین می‌شود.</p>
      {l.map((c, i) => <div key={i} className="adm-card stack"><div className="row"><input value={c.title} placeholder="عنوان" onChange={(e) => setL(l.map((x, j) => j === i ? { ...x, title: e.target.value } : x))} style={{ flex: 1 }} /><button className="btn sm" onClick={() => setL(l.filter((_, j) => j !== i))}>حذف</button></div>
        <textarea rows={3} value={c.body} onChange={(e) => setL(l.map((x, j) => j === i ? { ...x, body: e.target.value } : x))} /></div>)}
    </Section>
  );
}
