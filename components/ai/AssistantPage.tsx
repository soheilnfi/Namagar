"use client";
import { useState } from "react";
import Link from "next/link";
import { useJson } from "@/lib/client/usePrefs";
import type { Answer, Mode } from "@/lib/ai/assistant";

const on = { background: "var(--accent)", color: "#fff" };
const MODES: { id: Mode; fa: string; hint: string }[] = [
  { id: "ask", fa: "پرسش", hint: "مثلاً: جریان پول حقیقی فولاد این هفته چطور بوده؟" },
  { id: "daily", fa: "خلاصه‌ی روز", hint: "خلاصه‌ی امروز بازار و واچ‌لیست شما" },
  { id: "codal", fa: "خلاصه‌ی کدال", hint: "نماد بورسی، مثل فولاد" },
  { id: "script", fa: "متن به اسکریپت", hint: "مثلاً: وقتی RSI چهارده‌روزه از ۳۰ بالا رفت بخر و وقتی از ۷۰ پایین آمد بفروش" },
  { id: "explain", fa: "توضیح کد", hint: "کد نماگراسکریپت را بچسبانید" },
];
type Turn = { mode: Mode; q: string; a?: Answer; err?: string };

export default function AssistantPage({ loggedIn }: { loggedIn: boolean }) {
  const st = useJson<{ enabled: boolean; used: number; limit: number }>("/api/ai");
  const [mode, setMode] = useState<Mode>("ask"); const [text, setText] = useState(""); const [code, setCode] = useState(""); const [symbol, setSymbol] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]); const [busy, setBusy] = useState(false);
  const send = async () => {
    const q = mode === "codal" ? symbol : mode === "explain" ? text || "این کد چه می‌کند؟" : text;
    setBusy(true); setTurns((t) => [...t, { mode, q }]);
    const r = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode, text, code: mode === "explain" ? code : undefined, symbol: mode === "codal" ? symbol : undefined }) });
    const j = await r.json().catch(() => ({ error: "پاسخ نامعتبر" }));
    setTurns((t) => t.map((x, i) => (i === t.length - 1 ? (r.ok ? { ...x, a: j } : { ...x, err: j.error }) : x)));
    setBusy(false); setText(""); st.reload();
  };
  const m = MODES.find((x) => x.id === mode)!;
  return (
    <>
      <h1 className="page-title">دستیار هوش مصنوعی</h1>
      <p className="page-sub">دستیار خواندن و ساختن: داده‌ی خود نماگر را می‌خواند، کدال را خلاصه می‌کند و از توضیح فارسی اسکریپت می‌سازد. پیش‌بینی قیمت و توصیه‌ی خرید و فروش نمی‌دهد. ممکن است اشتباه کند؛ عددها را با پیوندهای منبع بررسی کنید.</p>
      {st.data && !st.data.enabled && <div className="warn-box">دستیار هنوز به مدلی وصل نشده است. مدیر سرور باید نشانی و کلید یک سرویس سازگار با OpenAI یا مدل متن‌باز روی سرور خودش را تنظیم کند (AI_BASE_URL، AI_MODEL).</div>}
      {!loggedIn ? <div className="panel">برای استفاده <a href="/login?next=/assistant">وارد شوید</a>.</div> : (
        <div className="panel">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
            {MODES.map((x) => <button key={x.id} className="pill" style={mode === x.id ? on : undefined} onClick={() => setMode(x.id)}>{x.fa}</button>)}
            {st.data && <span className="muted" style={{ marginInlineStart: "auto", fontSize: 12 }}>امروز {st.data.used.toLocaleString("fa-IR")} از {st.data.limit.toLocaleString("fa-IR")} پرسش</span>}
          </div>
          <div className="chat">
            {turns.map((t, i) => (
              <div key={i}>
                <div className="bubble me">{t.q}</div>
                <div className="bubble">
                  {!t.a && !t.err && <span className="muted">در حال فکر کردن…</span>}
                  {t.err && <span className="down">{t.err} {t.err.includes("ایمیلتان") && <a href="/verify?next=/assistant">تأیید ایمیل</a>}</span>}
                  {t.a && <>
                    {t.a.advice && <div className="warn-box" style={{ marginBottom: 8 }}>نماگر توصیه‌ی خرید و فروش نمی‌دهد. آنچه می‌آید فقط داده و تحلیل است و تصمیم با شماست.</div>}
                    <div style={{ whiteSpace: "pre-wrap" }}>{t.a.code ? t.a.text.replace(/```[\s\S]*?```/, "").trim() : t.a.text}</div>
                    {t.a.code && <>
                      <pre className="ltr code-block">{t.a.code}</pre>
                      {t.a.codeErrors?.length ? <div className="down" style={{ fontSize: 12 }}>تحلیل‌گر: خط {t.a.codeErrors[0].line}: {t.a.codeErrors[0].message}</div> : <div className="up" style={{ fontSize: 12 }}>تحلیل‌گر نماگر خطایی پیدا نکرد. پیش از اجرا کد را بازبینی کنید.</div>}
                      <button className="btn" style={{ marginTop: 6 }} onClick={() => { localStorage.setItem("ng.script.draft", t.a!.code!); location.href = "/script?draft=1"; }}>باز کردن در ویرایشگر</button>
                    </>}
                    {t.a.sources.length > 0 && <div className="sources">منبع‌ها: {t.a.sources.map((s) => <Link key={s.href} href={s.href}>{s.label}</Link>)}</div>}
                  </>}
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
            {mode === "explain" && <textarea className="inp ltr" style={{ height: 140, fontFamily: "monospace", fontSize: 12 }} value={code} onChange={(e) => setCode(e.target.value)} placeholder="sma(close, 20) …" />}
            {mode === "codal" ? <input className="inp" value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder={m.hint} />
              : <textarea className="inp" style={{ height: 70 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={m.hint} maxLength={2000}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !busy) { e.preventDefault(); send(); } }} />}
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <button className="btn" style={on} disabled={busy || !st.data?.enabled || (mode === "codal" ? !symbol.trim() : mode === "explain" ? !code.trim() : mode !== "daily" && !text.trim())} onClick={send}>ارسال</button>
              <span className="note" style={{ margin: 0 }}>اطلاعات شخصی (کد ملی، شماره، دارایی) وارد نکنید. پرسش شما برای پاسخ به سرویس مدل فرستاده می‌شود؛ پرتفوی و هویت شما فرستاده نمی‌شود.</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
