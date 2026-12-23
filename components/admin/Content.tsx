"use client";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useEffect, useState } from "react";
import RichText from "@/components/social/RichText";
import { act, Err, fa, Num, Section, Switch, useApi, when } from "./ui";

type Banner = { id: string; text: string; link?: string; kind: "info" | "warn" | "promo"; audience: "all" | "guests" | "users" | "free" | "paid"; starts?: string; ends?: string; dismissible: boolean };
const AUD: Record<string, string> = { all: "همه", guests: "مهمان‌ها", users: "کاربران واردشده", free: "کاربران رایگان", paid: "مشترکان" };
const KIND: Record<string, string> = { info: "اطلاع", warn: "هشدار", promo: "تبلیغ و تخفیف" };

export function Banners() {
  const { data, error, reload } = useApi<{ value: Banner[] }>("/api/admin/settings?key=banners");
  const [list, setList] = useState<Banner[]>([]); useEffect(() => { if (data) setList(data.value); }, [data]);
  const upd = (i: number, b: Partial<Banner>) => setList(list.map((x, j) => (j === i ? { ...x, ...b } : x)));
  const local = (s?: string) => (s ? s.slice(0, 16) : "");
  return (
    <Section title="بنرها و اطلاعیه‌ها" actions={<><button className="btn sm" onClick={() => setList([...list, { id: Math.random().toString(36).slice(2, 10), text: "", kind: "info", audience: "all", dismissible: true }])}>+ بنر</button>
      <button className="btn sm primary" onClick={() => act("/api/admin/settings", { key: "banners", value: list.map((b) => ({ ...b, starts: b.starts ? new Date(b.starts).toISOString() : "", ends: b.ends ? new Date(b.ends).toISOString() : "" })) }, "بنرها ذخیره شد", reload)}>ذخیره</button></>}>
      <Err e={error} />
      <p className="muted" style={{ fontSize: 13 }}>بالای همه‌ی صفحه‌ها نمایش داده می‌شود. با زمان شروع و پایان، بنر خودکار ظاهر و پنهان می‌شود.</p>
      {list.map((b, i) => <div key={b.id} className="adm-form adm-card">
        <label style={{ gridColumn: "1/-1" }}>متن<input value={b.text} onChange={(e) => upd(i, { text: e.target.value })} maxLength={300} /></label>
        <label>پیوند (اختیاری)<input value={b.link ?? ""} onChange={(e) => upd(i, { link: e.target.value })} dir="ltr" placeholder="/pricing" /></label>
        <label>نوع<Select value={b.kind} onChange={(e) => upd(i, { kind: e.target.value as Banner["kind"] })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></label>
        <label>مخاطب<Select value={b.audience} onChange={(e) => upd(i, { audience: e.target.value as Banner["audience"] })}>{Object.entries(AUD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></label>
        <label>شروع<input type="datetime-local" value={local(b.starts)} onChange={(e) => upd(i, { starts: e.target.value })} /></label>
        <label>پایان<input type="datetime-local" value={local(b.ends)} onChange={(e) => upd(i, { ends: e.target.value })} /></label>
        <Switch on={b.dismissible} onChange={(v) => upd(i, { dismissible: v })} label="قابل بستن" />
        <button className="btn sm" onClick={() => setList(list.filter((_, j) => j !== i))}>حذف</button>
        <div className={`banner ${b.kind}`} style={{ gridColumn: "1/-1", borderRadius: 6 }}>{b.text || "پیش‌نمایش"}</div>
      </div>)}
      {!list.length && <p className="muted">بنری نیست.</p>}
    </Section>
  );
}

type Page = { slug: string; title: string; body: string; published: boolean; in_footer: boolean; position: number; updated_at: string; editor: string | null };
const TEMPLATES: [string, string][] = [["about", "درباره‌ی ما"], ["terms", "قوانین و شرایط استفاده"], ["privacy", "حریم خصوصی"], ["contact", "تماس با ما"], ["refund", "بازگشت وجه"]];
export function Pages() {
  const { data, error, reload } = useApi<{ rows: Page[] }>("/api/admin/pages");
  const [e, setE] = useState<{ slug: string; title: string; body: string; published: boolean; inFooter: boolean; position: number; isNew: boolean } | null>(null);
  const [preview, setPreview] = useState(false);
  return <>
    <Section title="صفحه‌های ثابت" actions={<button className="btn sm primary" onClick={() => setE({ slug: "", title: "", body: "", published: false, inFooter: true, position: data?.rows.length ?? 0, isNew: true })}>+ صفحه</button>}>
      <Err e={error} />
      <table className="tbl"><thead><tr><th>نشانی</th><th>عنوان</th><th>وضعیت</th><th>پانویس</th><th>آخرین ویرایش</th><th /></tr></thead><tbody>
        {data?.rows.map((p) => <tr key={p.slug}><td dir="ltr"><a href={`/p/${p.slug}`} target="_blank">/p/{p.slug}</a></td><td>{p.title}</td><td>{p.published ? "منتشرشده" : "پیش‌نویس"}</td><td>{p.in_footer ? "✓" : ""}</td><td>{when(p.updated_at)} {p.editor && `· ${p.editor}`}</td>
          <td><button className="btn sm" onClick={() => setE({ slug: p.slug, title: p.title, body: p.body, published: p.published, inFooter: p.in_footer, position: p.position, isNew: false })}>ویرایش</button>
            <button className="btn sm" onClick={async () => (await askYes("حذف شود؟")) && act("/api/admin/pages", { act: "delete", slug: p.slug }, "حذف شد", reload)}>حذف</button></td></tr>)}
      </tbody></table>
      {data && <div className="row" style={{ marginTop: 8 }}><span className="muted">صفحه‌های رایج:</span>{TEMPLATES.filter(([s]) => !data.rows.some((r) => r.slug === s)).map(([s, t]) => <button key={s} className="btn sm" onClick={() => setE({ slug: s, title: t, body: "", published: false, inFooter: true, position: data.rows.length, isNew: true })}>{t}</button>)}</div>}
    </Section>
    {e && <Section title={e.isNew ? "صفحه‌ی تازه" : `ویرایش «${e.title}»`} actions={<><button className="btn sm" onClick={() => setPreview(!preview)}>{preview ? "ویرایش" : "پیش‌نمایش"}</button>
      <button className="btn sm primary" onClick={async () => { if (await act("/api/admin/pages", { act: "save", slug: e.slug, title: e.title, body: e.body, published: e.published, inFooter: e.inFooter, position: e.position }, "ذخیره شد", reload)) setE({ ...e, isNew: false }); }}>ذخیره</button><button className="btn sm" onClick={() => setE(null)}>بستن</button></>}>
      <div className="adm-form">
        <label>نشانی<input value={e.slug} disabled={!e.isNew} onChange={(x) => setE({ ...e, slug: x.target.value.toLowerCase() })} dir="ltr" /></label>
        <label>عنوان<input value={e.title} onChange={(x) => setE({ ...e, title: x.target.value })} /></label>
        <label>ترتیب<Num value={e.position} onChange={(v) => setE({ ...e, position: v })} width={70} /></label>
        <Switch on={e.published} onChange={(v) => setE({ ...e, published: v })} label="منتشر شود" />
        <Switch on={e.inFooter} onChange={(v) => setE({ ...e, inFooter: v })} label="پیوند در پانویس" />
      </div>
      {preview ? <div className="panel"><h2>{e.title}</h2><RichText text={e.body} headings /></div>
        : <><textarea rows={18} value={e.body} onChange={(x) => setE({ ...e, body: x.target.value })} /><p className="muted" style={{ fontSize: 12 }}>قالب‌بندی: «## » تیتر، «- » فهرست، **پررنگ**، [متن](نشانی). {fa(e.body.length)} نویسه.</p></>}
    </Section>}
  </>;
}

type Faq = { id: number; category: string; q: string; a: string; position: number; published: boolean };
export function Faqs() {
  const { data, error, reload } = useApi<{ rows: Faq[] }>("/api/admin/faq");
  const [e, setE] = useState<(Omit<Faq, "id"> & { id: number | null }) | null>(null);
  const cats = [...new Set(data?.rows.map((r) => r.category) ?? [])];
  return (
    <Section title="سؤالات متداول" actions={<button className="btn sm primary" onClick={() => setE({ id: null, category: cats[0] ?? "عمومی", q: "", a: "", position: 0, published: true })}>+ پرسش</button>}>
      <Err e={error} />
      {e && <div className="adm-form adm-card">
        <label>دسته<input value={e.category} onChange={(x) => setE({ ...e, category: x.target.value })} list="faq-cats" /><datalist id="faq-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></label>
        <label>ترتیب<Num value={e.position} onChange={(v) => setE({ ...e, position: v })} width={70} /></label>
        <Switch on={e.published} onChange={(v) => setE({ ...e, published: v })} label="منتشر شود" />
        <label style={{ gridColumn: "1/-1" }}>پرسش<input value={e.q} onChange={(x) => setE({ ...e, q: x.target.value })} maxLength={300} /></label>
        <label style={{ gridColumn: "1/-1" }}>پاسخ<textarea rows={5} value={e.a} onChange={(x) => setE({ ...e, a: x.target.value })} maxLength={5000} /></label>
        <div className="row"><button className="btn sm primary" onClick={async () => { if (await act("/api/admin/faq", { act: "save", ...e }, "ذخیره شد", reload)) setE(null); }}>ذخیره</button><button className="btn sm" onClick={() => setE(null)}>انصراف</button></div>
      </div>}
      {cats.map((c) => <div key={c}><h4>{c}</h4><table className="tbl"><tbody>{data!.rows.filter((r) => r.category === c).map((r) => <tr key={r.id} className={r.published ? "" : "muted"}><td>{fa(r.position)}</td><td>{r.q}</td>
        <td><button className="btn sm" onClick={() => setE(r)}>ویرایش</button><button className="btn sm" onClick={async () => (await askYes("حذف شود؟")) && act("/api/admin/faq", { act: "delete", id: r.id }, "حذف شد", reload)}>حذف</button></td></tr>)}</tbody></table></div>)}
      {data && !data.rows.length && <p className="muted">هنوز پرسشی ثبت نشده. پرسش‌های منتشرشده در صفحه‌ی <a href="/support">پشتیبانی</a> نمایش داده می‌شوند.</p>}
    </Section>
  );
}
