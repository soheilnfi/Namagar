"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const latin = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").slice(0, 6);
/** The step after sign-up: the 6-digit code mailed to the address. It can be put off; `sent` says a code is on its way. */
export default function VerifyEmail({ email: first, sent, next }: { email: string; sent: boolean; next: string }) {
  const router = useRouter(); const [email, setEmail] = useState(first); const [code, setCode] = useState(""); const [out, setOut] = useState(sent);
  const [wait, setWait] = useState(sent ? 60 : 0); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [edit, setEdit] = useState(false);
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const post = async (url: string, body: object) => {
    setBusy(true); setMsg(null); const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = (await r?.json().catch(() => ({}))) ?? {}; setBusy(false); if (!r?.ok) { setMsg({ ok: false, t: j.error || "خطا؛ دوباره امتحان کنید" }); return null; } return j as { sent?: boolean };
  };
  const send = async () => { if (await post("/api/alerts/channels", { act: "emailStart" })) { setOut(true); setWait(60); setMsg({ ok: true, t: "کد فرستاده شد" }); } };
  const submitCode = async (c: string) => { if (await post("/api/alerts/channels", { act: "confirm", channel: "email", code: c })) { router.push(next); router.refresh(); } };
  async function change(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const j = await post("/api/account", { act: "emailChange", email: f.email, password: f.password, ...(f.code2 ? { code2: f.code2 } : {}) }); if (!j) return;
    setEmail(f.email); setCode(""); setEdit(false); setOut(!!j.sent); setWait(j.sent ? 60 : 0); setMsg(j.sent ? { ok: true, t: "ایمیل عوض شد و کد به نشانی تازه رفت" } : { ok: false, t: "ایمیل عوض شد ولی ارسال کد ممکن نشد" });
  }
  const note = msg && <div className={msg.ok ? "up" : "err"} role="status" style={{ fontSize: 13, marginBottom: 10 }}>{msg.t}</div>;
  if (edit) return <div className="auth"><form className="card" onSubmit={change}>
    <h1>ایمیل درست را بنویسید</h1>
    <label className="field">ایمیل<input name="email" type="email" required dir="ltr" autoComplete="email" defaultValue={email} /></label>
    <label className="field">رمز عبور حساب<input name="password" type="password" required dir="ltr" autoComplete="current-password" /></label>
    {msg?.t.includes("دومرحله‌ای") && <label className="field">کد ورود دومرحله‌ای<input name="code2" required maxLength={16} dir="ltr" autoComplete="one-time-code" /></label>}
    {note}<button className="primary" disabled={busy}>{busy ? "…" : "ثبت و ارسال کد"}</button>
    <p style={{ fontSize: 13, textAlign: "center", marginTop: 16 }}><button type="button" className="btn sm" onClick={() => { setEdit(false); setMsg(null); }}>انصراف</button></p></form></div>;
  return <div className="auth"><form className="card" onSubmit={(e) => { e.preventDefault(); if (out) submitCode(code); else send(); }}>
    <a href="/" className="brand" style={{ color: "var(--text)", padding: 0 }}>نماگر</a>
    <h1 style={{ marginTop: 14 }}>تأیید ایمیل</h1>
    <p style={{ fontSize: 14 }}>{out ? <>کد ۶ رقمی را به <b dir="ltr">{email}</b> فرستادیم. ۱۰ دقیقه اعتبار دارد.</> : <>برای تأیید <b dir="ltr">{email}</b> یک کد ۶ رقمی می‌فرستیم.</>} <button type="button" className="btn sm" onClick={() => { setEdit(true); setMsg(null); }}>ایمیل اشتباه است</button></p>
    {out && <label className="field">کد<input value={code} onChange={(e) => { const c = latin(e.target.value); setCode(c); if (c.length === 6 && c !== code && !busy) submitCode(c); }} inputMode="numeric" autoComplete="one-time-code" required dir="ltr" autoFocus style={{ letterSpacing: 6, textAlign: "center", fontSize: 20 }} /></label>}
    {note}
    <button className="primary" disabled={busy || (out && code.length !== 6)}>{busy ? "…" : out ? "تأیید" : "ارسال کد"}</button>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14, fontSize: 13 }}>
      {out ? <button type="button" className="btn sm" disabled={busy || wait > 0} onClick={send}>{wait > 0 ? `ارسال دوباره تا ${wait.toLocaleString("fa-IR")} ثانیه` : "ارسال دوباره"}</button> : <span />}
      <a href={next}>بعداً انجام می‌دهم</a></div>
    <p className="disclaimer" style={{ marginTop: 14 }}>تا پیش از تأیید، دستیار، کلید API و پیامک در دسترس نیست. بقیه‌ی امکانات باز است.</p>
  </form></div>;
}
