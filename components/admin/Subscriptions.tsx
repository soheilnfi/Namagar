"use client";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useState } from "react";
import { act, ago, Err, fa, Num, Section, Tile, useApi, when } from "./ui";

type Plans = { id: string; fa: string }[];
type Status = "active" | "expiring" | "expired";
type Row = { user_id: number; email: string; display_name: string; handle: string | null; banned: boolean; plan: string; expires_at: string; updated_at: string; status: Status; source: { kind: string; at: string } | null };
type List = { rows: Row[]; total: number; paidPlans: string[]; sourceFa: Record<string, string>; stats: { active: number; expiring: number; expired30: number; users: number; org_only: number } };
type Org = { id: number; name: string; seats: number; plan: string | null; expires_at: string | null; created_at: string; owner_id: number; owner_name: string; owner_email: string; used: number; accepted: number; active: boolean };
type OrgDetail = {
  org: Omit<Org, "used" | "accepted" | "active">; paidPlans: string[];
  members: { email: string; role: string; accepted_at: string | null; created_at: string; user_id: number | null; display_name: string | null; last_seen: string | null }[];
  payments: { id: string; plan: string; months: number; amount_rial: string; status: string; created_at: string }[];
  history: { action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; created_at: string; by: string | null }[];
};
const STATUS_FA: Record<Status, string> = { active: "فعال", expiring: "رو به پایان", expired: "تمام‌شده" };
const ORG_ROLE: Record<string, string> = { owner: "مالک", admin: "مدیر", member: "عضو" };
const LOG_FA: Record<string, string> = { "org.seats": "ظرفیت", "org.plan": "پلن", "org.extend": "تمدید", "org.expiry": "تاریخ پایان", "org.cancel": "لغو" };
const day = (s: string | null) => (s ? s.slice(0, 10) : "");
/** Whole days until `s` (negative once it has passed). */
const left = (s: string) => Math.ceil((new Date(s).getTime() - Date.now()) / 86_400_000);
const leftFa = (s: string) => { const n = left(s); return n > 0 ? `${fa(n)} روز مانده` : n === 0 ? "امروز تمام شد" : `${fa(-n)} روز پیش تمام شد`; };

export default function Subscriptions({ plans, canWrite, openUser }: { plans: Plans; canWrite: boolean; openUser: (id: number) => void }) {
  const [view, setView] = useState<"subs" | "orgs">("subs");
  return <>
    <div className="segbar" style={{ marginBottom: 12 }}>
      <button className={view === "subs" ? "on" : ""} onClick={() => setView("subs")}>اشتراک‌های شخصی</button>
      <button className={view === "orgs" ? "on" : ""} onClick={() => setView("orgs")}>سازمان‌ها</button>
    </div>
    {view === "subs" ? <Personal plans={plans} canWrite={canWrite} openUser={openUser} /> : <Orgs plans={plans} canWrite={canWrite} openUser={openUser} />}
  </>;
}

/** The four changes an admin can make to a plan that is running or has run out: shared by a personal subscription and an organisation. */
function Changes({ url, plan, expiresAt, plans, paid, reload, cancelAsk }: { url: string; plan: string | null; expiresAt: string | null; plans: Plans; paid: string[]; reload: () => void; cancelAsk: string }) {
  const buyable = plans.filter((p) => paid.includes(p.id));
  const [days, setDays] = useState(30); const [to, setTo] = useState(plan && paid.includes(plan) ? plan : buyable[0]?.id ?? ""); const [at, setAt] = useState(day(expiresAt)); const [reason, setReason] = useState("");
  const run = (body: object, ok: string) => act(url, { ...body, reason }, ok, reload);
  return (
    <div className="stack">
      <div className="row"><span style={{ minWidth: 90 }}>دلیل</span><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="در گزارش فعالیت ثبت می‌شود" maxLength={300} style={{ flex: 1, minWidth: 140 }} /></div>
      <div className="row"><span style={{ minWidth: 90 }}>تمدید</span><Num value={days} min={1} max={3650} onChange={setDays} width={80} /> روز
        <button className="btn sm primary" disabled={!plan || !(days >= 1)} onClick={() => run({ act: "extend", days }, "تمدید شد")}>اعمال</button>
        <span className="muted" style={{ fontSize: 12 }}>{plan ? "اگر تمام شده باشد از امروز حساب می‌شود." : "اول پلن را تعیین کنید."}</span></div>
      <div className="row"><span style={{ minWidth: 90 }}>پلن</span><Select value={to} onChange={(e) => setTo(e.target.value)}>{buyable.map((p) => <option key={p.id} value={p.id}>{p.fa}</option>)}</Select>
        <button className="btn sm" disabled={!to || to === plan} onClick={() => run({ act: "plan", plan: to }, "پلن تغییر کرد")}>تغییر پلن</button></div>
      <div className="row"><span style={{ minWidth: 90 }}>تاریخ پایان</span><input type="date" value={at} onChange={(e) => setAt(e.target.value)} dir="ltr" />
        <button className="btn sm" disabled={!plan || !at || at === day(expiresAt)} onClick={() => run({ act: "expiry", at }, "تاریخ پایان ذخیره شد")}>ذخیره</button>
        <span className="muted" style={{ fontSize: 12 }}>تا پایان همان روز به وقت تهران.</span></div>
      <div className="row"><button className="btn sm danger" disabled={!plan} onClick={async () => (await askYes(cancelAsk, { danger: true, ok: "لغو شود" })) && run({ act: "cancel" }, "لغو شد")}>لغو اشتراک</button></div>
    </div>
  );
}

