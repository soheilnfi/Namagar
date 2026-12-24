"use client";
import { askText, askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useState } from "react";
import { contestError, contestState } from "@/lib/admin/community";
import { act, ago, Err, fa, Num, Section, Tile, useApi, when } from "./ui";

const API = "/api/admin/community";
type Who = { uid: number; author: string; handle: string | null };
type Counts = Record<"ideas" | "ideas7" | "scripts" | "scripts7" | "scripters" | "comments" | "comments7" | "listings" | "listings7" | "listings_hidden" | "reports" | "reported_items" | "reports7", number>;
type Contest = { id: number; title: string; currency: "IRT" | "USDT"; initial: number; starts_at: string; ends_at: string; players: number };
type Overview = { counts: Counts; contests: Contest[]; scripters: (Who & { n: number; updated: string })[] };
type Listing = Who & { id: number; name: string; mode: "open" | "protected"; price: number; is_strategy: boolean; version: number; installs: number; likes: number; hidden: boolean; created_at: string; updated_at: string; access: number; sales: number; reports: number };
type Idea = Who & { id: number; symbol: string; symbol_name: string | null; tf: string; direction: string; title: string; status: string; likes: number; comments: number; views: number; reshares: number; hidden: boolean; created_at: string; reports: number };
type Comment = Who & { id: number; kind: string; ref: string; body: string; likes: number; hidden: boolean; created_at: string; reports: number };
type Open = (id: number) => void;

const VIEWS = [["overview", "نمای کلی و مسابقه‌ها"], ["listings", "بازارچه‌ی اسکریپت"], ["ideas", "تحلیل‌ها"], ["comments", "نظرها"]] as const;
const DIR_FA: Record<string, string> = { long: "صعودی", short: "نزولی", neutral: "خنثی" };
const IDEA_FA: Record<string, string> = { open: "باز", target: "به هدف رسید", stop: "حد ضرر خورد", expired: "منقضی" };

export default function Community({ openUser }: { openUser: Open }) {
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("overview");
  return <>
    <div className="row" style={{ marginBottom: 12, flexWrap: "wrap" }}>
      {VIEWS.map(([id, label]) => <button key={id} className={`btn sm${view === id ? " primary" : ""}`} onClick={() => setView(id)}>{label}</button>)}
      <span style={{ flex: 1 }} /><a className="btn sm" href="/mod">صف گزارش‌ها و نظارت ↗</a>
    </div>
    {view === "overview" && <OverviewView openUser={openUser} />}
    {view === "listings" && <Listings openUser={openUser} />}
    {view === "ideas" && <Ideas openUser={openUser} />}
    {view === "comments" && <Comments openUser={openUser} />}
  </>;
}

function Author({ r, openUser }: { r: Who; openUser: Open }) {
  return <a href="#users" onClick={(e) => { e.preventDefault(); openUser(r.uid); }} title="باز کردن در بخش کاربران">{r.author}{r.handle && <small className="muted" dir="ltr"> @{r.handle}</small>}</a>;
}
/** Hide asks for a reason (the owner sees it); unhide only confirms. Both close the item's open reports. */
async function toggle(kind: "idea" | "comment" | "listing", id: number, hidden: boolean, reload: () => void) {
  if (hidden) { if (await askYes("دوباره نمایش داده شود؟")) await act(API, { act: "unhide", kind, id }, "نمایش داده شد", reload); return; }
  const note = await askText("دلیل پنهان کردن (به صاحب محتوا اعلام می‌شود)", "", { empty: true, ok: "پنهان شود", danger: true });
  if (note != null) await act(API, { act: "hide", kind, id, note }, "پنهان شد", reload);
}
function Pager({ page, total, set }: { page: number; total: number; set: (n: number) => void }) {
  return total > 50 ? <div className="row" style={{ marginTop: 8 }}><button className="btn sm" disabled={!page} onClick={() => set(page - 1)}>قبلی</button><span className="muted">صفحه‌ی {fa(page + 1)} از {fa(Math.ceil(total / 50))}</span><button className="btn sm" disabled={(page + 1) * 50 >= total} onClick={() => set(page + 1)}>بعدی</button></div> : null;
}
function useList<T>(part: string) {
  const [q, setQ] = useState(""); const [filter, setFilter] = useState(""); const [page, setPage] = useState(0);
  const api = useApi<{ rows: T[]; total: number; paidEnabled?: boolean }>(`${API}?part=${part}&q=${encodeURIComponent(q)}&filter=${filter}&page=${page}`);
  return { ...api, q, filter, page, setPage, setQ: (v: string) => { setQ(v); setPage(0); }, setFilter: (v: string) => { setFilter(v); setPage(0); } };
}

