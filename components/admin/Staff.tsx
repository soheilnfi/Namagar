"use client";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useEffect, useState } from "react";
import { act, ago, Err, fa, Section, useApi } from "./ui";

type Role = { fa: string; areas: string[]; builtin: boolean; locked: boolean };
type Person = { id: number; email: string; display_name: string; role: string; banned: boolean; totp: boolean; last_seen: string | null };
type D = { roles: Record<string, Role>; areas: Record<string, string>; adminOnly: string[]; me: number; max: number; staff: Person[]; counts: Record<string, number> };
type Draft = { id: string; fa: string; areas: string[]; isNew: boolean };

export default function Staff({ openUser }: { openUser: (id: number) => void }) {
  const { data, error, reload } = useApi<D>("/api/admin/staff");
  const [add, setAdd] = useState({ email: "", role: "support" }); const [edit, setEdit] = useState<Draft | null>(null);
  if (!data) return <Err e={error} />;
  const run = (body: object, ok: string) => act("/api/admin/staff", body, ok, reload);
  const pick = Object.entries(data.roles).filter(([id]) => id !== "user");
  const setRole = async (p: Person, role: string) => {
    const to = role === "user" ? "کاربر عادی (بدون دسترسی به پنل)" : `«${data.roles[role]?.fa}»`;
    if (await askYes(`نقش ${p.display_name} به ${to} تغییر کند؟`)) run({ act: "setRole", userId: p.id, role }, "نقش تغییر کرد");
  };
  return <>
    <Section title={`کارکنان (${fa(data.staff.length)})`}>
      <p className="muted" style={{ fontSize: 13 }}>هر کس نقشی غیر از «کاربر» دارد این‌جاست. ورود به پنل بدون ورود دومرحله‌ای ممکن نیست؛ کسی که آن را فعال نکرده، تا فعال نکند پنل را نمی‌بیند.</p>
      <form className="row" style={{ marginBottom: 10 }} onSubmit={(e) => { e.preventDefault(); run({ act: "add", ...add }, "به کارکنان اضافه شد").then((r) => r && setAdd({ ...add, email: "" })); }}>
        <input type="email" dir="ltr" required value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} placeholder="ایمیل حساب کاربری" style={{ flex: 1, minWidth: 200 }} />
        <Select value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value })}>{pick.map(([id, r]) => <option key={id} value={id}>{r.fa}</option>)}</Select>
        <button className="btn sm primary">افزودن به کارکنان</button>
      </form>
      <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>نام</th><th>ایمیل</th><th>نقش</th><th>ورود دومرحله‌ای</th><th>آخرین فعالیت</th></tr></thead><tbody>
        {data.staff.map((p) => <tr key={p.id}>
          <td>{p.id}</td><td><button className="link" onClick={() => openUser(p.id)}>{p.display_name}</button> {p.banned && <span className="chip neg">مسدود</span>} {p.id === data.me && <span className="chip">شما</span>}</td>
          <td dir="ltr">{p.email}</td>
          <td>{p.id === data.me ? data.roles[p.role]?.fa ?? p.role : <Select value={p.role} onChange={(e) => setRole(p, e.target.value)}>
            {!data.roles[p.role] && <option value={p.role}>{p.role} (حذف‌شده)</option>}
            {Object.entries(data.roles).map(([id, r]) => <option key={id} value={id}>{id === "user" ? "کاربر عادی (حذف از کارکنان)" : r.fa}</option>)}</Select>}</td>
          <td className={p.totp ? "pos" : "neg"}>{p.totp ? "فعال" : "غیرفعال"}</td><td>{ago(p.last_seen)}</td></tr>)}
      </tbody></table></div>
    </Section>
    {edit ? <RoleForm d={data} draft={edit} onClose={() => setEdit(null)} onSave={(x) => run({ act: "saveRole", id: x.id, fa: x.fa, areas: x.areas }, "نقش ذخیره شد").then((r) => r && setEdit(null))} />
      : <Section title="نقش‌ها و دسترسی‌ها" actions={<button className="btn sm primary" disabled={Object.keys(data.roles).length >= data.max} onClick={() => setEdit({ id: "", fa: "", areas: [], isNew: true })}>+ نقش تازه</button>}>
        <p className="muted" style={{ fontSize: 13 }}>هر نقش فقط بخش‌هایی از پنل را می‌بیند که این‌جا برایش روشن است. تغییر تا چند ثانیه بعد برای همه‌ی دارندگان آن نقش اعمال می‌شود. «مدیر کل» همیشه همه‌چیز را دارد و «{data.adminOnly.map((a) => data.areas[a]).join("، ")}» به هیچ نقش دیگری داده نمی‌شود.</p>
        <div className="scroll-x"><table className="tbl"><thead><tr><th>نقش</th><th>شناسه</th><th>کارکنان</th><th>دسترسی‌ها</th><th /></tr></thead><tbody>
          {pick.map(([id, r]) => <tr key={id}>
            <td><b>{r.fa}</b> {!r.builtin && <span className="chip">سفارشی</span>}</td><td dir="ltr" className="muted">{id}</td><td>{fa(data.counts[id] ?? 0)}</td>
            <td style={{ maxWidth: 520, whiteSpace: "normal" }}>{id === "admin" ? "همه‌ی بخش‌ها" : r.areas.length ? r.areas.map((a) => data.areas[a] ?? a).join(" · ") : <span className="muted">هیچ بخشی از پنل{id === "mod" ? " (فقط صف نظارت محتوا)" : ""}</span>}</td>
            <td style={{ whiteSpace: "nowrap" }}>{!r.locked && <>
              <button className="btn sm" onClick={() => setEdit({ id, fa: r.fa, areas: r.areas, isNew: false })}>ویرایش</button>{" "}
              <button className="btn sm" onClick={async () => (await askYes(r.builtin ? `نقش «${r.fa}» به دسترسی‌های پیش‌فرض برگردد؟` : `نقش «${r.fa}» حذف شود؟`)) && run({ act: "deleteRole", id }, r.builtin ? "به پیش‌فرض برگشت" : "حذف شد")}>{r.builtin ? "پیش‌فرض" : "حذف"}</button></>}</td></tr>)}
        </tbody></table></div>
      </Section>}
  </>;
}

