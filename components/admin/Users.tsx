"use client";
import { askText, askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useState } from "react";
import { act, ago, Err, fa, Section, useApi, when } from "./ui";

type Row = { id: number; email: string; display_name: string; handle: string | null; role: string; banned: boolean; totp: boolean; created_at: string; plan: string | null; last_seen: string | null };
type List = { rows: Row[]; total: number; roles: Record<string, string>; canRole: boolean };
type Detail = {
  user: Row & { verified: boolean; banned_at: string | null; phone: string | null; phone_verified_at: string | null; deleted_at: string | null; ref_code: string | null; referred_by: number | null };
  plan: { id: string; fa: string; expiresAt: string | null; via?: string };
  payments: { id: string; plan: string; months: number; amount_rial: string; status: string; ref_id: string | null; discount_code: string | null; created_at: string }[];
  sessions: { id: number; ip: string | null; user_agent: string | null; last_seen: string }[];
  events: { kind: string; ip: string | null; created_at: string }[];
  tickets: { id: number; subject: string; status: string; updated_at: string }[];
  counts: Record<string, number>; history: { action: string; after: Record<string, unknown> | null; created_at: string; by: string }[];
};

export default function Users({ canWrite, plans, initial }: { canWrite: boolean; plans: { id: string; fa: string }[]; initial?: number | null }) {
  const [q, setQ] = useState(""); const [filter, setFilter] = useState(""); const [page, setPage] = useState(0); const [sel, setSel] = useState<number | null>(initial ?? null);
  const url = `/api/admin/users?q=${encodeURIComponent(q)}&filter=${filter}&page=${page}`;
  const { data, error, reload } = useApi<List>(url);
  if (sel) return <UserDetail id={sel} canWrite={canWrite} plans={plans} roles={data?.roles ?? {}} canRole={!!data?.canRole} onBack={() => { setSel(null); reload(); }} />;
  return (
    <Section title={`کاربران${data ? ` (${fa(data.total)})` : ""}`} actions={<a className="btn sm" href={url.replace("?", "?format=csv&")}>خروجی CSV</a>}>
      <div className="row" style={{ marginBottom: 10 }}>
        <input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="ایمیل، نام، شناسه، موبایل…" style={{ flex: 1 }} />
        <Select value={filter} onChange={(e) => { setFilter(e.target.value); setPage(0); }}>
          <option value="">همه</option><option value="paid">مشترک</option><option value="new">۷ روز اخیر</option><option value="staff">کارکنان</option><option value="banned">مسدود</option>
        </Select>
      </div>
      <Err e={error} />
      <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>نام</th><th>ایمیل</th><th>پلن</th><th>نقش</th><th>آخرین فعالیت</th><th>عضویت</th></tr></thead><tbody>
        {data?.rows.map((u) => <tr key={u.id} onClick={() => setSel(u.id)} style={{ cursor: "pointer" }}>
          <td>{u.id}</td><td>{u.display_name} {u.banned && <span className="chip neg">مسدود</span>} {u.totp && <span className="chip" title="ورود دومرحله‌ای">2FA</span>}</td>
          <td dir="ltr">{u.email}</td><td>{u.plan ? plans.find((p) => p.id === u.plan)?.fa ?? u.plan : "—"}</td><td>{u.role === "user" ? "" : data.roles[u.role] ?? u.role}</td><td>{ago(u.last_seen)}</td><td>{when(u.created_at)}</td></tr>)}
      </tbody></table></div>
      {data && data.total > 50 && <div className="row" style={{ marginTop: 8 }}><button className="btn sm" disabled={!page} onClick={() => setPage(page - 1)}>قبلی</button><span className="muted">صفحه‌ی {fa(page + 1)} از {fa(Math.ceil(data.total / 50))}</span><button className="btn sm" disabled={(page + 1) * 50 >= data.total} onClick={() => setPage(page + 1)}>بعدی</button></div>}
    </Section>
  );
}

