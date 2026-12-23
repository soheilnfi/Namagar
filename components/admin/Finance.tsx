"use client";
import { askText, askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useState } from "react";
import { act, Err, fa, Section, Tile, useApi, when } from "./ui";

type Pay = { id: string; created_at: string; paid_at: string | null; email: string; plan: string; months: number; toman: number; list_toman: number; discount_code: string | null; org_id: number | null; status: string; ref_id: string | null; card_pan: string | null };
type D = { rows: Pay[]; totals: { n: number; paid: number; paid_n: number; failed: number; refunded: number; discounts: number }; monthly: { month: string; plan: string; toman: number; n: number }[]; byPlan: { plan: string; months: number; n: number; toman: number }[] };
const ST: Record<string, string> = { paid: "موفق", pending: "نیمه‌کاره", failed: "ناموفق", refunded: "بازگشت‌خورده" };

export default function Finance({ plans }: { plans: { id: string; fa: string }[] }) {
  const [f, setF] = useState({ status: "", plan: "", from: "", to: "", q: "" });
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
  const { data: d, error, reload } = useApi<D>(`/api/admin/finance?${qs}`);
  const name = (id: string) => plans.find((p) => p.id === id)?.fa ?? id;
  const months = [...new Set(d?.monthly.map((m) => m.month) ?? [])];
  const max = Math.max(1, ...months.map((m) => d!.monthly.filter((x) => x.month === m).reduce((a, b) => a + b.toman, 0)));
  return <>
    <Section title="فیلتر" actions={<a className="btn sm" href={`/api/admin/finance?${qs}&format=csv`}>خروجی CSV (اکسل)</a>}>
      <div className="row">
        <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">همه‌ی وضعیت‌ها</option>{Object.entries(ST).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <Select value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })}><option value="">همه‌ی پلن‌ها</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.fa}</option>)}</Select>
        از <input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /> تا <input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        <input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="ایمیل، کد پیگیری، کد تخفیف" style={{ flex: 1 }} />
      </div>
    </Section>
    <Err e={error} />
    {d && <>
      <div className="adm-tiles">
        <Tile label="جمع پرداخت موفق" value={`${fa(d.totals.paid)} تومان`} sub={`${fa(d.totals.paid_n)} پرداخت از ${fa(d.totals.n)}`} />
        <Tile label="تخفیف داده‌شده" value={`${fa(d.totals.discounts)} تومان`} />
        <Tile label="ناموفق" value={fa(d.totals.failed)} tone={d.totals.failed ? "down" : undefined} />
        <Tile label="بازگشت وجه" value={fa(d.totals.refunded)} />
      </div>
      <div className="adm-grid2">
        <Section title="درآمد ماهانه (۱۲ ماه)">
          {months.map((m) => { const rows = d.monthly.filter((x) => x.month === m); const sum = rows.reduce((a, b) => a + b.toman, 0);
            return <div key={m} className="adm-share" title={rows.map((r) => `${name(r.plan)}: ${fa(r.toman)}`).join("\n")}><span dir="ltr">{m}</span><div><i style={{ width: `${(sum / max) * 100}%` }} /></div><b>{fa(sum)}</b></div>; })}
          {!months.length && <p className="muted">هنوز پرداختی نیست.</p>}
        </Section>
        <Section title="فروش بر اساس پلن و دوره"><table className="tbl"><tbody>{d.byPlan.map((r, i) => <tr key={i}><td>{name(r.plan)}</td><td>{fa(r.months)} ماهه</td><td>{fa(r.n)} خرید</td><td>{fa(r.toman)} تومان</td></tr>)}</tbody></table></Section>
      </div>
      <Section title="پرداخت‌ها (۳۰۰ مورد آخر)">
        <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>تاریخ</th><th>کاربر</th><th>پلن</th><th>مبلغ</th><th>تخفیف</th><th>وضعیت</th><th>کد پیگیری</th><th /></tr></thead><tbody>
          {d.rows.map((p) => <tr key={p.id}><td>{p.id}</td><td>{when(p.created_at)}</td><td dir="ltr">{p.email}</td><td>{name(p.plan)} · {fa(p.months)} ماه{p.org_id ? " · سازمانی" : ""}</td><td>{fa(p.toman)}</td>
            <td>{p.discount_code ? `${p.discount_code} (−${fa(p.list_toman - p.toman)})` : ""}</td><td className={p.status === "paid" ? "pos" : p.status === "failed" ? "neg" : "muted"}>{ST[p.status] ?? p.status}</td><td dir="ltr">{p.ref_id ?? ""}</td>
            <td>{p.status === "paid" && <button className="btn sm" onClick={async () => { const note = await askText("بازگشت وجه از طریق درگاه یا کارت انجام شده؟ توضیح بنویسید", "", { placeholder: "مثلاً شماره‌ی پیگیری بانک", ok: "ادامه" }); if (!note) return; const revoke = await askYes("اشتراک این خرید هم لغو شود؟", { cancel: "نه، بماند" }); act("/api/admin/finance", { act: "refund", id: p.id, note, revoke }, "به‌عنوان بازگشت‌خورده ثبت شد", reload); }}>ثبت بازگشت وجه</button>}</td></tr>)}
        </tbody></table></div>
      </Section>
    </>}
  </>;
}
