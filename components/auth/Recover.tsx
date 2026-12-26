"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const post = async (url: string, body: object) => { const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null); return { ok: !!r?.ok, status: r?.status ?? 0, j: (await r?.json().catch(() => ({}))) ?? {} }; };
const FAIL = "خطا؛ دوباره امتحان کنید";
function Card({ title, onSubmit, children }: { title: string; onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void; children: React.ReactNode }) {
  return <div className="auth"><form className="card" method="post" onSubmit={onSubmit ?? ((e) => e.preventDefault())}>
    <a href="/" className="brand" style={{ color: "var(--text)", padding: 0 }}>نماگر</a><h1 style={{ marginTop: 14 }}>{title}</h1>{children}
    <p style={{ fontSize: 13, textAlign: "center", marginTop: 16 }}><a href="/login">برگشت به ورود</a></p></form></div>;
}
function NewPassword({ need2fa }: { need2fa: boolean }) {
  return <>
    <label className="field">رمز تازه (دست‌کم ۸ نویسه)<input name="password" type="password" required minLength={8} maxLength={200} dir="ltr" autoComplete="new-password" /></label>
    <label className="field">تکرار رمز تازه<input name="again" type="password" required minLength={8} maxLength={200} dir="ltr" autoComplete="new-password" /></label>
    {need2fa && <label className="field">کد ورود دومرحله‌ای (یا یکی از کدهای پشتیبان)<input name="code2" required maxLength={16} dir="ltr" autoComplete="one-time-code" /></label>}
  </>;
}

/** Ask for a link by email, or a code by SMS and set the password with it on the same page. */
export function ForgotForm() {
  const router = useRouter();
  const [can, setCan] = useState<{ email: boolean; sms: boolean } | null>(null); const [via, setVia] = useState<"email" | "sms">("email");
  const [sent, setSent] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [need2fa, setNeed2fa] = useState(false);
  useEffect(() => { fetch("/api/auth/forgot").then((r) => r.json()).then((c) => { setCan(c); if (!c.email && c.sms) setVia("sms"); }).catch(() => setCan({ email: true, sms: true })); }, []);
  const pick = (v: "email" | "sms") => { setVia(v); setSent(""); setErr(null); setNeed2fa(false); };
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; setErr(null);
    if (via === "sms" && sent) {
      if (f.password !== f.again) return setErr("رمز و تکرارش یکی نیستند");
      setBusy(true); const r = await post("/api/auth/reset", { phone: sent, code: f.code, password: f.password, code2: f.code2 }); setBusy(false);
      if (r.j.need2fa) return setNeed2fa(true); if (!r.ok) return setErr(r.j.error || FAIL);
      router.push("/account"); router.refresh(); return;
    }
    setBusy(true); const r = await post("/api/auth/forgot", via === "email" ? { email: f.email } : { phone: f.phone }); setBusy(false);
    if (!r.ok) return setErr(r.j.error || FAIL); setSent(via === "email" ? f.email : f.phone);
  }
  if (can && !can.email && !can.sms) return <Card title="بازیابی رمز"><p>بازیابی خودکار فعلاً در دسترس نیست. از صفحه‌ی <a href="/support">پشتیبانی</a> پیام بدهید.</p></Card>;
  if (via === "email" && sent) return <Card title="ایمیلتان را ببینید">
    <p role="status">اگر با <b dir="ltr">{sent}</b> حسابی ساخته شده باشد، پیوند ساخت رمز تازه تا یکی دو دقیقه‌ی دیگر می‌رسد. پیوند ۳۰ دقیقه اعتبار دارد.</p>
    <p className="muted" style={{ fontSize: 13 }}>نرسید؟ پوشه‌ی هرزنامه را هم ببینید. <button type="button" className="btn sm" onClick={() => setSent("")}>دوباره بفرست</button></p></Card>;
  return <Card title="بازیابی رمز" onSubmit={submit}>
    {can?.email && can.sms && <div className="tseg" style={{ marginBottom: 10 }}><button type="button" className={via === "email" ? "on" : ""} onClick={() => pick("email")}>با ایمیل</button><button type="button" className={via === "sms" ? "on" : ""} onClick={() => pick("sms")}>با پیامک</button></div>}
    {via === "email" ? <label className="field">ایمیل حساب<input key="email" name="email" type="email" required dir="ltr" autoComplete="email" /></label>
      : <><label className="field">شماره‌ی موبایل (تأییدشده در حساب)<input key="phone" name="phone" inputMode="tel" required dir="ltr" placeholder="09121234567" readOnly={!!sent} autoComplete="tel" /></label>
        {sent && <><p className="muted" style={{ fontSize: 12 }}>اگر این شماره به حسابی وصل باشد، کد تا چند ثانیه‌ی دیگر می‌رسد و ۲ دقیقه اعتبار دارد. <button type="button" className="btn sm" onClick={() => pick("sms")}>کد تازه</button></p>
          <label className="field">کد پیامک‌شده<input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} dir="ltr" autoFocus /></label><NewPassword need2fa={need2fa} /></>}</>}
    {err && <div className="err" role="alert">{err}</div>}
    <button className="primary" disabled={busy || !can}>{busy ? "…" : via === "sms" ? (sent ? "ثبت رمز و ورود" : "ارسال کد") : "ارسال پیوند"}</button>
  </Card>;
}

/** Opened from the emailed link: the token is after "#", so only this page sees it. */
export function ResetForm() {
  const router = useRouter(); const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<"check" | "ready" | "dead">("check"); const [need2fa, setNeed2fa] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const t = location.hash.slice(1); history.replaceState(history.state, "", location.pathname); // out of the address bar and history
    if (!t) { setState((s) => (s === "check" ? "dead" : s)); return; }
    setToken(t); setState("ready");
    post("/api/auth/reset", { token: t }).then((r) => { if (r.j.valid) setNeed2fa(!!r.j.need2fa); else if (r.status === 410 || r.status === 400) setState("dead"); else setErr(r.j.error || FAIL); });
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; setErr(null);
    if (f.password !== f.again) return setErr("رمز و تکرارش یکی نیستند");
    setBusy(true); const r = await post("/api/auth/reset", { token, password: f.password, code2: f.code2 }); setBusy(false);
    if (r.j.need2fa) return setNeed2fa(true); if (r.status === 410) return setState("dead"); if (!r.ok) return setErr(r.j.error || FAIL);
    router.push("/account"); router.refresh();
  }
  if (state === "dead") return <Card title="این پیوند کار نمی‌کند"><p>پیوند استفاده شده، منقضی شده یا ناقص است. <a href="/forgot">پیوند تازه بگیرید</a>.</p></Card>;
  if (state === "check") return <Card title="رمز تازه"><p className="muted">…</p></Card>;
  return <Card title="رمز تازه" onSubmit={submit}><NewPassword need2fa={need2fa} />
    {err && <div className="err" role="alert">{err}</div>}
    <button className="primary" disabled={busy}>{busy ? "…" : "ثبت رمز و ورود"}</button>
    <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>با ثبت رمز تازه، همه‌ی دستگاه‌های دیگر از حساب خارج می‌شوند.</p></Card>;
}