function OverviewView({ openUser }: { openUser: Open }) {
  const { data: d, error, reload } = useApi<Overview>(API);
  if (!d) return <Err e={error} />;
  const c = d.counts;
  return <>
    <div className="adm-tiles">
      <Tile label="تحلیل‌ها" value={fa(c.ideas)} sub={`۷ روز اخیر: ${fa(c.ideas7)}`} />
      <Tile label="نظرها" value={fa(c.comments)} sub={`۷ روز اخیر: ${fa(c.comments7)}`} />
      <Tile label="اسکریپت‌های ذخیره‌شده" value={fa(c.scripts)} sub={`۷ روز اخیر: ${fa(c.scripts7)} · ${fa(c.scripters)} نویسنده`} />
      <Tile label="اسکریپت‌های بازارچه" value={fa(c.listings)} sub={`۷ روز اخیر: ${fa(c.listings7)} · پنهان: ${fa(c.listings_hidden)}`} />
      <Tile label="گزارش‌های باز" value={fa(c.reports)} sub={`روی ${fa(c.reported_items)} مورد · ۷ روز اخیر: ${fa(c.reports7)}`} tone={c.reports ? "down" : undefined} />
    </div>
    <Contests rows={d.contests} reload={reload} />
    <Section title="پرکارترین نویسندگان اسکریپت">
      <p className="muted" style={{ fontSize: 13 }}>کد اسکریپت‌های شخصی رمزشده نگه داشته می‌شود و در پنل خوانده نمی‌شود؛ این‌جا فقط شمار آن‌هاست. اسکریپت‌های منتشرشده در «بازارچه‌ی اسکریپت» هستند.</p>
      <div className="scroll-x"><table className="tbl"><thead><tr><th>نویسنده</th><th>شمار اسکریپت</th><th>آخرین تغییر</th></tr></thead><tbody>
        {d.scripters.map((r) => <tr key={r.uid}><td><Author r={r} openUser={openUser} /></td><td>{fa(r.n)}</td><td>{ago(r.updated)}</td></tr>)}
      </tbody></table></div>
      {!d.scripters.length && <p className="muted">هنوز اسکریپتی ذخیره نشده است.</p>}
    </Section>
  </>;
}

// <input type="datetime-local"> speaks the browser's local time without a zone; the API wants an absolute instant
const toLocal = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : "");
const STATE_FA = { upcoming: "شروع نشده", running: "در جریان", ended: "تمام شده" } as const;
type Form = { id?: number; title: string; currency: "IRT" | "USDT"; initial: number; startsAt: string; endsAt: string; players: number; was: { currency: string; initial: number } | null };

function Contests({ rows, reload }: { rows: Contest[]; reload: () => void }) {
  const [f, setF] = useState<Form | null>(null);
  const fresh = (): Form => { const a = new Date(); a.setMinutes(0, 0, 0); a.setHours(a.getHours() + 1); return { title: "", currency: "USDT", initial: 10000, startsAt: a.toISOString(), endsAt: new Date(a.getTime() + 30 * 86400_000).toISOString(), players: 0, was: null }; };
  const why = f ? (f.title.trim().length < 2 ? "عنوان را بنویسید" : contestError(f, f.was, f.players)) : null;
  const save = async () => { if (!f) return; if (await act(API, { act: "contestSave", id: f.id, contest: { title: f.title.trim(), currency: f.currency, initial: f.initial, startsAt: f.startsAt, endsAt: f.endsAt } }, "مسابقه ذخیره شد", reload)) setF(null); };
  return (
    <Section title="مسابقه‌های معامله‌ی کاغذی" actions={<button className="btn sm primary" onClick={() => setF(fresh())}>+ مسابقه‌ی تازه</button>}>
      <p className="muted" style={{ fontSize: 13 }}>شرکت‌کننده با پیوستن، یک حساب کاغذی با همین ارز و موجودی می‌گیرد و فقط بین شروع و پایان می‌تواند سفارش بدهد. بعد از اولین ثبت‌نام، ارز و موجودی عوض نمی‌شود و مسابقه حذف نمی‌شود.</p>
      {f && <div className="adm-form" style={{ marginBottom: 12 }}>
        <label>عنوان<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={80} style={{ minWidth: 240 }} /></label>
        <label>ارز<Select value={f.currency} disabled={f.players > 0} onChange={(e) => setF({ ...f, currency: e.target.value as "IRT" | "USDT" })}><option value="USDT">تتر (USDT)</option><option value="IRT">تومان</option></Select></label>
        <label>موجودی اولیه{f.players > 0 ? <b>{fa(f.initial)}</b> : <Num value={f.initial} min={1} onChange={(v) => setF({ ...f, initial: v })} width={140} />}</label>
        <label>شروع<input type="datetime-local" value={toLocal(f.startsAt)} onChange={(e) => e.target.value && setF({ ...f, startsAt: fromLocal(e.target.value) })} /></label>
        <label>پایان<input type="datetime-local" value={toLocal(f.endsAt)} onChange={(e) => e.target.value && setF({ ...f, endsAt: fromLocal(e.target.value) })} /></label>
        {why && <div className="note err">{why}</div>}
        <div className="row"><button className="btn sm primary" disabled={!!why} onClick={save}>ذخیره</button><button className="btn sm" onClick={() => setF(null)}>انصراف</button></div>
      </div>}
      <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>عنوان</th><th>ارز</th><th>موجودی اولیه</th><th>شروع</th><th>پایان</th><th>وضعیت</th><th>شرکت‌کننده</th><th /></tr></thead><tbody>
        {rows.map((c) => { const st = contestState(c.starts_at, c.ends_at); return <tr key={c.id}>
          <td>{c.id}</td><td>{c.title}</td><td>{c.currency === "IRT" ? "تومان" : "تتر"}</td><td>{fa(c.initial)}</td><td>{when(c.starts_at)}</td><td>{when(c.ends_at)}</td>
          <td className={st === "running" ? "pos" : "muted"}>{STATE_FA[st]}</td><td>{fa(c.players)}</td>
          <td><button className="btn sm" onClick={() => setF({ id: c.id, title: c.title, currency: c.currency, initial: c.initial, startsAt: c.starts_at, endsAt: c.ends_at, players: c.players, was: { currency: c.currency, initial: c.initial } })}>ویرایش</button>
            {!c.players && <button className="btn sm" onClick={async () => (await askYes(`مسابقه‌ی «${c.title}» حذف شود؟`)) && act(API, { act: "contestDelete", id: c.id }, "حذف شد", reload)}>حذف</button>}</td></tr>; })}
      </tbody></table></div>
      {!rows.length && <p className="muted">مسابقه‌ای تعریف نشده است.</p>}
    </Section>
  );
}