function Personal({ plans, canWrite, openUser }: { plans: Plans; canWrite: boolean; openUser: (id: number) => void }) {
  const [q, setQ] = useState(""); const [filter, setFilter] = useState(""); const [plan, setPlan] = useState(""); const [page, setPage] = useState(0); const [edit, setEdit] = useState<number | null>(null);
  const url = `/api/admin/subscriptions?q=${encodeURIComponent(q)}&filter=${filter}&plan=${encodeURIComponent(plan)}&page=${page}`;
  const { data, error, reload } = useApi<List>(url);
  const name = (id: string) => plans.find((p) => p.id === id)?.fa ?? id;
  const s = data?.stats; const e = data?.rows.find((r) => r.user_id === edit) ?? null;
  const pick = (f: string) => { setFilter(f); setPage(0); };
  return <>
    {s && <div className="adm-tiles" style={{ marginBottom: 16 }}>
      <Tile label="اشتراک فعال" value={fa(s.active)} sub={s.org_only ? `+ ${fa(s.org_only)} نفر فقط با پلن سازمان` : undefined} />
      <Tile label="تا ۷ روز دیگر تمام می‌شود" value={fa(s.expiring)} tone={s.expiring ? "down" : undefined} />
      <Tile label="تمام‌شده در ۳۰ روز اخیر" value={fa(s.expired30)} tone={s.expired30 ? "down" : undefined} sub="تمدید نکرده‌اند" />
      <Tile label="سهم کاربران مشترک" value={s.users ? `${fa((s.active / s.users) * 100, 1)}٪` : "—"} sub={`${fa(s.active)} از ${fa(s.users)} کاربر`} />
    </div>}
    {e && canWrite && <Section title={`تغییر اشتراک «${e.display_name}»`} actions={<button className="btn sm" onClick={() => setEdit(null)}>بستن</button>}>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}><span dir="ltr">{e.email}</span> · {name(e.plan)} · تا {when(e.expires_at)} ({leftFa(e.expires_at)})</p>
      <Changes key={`${e.user_id}:${e.plan}:${e.expires_at}`} url={`/api/admin/subscriptions?user=${e.user_id}`} plan={e.plan} expiresAt={e.expires_at} plans={plans} paid={data!.paidPlans} reload={reload}
        cancelAsk={`اشتراک ${name(e.plan)} «${e.display_name}» همین حالا لغو شود؟ پولی برگردانده نمی‌شود؛ برای بازگشت وجه از «گزارش مالی» استفاده کنید.`} />
    </Section>}
    <Section title={`اشتراک‌های شخصی${data ? ` (${fa(data.total)})` : ""}`} actions={<a className="btn sm" href={url.replace("?", "?format=csv&")}>خروجی CSV</a>}>
      <div className="row" style={{ marginBottom: 10 }}>
        <input value={q} onChange={(x) => { setQ(x.target.value); setPage(0); }} placeholder="ایمیل، نام یا شماره‌ی کاربر…" style={{ flex: 1 }} />
        <Select value={filter} onChange={(x) => pick(x.target.value)}>
          <option value="">همه</option><option value="active">فعال</option><option value="expiring">تا ۷ روز دیگر تمام می‌شود</option><option value="expired">تمام‌شده</option>
        </Select>
        <Select value={plan} onChange={(x) => { setPlan(x.target.value); setPage(0); }}><option value="">همه‌ی پلن‌ها</option>{plans.filter((p) => data?.paidPlans.includes(p.id) ?? true).map((p) => <option key={p.id} value={p.id}>{p.fa}</option>)}</Select>
      </div>
      <Err e={error} />
      <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>کاربر</th><th>ایمیل</th><th>پلن</th><th>وضعیت</th><th>پایان</th><th>آخرین تغییر</th>{canWrite && <th />}</tr></thead><tbody>
        {data?.rows.map((r) => <tr key={r.user_id}>
          <td>{r.user_id}</td><td><button className="linkish" onClick={() => openUser(r.user_id)} title="صفحه‌ی کاربر">{r.display_name}</button>{r.banned && <span className="chip neg">مسدود</span>}</td>
          <td dir="ltr">{r.email}</td><td>{name(r.plan)}</td>
          <td className={r.status === "active" ? "pos" : r.status === "expired" ? "muted" : "neg"}>{STATUS_FA[r.status]}</td>
          <td>{when(r.expires_at)} <small className="muted">{leftFa(r.expires_at)}</small></td>
          <td>{r.source ? <>{data.sourceFa[r.source.kind] ?? r.source.kind} <small className="muted">{ago(r.source.at)}</small></> : "—"}</td>
          {canWrite && <td><button className="btn sm" onClick={() => { setEdit(r.user_id); window.scrollTo(0, 0); }}>تغییر</button></td>}</tr>)}
      </tbody></table></div>
      {data && !data.rows.length && <p className="muted">اشتراکی با این شرط‌ها نیست.</p>}
      <p className="muted" style={{ fontSize: 12 }}>«آخرین تغییر» آخرین پرداخت، هدیه یا تغییر مدیر یا پاداش معرفیِ ثبت‌شده است؛ اگر با پلن فعلی نخواند خط تیره می‌آید. اشتراک تازه را از صفحه‌ی کاربر («هدیه‌ی اشتراک») بدهید.</p>
      {data && data.total > 50 && <div className="row" style={{ marginTop: 8 }}><button className="btn sm" disabled={!page} onClick={() => setPage(page - 1)}>قبلی</button><span className="muted">صفحه‌ی {fa(page + 1)} از {fa(Math.ceil(data.total / 50))}</span><button className="btn sm" disabled={(page + 1) * 50 >= data.total} onClick={() => setPage(page + 1)}>بعدی</button></div>}
    </Section>
  </>;
}

