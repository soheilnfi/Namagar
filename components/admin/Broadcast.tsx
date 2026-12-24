"use client";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useState } from "react";
import { okLink, SEGMENT_FA, segmentFa, type Segment } from "@/lib/admin/subs";
import { api, Err, fa, Num, Section, toast, useApi, when } from "./ui";

type Row = { id: number; segment: Segment; message: string; link: string | null; recipients: number; created_at: string; by: string | null };
type D = { rows: Row[]; plans: { id: string; fa: string }[]; perHour: number };
const KINDS = Object.keys(SEGMENT_FA) as Segment["kind"][];
const MAX = 300;

export default function Broadcast() {
  const { data, error, reload } = useApi<D>("/api/admin/broadcast");
  const [kind, setKind] = useState<Segment["kind"]>("all"); const [plan, setPlan] = useState(""); const [days, setDays] = useState(7);
  const [text, setText] = useState(""); const [link, setLink] = useState(""); const [busy, setBusy] = useState(false);
  const planFa = (id: string) => data?.plans.find((p) => p.id === id)?.fa ?? id;
  const thePlan = plan || data?.plans[0]?.id || "";
  const seg: Segment = kind === "plan" ? { kind, plan: thePlan } : kind === "new" ? { kind, days } : { kind };
  const msg = text.trim(); const href = link.trim();
  const ready = msg.length >= 3 && (!href || okLink(href)) && (kind !== "plan" || !!thePlan) && (kind !== "new" || (days >= 1 && days <= 365));
  // Count first, ask with the number in front of the admin, and only then send.
  const send = async () => {
    setBusy(true);
    try {
      const qs = new URLSearchParams({ count: "1", kind, ...(seg.kind === "plan" ? { plan: seg.plan } : {}), ...(seg.kind === "new" ? { days: String(seg.days) } : {}) });
      const { n } = await api<{ n: number }>(`/api/admin/broadcast?${qs}`);
      if (!n) { toast(false, "این گروه گیرنده‌ای ندارد"); return; }
      if (!(await askYes(`این اعلان برای ${fa(n)} نفر (${segmentFa(seg, planFa)}) فرستاده شود؟`, { note: `«${msg}»${href ? ` · پیوند: ${href}` : ""} · اعلان فرستاده‌شده پس گرفته نمی‌شود.`, ok: "فرستاده شود" }))) return;
      const r = await api<{ recipients: number }>("/api/admin/broadcast", { segment: seg, message: msg, link: href });
      toast(true, `برای ${fa(r.recipients)} نفر فرستاده شد`); setText(""); setLink(""); reload();
    } catch (e) { toast(false, (e as Error).message); } finally { setBusy(false); }
  };
  return <>
    <Section title="اعلان همگانی">
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>اعلان درون‌برنامه (زنگوله‌ی بالای صفحه) برای یک گروه از کاربران. پیامک، ایمیل یا اعلان مرورگر فرستاده نمی‌شود. حساب‌های مسدود و حذف‌شده چیزی نمی‌گیرند.{data && ` در هر ساعت حداکثر ${fa(data.perHour)} اعلان.`}</p>
      <Err e={error} />
      <div className="stack">
        <div className="row"><span style={{ minWidth: 90 }}>گیرندگان</span>
          <Select value={kind} onChange={(e) => setKind(e.target.value as Segment["kind"])}>{KINDS.map((k) => <option key={k} value={k}>{SEGMENT_FA[k]}</option>)}</Select>
          {kind === "plan" && <Select value={thePlan} onChange={(e) => setPlan(e.target.value)}>{data?.plans.map((p) => <option key={p.id} value={p.id}>{p.fa}</option>)}</Select>}
          {kind === "new" && <><Num value={days} min={1} max={365} onChange={setDays} width={80} /> روز اخیر</>}
          {(kind === "paid" || kind === "free" || kind === "plan") && <span className="muted" style={{ fontSize: 12 }}>پلن سازمان هم حساب می‌شود.</span>}</div>
        <label>متن اعلان <small className="muted">{fa(msg.length)} از {fa(MAX)}</small>
          <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX} placeholder="مثلاً: ابزار تازه‌ی «جریان سفارش» اضافه شد." /></label>
        <div className="row"><span style={{ minWidth: 90 }}>پیوند (اختیاری)</span><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="/tools/orderflow" dir="ltr" maxLength={200} style={{ flex: 1, minWidth: 160 }} />
          {href && !okLink(href) && <span className="neg" style={{ fontSize: 12 }}>فقط نشانی داخل سایت که با / شروع شود.</span>}</div>
        <div className="row"><button className="btn primary" disabled={!ready || busy} onClick={send}>{busy ? "…" : "شمارش گیرندگان و ارسال"}</button>
          <span className="muted" style={{ fontSize: 12 }}>پیش از ارسال، تعداد گیرندگان نشان داده و تأیید گرفته می‌شود.</span></div>
      </div>
    </Section>
    <Section title="اعلان‌های فرستاده‌شده">
      <div className="scroll-x"><table className="tbl"><thead><tr><th>زمان</th><th>فرستنده</th><th>گیرندگان</th><th>تعداد</th><th>متن</th><th>پیوند</th></tr></thead><tbody>
        {data?.rows.map((r) => <tr key={r.id}><td>{when(r.created_at)}</td><td>{r.by ?? "—"}</td><td>{segmentFa(r.segment, planFa)}</td><td>{fa(r.recipients)}</td>
          <td style={{ whiteSpace: "normal", minWidth: 220 }}>{r.message}</td><td dir="ltr">{r.link ?? ""}</td></tr>)}
      </tbody></table></div>
      {data && !data.rows.length && <p className="muted">هنوز اعلانی فرستاده نشده.</p>}
    </Section>
  </>;
}
