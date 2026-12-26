"use client";
import { askYes, tell } from "@/components/ui/Dialog";
import { useCallback, useEffect, useState } from "react";

type Session = { id: number; ip: string | null; user_agent: string | null; created_at: string; last_seen: string; current: boolean };
type Data = {
  email: string; emailVerified: boolean; emailAvailable: boolean; displayName: string; createdAt: string; plan: { id: string; expiresAt: string | null; via?: string; open: boolean };
  phone: string | null; smsAvailable: boolean; totp: boolean; backupLeft: number; sessions: Session[];
  events: { kind: string; ip: string | null; detail: string | null; created_at: string }[];
  referral: { code: string; invited: number; rewarded: number; days: number; rewardDays: number } | null;
  org: { id: number; name: string; seats: number; plan: string | null; expires_at: string | null; owner: boolean; role: string; members: { email: string; role: string; accepted_at: string | null }[] } | null;
  invites: { id: number; name: string }[];
};
const EV_FA: Record<string, string> = {
  login: "ورود", "login-failed": "رمز اشتباه", "2fa-failed": "کد دومرحله‌ای اشتباه", "backup-code-used": "ورود با کد پشتیبان", "password-changed": "تغییر رمز", "password-reset": "بازیابی رمز", "reset-asked": "درخواست بازیابی رمز", "email-changed": "تغییر ایمیل", "email-verified": "تأیید ایمیل",
  "session-revoked": "بستن یک نشست", "sessions-revoked": "بستن نشست‌های دیگر", "totp-enabled": "فعال‌سازی ورود دومرحله‌ای", "totp-disabled": "غیرفعال‌سازی ورود دومرحله‌ای",
  "backup-codes-new": "کدهای پشتیبان تازه", "phone-verified": "تأیید موبایل", "phone-removed": "حذف موبایل", "data-export": "دریافت خروجی داده‌ها", "org-joined": "پیوستن به سازمان",
};
const PLAN_FA: Record<string, string> = { free: "رایگان", basic: "پایه", pro: "حرفه‌ای", premium: "ویژه" };
const when = (s: string) => new Date(s).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" });
function device(ua: string | null) {
  if (!ua) return "نامشخص"; const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "اندروید" : /Mac OS/.test(ua) ? "مک" : /Windows/.test(ua) ? "ویندوز" : /Linux/.test(ua) ? "لینوکس" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : /curl/.test(ua) ? "curl" : "مرورگر";
  return `${br}${os ? ` روی ${os}` : ""}`;
}

