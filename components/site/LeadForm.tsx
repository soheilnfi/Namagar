"use client";
import { Icon } from "@/components/icons";
import { useState } from "react";

export default function LeadForm({ kind, cta = "ارسال", placeholder = "" }: { kind: string; cta?: string; placeholder?: string }) {
  const [f, setF] = useState({ name: "", company: "", contact: "", message: "", website: "" }); const [st, setSt] = useState<"" | "busy" | "ok">(""); const [err, setErr] = useState("");
  if (st === "ok") return <div className="st-card" style={{ textAlign: "center" }}><h3>پیام شما رسید <Icon n="check" size={18} /></h3><p>همکاران ما به‌زودی با شما تماس می‌گیرند.</p></div>;
  const send = async () => {
    setErr(""); setSt("busy");
    const r = await fetch("/api/leads", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, ...f }) }); const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error ?? "خطا"); setSt(""); return; } setSt("ok");
  };
  return <form className="st-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
    <label>نام و نام خانوادگی<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
    <label>شرکت یا مجموعه<input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></label>
    <label className="full">ایمیل یا شماره‌ی تماس<input required dir="ltr" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></label>
    <label className="full">پیام<textarea required value={f.message} placeholder={placeholder} onChange={(e) => setF({ ...f, message: e.target.value })} /></label>
    <input tabIndex={-1} autoComplete="off" aria-hidden style={{ position: "absolute", left: -9999 }} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
    {err && <p className="full down" style={{ margin: 0 }}>{err}</p>}
    <div className="full"><button className="st-btn dark" disabled={st === "busy"}>{st === "busy" ? "…" : cta}</button></div>
  </form>;
}
