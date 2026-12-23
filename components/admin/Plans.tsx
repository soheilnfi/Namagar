"use client";
import { askYes } from "@/components/ui/Dialog";
import { useEffect, useState } from "react";
import { act, Err, fa, Num, Section, Switch, useApi, when } from "./ui";

type Limits = Record<string, number | boolean>;
type Plan = { id: string; fa: string; monthlyToman: number; limits: Limits; perks: string[]; active: boolean; public: boolean; position: number; subscribers: number };
type Period = { months: number; fa: string; discount: number };
type D = { plans: Plan[]; periods: Period[]; limitFa: Record<string, string>; limitDefaults: Limits };
type Code = { code: string; percent: number; plans: string[] | null; min_months: number; max_uses: number | null; per_user: number; used: number; starts_at: string | null; expires_at: string | null; active: boolean; note: string | null; given_rial: string; revenue_rial: string };

export default function Plans() {
  const { data, error, reload } = useApi<D>("/api/admin/plans");
  const [edit, setEdit] = useState<Plan | null>(null);
  if (!data) return <Err e={error} />;
  return <>
    <Section title="پلن‌ها و قیمت‌ها" actions={<button className="btn sm primary" onClick={() => setEdit({ id: "", fa: "", monthlyToman: 0, limits: { ...data.limitDefaults }, perks: [], active: true, public: true, position: data.plans.length, subscribers: 0 })}>+ پلن تازه</button>}>
      <p className="muted" style={{ fontSize: 13 }}>قیمت‌ها و محدودیت‌ها بلافاصله (حداکثر ۱۵ ثانیه) روی سایت اعمال می‌شوند. پلنی که مشترک دارد حذف نمی‌شود؛ «قابل خرید» را خاموش کنید. پلن با قیمت صفر، سطح رایگان است.</p>
      <div className="scroll-x"><table className="tbl"><thead><tr><th>ترتیب</th><th>شناسه</th><th>نام</th><th>قیمت ماهانه (تومان)</th><th>مشترک فعال</th><th>قابل خرید</th><th>نمایش</th><th /></tr></thead><tbody>
        {data.plans.map((p) => <tr key={p.id}><td>{fa(p.position)}</td><td dir="ltr">{p.id}</td><td>{p.fa}</td><td>{p.monthlyToman ? fa(p.monthlyToman) : "رایگان"}</td><td>{fa(p.subscribers)}</td><td>{p.active ? "✓" : "—"}</td><td>{p.public ? "✓" : "—"}</td>
          <td><button className="btn sm" onClick={() => setEdit(p)}>ویرایش</button> <button className="btn sm" onClick={async () => (await askYes(`پلن «${p.fa}» حذف شود؟`)) && act("/api/admin/plans", { act: "delete", id: p.id }, "حذف شد", reload)}>حذف</button></td></tr>)}
      </tbody></table></div>
    </Section>
    {edit && <PlanForm p={edit} limitFa={data.limitFa} isNew={!data.plans.some((x) => x.id === edit.id)} onDone={() => { setEdit(null); reload(); }} />}
    <Periods periods={data.periods} reload={reload} />
    <Discounts plans={data.plans} />
  </>;
}