function Orgs({ plans, canWrite, openUser }: { plans: Plans; canWrite: boolean; openUser: (id: number) => void }) {
  const [q, setQ] = useState(""); const [sel, setSel] = useState<number | null>(null);
  const url = `/api/admin/subscriptions?view=orgs&q=${encodeURIComponent(q)}`;
  const { data, error, reload } = useApi<{ rows: Org[]; paidPlans: string[] }>(url);
  const name = (id: string | null) => (id ? plans.find((p) => p.id === id)?.fa ?? id : "—");
  if (sel) return <OrgPage id={sel} plans={plans} canWrite={canWrite} openUser={openUser} onBack={() => { setSel(null); reload(); }} />;
  return (
    <Section title={`سازمان‌ها${data ? ` (${fa(data.rows.length)})` : ""}`} actions={<a className="btn sm" href={`${url}&format=csv`}>خروجی CSV</a>}>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>پلن سازمان به همه‌ی عضوهای پذیرفته‌شده می‌رسد؛ اگر کسی اشتراک شخصی بالاتری داشته باشد همان برایش حساب می‌شود.</p>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام سازمان، ایمیل یا نام مالک…" style={{ width: "100%", marginBottom: 10 }} />
      <Err e={error} />
      <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>سازمان</th><th>مالک</th><th>پلن</th><th>پایان</th><th>ظرفیت</th><th>ساخته‌شده</th></tr></thead><tbody>
        {data?.rows.map((o) => <tr key={o.id} onClick={() => setSel(o.id)} style={{ cursor: "pointer" }}>
          <td>{o.id}</td><td>{o.name}</td><td>{o.owner_name} <small className="muted" dir="ltr">{o.owner_email}</small></td>
          <td className={o.active ? "pos" : "muted"}>{name(o.plan)}{o.plan && !o.active && " (غیرفعال)"}</td>
          <td>{o.expires_at ? <>{when(o.expires_at)} <small className="muted">{leftFa(o.expires_at)}</small></> : "—"}</td>
          <td title="عضو و دعوت‌نامه از ظرفیت">{fa(o.used)} از {fa(o.seats)}{o.used > o.accepted && <small className="muted"> · {fa(o.used - o.accepted)} دعوت بی‌پاسخ</small>}</td><td>{when(o.created_at)}</td></tr>)}
      </tbody></table></div>
      {data && !data.rows.length && <p className="muted">سازمانی پیدا نشد.</p>}
    </Section>
  );
}

