"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { safeNext } from "@/lib/safeNext";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter(); const sp = useSearchParams();
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [need2fa, setNeed2fa] = useState(false);
  const [via, setVia] = useState<"email" | "sms">("email"); const [smsSent, setSmsSent] = useState(false);
  const next = safeNext(sp.get("next"));
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(null);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    if (via === "sms" && mode === "login") {
      const r = await fetch("/api/auth/sms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({})); setBusy(false);
      if (j.sent) { setSmsSent(true); return setErr(null); }
      if (j.need2fa) { setNeed2fa(true); return setErr(null); }
      if (!r.ok) return setErr(j.error || "خطا؛ دوباره امتحان کنید");
      router.push(next); router.refresh(); return;
    }
    const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); setBusy(false);
    if (j.need2fa) { setNeed2fa(true); return setErr(null); }
    if (!r.ok) return setErr(j.error || "خطا؛ دوباره امتحان کنید");
    router.push(j.verify ? `/verify?next=${encodeURIComponent(next)}` : next); router.refresh();
  }
  return (
    <div className="auth">
      <form className="card" method="post" onSubmit={submit}>
        <a href="/" className="brand" style={{ color: "var(--text)", padding: 0 }}>نماگر</a>
        <h1 style={{ marginTop: 14 }}>{mode === "login" ? "ورود به حساب" : "ساخت حساب"}</h1>
        {mode === "register" && <label className="field">نام نمایشی<input name="displayName" required minLength={2} maxLength={60} autoComplete="nickname" /></label>}
        {mode === "login" && <div className="tseg" style={{ marginBottom: 10 }}><button type="button" className={via === "email" ? "on" : ""} onClick={() => { setVia("email"); setNeed2fa(false); setErr(null); }}>ایمیل و رمز</button><button type="button" className={via === "sms" ? "on" : ""} onClick={() => { setVia("sms"); setNeed2fa(false); setSmsSent(false); setErr(null); }}>کد پیامکی</button></div>}
        {via === "email" || mode === "register" ? <>
          <label className="field">ایمیل<input name="email" type="email" required dir="ltr" autoComplete="email" /></label>
          <label className="field">رمز عبور<input name="password" type="password" required minLength={mode === "register" ? 8 : 1} dir="ltr" autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
          {need2fa && <label className="field">کد ورود دومرحله‌ای (یا یکی از کدهای پشتیبان)<input name="code" autoComplete="one-time-code" required maxLength={16} dir="ltr" autoFocus /></label>}
        </> : <>
          <label className="field">شماره‌ی موبایل (تأییدشده در حساب)<input name="phone" inputMode="tel" required dir="ltr" placeholder="09121234567" readOnly={smsSent} /></label>
          {smsSent && <label className="field">کد پیامک‌شده<input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} dir="ltr" autoFocus /></label>}
          {smsSent && <p className="muted" style={{ fontSize: 12 }}>اگر این شماره به حسابی وصل باشد، کد تا چند ثانیه‌ی دیگر می‌رسد.</p>}
          {need2fa && <label className="field">کد ورود دومرحله‌ای (یا کد پشتیبان)<input name="code2" required maxLength={16} dir="ltr" autoFocus /></label>}
        </>}
        {err && <div className="err" role="alert">{err} {err.includes("بازیابی کنید") && <a href="/forgot">بازیابی رمز</a>}</div>}
        <button className="primary" disabled={busy}>{busy ? "…" : mode === "login" ? (via === "sms" && !smsSent ? "ارسال کد" : "ورود") : "ساخت حساب"}</button>
        {mode === "login" && <p style={{ fontSize: 13, textAlign: "center", margin: "14px 0 0" }}><a href="/forgot">رمز را فراموش کرده‌اید؟</a></p>}
        <p style={{ fontSize: 13, textAlign: "center", marginTop: 16 }}>
          {mode === "login" ? <>حساب ندارید؟ <a href={`/register?next=${encodeURIComponent(next)}`}>بسازید</a></> : <>حساب دارید؟ <a href={`/login?next=${encodeURIComponent(next)}`}>وارد شوید</a></>}
        </p>
        <p className="disclaimer">با ساخت حساب، می‌پذیرید که نماگر ابزار تحلیل است و هیچ خروجی آن توصیه‌ی سرمایه‌گذاری نیست.</p>
      </form>
    </div>
  );
}