function RoleForm({ d, draft, onClose, onSave }: { d: D; draft: Draft; onClose: () => void; onSave: (x: Draft) => void }) {
  const [x, setX] = useState(draft); useEffect(() => setX(draft), [draft]);
  const toggle = (a: string) => setX({ ...x, areas: x.areas.includes(a) ? x.areas.filter((k) => k !== a) : [...x.areas, a] });
  return (
    <Section title={x.isNew ? "نقش تازه" : `ویرایش نقش «${draft.fa}»`} actions={<><button className="btn sm" onClick={onClose}>انصراف</button> <button className="btn sm primary" onClick={() => onSave(x)}>ذخیره</button></>}>
      <div className="adm-form">
        <label>نام نقش<input value={x.fa} maxLength={30} onChange={(e) => setX({ ...x, fa: e.target.value })} placeholder="مثلاً فروش" /></label>
        <label>شناسه (انگلیسی، بعداً عوض نمی‌شود)<input dir="ltr" value={x.id} disabled={!x.isNew} maxLength={20} onChange={(e) => setX({ ...x, id: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") })} placeholder="sales" /></label>
      </div>
      <div className="adm-flags" style={{ marginTop: 12 }}>
        {Object.entries(d.areas).filter(([a]) => !d.adminOnly.includes(a)).map(([a, label]) => <label key={a} className="adm-switch"><input type="checkbox" checked={x.areas.includes(a)} onChange={() => toggle(a)} /><span />{label}</label>)}
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 10 }}>«{d.areas.usersWrite}» یعنی مسدود کردن، هدیه‌ی اشتراک و بازنشانی ورود دومرحله‌ای؛ بدون «{d.areas.users}» کاربردی ندارد. تغییر نقش افراد همیشه فقط با مدیر کل است.</p>
    </Section>
  );
}
