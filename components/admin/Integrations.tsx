"use client";
import { askText, askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useState } from "react";
import { hookStatus } from "@/lib/admin/integrations";
import { act, ago, Bars, Err, fa, Section, Tile, useApi, when } from "./ui";

const API = "/api/admin/integrations";
type Owner = { uid: number; owner: string; email: string };
type Key = Owner & { id: number; name: string; prefix: string; scopes: string[]; ips: string[]; created_at: string; last_used_at: string | null; revoked_at: string | null; used30: number; today: number };
type Hook = Owner & { id: number; url: string; last_status: string | null; created_at: string };
type Conn = Owner & { id: number; adapter: string; label: string; level: string; status: string; last_error: string | null; last_sync_at: string | null; created_at: string; orders: number; open: number };
type Flag = { name: string; value: boolean; changed_at: string; by: string | null };
type D = {
  keys: Key[]; keyTotals: { active: number; revoked: number; owners: number; today: number; d30: number }; hooks: Hook[];
  ai: { day: string; requests: number; tokens: number; users: number }[]; aiTop: (Owner & { requests: number; tokens: number; last: string })[];
  push: { n: number; users: number; d7: number };
  trade: { connections: Conn[]; flags: Flag[]; stats: { orders24: number; open: number; failed24: number } } | null; tradeConfigured: boolean; canHalt: boolean; halted: boolean;
};
type Open = (id: number) => void;
const SCOPE_FA: Record<string, string> = { "data:read": "داده‌ی بازار", "account:read": "حساب کاربر" };
const CONN_FA: Record<string, string> = { ok: "سالم", error: "خطا", revoked: "حذف‌شده", pending: "در انتظار" };
const FLAG_FA: Record<string, string> = { halt_all: "توقف سراسری معاملات" };

function Who({ r, openUser }: { r: Owner; openUser: Open }) {
  return <a href="#users" onClick={(e) => { e.preventDefault(); openUser(r.uid); }} title={r.email}>{r.owner ?? `#${r.uid}`}</a>;
}