function Listings({ openUser }: { openUser: Open }) {
  const l = useList<Listing>("listings");
  return (
    <Section title={`بازارچه‌ی اسکریپت${l.data ? ` (${fa(l.data.total)})` : ""}`}>
      <div className="row" style={{ marginBottom: 10 }}>
        <input value={l.q} onChange={(e) => l.setQ(e.target.value)} placeholder="نام اسکریپت، فروشنده یا شماره…" style={{ flex: 1 }} />
        <Select value={l.filter} onChange={(e) => l.setFilter(e.target.value)}><option value="">همه</option><option value="hidden">پنهان</option><option value="paid">پولی</option><option value="free">رایگان</option><option value="protected">کد بسته</option></Select>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>«دسترسی» شمار کاربرانی است که اسکریپت را دارند و «فروش» دسترسی‌های غیررایگان. مبلغ فروش برای هر اسکریپت جدا ثبت نمی‌شود، پس درآمدی این‌جا نشان داده نمی‌شود.{l.data && !l.data.paidEnabled && " فروش پولی در این نصب خاموش است."}</p>
      <Err e={l.error} />
      <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>نام</th><th>فروشنده</th><th>نوع</th><th>قیمت (تومان)</th><th>نصب</th><th>دسترسی</th><th>فروش</th><th>پسند</th><th>نسخه</th><th>به‌روزرسانی</th><th /></tr></thead><tbody>
        {l.data?.rows.map((r) => <tr key={r.id}>
          <td>{r.id}</td><td><a href={`/market-scripts/${r.id}`} target="_blank" rel="noreferrer">{r.name}</a>{r.hidden && <span className="chip neg">پنهان</span>}{r.reports > 0 && <span className="chip neg">{fa(r.reports)} گزارش</span>}</td>
          <td><Author r={r} openUser={openUser} /></td><td>{r.is_strategy ? "استراتژی" : "اندیکاتور"} · {r.mode === "protected" ? "کد بسته" : "کد باز"}</td>
          <td>{r.price ? fa(r.price) : "رایگان"}</td><td>{fa(r.installs)}</td><td>{fa(r.access)}</td><td>{fa(r.sales)}</td><td>{fa(r.likes)}</td><td>{fa(r.version)}</td><td>{ago(r.updated_at)}</td>
          <td><button className={`btn sm${r.hidden ? "" : " danger"}`} onClick={() => toggle("listing", r.id, r.hidden, l.reload)}>{r.hidden ? "نمایش" : "پنهان کردن"}</button></td></tr>)}
      </tbody></table></div>
      {l.data && !l.data.rows.length && <p className="muted">موردی پیدا نشد.</p>}
      <Pager page={l.page} total={l.data?.total ?? 0} set={l.setPage} />
    </Section>
  );
}

