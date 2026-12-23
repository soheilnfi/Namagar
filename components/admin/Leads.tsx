"use client";
import { askText, askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useState } from "react";
import { act, Err, Section, useApi, when } from "./ui";

const KIND: Record<string, string> = { business: "کسب‌وکار و سفیدبرچسب", broker: "اتصال کارگزاری", education: "برنامه‌ی آموزشی", ads: "تبلیغات", careers: "همکاری شغلی", partner: "همکاری در فروش", media: "رسانه" };
const ST: Record<string, string> = { new: "تازه", contacted: "تماس گرفته شد", closed: "بسته", all: "همه" };
type L = { id: number; kind: string; name: string; company: string; contact: string; message: string; status: string; note: string; created_at: string };
export default function Leads() {
  const [st, setSt] = useState("new"); const { data, error, reload } = useApi<{ rows: L[]; counts: Record<string, number> }>(`/api/admin/leads?status=${st}`);
  return <Section title="درخواست‌های فرم‌های سایت">
    <div className="tseg">{Object.keys(ST).map((k) => <button key={k} className={st === k ? "on" : ""} onClick={() => setSt(k)}>{ST[k]}{data?.counts[k] ? ` (${data.counts[k].toLocaleString("fa-IR")})` : ""}</button>)}</div>
    <Err e={error} />
    <div className="adm-leads">{data?.rows.map((l) => <div key={l.id} className="adm-lead">
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}><b>{l.name}{l.company && ` — ${l.company}`}</b><span className="chip">{KIND[l.kind] ?? l.kind}</span></div>
      <div className="muted" style={{ fontSize: 12 }} dir="auto">{l.contact} · {when(l.created_at)}</div>
      <p style={{ whiteSpace: "pre-wrap", margin: "8px 0" }}>{l.message}</p>
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        {(["new", "contacted", "closed"] as const).filter((x) => x !== l.status).map((x) => <button key={x} className="btn sm" onClick={() => act("/api/admin/leads", { id: l.id, status: x }, "ثبت شد", reload)}>{ST[x]}</button>)}
        <button className="btn sm" onClick={async () => { const n = await askText("یادداشت داخلی", l.note, { empty: true, multiline: true, ok: "ذخیره" }); if (n != null) act("/api/admin/leads", { id: l.id, note: n }, "ذخیره شد", reload); }}>یادداشت{l.note ? " ✎" : ""}</button>
      </div>
      {l.note && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>یادداشت: {l.note}</div>}
    </div>)}{data && !data.rows.length && <p className="muted">درخواستی نیست.</p>}</div>
  </Section>;
}
type E = { id: number; at: string; country: string; title: string; importance: number; actual: string; forecast: string; previous: string; note: string };
const blank = { at: "", country: "IR", title: "", importance: 2, actual: "", forecast: "", previous: "", note: "" };
const tehranLocal = (iso: string) => { const d = new Date(new Date(iso).getTime() + 3.5 * 3600_000); return d.toISOString().slice(0, 16); };
export function EconCalendar() {
  const { data, error, reload } = useApi<{ rows: E[] }>("/api/admin/calendar"); const [f, setF] = useState<typeof blank & { id?: number }>(blank);
  const save = () => act("/api/admin/calendar", f, "ذخیره شد", () => { setF(blank); reload(); });
  return <Section title="تقویم اقتصادی">
    <p className="muted" style={{ fontSize: 12 }}>رویدادها در پنل کناری و صفحه‌ی تقویم نمایش داده می‌شوند. زمان به وقت تهران وارد شود.</p>
    <div className="adm-form">
      <label>زمان (تهران)<input type="datetime-local" value={f.at} onChange={(e) => setF({ ...f, at: e.target.value })} /></label>
      <label>کشور یا بازار<input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} placeholder="IR، US، OPEC…" /></label>
      <label style={{ gridColumn: "1/-1" }}>عنوان<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="اعلام نرخ تورم مرکز آمار" /></label>
      <label>اهمیت<Select value={f.importance} onChange={(e) => setF({ ...f, importance: Number(e.target.value) })}><option value={1}>کم</option><option value={2}>متوسط</option><option value={3}>زیاد</option></Select></label>
      <label>قبلی<input value={f.previous} onChange={(e) => setF({ ...f, previous: e.target.value })} /></label>
      <label>پیش‌بینی<input value={f.forecast} onChange={(e) => setF({ ...f, forecast: e.target.value })} /></label>
      <label>واقعی<input value={f.actual} onChange={(e) => setF({ ...f, actual: e.target.value })} /></label>
    </div>
    <div className="row" style={{ gap: 6, margin: "8px 0 14px" }}><button className="btn sm primary" disabled={!f.at || f.title.length < 3} onClick={save}>{f.id ? "ذخیره‌ی تغییر" : "افزودن رویداد"}</button>{f.id && <button className="btn sm" onClick={() => setF(blank)}>انصراف</button>}</div>
    <Err e={error} />
    <table className="tbl"><thead><tr><th>زمان</th><th>عنوان</th><th>اهمیت</th><th>قبلی / پیش‌بینی / واقعی</th><th /></tr></thead>
      <tbody>{data?.rows.map((e) => <tr key={e.id}><td>{when(e.at)}</td><td>{e.country} · {e.title}</td><td>{"●".repeat(e.importance)}</td><td>{e.previous || "—"} / {e.forecast || "—"} / {e.actual || "—"}</td>
        <td><button className="btn sm" onClick={() => setF({ ...e, at: tehranLocal(e.at) })}>ویرایش</button> <button className="btn sm" onClick={async () => (await askYes("حذف شود؟")) && act("/api/admin/calendar", { delete: e.id }, "حذف شد", reload)}>حذف</button></td></tr>)}</tbody></table>
  </Section>;
}
