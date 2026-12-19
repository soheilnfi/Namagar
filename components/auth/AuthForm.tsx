"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter(); const sp = useSearchParams();
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [need2fa, setNeed2fa] = useState(false);
  const next = sp.get("next")?.startsWith("/") && !sp.get("next")?.startsWith("//") ? sp.get("next")! : "/";
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setErr(null);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); setBusy(false);
    if (j.need2fa) { setNeed2fa(true); return setErr(null); }
    if (!r.ok) return setErr(j.error || "خطا؛ دوباره امتحان کنید");
    router.push(next); router.refresh();
  }
  return (
    <div className="auth">
      <form className="card" method="post" onSubmit={submit}>
        <a href="/" className="brand" style={{ color: "var(--text)", padding: 0 }}>نماگر</a>
        <h1 style={{ marginTop: 14 }}>{mode === "login" ? "ورود به حساب" : "ساخت حساب"}</h1>
        {mode === "register" && <label className="field">نام نمایشی<input name="displayName" required minLength={2} maxLength={60} autoComplete="nickname" /></label>}
        <label className="field">ایمیل<input name="email" type="email" required dir="ltr" autoComplete="email" /></label>
        <label className="field">رمز عبور<input name="password" type="password" required minLength={mode === "register" ? 8 : 1} dir="ltr" autoComplete={mode === "login" ? "current-password" : "new-password"} /></label>
        {need2fa && <label className="field">کد ورود دومرحله‌ای (از برنامه‌ی Authenticator)<input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} dir="ltr" autoFocus /></label>}
        {err && <div className="err">{err}</div>}
        <button className="primary" disabled={busy}>{busy ? "…" : mode === "login" ? "ورود" : "ساخت حساب"}</button>
        <p style={{ fontSize: 13, textAlign: "center", marginTop: 16 }}>
          {mode === "login" ? <>حساب ندارید؟ <a href={`/register?next=${encodeURIComponent(next)}`}>بسازید</a></> : <>حساب دارید؟ <a href={`/login?next=${encodeURIComponent(next)}`}>وارد شوید</a></>}
        </p>
        <p className="disclaimer">با ساخت حساب، می‌پذیرید که نماگر ابزار تحلیل است و هیچ خروجی آن توصیه‌ی سرمایه‌گذاری نیست.</p>
      </form>
    </div>
  );
}