function UserDetail({ id, canWrite, plans, roles, canRole, onBack }: { id: number; canWrite: boolean; plans: { id: string; fa: string }[]; roles: Record<string, string>; canRole: boolean; onBack: () => void }) {
  const { data: d, error, reload } = useApi<Detail>(`/api/admin/users?id=${id}`);
  const [grant, setGrant] = useState({ plan: plans.find((p) => p.id !== "free")?.id ?? "", days: 30, reason: "" }); const [note, setNote] = useState(""); const [msg, setMsg] = useState("");
  const run = (body: object, ok: string) => act(`/api/admin/users?id=${id}`, body, ok, reload);
  if (!d) return <><button className="btn sm" onClick={onBack}>→ بازگشت</button><Err e={error} /></>;
  const u = d.user;
  return <>
    <div className="row" style={{ marginBottom: 8 }}><button className="btn sm" onClick={onBack}>→ فهرست کاربران</button><h2 style={{ margin: 0 }}>{u.display_name}</h2>{u.handle && <a href={`/u/${u.handle}`} className="muted">@{u.handle}</a>}{u.banned_at && <span className="chip neg">مسدود</span>}</div>
    <div className="adm-grid2">
      <Section title="مشخصات">
        <div className="kvs">
          <span>ایمیل</span><b dir="ltr">{u.email}</b><span>موبایل</span><b dir="ltr">{u.phone_verified_at ? `0${u.phone!.slice(2)}` : "—"}</b>
          <span>عضویت</span><b>{when(u.created_at)}</b><span>آخرین فعالیت</span><b>{ago(u.last_seen)}</b>
          <span>اشتراک</span><b>{d.plan.fa}{d.plan.expiresAt && ` تا ${when(d.plan.expiresAt)}`}{d.plan.via === "org" && " (سازمان)"}</b>
          <span>ورود دومرحله‌ای</span><b>{u.totp ? "فعال" : "غیرفعال"}</b><span>معرف</span><b>{u.referred_by ? `#${u.referred_by}` : "—"}</b>
          <span>داده‌ها</span><b>{Object.entries(d.counts).map(([k, v]) => `${({ alerts: "هشدار", ideas: "تحلیل", scripts: "اسکریپت", portfolios: "پرتفوی", connections: "اتصال صرافی", referred: "معرفی" } as Record<string, string>)[k] ?? k} ${fa(v)}`).join(" · ")}</b>
        </div>
      </Section>
      {canWrite && <Section title="عملیات">
        <div className="stack">
          <div className="row"><span style={{ minWidth: 90 }}>نقش</span>{canRole ? <Select value={u.role} onChange={async (e) => { const role = e.target.value; if (await askYes(`نقش به «${roles[role]}» تغییر کند؟`)) run({ act: "role", role }, "نقش تغییر کرد"); }}>{Object.entries(roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select> : <b>{roles[u.role] ?? u.role}</b>}
            <button className="btn sm" onClick={() => run({ act: "verify", on: !u.verified }, "ذخیره شد")}>{u.verified ? "برداشتن نشان تأیید" : "نشان تأیید"}</button></div>
          <div className="row"><span style={{ minWidth: 90 }}>هدیه‌ی اشتراک</span><Select value={grant.plan} onChange={(e) => setGrant({ ...grant, plan: e.target.value })}>{plans.map((p) => <option key={p.id} value={p.id}>{p.fa}</option>)}</Select>
            <input type="number" value={grant.days} min={1} max={3650} onChange={(e) => setGrant({ ...grant, days: Number(e.target.value) })} style={{ width: 70 }} /> روز
            <input value={grant.reason} onChange={(e) => setGrant({ ...grant, reason: e.target.value })} placeholder="دلیل" style={{ flex: 1, minWidth: 100 }} />
            <button className="btn sm primary" onClick={() => run({ act: "grant", ...grant }, "اشتراک اضافه شد")}>اعمال</button></div>
          <div className="row"><button className="btn sm" onClick={async () => (await askYes("همه‌ی نشست‌های این کاربر بسته شود؟")) && run({ act: "signout" }, "خارج شد")}>خروج از همه‌ی دستگاه‌ها</button>
            {u.totp && <button className="btn sm" onClick={async () => (await askYes("ورود دومرحله‌ای این کاربر پاک شود؟ فقط بعد از احراز هویت کامل.")) && run({ act: "reset2fa" }, "ورود دومرحله‌ای پاک شد")}>بازنشانی ورود دومرحله‌ای</button>}
            {d.plan.expiresAt && d.plan.via !== "org" && <button className="btn sm" onClick={async () => (await askYes("اشتراک لغو شود؟")) && run({ act: "revokePlan" }, "اشتراک لغو شد")}>لغو اشتراک</button>}
            {u.banned_at ? <button className="btn sm" onClick={() => run({ act: "unban" }, "رفع مسدودی")}>رفع مسدودی</button>
              : <button className="btn sm danger" onClick={async () => { const r = await askText("دلیل مسدود کردن", "", { empty: true, ok: "مسدود شود", danger: true }); if (r != null) run({ act: "ban", reason: r }, "مسدود شد"); }}>مسدود کردن</button>}</div>
          <form className="row" onSubmit={(e) => { e.preventDefault(); run({ act: "message", text: msg }, "اعلان فرستاده شد").then(() => setMsg("")); }}><input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="پیام (اعلان درون‌برنامه)" maxLength={300} required style={{ flex: 1 }} /><button className="btn sm">ارسال</button></form>
          <form className="row" onSubmit={(e) => { e.preventDefault(); run({ act: "note", text: note }, "یادداشت ثبت شد").then(() => setNote("")); }}><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="یادداشت داخلی (فقط کارکنان)" maxLength={1000} required style={{ flex: 1 }} /><button className="btn sm">ثبت</button></form>
        </div>
      </Section>}
    </div>
    <div className="adm-grid2">
      <Section title="پرداخت‌ها"><table className="tbl"><tbody>{d.payments.map((p) => <tr key={p.id}><td>{when(p.created_at)}</td><td>{plans.find((x) => x.id === p.plan)?.fa ?? p.plan} · {fa(p.months)} ماه</td><td>{fa(Number(p.amount_rial) / 10)}</td><td className={p.status === "paid" ? "pos" : p.status === "failed" ? "neg" : "muted"}>{p.status}</td><td dir="ltr">{p.discount_code ?? ""}</td></tr>)}</tbody></table>{!d.payments.length && <p className="muted">پرداختی ندارد.</p>}</Section>
      <Section title="تیکت‌ها"><table className="tbl"><tbody>{d.tickets.map((t) => <tr key={t.id}><td>#{t.id}</td><td>{t.subject}</td><td>{t.status}</td><td>{ago(t.updated_at)}</td></tr>)}</tbody></table>{!d.tickets.length && <p className="muted">تیکتی ندارد.</p>}</Section>
    </div>
    <div className="adm-grid2">
      <Section title="نشست‌ها و رویدادهای امنیتی"><table className="tbl"><tbody>{d.sessions.map((s) => <tr key={s.id}><td dir="ltr">{s.ip ?? "—"}</td><td className="muted" style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis" }}>{s.user_agent ?? ""}</td><td>{ago(s.last_seen)}</td></tr>)}</tbody></table>
        <details><summary className="muted">رویدادها</summary><table className="tbl"><tbody>{d.events.map((e, i) => <tr key={i}><td className={/failed/.test(e.kind) ? "neg" : ""}>{e.kind}</td><td dir="ltr">{e.ip}</td><td>{when(e.created_at)}</td></tr>)}</tbody></table></details></Section>
      <Section title="سابقه‌ی مدیریتی"><table className="tbl"><tbody>{d.history.map((h, i) => <tr key={i}><td>{h.action.replace("user.", "")}</td><td>{h.after ? Object.values(h.after).filter(Boolean).join(" · ") : ""}</td><td>{h.by}</td><td>{when(h.created_at)}</td></tr>)}</tbody></table>{!d.history.length && <p className="muted">—</p>}</Section>
    </div>
  </>;
}