function PlanForm({ p, limitFa, isNew, onDone }: { p: Plan; limitFa: Record<string, string>; isNew: boolean; onDone: () => void }) {
  const [x, setX] = useState<Plan>(p); useEffect(() => setX(p), [p]);
  const [perks, setPerks] = useState(p.perks.join("\n")); useEffect(() => setPerks(p.perks.join("\n")), [p]);
  const save = async () => { if (await act("/api/admin/plans", { act: "save", plan: { ...x, perks: perks.split("\n").map((s) => s.trim()).filter(Boolean) } }, "پلن ذخیره شد")) onDone(); };
  return (
    <Section title={isNew ? "پلن تازه" : `ویرایش پلن «${p.fa}»`} actions={<><button className="btn sm primary" onClick={save}>ذخیره</button><button className="btn sm" onClick={onDone}>انصراف</button></>}>
      <div className="adm-form">
        <label>شناسه (انگلیسی، ثابت)<input value={x.id} disabled={!isNew} onChange={(e) => setX({ ...x, id: e.target.value.toLowerCase() })} dir="ltr" placeholder="pro" /></label>
        <label>نام نمایشی<input value={x.fa} onChange={(e) => setX({ ...x, fa: e.target.value })} /></label>
        <label>قیمت ماهانه (تومان، صفر = رایگان)<Num value={x.monthlyToman} onChange={(v) => setX({ ...x, monthlyToman: v })} step={1000} width={160} /></label>
        <label>ترتیب (بالاتر = سطح بالاتر)<Num value={x.position} onChange={(v) => setX({ ...x, position: v })} /></label>
        <Switch on={x.active} onChange={(v) => setX({ ...x, active: v })} label="قابل خرید" />
        <Switch on={x.public} onChange={(v) => setX({ ...x, public: v })} label="نمایش در صفحه‌ی قیمت" />
      </div>
      <h4>محدودیت‌ها (روی سرور اعمال می‌شود)</h4>
      <div className="adm-limits">{Object.entries(limitFa).map(([k, label]) => <label key={k}>{label}
        {typeof x.limits[k] === "boolean" ? <Switch on={!!x.limits[k]} onChange={(v) => setX({ ...x, limits: { ...x.limits, [k]: v } })} /> : <Num value={Number(x.limits[k] ?? 0)} onChange={(v) => setX({ ...x, limits: { ...x.limits, [k]: v } })} width={110} />}</label>)}</div>
      <h4>ویژگی‌های نمایشی (هر خط یک مورد)</h4>
      <textarea value={perks} onChange={(e) => setPerks(e.target.value)} rows={6} />
    </Section>
  );
}

function Periods({ periods, reload }: { periods: Period[]; reload: () => void }) {
  const [p, setP] = useState(periods); useEffect(() => setP(periods), [periods]);
  return (
    <Section title="دوره‌های خرید" actions={<><button className="btn sm" onClick={() => setP([...p, { months: 6, fa: "شش‌ماهه", discount: 0.15 }])}>+ دوره</button><button className="btn sm primary" onClick={() => act("/api/admin/plans", { act: "periods", periods: p }, "دوره‌ها ذخیره شد", reload)}>ذخیره</button></>}>
      <table className="tbl"><thead><tr><th>ماه</th><th>نام</th><th>تخفیف (٪)</th><th /></tr></thead><tbody>{p.map((x, i) => <tr key={i}>
        <td><Num value={x.months} min={1} max={36} onChange={(v) => setP(p.map((y, j) => j === i ? { ...y, months: v } : y))} width={70} /></td>
        <td><input value={x.fa} onChange={(e) => setP(p.map((y, j) => j === i ? { ...y, fa: e.target.value } : y))} /></td>
        <td><Num value={Math.round(x.discount * 100)} max={90} onChange={(v) => setP(p.map((y, j) => j === i ? { ...y, discount: v / 100 } : y))} width={70} /></td>
        <td><button className="btn sm" onClick={() => setP(p.filter((_, j) => j !== i))}>حذف</button></td></tr>)}</tbody></table>
    </Section>
  );
}