function OrgPage({ id, plans, canWrite, openUser, onBack }: { id: number; plans: Plans; canWrite: boolean; openUser: (id: number) => void; onBack: () => void }) {
  const url = `/api/admin/subscriptions?org=${id}`;
  const { data: d, error, reload } = useApi<OrgDetail>(url);
  const [seats, setSeats] = useState<number | null>(null);
  if (!d) return <><button className="btn sm" onClick={onBack}>→ بازگشت</button><Err e={error} /></>;
  const o = d.org; const name = (p: string | null) => (p ? plans.find((x) => x.id === p)?.fa ?? p : "—");
  const active = !!o.plan && !!o.expires_at && new Date(o.expires_at) > new Date(); const accepted = d.members.filter((m) => m.accepted_at).length; const n = seats ?? o.seats;
  return <>
    <div className="row" style={{ marginBottom: 8 }}><button className="btn sm" onClick={onBack}>→ فهرست سازمان‌ها</button><h2 style={{ margin: 0 }}>{o.name}</h2>{!active && <span className="chip">بدون پلن فعال</span>}</div>
    <div className="adm-grid2">
      <Section title="مشخصات">
        <div className="kvs">
          <span>مالک</span><b><button className="linkish" onClick={() => openUser(o.owner_id)}>{o.owner_name}</button> <small className="muted" dir="ltr">{o.owner_email}</small></b>
          <span>پلن</span><b className={active ? "pos" : ""}>{name(o.plan)}{o.plan && !active && " (غیرفعال)"}</b>
          <span>پایان</span><b>{o.expires_at ? `${when(o.expires_at)} · ${leftFa(o.expires_at)}` : "—"}</b>
          <span>ظرفیت</span><b>{fa(d.members.length)} از {fa(o.seats)} ({fa(accepted)} عضو، {fa(d.members.length - accepted)} دعوت بی‌پاسخ)</b>
          <span>ساخته‌شده</span><b>{when(o.created_at)}</b>
        </div>
      </Section>
      {canWrite && <Section title="تغییر پلن و ظرفیت">
        <div className="stack">
          <div className="row"><span style={{ minWidth: 90 }}>ظرفیت</span><Num value={n} min={Math.max(1, d.members.length)} max={5000} onChange={setSeats} width={80} /> نفر
            <button className="btn sm" disabled={n === o.seats || n < d.members.length} onClick={() => act(url, { act: "seats", seats: n }, "ظرفیت ذخیره شد", () => { setSeats(null); reload(); })}>ذخیره</button></div>
          <Changes key={`${o.plan}:${o.expires_at}`} url={url} plan={o.plan} expiresAt={o.expires_at} plans={plans} paid={d.paidPlans} reload={reload}
            cancelAsk={`پلن سازمان «${o.name}» برداشته شود؟ عضوها می‌مانند ولی دیگر از پلن سازمان استفاده نمی‌کنند. پولی برگردانده نمی‌شود.`} />
          {o.plan && !o.expires_at && <p className="muted" style={{ fontSize: 12, margin: 0 }}>پلن تعیین شده ولی تاریخ پایان ندارد؛ تا تمدید یا تعیین تاریخ، فعال نمی‌شود.</p>}
        </div>
      </Section>}
    </div>
    <div className="adm-grid2">
      <Section title={`عضوها (${fa(d.members.length)})`}><table className="tbl"><thead><tr><th>ایمیل</th><th>نام</th><th>نقش</th><th>وضعیت</th><th>آخرین فعالیت</th></tr></thead><tbody>
        {d.members.map((m) => <tr key={m.email}><td dir="ltr">{m.email}</td><td>{m.user_id ? <button className="linkish" onClick={() => openUser(m.user_id!)}>{m.display_name ?? `#${m.user_id}`}</button> : "—"}</td>
          <td>{ORG_ROLE[m.role] ?? m.role}</td><td className={m.accepted_at ? "pos" : "muted"}>{m.accepted_at ? `پذیرفته · ${when(m.accepted_at)}` : `دعوت‌شده · ${ago(m.created_at)}`}</td><td>{m.user_id ? ago(m.last_seen) : "—"}</td></tr>)}
      </tbody></table></Section>
      <Section title="پرداخت‌های سازمان"><table className="tbl"><tbody>{d.payments.map((p) => <tr key={p.id}><td>{when(p.created_at)}</td><td>{name(p.plan)} · {fa(p.months)} ماه</td><td>{fa(Number(p.amount_rial) / 10)} تومان</td>
        <td className={p.status === "paid" ? "pos" : p.status === "failed" ? "neg" : "muted"}>{p.status}</td></tr>)}</tbody></table>{!d.payments.length && <p className="muted">پرداختی ندارد.</p>}</Section>
    </div>
    <Section title="سابقه‌ی تغییرهای مدیران"><table className="tbl"><tbody>{d.history.map((h, i) => <tr key={i}><td>{LOG_FA[h.action] ?? h.action}</td>
      <td>{h.after ? [h.after.plan && `پلن ${name(String(h.after.plan))}`, h.after.expires_at && `تا ${when(String(h.after.expires_at))}`, h.after.seats != null && `${fa(Number(h.after.seats))} نفر`, h.after.reason].filter(Boolean).join(" · ") : ""}</td>
      <td>{h.by}</td><td>{when(h.created_at)}</td></tr>)}</tbody></table>{!d.history.length && <p className="muted">—</p>}</Section>
  </>;
}