export default function AccountPage() {
  const [d, setD] = useState<Data | null>(null); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const load = useCallback(() => fetch("/api/account").then((r) => r.json()).then(setD), []);
  useEffect(() => { load(); }, [load]);
  const flash = (ok: boolean, t: string) => { setMsg({ ok, t }); setTimeout(() => setMsg(null), 4000); };
  const act = async (body: object, okText?: string) => {
    const r = await fetch("/api/account", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) { flash(false, j.error ?? "خطا"); return null; }
    if (okText) flash(true, okText); load(); return j;
  };
  if (!d) return <div className="page"><p className="muted">…</p></div>;

  return (
    <div className="page trade account" style={{ maxWidth: 900 }}>
      <h1>حساب کاربری</h1>
      {msg && <div className={msg.ok ? "flash ok" : "flash err"}>{msg.t}</div>}

      <section className="panel sec">
        <div className="panel-head"><h3>مشخصات</h3><a className="btn sm" href="/profile">پروفایل عمومی</a></div>
        <Email d={d} flash={flash} reload={load} />
        <NameForm initial={d.displayName} onSave={(displayName) => act({ act: "name", displayName }, "نام ذخیره شد")} />
        <div className="kv"><span>عضویت از</span><b>{when(d.createdAt)}</b></div>
        <div className="kv"><span>اشتراک</span><b>{d.plan.open && "همه‌ی امکانات برای همه رایگان است"}{d.plan.open && d.plan.expiresAt && " · اشتراک شما: "}{(!d.plan.open || d.plan.expiresAt) && (PLAN_FA[d.plan.id] ?? d.plan.id)}{d.plan.expiresAt && ` تا ${when(d.plan.expiresAt)}`}{d.plan.via === "org" && " (از طریق سازمان)"}</b><a className="btn sm" href="/pricing">{d.plan.open ? "فهرست امکانات" : "تمدید یا ارتقا"}</a></div>
      </section>

      <section className="panel sec">
        <div className="panel-head"><h3>امنیت</h3></div>
        <PasswordForm hasPhone={!!d.phone} onSave={(current, next, removePhone) => act({ act: "password", current, next, removePhone }, "رمز عوض شد؛ دستگاه‌های دیگر خارج شدند")} />
        <Totp d={d} act={act} flash={flash} />
        <Phone d={d} act={act} />
      </section>

      <section className="panel sec">
        <div className="panel-head"><h3>نشست‌های فعال</h3>{d.sessions.length > 1 && <button className="btn sm danger" onClick={() => act({ act: "revokeOthers" }, "بقیه‌ی نشست‌ها بسته شد")}>خروج از همه‌ی دستگاه‌های دیگر</button>}</div>
        <table className="tbl"><thead><tr><th>دستگاه</th><th>نشانی</th><th>آخرین فعالیت</th><th /></tr></thead><tbody>
          {d.sessions.map((s) => <tr key={s.id}><td>{device(s.user_agent)} {s.current && <span className="chip">همین دستگاه</span>}</td><td dir="ltr">{s.ip ?? "—"}</td><td>{when(s.last_seen)}</td>
            <td>{!s.current && <button className="btn sm" onClick={() => act({ act: "revoke", id: s.id }, "نشست بسته شد")}>خروج</button>}</td></tr>)}
        </tbody></table>
        <details style={{ marginTop: 10 }}><summary className="muted">گزارش امنیتی (۳۰ رویداد آخر)</summary>
          <table className="tbl"><tbody>{d.events.map((e, k) => <tr key={k}><td className={/failed/.test(e.kind) ? "neg" : ""}>{EV_FA[e.kind] ?? e.kind}{e.detail && e.kind === "login" ? ` (${e.detail === "sms" ? "پیامک" : e.detail === "reset" ? "بازیابی رمز" : "رمز"})` : ""}</td><td dir="ltr">{e.ip ?? ""}</td><td>{when(e.created_at)}</td></tr>)}</tbody></table>
        </details>
      </section>

      {d.referral && (
        <section className="panel sec">
          <div className="panel-head"><h3>دعوت از دوستان</h3></div>
          <p className="muted">{d.plan.open ? "این لینک را برای دوستانتان بفرستید؛ همه‌ی امکانات برای آن‌ها هم رایگان است." : <>هر دوستی که با لینک شما ثبت‌نام کند و اولین اشتراکش را بخرد، {d.referral.rewardDays} روز اشتراک رایگان برای شما می‌آورد.</>}</p>
          <div className="row"><code dir="ltr" className="secret" style={{ flex: 1 }}>{typeof location !== "undefined" ? location.origin : ""}/r/{d.referral.code}</code>
            <button className="btn sm" onClick={() => { navigator.clipboard.writeText(`${location.origin}/r/${d.referral!.code}`); flash(true, "لینک کپی شد"); }}>کپی</button></div>
          <p>{d.referral.invited} نفر ثبت‌نام کرده‌اند{(!d.plan.open || d.referral.days > 0) && <> · {d.referral.rewarded} خرید · {d.referral.days} روز هدیه گرفته‌اید</>}</p>
        </section>
      )}

      <Org d={d} act={act} />

      <section className="panel sec">
        <div className="panel-head"><h3>داده‌های من</h3></div>
        <p className="muted">یک فایل JSON از همه‌ی چیزهایی که ساخته‌اید: واچ‌لیست‌ها، چیدمان چارت، هشدارها، پرتفوی‌ها، اسکریپت‌ها، تحلیل‌ها، نظرها، سفارش‌ها و پرداخت‌ها. رمز و کلیدها در آن نیست.</p>
        <a className="btn" href="/api/account/export">دریافت خروجی داده‌ها</a>
      </section>

      <DeleteAccount totp={d.totp} act={act} />
    </div>
  );
}