export default function Integrations({ openUser }: { openUser: Open }) {
  const [q, setQ] = useState(""); const [state, setState] = useState("active");
  const { data: d, error, reload } = useApi<D>(`${API}?q=${encodeURIComponent(q)}&keys=${state}`);
  if (!d) return <Err e={error} />;
  const ai30 = d.ai.reduce((a, b) => ({ requests: a.requests + b.requests, tokens: a.tokens + b.tokens }), { requests: 0, tokens: 0 });
  // the reason goes to the owner as an in-app notice: they must learn why their integration stopped working
  const withReason = async (msg: string, body: object, ok: string) => { const reason = await askText(msg, "", { empty: true, ok: "انجام شود", danger: true }); if (reason != null) await act(API, { ...body, reason }, ok, reload); };
  return <>
    <Err e={error} />
    <div className="adm-tiles">
      <Tile label="کلیدهای API فعال" value={fa(d.keyTotals.active)} sub={`${fa(d.keyTotals.owners)} کاربر · باطل‌شده: ${fa(d.keyTotals.revoked)}`} />
      <Tile label="درخواست API امروز" value={fa(d.keyTotals.today)} sub={`۳۰ روز: ${fa(d.keyTotals.d30)}`} />
      <Tile label="وب‌هوک‌ها" value={fa(d.hooks.length)} />
      <Tile label="اتصال‌های صرافی فعال" value={d.trade ? fa(d.trade.connections.filter((c) => c.status !== "revoked").length) : "—"} sub={d.trade ? `سفارش باز: ${fa(d.trade.stats.open)} · ۲۴ ساعت: ${fa(d.trade.stats.orders24)}` : "در این پایگاه داده نیست"} />
      <Tile label="دستیار هوش مصنوعی (۳۰ روز)" value={`${fa(ai30.requests)} پرسش`} sub={`${fa(ai30.tokens)} توکن`} />
      <Tile label="اشتراک اعلان مرورگر" value={fa(d.push.n)} sub={`${fa(d.push.users)} کاربر · ۷ روز اخیر: ${fa(d.push.d7)}`} />
    </div>

    <Section title="کلید توقف معاملات">
      {!d.trade ? <p className="muted">جدول‌های معامله در این پایگاه داده نیستند (سرویس معاملات پایگاه جدا دارد)؛ وضعیت از این‌جا خوانده نمی‌شود.</p> : <>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <b className={d.halted ? "neg" : "pos"}>{d.halted ? "معاملات واقعی در کل سامانه متوقف است" : "معاملات واقعی باز است"}</b><span style={{ flex: 1 }} />
          {d.canHalt && <button className={`btn sm${d.halted ? " primary" : " danger"}`} disabled={!d.tradeConfigured}
            onClick={async () => (await askYes(d.halted ? "معاملات دوباره باز شود؟" : "همه‌ی سفارش‌های تازه‌ی همه‌ی کاربران رد می‌شود و معاملات خودکار می‌ایستد. ادامه؟", { danger: !d.halted })) && act(API, { act: "halt", value: !d.halted }, d.halted ? "معاملات باز شد" : "معاملات متوقف شد", reload)}>
            {d.halted ? "باز کردن معاملات" : "توقف سراسری"}</button>}
        </div>
        {!d.tradeConfigured && <p className="muted" style={{ fontSize: 13 }}>سرویس معاملات در این نصب پیکربندی نشده است (TRADE_SERVICE_TOKEN)؛ کلید از این‌جا عوض نمی‌شود.</p>}
        {!d.canHalt && <p className="muted" style={{ fontSize: 13 }}>تغییر این کلید فقط با نقش مدیر کل ممکن است.</p>}
        <table className="tbl" style={{ marginTop: 8 }}><tbody>{d.trade.flags.map((f) => <tr key={f.name}><td>{FLAG_FA[f.name] ?? <span dir="ltr">{f.name}</span>}</td><td className={f.value ? "neg" : "muted"}>{f.value ? "روشن" : "خاموش"}</td><td>{f.by ?? "—"}</td><td>{when(f.changed_at)}</td></tr>)}</tbody></table>
        {!d.trade.flags.length && <p className="muted" style={{ fontSize: 13 }}>این کلید تا حالا تغییر نکرده است.</p>}
      </>}
    </Section>

    <Section title={`کلیدهای API توسعه‌دهندگان (${fa(d.keys.length)})`}>
      <div className="row" style={{ marginBottom: 10 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام کلید، پیشوند، ایمیل یا نام صاحب…" style={{ flex: 1 }} />
        <Select value={state} onChange={(e) => setState(e.target.value)}><option value="active">فعال</option><option value="revoked">باطل‌شده</option><option value="all">همه</option></Select>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>خودِ کلید هیچ‌جا ذخیره نمی‌شود (فقط اثر آن)؛ این‌جا تنها پیشوند دیده می‌شود. کلید باطل‌شده برنمی‌گردد و صاحبش باید کلید تازه بسازد.</p>
      <div className="scroll-x"><table className="tbl"><thead><tr><th>صاحب</th><th>نام</th><th>پیشوند</th><th>دسترسی</th><th>IP مجاز</th><th>امروز</th><th>۳۰ روز</th><th>آخرین استفاده</th><th>ساخت</th><th /></tr></thead><tbody>
        {d.keys.map((k) => <tr key={k.id}>
          <td><Who r={k} openUser={openUser} /></td><td>{k.name}{k.revoked_at && <span className="chip neg">باطل</span>}</td><td dir="ltr">{k.prefix}…</td>
          <td>{k.scopes.map((x) => SCOPE_FA[x] ?? x).join("، ")}</td><td dir="ltr">{k.ips.length ? k.ips.join(", ") : "—"}</td><td>{fa(k.today)}</td><td>{fa(k.used30)}</td><td>{ago(k.last_used_at)}</td><td>{when(k.created_at)}</td>
          <td>{k.revoked_at ? <span className="muted">{when(k.revoked_at)}</span> : <button className="btn sm danger" onClick={() => withReason(`دلیل باطل کردن کلید «${k.name}» (به صاحب کلید اعلام می‌شود)`, { act: "revokeKey", id: k.id }, "کلید باطل شد")}>باطل کردن</button>}</td></tr>)}
      </tbody></table></div>
      {!d.keys.length && <p className="muted">کلیدی پیدا نشد.</p>}
    </Section>

    <div className="adm-grid2">
      <Section title={`وب‌هوک‌ها (${fa(d.hooks.length)})`}>
        <p className="muted" style={{ fontSize: 13 }}>بخش پرسش نشانی (که معمولاً رمز دارد) نشان داده نمی‌شود.</p>
        <div className="scroll-x"><table className="tbl"><thead><tr><th>صاحب</th><th>نشانی</th><th>آخرین پاسخ</th><th>ساخت</th><th /></tr></thead><tbody>
          {d.hooks.map((w) => <tr key={w.id}><td><Who r={w} openUser={openUser} /></td><td dir="ltr" style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis" }}>{w.url}</td>
            <td>{(() => { const h = hookStatus(w.last_status); return h ? <><span dir="ltr" className={h.ok ? "pos" : "neg"}>{h.text}</span>{h.at && <small className="muted"> · {ago(h.at)}</small>}</> : <span className="muted">هنوز ارسالی نبوده</span>; })()}</td><td>{when(w.created_at)}</td>
            <td><button className="btn sm danger" onClick={() => withReason("دلیل حذف وب‌هوک (به صاحب آن اعلام می‌شود)", { act: "deleteHook", id: w.id }, "وب‌هوک حذف شد")}>حذف</button></td></tr>)}
        </tbody></table></div>
        {!d.hooks.length && <p className="muted">وب‌هوکی ثبت نشده است.</p>}
      </Section>
      <Section title="اتصال‌های صرافی">
        {!d.trade ? <p className="muted">در این پایگاه داده نیست.</p> : <>
          <p className="muted" style={{ fontSize: 13 }}>فقط خواندنی. قطع یک اتصال، سفارش‌های باز کاربر را در صرافی لغو می‌کند و فقط خود کاربر (از صفحه‌ی معامله) آن را انجام می‌دهد؛ اهرم مدیر، کلید توقف سراسری است. کلیدهای صرافی هرگز از سرویس معاملات بیرون نمی‌آیند.</p>
          <div className="scroll-x"><table className="tbl"><thead><tr><th>صاحب</th><th>صرافی</th><th>برچسب</th><th>سطح</th><th>وضعیت</th><th>سفارش‌ها</th><th>آخرین همگام‌سازی</th></tr></thead><tbody>
            {d.trade.connections.map((c) => <tr key={c.id}><td><Who r={c} openUser={openUser} /></td><td dir="ltr">{c.adapter}</td><td>{c.label}</td><td>{c.level === "trade" ? "معامله" : "فقط خواندن"}</td>
              <td className={c.status === "ok" ? "pos" : c.status === "revoked" ? "muted" : "neg"} title={c.last_error ?? ""}>{CONN_FA[c.status] ?? c.status}{c.last_error && <small className="muted"> · {c.last_error.slice(0, 60)}</small>}</td>
              <td>{fa(c.orders)}{c.open > 0 && ` (${fa(c.open)} باز)`}</td><td>{ago(c.last_sync_at)}</td></tr>)}
          </tbody></table></div>
          {!d.trade.connections.length && <p className="muted">اتصالی ثبت نشده است.</p>}
          {d.trade.stats.failed24 > 0 && <p className="neg" style={{ fontSize: 13 }}>{fa(d.trade.stats.failed24)} سفارش ردشده یا خطادار در ۲۴ ساعت اخیر.</p>}
        </>}
      </Section>
    </div>

    <div className="adm-grid2">
      <Section title="دستیار هوش مصنوعی: پرسش روزانه (۳۰ روز)"><Bars data={d.ai.map((x) => ({ day: x.day, n: x.requests }))} /></Section>
      <Section title="دستیار هوش مصنوعی: توکن روزانه (۳۰ روز)"><Bars data={d.ai.map((x) => ({ day: x.day, n: x.tokens }))} /></Section>
    </div>
    <Section title="پرمصرف‌ترین کاربران دستیار (۳۰ روز)">
      <div className="scroll-x"><table className="tbl"><thead><tr><th>کاربر</th><th>پرسش</th><th>توکن</th><th>آخرین روز</th></tr></thead><tbody>
        {d.aiTop.map((r) => <tr key={r.uid}><td><Who r={r} openUser={openUser} /></td><td>{fa(r.requests)}</td><td>{fa(r.tokens)}</td><td>{new Date(r.last).toLocaleDateString("fa-IR")}</td></tr>)}
      </tbody></table></div>
      {!d.aiTop.length && <p className="muted">در ۳۰ روز اخیر استفاده‌ای ثبت نشده است.</p>}
    </Section>
  </>;
}