function Ideas({ openUser }: { openUser: Open }) {
  const l = useList<Idea>("ideas");
  return (
    <Section title={`تحلیل‌ها${l.data ? ` (${fa(l.data.total)})` : ""}`}>
      <div className="row" style={{ marginBottom: 10 }}>
        <input value={l.q} onChange={(e) => l.setQ(e.target.value)} placeholder="عنوان، نماد یا نویسنده…" style={{ flex: 1 }} />
        <Select value={l.filter} onChange={(e) => l.setFilter(e.target.value)}><option value="">همه</option><option value="reported">گزارش‌شده</option><option value="hidden">پنهان</option><option value="open">باز</option></Select>
      </div>
      <Err e={l.error} />
      <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>عنوان</th><th>نماد</th><th>نویسنده</th><th>جهت</th><th>وضعیت</th><th>بازدید</th><th>پسند</th><th>نظر</th><th>بازنشر</th><th>انتشار</th><th /></tr></thead><tbody>
        {l.data?.rows.map((r) => <tr key={r.id}>
          <td>{r.id}</td><td><a href={`/ideas/${r.id}`} target="_blank" rel="noreferrer">{r.title}</a>{r.hidden && <span className="chip neg">پنهان</span>}{r.reports > 0 && <span className="chip neg">{fa(r.reports)} گزارش</span>}</td>
          <td>{r.symbol_name ?? r.symbol} <small className="muted" dir="ltr">{r.tf}</small></td><td><Author r={r} openUser={openUser} /></td><td>{DIR_FA[r.direction] ?? r.direction}</td><td>{IDEA_FA[r.status] ?? r.status}</td>
          <td>{fa(r.views)}</td><td>{fa(r.likes)}</td><td>{fa(r.comments)}</td><td>{fa(r.reshares)}</td><td>{when(r.created_at)}</td>
          <td><button className={`btn sm${r.hidden ? "" : " danger"}`} onClick={() => toggle("idea", r.id, r.hidden, l.reload)}>{r.hidden ? "نمایش" : "پنهان کردن"}</button></td></tr>)}
      </tbody></table></div>
      {l.data && !l.data.rows.length && <p className="muted">موردی پیدا نشد.</p>}
      <Pager page={l.page} total={l.data?.total ?? 0} set={l.setPage} />
    </Section>
  );
}

const where = (c: Comment) => c.kind === "idea" ? `/ideas/${c.ref}` : c.kind === "symbol" ? `/ideas?symbol=${encodeURIComponent(c.ref)}` : c.kind === "article" ? `/learn/${c.ref}` : c.kind === "listing" ? `/market-scripts/${c.ref}` : null;
const KIND_FA: Record<string, string> = { idea: "تحلیل", symbol: "نماد", article: "مقاله", listing: "اسکریپت" };
function Comments({ openUser }: { openUser: Open }) {
  const l = useList<Comment>("comments");
  return (
    <Section title={`نظرها${l.data ? ` (${fa(l.data.total)})` : ""}`}>
      <div className="row" style={{ marginBottom: 10 }}>
        <input value={l.q} onChange={(e) => l.setQ(e.target.value)} placeholder="متن نظر یا نویسنده…" style={{ flex: 1 }} />
        <Select value={l.filter} onChange={(e) => l.setFilter(e.target.value)}><option value="">همه</option><option value="reported">گزارش‌شده</option><option value="hidden">پنهان</option></Select>
      </div>
      <Err e={l.error} />
      <div className="scroll-x"><table className="tbl"><thead><tr><th>#</th><th>متن</th><th>نویسنده</th><th>زیرِ</th><th>پسند</th><th>زمان</th><th /></tr></thead><tbody>
        {l.data?.rows.map((r) => { const href = where(r); return <tr key={r.id}>
          <td>{r.id}</td><td style={{ maxWidth: 420, whiteSpace: "normal" }}>{r.body}{r.hidden && <span className="chip neg">پنهان</span>}{r.reports > 0 && <span className="chip neg">{fa(r.reports)} گزارش</span>}</td>
          <td><Author r={r} openUser={openUser} /></td><td>{href ? <a href={href} target="_blank" rel="noreferrer">{KIND_FA[r.kind] ?? r.kind} <span dir="ltr">{r.ref}</span></a> : `${KIND_FA[r.kind] ?? r.kind} ${r.ref}`}</td>
          <td>{fa(r.likes)}</td><td>{when(r.created_at)}</td>
          <td><button className={`btn sm${r.hidden ? "" : " danger"}`} onClick={() => toggle("comment", r.id, r.hidden, l.reload)}>{r.hidden ? "نمایش" : "پنهان کردن"}</button></td></tr>; })}
      </tbody></table></div>
      {l.data && !l.data.rows.length && <p className="muted">موردی پیدا نشد.</p>}
      <Pager page={l.page} total={l.data?.total ?? 0} set={l.setPage} />
    </Section>
  );
}
