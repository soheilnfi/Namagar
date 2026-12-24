"use client";
// Content programme in the admin panel: every article with its status, schedule, category, keyword and length;
// filter and search; edit with the automated check beside the text; reschedule, publish now, unpublish; a preview that
// opens the real article page; and the topic map the articles are written to.
import { useEffect, useState } from "react";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { act, api, Err, fa, Section, Switch, Tile, toast, useApi } from "./ui";

type Row = { id: number; slug: string; title: string; status: string; category: string; keyword: string; pillar: boolean; scheduled_at: string | null; published_at: string | null; updated_at: string; views: number; words: number; edited: boolean };
type Issue = { level: "error" | "warn"; code: string; msg: string };
type Full = { slug: string; title: string; summary: string; body: string; tags: string[]; category: string; meta_title: string; meta_description: string; keyword: string; keywords: string[]; cover_alt: string; author_name: string; pillar: boolean; product_link: string; level: string; status: string; words: number; scheduled_at: string | null };
type Cat = { key: string; fa: string };
const STATUS: Record<string, string> = { draft: "پیش‌نویس", scheduled: "زمان‌بندی‌شده", published: "منتشرشده", hidden: "پنهان" };
const tehran = (s: string | null) => (s ? new Date(s).toLocaleString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "medium", timeStyle: "short" }) : "—");
/** Value of a datetime-local field (the browser's own time zone) for an instant. */
const local = (s: string | null) => { if (!s) return ""; const d = new Date(s); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const href = (slug: string) => `/learn/${encodeURIComponent(slug)}?preview=1`;
const list = (s: string) => s.split(/[,،]/).map((t) => t.trim()).filter(Boolean);

export default function Articles() {
  const [q, setQ] = useState(""); const [status, setStatus] = useState(""); const [category, setCategory] = useState(""); const [view, setView] = useState<"list" | "map">("list");
  const { data, error, reload } = useApi<{ rows: Row[]; stats: Record<string, number>; next: { first: string | null; last: string | null }; categories: Cat[] }>(`/api/admin/articles?q=${encodeURIComponent(q)}&status=${status}&category=${category}`);
  const [edit, setEdit] = useState<string | null>(null); const [when, setWhen] = useState<{ slug: string; at: string } | null>(null); const [force, setForce] = useState(false);
  const cats = data?.categories ?? []; const catFa = (k: string) => cats.find((c) => c.key === k)?.fa ?? k;
  const total = Object.values(data?.stats ?? {}).reduce((a, b) => a + b, 0);
  const run = async (body: object, ok: string) => { if (await act("/api/admin/articles", { ...body, force }, ok, reload)) setWhen(null); };
  return <>
    <div className="adm-tiles" style={{ marginBottom: 16 }}>
      <Tile label="همه‌ی مقاله‌ها" value={fa(total)} /><Tile label="زمان‌بندی‌شده" value={fa(data?.stats.scheduled ?? 0)} sub={data?.next.first ? `بعدی: ${tehran(data.next.first)}` : undefined} />
      <Tile label="منتشرشده" value={fa(data?.stats.published ?? 0)} tone="up" /><Tile label="پیش‌نویس" value={fa(data?.stats.draft ?? 0)} sub={data?.next.last ? `آخرین نوبت: ${tehran(data.next.last)}` : undefined} />
    </div>
    <div className="row" style={{ marginBottom: 12, gap: 8 }}><button className={`btn sm ${view === "list" ? "primary" : ""}`} onClick={() => setView("list")}>مقاله‌ها</button><button className={`btn sm ${view === "map" ? "primary" : ""}`} onClick={() => setView("map")}>نقشه‌ی محتوا</button></div>
    {view === "map" ? <TopicMap /> : <>
      <Section title="مقاله‌ها" actions={<><Switch on={force} onChange={setForce} label="با وجود خطای بررسی" /><button className="btn sm primary" onClick={() => setEdit("")}>+ مقاله</button></>}>
        <div className="adm-form">
          <label>جست‌وجو<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="عنوان، نشانی یا کلمه‌ی کلیدی" /></label>
          <label>وضعیت<Select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">همه</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></label>
          <label>دسته<Select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">همه</option>{cats.map((c) => <option key={c.key} value={c.key}>{c.fa}</option>)}</Select></label>
        </div>
        <Err e={error} />
        <p className="muted" style={{ fontSize: 12 }}>زمان‌ها به وقت تهران است. انتشار خودکار را کارگر «alerts» هر دقیقه انجام می‌دهد؛ پیش از آن هیچ مقاله‌ای در سایت دیده نمی‌شود.</p>
        <div className="scroll-x"><table className="tbl"><thead><tr><th>عنوان</th><th>وضعیت</th><th>زمان انتشار</th><th>دسته</th><th>کلمه‌ی کلیدی</th><th>واژه</th><th>بازدید</th><th /></tr></thead><tbody>
          {data?.rows.map((r) => <tr key={r.slug}>
            <td style={{ whiteSpace: "normal", minWidth: 240 }}><b>{r.title}</b>{r.pillar && <span className="chip">مادر</span>}{r.edited && <span className="chip">ویرایش‌شده</span>}<div className="muted" style={{ fontSize: 11 }}>/learn/{r.slug}</div></td>
            <td><span className={r.status === "published" ? "pos" : r.status === "draft" ? "muted" : ""}>{STATUS[r.status] ?? r.status}</span></td>
            <td>{r.status === "published" ? tehran(r.published_at) : tehran(r.scheduled_at)}</td><td>{catFa(r.category)}</td><td>{r.keyword}</td><td>{fa(r.words)}</td><td>{fa(r.views)}</td>
            <td><a className="btn sm" href={r.status === "published" ? `/learn/${encodeURIComponent(r.slug)}` : href(r.slug)} target="_blank" rel="noreferrer">{r.status === "published" ? "دیدن" : "پیش‌نمایش"}</a>
              <button className="btn sm" onClick={() => setEdit(r.slug)}>ویرایش</button>
              {r.status !== "published" && <button className="btn sm" onClick={() => setWhen({ slug: r.slug, at: local(r.scheduled_at) })}>زمان‌بندی</button>}
              {r.status !== "published" && <button className="btn sm" onClick={async () => (await askYes(`«${r.title}» همین حالا منتشر شود؟`)) && run({ act: "publish", slug: r.slug }, "منتشر شد")}>انتشار</button>}
              {r.status !== "draft" && <button className="btn sm" onClick={async () => (await askYes(r.status === "published" ? `«${r.title}» از سایت برداشته شود؟` : `زمان‌بندی «${r.title}» لغو شود؟`)) && act("/api/admin/articles", { act: "unpublish", slug: r.slug }, "به پیش‌نویس برگشت", reload)}>{r.status === "published" ? "لغو انتشار" : "لغو زمان‌بندی"}</button>}
              {when?.slug === r.slug && <div className="row" style={{ marginTop: 6, gap: 6 }}><input type="datetime-local" value={when.at} onChange={(e) => setWhen({ slug: r.slug, at: e.target.value })} />
                <button className="btn sm primary" disabled={!when.at} onClick={() => run({ act: "schedule", slug: r.slug, at: new Date(when.at).toISOString() }, "زمان‌بندی شد")}>ثبت</button><button className="btn sm" onClick={() => setWhen(null)}>انصراف</button><span className="muted" style={{ fontSize: 11 }}>به وقت این دستگاه</span></div>}</td>
          </tr>)}
        </tbody></table></div>
        {data && !data.rows.length && <p className="muted">مقاله‌ای با این شرط‌ها نیست.</p>}
      </Section>
      {edit != null && <Editor key={edit} slug={edit} cats={cats} close={() => setEdit(null)} saved={reload} />}
    </>}
  </>;
}

const BLANK: Full = { slug: "", title: "", summary: "", body: "", tags: [], category: "", meta_title: "", meta_description: "", keyword: "", keywords: [], cover_alt: "", author_name: "", pillar: false, product_link: "", level: "beginner", status: "draft", words: 0, scheduled_at: null };
function Editor({ slug, cats, close, saved }: { slug: string; cats: Cat[]; close: () => void; saved: () => void }) {
  const [f, setF] = useState<Full | null>(slug ? null : BLANK); const [tags, setTags] = useState(""); const [kws, setKws] = useState(""); const [issues, setIssues] = useState<Issue[]>([]); const [isNew, setIsNew] = useState(!slug);
  useEffect(() => { if (!slug) return; api<{ article: Full; issues: Issue[] }>(`/api/admin/articles?slug=${encodeURIComponent(slug)}`).then((d) => { setF(d.article); setTags(d.article.tags.join("، ")); setKws(d.article.keywords.join("، ")); setIssues(d.issues); }, (e) => toast(false, e.message)); }, [slug]);
  if (!f) return <Section title="ویرایش مقاله"><p className="muted">در حال خواندن…</p></Section>;
  const set = (p: Partial<Full>) => setF({ ...f, ...p });
  const save = async () => {
    const r = await act("/api/admin/articles", { act: "save", isNew, slug: f.slug, title: f.title, summary: f.summary, body: f.body, tags: list(tags), category: f.category, metaTitle: f.meta_title, metaDescription: f.meta_description, keyword: f.keyword,
      keywords: list(kws), coverAlt: f.cover_alt, authorName: f.author_name, pillar: f.pillar, productLink: f.product_link, level: f.level }, "ذخیره شد", saved) as { issues?: Issue[] } | null;
    if (r) { setIssues(r.issues ?? []); setIsNew(false); }
  };
  const errors = issues.filter((i) => i.level === "error");
  return <Section title={isNew ? "مقاله‌ی تازه" : `ویرایش «${f.title}»`} actions={<>{!isNew && <a className="btn sm" href={href(f.slug)} target="_blank" rel="noreferrer">پیش‌نمایش</a>}<button className="btn sm primary" onClick={save}>ذخیره</button><button className="btn sm" onClick={close}>بستن</button></>}>
    <div className="adm-form">
      <label>نشانی (فارسی یا لاتین، با خط تیره)<input value={f.slug} disabled={!isNew} onChange={(e) => set({ slug: e.target.value.trim().replace(/\s+/g, "-") })} /></label>
      <label>دسته<Select value={f.category} onChange={(e) => set({ category: e.target.value })}><option value="">—</option>{cats.map((c) => <option key={c.key} value={c.key}>{c.fa}</option>)}</Select></label>
      <label>سطح<Select value={f.level} onChange={(e) => set({ level: e.target.value })}><option value="beginner">مقدماتی</option><option value="intermediate">متوسط</option><option value="advanced">پیشرفته</option></Select></label>
      <Switch on={f.pillar} onChange={(v) => set({ pillar: v })} label="مقاله‌ی مادر" />
      <label style={{ gridColumn: "1/-1" }}>عنوان (H1)<input value={f.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label style={{ gridColumn: "1/-1" }}>عنوان متا · {fa(f.meta_title.length)} نویسه (۵۰ تا ۶۰)<input value={f.meta_title} onChange={(e) => set({ meta_title: e.target.value })} /></label>
      <label style={{ gridColumn: "1/-1" }}>توضیح متا · {fa(f.meta_description.length)} نویسه (۱۴۰ تا ۱۶۰)<input value={f.meta_description} onChange={(e) => set({ meta_description: e.target.value })} /></label>
      <label style={{ gridColumn: "1/-1" }}>خلاصه برای فهرست‌ها<input value={f.summary} onChange={(e) => set({ summary: e.target.value })} /></label>
      <label>کلمه‌ی کلیدی اصلی<input value={f.keyword} onChange={(e) => set({ keyword: e.target.value })} /></label>
      <label>کلمه‌های کلیدی فرعی (با ویرگول)<input value={kws} onChange={(e) => setKws(e.target.value)} /></label>
      <label>برچسب‌ها (با ویرگول)<input value={tags} onChange={(e) => setTags(e.target.value)} /></label>
      <label>نویسنده (خالی = تحریریه‌ی نماگر)<input value={f.author_name} onChange={(e) => set({ author_name: e.target.value })} /></label>
      <label>صفحه‌ی محصول<input value={f.product_link} onChange={(e) => set({ product_link: e.target.value })} dir="ltr" placeholder="/screener" /></label>
      <label style={{ gridColumn: "1/-1" }}>متن جایگزین کاور<input value={f.cover_alt} onChange={(e) => set({ cover_alt: e.target.value })} /></label>
    </div>
    <textarea rows={26} value={f.body} onChange={(e) => set({ body: e.target.value })} style={{ width: "100%", lineHeight: 1.9 }} />
    <p className="muted" style={{ fontSize: 12 }}>قالب: بند اول پاسخ مستقیم است؛ «## » تا «###### » تیتر، «- » فهرست، جدول با «|»، «&gt; » نکته، **پررنگ**، [متن](/نشانی)، «@figure(نام:گونه) متن جایگزین | زیرنویس». بخش آخر «## پرسش‌های متداول» با پرسش‌های «### ».</p>
    {!isNew && <div className="adm-card"><b>بررسی خودکار: </b>{errors.length ? <span className="neg">{fa(errors.length)} خطا</span> : <span className="pos">بدون خطا</span>}{issues.length > errors.length && <span className="muted"> · {fa(issues.length - errors.length)} هشدار</span>}
      <span className="muted"> (پس از هر ذخیره تازه می‌شود)</span>
      {issues.length > 0 && <ul style={{ margin: "8px 0 0", paddingInlineStart: 20, fontSize: 13, lineHeight: 1.9 }}>{issues.map((i, n) => <li key={n} className={i.level === "error" ? "neg" : "muted"}>{i.msg}</li>)}</ul>}</div>}
  </Section>;
}

type Topic = { id: number; cluster: string; pillar: boolean; keyword: string; keywords: string[]; intent: string; title: string; slug: string; tags: string[]; link: string; demand: number; evidence: string; planned_at: string | null; status: string | null };
const INTENT: Record<string, string> = { informational: "دانستن", howto: "چگونه", comparison: "مقایسه", tool: "ابزار" };
function TopicMap() {
  const { data, error } = useApi<{ rows: Topic[]; categories: Cat[] }>("/api/admin/articles?view=topics"); const [cluster, setCluster] = useState("");
  const rows = (data?.rows ?? []).filter((t) => !cluster || t.cluster === cluster); const written = (data?.rows ?? []).filter((t) => t.status).length;
  return <Section title="نقشه‌ی محتوا" actions={<span className="muted" style={{ fontSize: 13 }}>{fa(written)} از {fa(data?.rows.length ?? 0)} نوشته شده</span>}>
    <Err e={error} />
    <p className="muted" style={{ fontSize: 12 }}>هر ردیف یک مقاله است، به ترتیب انتشار. «تقاضا» امتیاز شواهد است (پیشنهادهای جست‌وجو و رقابت)، نه حجم جست‌وجو.</p>
    <div className="row" style={{ flexWrap: "wrap", gap: 6, marginBottom: 10 }}><button className={`btn sm ${!cluster ? "primary" : ""}`} onClick={() => setCluster("")}>همه</button>
      {data?.categories.map((c) => <button key={c.key} className={`btn sm ${cluster === c.key ? "primary" : ""}`} onClick={() => setCluster(c.key)}>{c.fa} <span className="muted">{fa(data.rows.filter((t) => t.cluster === c.key).length)}</span></button>)}</div>
    <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>کلمه‌ی کلیدی اصلی</th><th>عنوان</th><th>خوشه</th><th>نیت</th><th>فرعی‌ها</th><th>صفحه‌ی محصول</th><th>تقاضا</th><th>نوبت انتشار</th><th>وضعیت</th></tr></thead><tbody>
      {rows.map((t) => <tr key={t.id}><td>{fa(t.id)}</td><td><b>{t.keyword}</b>{t.pillar && <span className="chip">مادر</span>}</td>
        <td style={{ whiteSpace: "normal", minWidth: 220 }}>{t.title}<div className="muted" style={{ fontSize: 11 }}>/learn/{t.slug}</div></td><td>{data?.categories.find((c) => c.key === t.cluster)?.fa ?? t.cluster}</td><td>{INTENT[t.intent] ?? t.intent}</td>
        <td style={{ whiteSpace: "normal", minWidth: 180, fontSize: 12 }}>{t.keywords.join("، ")}</td><td dir="ltr">{t.link}</td><td title={t.evidence}>{fa(t.demand)}</td><td>{tehran(t.planned_at)}</td>
        <td>{t.status ? <span className={t.status === "published" ? "pos" : ""}>{STATUS[t.status] ?? t.status}</span> : <span className="muted">نوشته نشده</span>}</td></tr>)}
    </tbody></table></div>
  </Section>;
}