const blank = { code: "", percent: 10, plans: null as string[] | null, minMonths: 1, maxUses: null as number | null, perUser: 1, startsAt: null as string | null, expiresAt: null as string | null, active: true, note: "" as string | null };
function Discounts({ plans }: { plans: Plan[] }) {
  const { data, error, reload } = useApi<{ rows: Code[] }>("/api/admin/discounts");
  const [f, setF] = useState<typeof blank | null>(null);
  const day = (s: string | null) => (s ? s.slice(0, 10) : "");
  return (
    <Section title="کدهای تخفیف" actions={<button className="btn sm primary" onClick={() => setF({ ...blank })}>+ کد تازه</button>}>
      <Err e={error} />
      {f && <div className="adm-form" style={{ marginBottom: 12 }}>
        <label>کد<input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} dir="ltr" placeholder="YALDA30" /></label>
        <label>درصد<Num value={f.percent} min={1} max={100} onChange={(v) => setF({ ...f, percent: v })} width={70} /></label>
        <label>حداقل ماه<Num value={f.minMonths} min={1} max={36} onChange={(v) => setF({ ...f, minMonths: v })} width={70} /></label>
        <label>کل دفعات (خالی = نامحدود)<input type="number" value={f.maxUses ?? ""} onChange={(e) => setF({ ...f, maxUses: e.target.value ? Number(e.target.value) : null })} style={{ width: 100 }} /></label>
        <label>برای هر کاربر<Num value={f.perUser} min={1} onChange={(v) => setF({ ...f, perUser: v })} width={70} /></label>
        <label>شروع<input type="date" value={day(f.startsAt)} onChange={(e) => setF({ ...f, startsAt: e.target.value || null })} /></label>
        <label>پایان<input type="date" value={day(f.expiresAt)} onChange={(e) => setF({ ...f, expiresAt: e.target.value || null })} /></label>
        <label>پلن‌ها<span className="row">{plans.filter((p) => p.monthlyToman).map((p) => <label key={p.id} className="row" style={{ gap: 4 }}><input type="checkbox" checked={!f.plans || f.plans.includes(p.id)}
          onChange={(e) => { const cur = f.plans ?? plans.filter((x) => x.monthlyToman).map((x) => x.id); const n = e.target.checked ? [...cur, p.id] : cur.filter((x) => x !== p.id); setF({ ...f, plans: n.length === plans.filter((x) => x.monthlyToman).length ? null : n }); }} />{p.fa}</label>)}</span></label>
        <label>یادداشت<input value={f.note ?? ""} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
        <Switch on={f.active} onChange={(v) => setF({ ...f, active: v })} label="فعال" />
        <div className="row"><button className="btn sm primary" onClick={async () => { if (await act("/api/admin/discounts", { act: "save", d: f }, "کد ذخیره شد", reload)) setF(null); }}>ذخیره</button><button className="btn sm" onClick={() => setF(null)}>انصراف</button></div>
      </div>}
      <div className="scroll-x"><table className="tbl"><thead><tr><th>کد</th><th>٪</th><th>پلن‌ها</th><th>استفاده</th><th>تخفیف داده‌شده</th><th>درآمد</th><th>مهلت</th><th>وضعیت</th><th /></tr></thead><tbody>
        {data?.rows.map((c) => <tr key={c.code}><td dir="ltr">{c.code}</td><td>{fa(c.percent)}</td><td>{c.plans ? c.plans.map((x) => plans.find((p) => p.id === x)?.fa ?? x).join("، ") : "همه"}</td>
          <td>{fa(c.used)}{c.max_uses ? ` / ${fa(c.max_uses)}` : ""}</td><td>{fa(Number(c.given_rial) / 10)}</td><td>{fa(Number(c.revenue_rial) / 10)}</td><td>{c.expires_at ? when(c.expires_at) : "—"}</td><td>{c.active ? "فعال" : "خاموش"}</td>
          <td><button className="btn sm" onClick={() => setF({ code: c.code, percent: c.percent, plans: c.plans, minMonths: c.min_months, maxUses: c.max_uses, perUser: c.per_user, startsAt: c.starts_at, expiresAt: c.expires_at, active: c.active, note: c.note })}>ویرایش</button>
            {!c.used && <button className="btn sm" onClick={async () => (await askYes("حذف شود؟")) && act("/api/admin/discounts", { act: "delete", code: c.code }, "حذف شد", reload)}>حذف</button>}</td></tr>)}
      </tbody></table></div>
    </Section>
  );
}