function NameForm({ initial, onSave }: { initial: string; onSave: (n: string) => void }) {
  const [v, setV] = useState(initial);
  return <form className="kv" onSubmit={(e) => { e.preventDefault(); onSave(v); }}><span>نام نمایشی</span><input value={v} onChange={(e) => setV(e.target.value)} minLength={2} maxLength={60} required />{v !== initial && <button className="btn sm primary">ذخیره</button>}</form>;
}
function PasswordForm({ hasPhone, onSave }: { hasPhone: boolean; onSave: (c: string, n: string, removePhone: boolean) => Promise<unknown> }) {
  const [open, setOpen] = useState(false); const [c, setC] = useState(""); const [n, setN] = useState(""); const [n2, setN2] = useState(""); const [drop, setDrop] = useState(false);
  if (!open) return <div className="kv"><span>رمز عبور</span><b>••••••••</b><button className="btn sm" onClick={() => setOpen(true)}>تغییر رمز</button></div>;
  return (
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (n !== n2) return await tell("تکرار رمز یکی نیست"); if (await onSave(c, n, drop)) { setOpen(false); setC(""); setN(""); setN2(""); setDrop(false); } }}>
      <input type="password" placeholder="رمز فعلی" value={c} onChange={(e) => setC(e.target.value)} required dir="ltr" autoComplete="current-password" />
      <input type="password" placeholder="رمز تازه (حداقل ۸ نویسه)" value={n} onChange={(e) => setN(e.target.value)} minLength={8} required dir="ltr" autoComplete="new-password" />
      <input type="password" placeholder="تکرار رمز تازه" value={n2} onChange={(e) => setN2(e.target.value)} minLength={8} required dir="ltr" autoComplete="new-password" />
      {hasPhone && <label className="row muted" style={{ fontSize: 13 }}><input type="checkbox" checked={drop} onChange={(e) => setDrop(e.target.checked)} />شماره‌ی موبایل ورود را هم حذف کن (اگر فکر می‌کنید کسی به حساب دسترسی داشته)</label>}
      <div className="row"><button className="btn primary">ذخیره</button><button type="button" className="btn" onClick={() => setOpen(false)}>انصراف</button></div>
    </form>
  );
}
function Email({ d, flash, reload }: { d: Data; flash: (ok: boolean, t: string) => void; reload: () => unknown }) {
  const [sent, setSent] = useState(false); const [code, setCode] = useState("");
  const post = async (body: object) => { const r = await fetch("/api/alerts/channels", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) flash(false, j.error ?? "خطا"); return r.ok; };
  return (
    <>
      <div className="kv"><span>ایمیل</span><b dir="ltr">{d.email}</b>
        {d.emailVerified ? <span className="chip">تأییدشده</span>
          : !d.emailAvailable ? <span className="muted">تأیید ایمیل هنوز راه‌اندازی نشده</span>
          : !sent && <button className="btn sm" onClick={async () => { if (await post({ act: "emailStart" })) { setSent(true); flash(true, "کد به ایمیل شما فرستاده شد"); } }}>تأیید ایمیل</button>}
        {!d.emailVerified && d.emailAvailable && <a className="btn sm" href="/verify?next=/account">ایمیل اشتباه است</a>}</div>
      {sent && !d.emailVerified && <form className="kv" onSubmit={async (e) => { e.preventDefault(); if (await post({ act: "confirm", channel: "email", code })) { flash(true, "ایمیل تأیید شد"); setSent(false); setCode(""); reload(); } }}>
        <span>کد ایمیل</span><input value={code} onChange={(e) => setCode(e.target.value)} dir="ltr" inputMode="numeric" maxLength={6} required style={{ width: 110 }} /><button className="btn sm primary">تأیید</button></form>}
    </>
  );
}
type Act = (body: object, ok?: string) => Promise<Record<string, unknown> | null>;
function Codes({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  return (
    <div className="stack" style={{ background: "var(--panel2)", padding: 12, borderRadius: 8 }}>
      <b>کدهای پشتیبان — فقط همین یک بار نمایش داده می‌شوند</b>
      <p className="muted" style={{ fontSize: 12 }}>هر کد یک بار کار می‌کند. اگر گوشی در دسترس نبود، به‌جای کد ۶ رقمی یکی از این‌ها را بزنید.</p>
      <div dir="ltr" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6, fontFamily: "monospace" }}>{codes.map((c) => <span key={c}>{c}</span>)}</div>
      <div className="row"><button className="btn sm" onClick={() => navigator.clipboard.writeText(codes.join("\n"))}>کپی</button>
        <button className="btn sm" onClick={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([codes.join("\n")], { type: "text/plain" })); a.download = "namagar-backup-codes.txt"; a.click(); }}>دانلود</button>
        <button className="btn sm primary" onClick={onClose}>ذخیره کردم</button></div>
    </div>
  );
}
function Totp({ d, act, flash }: { d: Data; act: Act; flash: (ok: boolean, t: string) => void }) {
  const [enroll, setEnroll] = useState<{ secret: string; uri: string } | null>(null); const [code, setCode] = useState(""); const [codes, setCodes] = useState<string[] | null>(null); const [asking, setAsking] = useState(false); const [pw, setPw] = useState("");
  const totp = async (body: object) => { const r = await fetch("/api/auth/totp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) { flash(false, j.error ?? "خطا"); return null; } return j; };
  return (
    <div className="stack" style={{ borderTop: "1px solid var(--border)", paddingTop: 10, marginTop: 10 }}>
      <div className="kv"><span>ورود دومرحله‌ای</span><b className={d.totp ? "pos" : "neg"}>{d.totp ? "فعال" : "غیرفعال"}</b>
        {!d.totp && !enroll && !asking && <button className="btn sm primary" onClick={() => setAsking(true)}>فعال‌سازی</button>}</div>
      {!d.totp && !enroll && asking && <form className="row" onSubmit={async (e) => { e.preventDefault(); const j = await totp({ act: "start", password: pw }); if (j) { setEnroll(j); setAsking(false); setPw(""); } }}>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="رمز عبور" required dir="ltr" autoComplete="current-password" style={{ flex: 1 }} /><button className="btn primary">ادامه</button><button type="button" className="btn" onClick={() => { setAsking(false); setPw(""); }}>انصراف</button></form>}
      {enroll && <>
        <p>در برنامه‌ی Authenticator گزینه‌ی «وارد کردن کلید» را بزنید و این کلید را وارد کنید:</p>
        <code className="secret" dir="ltr">{enroll.secret.match(/.{1,4}/g)?.join(" ")}</code>
        <form className="row" onSubmit={async (e) => { e.preventDefault(); const j = await totp({ act: "confirm", code }); if (j) { setEnroll(null); setCode(""); setCodes(j.backupCodes); flash(true, "ورود دومرحله‌ای فعال شد"); } }}>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="کد ۶ رقمی" inputMode="numeric" dir="ltr" maxLength={6} required style={{ width: 130 }} /><button className="btn primary">تأیید</button>
        </form>
      </>}
      {d.totp && <div className="kv"><span>کدهای پشتیبان</span><b>{d.backupLeft} کد مانده</b>
        <form className="row" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const j = await act({ act: "backup", code: String(f.get("c")) }); if (j?.codes) setCodes(j.codes as string[]); (e.target as HTMLFormElement).reset(); }}>
          <input name="c" placeholder="کد ۶ رقمی" inputMode="numeric" dir="ltr" maxLength={6} required style={{ width: 110 }} /><button className="btn sm">ساخت کدهای تازه</button></form></div>}
      {d.totp && <form className="kv" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (!(await askYes("ورود دومرحله‌ای خاموش شود؟ معامله هم تا روشن کردن دوباره ممکن نیست."))) return; if (await totp({ act: "disable", code: String(f.get("c")) })) { flash(true, "غیرفعال شد"); location.reload(); } }}>
        <span>غیرفعال‌سازی</span><input name="c" placeholder="کد ۶ رقمی" inputMode="numeric" dir="ltr" maxLength={6} required style={{ width: 110 }} /><button className="btn sm danger">غیرفعال کن</button></form>}
      {codes && <Codes codes={codes} onClose={() => setCodes(null)} />}
    </div>
  );
}
function Phone({ d, act }: { d: Data; act: Act }) {
  const [ph, setPh] = useState(""); const [sent, setSent] = useState(false); const [code, setCode] = useState("");
  const [removing, setRemoving] = useState(false); const [pw, setPw] = useState(""); const [code2, setCode2] = useState("");
  const clear = () => { setPw(""); setCode2(""); };
  const proof = (
    <>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="رمز عبور" required dir="ltr" autoComplete="current-password" style={{ width: 150 }} />
      {d.totp && <input value={code2} onChange={(e) => setCode2(e.target.value)} placeholder="کد دومرحله‌ای" required maxLength={16} dir="ltr" autoComplete="one-time-code" style={{ width: 130 }} />}
    </>
  );
  return (
    <div className="stack" style={{ borderTop: "1px solid var(--border)", paddingTop: 10, marginTop: 10 }}>
      {d.phone ? <>
        <div className="kv"><span>موبایل</span><b dir="ltr">0{d.phone.slice(2)}</b>{!removing && <button className="btn sm" onClick={() => setRemoving(true)}>حذف</button>}</div>
        {removing && <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await act({ act: "phoneRemove", password: pw, code2: code2 || undefined }, "حذف شد")) { setRemoving(false); clear(); } }}>
          <span className="muted" style={{ flex: 1 }}>ورود با پیامک دیگر کار نمی‌کند.</span>{proof}<button className="btn sm danger">حذف شماره</button><button type="button" className="btn sm" onClick={() => { setRemoving(false); clear(); }}>انصراف</button></form>}
      </> : !d.smsAvailable ? <div className="kv"><span>موبایل</span><span className="muted">سرویس پیامک هنوز راه‌اندازی نشده است.</span></div>
        : <form className="kv" onSubmit={async (e) => { e.preventDefault(); if (!sent) { if (await act({ act: "phoneStart", phone: ph, password: pw, code2: code2 || undefined })) { setSent(true); clear(); } } else if (await act({ act: "phoneVerify", phone: ph, code }, "موبایل تأیید شد؛ حالا می‌توانید با پیامک وارد شوید")) { setSent(false); setCode(""); } }}>
          <span>موبایل</span><input value={ph} onChange={(e) => setPh(e.target.value)} placeholder="09121234567" dir="ltr" inputMode="tel" required readOnly={sent} style={{ width: 150 }} />
          {!sent && proof}
          {sent && <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="کد پیامک" dir="ltr" inputMode="numeric" maxLength={6} required style={{ width: 110 }} />}
          <button className="btn sm primary">{sent ? "تأیید" : "ارسال کد"}</button></form>}
    </div>
  );
}
function Org({ d, act }: { d: Data; act: Act }) {
  const [email, setEmail] = useState("");
  return (
    <section className="panel sec">
      <div className="panel-head"><h3>حساب سازمانی</h3></div>
      {!d.emailVerified && !d.org && <p className="muted" style={{ fontSize: 12 }}>برای دیدن و پذیرفتن دعوت سازمان، اول ایمیلتان را در بخش «مشخصات» تأیید کنید.</p>}
      {d.invites.map((i) => <div key={i.id} className="kv"><span>دعوت</span><b>{i.name}</b><button className="btn sm primary" onClick={() => act({ act: "orgAccept", id: i.id }, "به سازمان پیوستید")}>پذیرفتن</button></div>)}
      {!d.org && d.plan.open ? <p className="muted">حساب سازمانی برای خرید اشتراک گروهی است. تا وقتی همه‌چیز رایگان است، اعضای تیم به آن نیاز ندارند.</p> : !d.org ? (
        <form className="row" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); act({ act: "orgCreate", name: String(f.get("n")), seats: Number(f.get("s")) }, "سازمان ساخته شد"); }}>
          <span className="muted" style={{ flex: 1 }}>برای تیم‌ها: یک اشتراک برای همه‌ی اعضا، با صورت‌حساب واحد.</span>
          <input name="n" placeholder="نام سازمان" required minLength={2} maxLength={60} style={{ width: 160 }} /><input name="s" type="number" min={2} max={500} defaultValue={5} style={{ width: 70 }} title="تعداد صندلی" /><button className="btn sm primary">ساخت سازمان</button>
        </form>
      ) : <>
        <div className="kv"><span>سازمان</span><b>{d.org.name}</b><span className="muted">{d.org.members.length}/{d.org.seats} نفر · {d.org.plan ? `${PLAN_FA[d.org.plan] ?? d.org.plan} تا ${when(d.org.expires_at!)}` : "بدون اشتراک"}</span>
          {d.org.owner ? !d.plan.open && <a className="btn sm" href={`/pricing?org=${d.org.id}`}>خرید اشتراک سازمان</a> : <button className="btn sm" onClick={() => act({ act: "orgLeave" }, "از سازمان خارج شدید")}>خروج</button>}</div>
        <table className="tbl"><tbody>{d.org.members.map((m) => <tr key={m.email}><td dir="ltr">{m.email}</td><td>{m.role === "owner" ? "مالک" : m.role === "admin" ? "مدیر" : "عضو"}</td><td>{m.accepted_at ? "عضو" : "دعوت‌شده"}</td>
          <td>{(d.org!.owner || d.org!.role === "admin") && m.role !== "owner" && <button className="btn sm" onClick={() => act({ act: "orgRemove", email: m.email }, "حذف شد")}>حذف</button>}</td></tr>)}</tbody></table>
        {(d.org.owner || d.org.role === "admin") && <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await act({ act: "orgInvite", email }, "دعوت فرستاده شد")) setEmail(""); }}>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ایمیل عضو تازه" dir="ltr" required style={{ flex: 1 }} /><button className="btn sm primary">دعوت</button></form>}
      </>}
    </section>
  );
}
function DeleteAccount({ totp, act }: { totp: boolean; act: Act }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="panel sec" style={{ borderColor: "var(--down)" }}>
      <div className="panel-head"><h3>حذف حساب</h3></div>
      {!open ? <div className="row"><span className="muted" style={{ flex: 1 }}>داده‌های شخصی، واچ‌لیست‌ها، هشدارها، پرتفوی‌ها و اتصال‌های معاملاتی پاک می‌شوند. سوابق پرداخت طبق قانون بی‌نام نگه داشته می‌شود. این کار برگشت ندارد.</span><button className="btn sm danger" onClick={() => setOpen(true)}>حذف حساب…</button></div>
        : <form className="stack" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await act({ act: "delete", password: String(f.get("p")), code: f.get("c") ? String(f.get("c")) : undefined, confirm: String(f.get("w")) })) location.href = "/"; }}>
          <p>پیش از حذف، می‌توانید <a href="/api/account/export">خروجی داده‌ها</a> را بگیرید.</p>
          <input name="p" type="password" placeholder="رمز عبور" required dir="ltr" autoComplete="current-password" />
          {totp && <input name="c" placeholder="کد دومرحله‌ای یا کد پشتیبان" required dir="ltr" />}
          <input name="w" placeholder="برای تأیید بنویسید: حذف" required pattern="حذف" />
          <div className="row"><button className="btn danger">حذف همیشگی حساب</button><button type="button" className="btn" onClick={() => setOpen(false)}>انصراف</button></div>
        </form>}
    </section>
  );
}
