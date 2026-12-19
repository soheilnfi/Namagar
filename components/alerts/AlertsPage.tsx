"use client";
import { useState } from "react";
import Link from "next/link";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtDateTime } from "@/lib/fmt";
import { KIND_FA, TSE_KINDS, type AlertKind } from "@/lib/alerts/eval";
import { GOLD_ITEMS } from "@/lib/market/gold";
import { enablePush } from "@/components/pwa/RegisterSW";

type Alert = { id: string; symbol: string; name?: string; kind: AlertKind; value: number; note: string; repeat: boolean; active: boolean; channels: string[]; last_fired_at: string | null; expires_at: string | null };
type Ev = { id: number; message: string; created_at: string };

export default function AlertsPage({ instruments, initialSymbol }: { instruments: { symbol: string; nameFa: string; tse?: boolean }[]; initialSymbol?: string }) {
  const p = usePrefs();
  const list = useJson<{ alerts: Alert[]; limit: number; plan: string; push: boolean }>("/api/alerts");
  const events = useJson<Ev[]>("/api/alerts/events?limit=50", 20_000);
  const [f, setF] = useState({ symbol: initialSymbol && instruments.some((i) => i.symbol === initialSymbol) ? initialSymbol : "BTCUSDT", kind: "cross_above" as AlertKind, value: "", note: "", repeat: false, cooldownMin: 60, expiresDays: "", push: false, webhook: false });
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const isGold = GOLD_ITEMS.some((g) => g.symbol === f.symbol);
  const isTse = !!instruments.find((i) => i.symbol === f.symbol)?.tse;
  const kinds = (Object.keys(KIND_FA) as AlertKind[]).filter((k) => (isGold || !k.startsWith("bubble")) && (isTse || !TSE_KINDS.includes(k)));
  const noValue = f.kind.startsWith("queue");
  const active = list.data?.alerts.filter((a) => a.active).length ?? 0;

  async function create(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const value = Number(String(f.value).replace(/[٬,]/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));
    if (!noValue && (!Number.isFinite(value) || f.value === "")) return setMsg({ ok: false, t: "مقدار را وارد کنید" });
    if (f.push) { const err = await enablePush(); if (err) return setMsg({ ok: false, t: err }); }
    const r = await fetch("/api/alerts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      symbol: f.symbol, kind: f.kind, value: noValue ? 0 : value, note: f.note, repeat: f.repeat, cooldownMin: f.cooldownMin,
      expiresDays: f.expiresDays ? Number(f.expiresDays) : undefined, channels: ["inapp", ...(f.push ? ["push"] : []), ...(f.webhook ? ["webhook"] : [])] }) });
    const j = await r.json();
    if (!r.ok) return setMsg({ ok: false, t: j.error });
    setMsg({ ok: true, t: "هشدار ساخته شد" }); setF({ ...f, value: "", note: "" }); list.reload();
  }
  const act = async (a: Alert, body: object | null) => {
    const r = await fetch(`/api/alerts/${a.id}`, body ? { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { method: "DELETE" });
    if (!r.ok) setMsg({ ok: false, t: (await r.json()).error }); list.reload();
  };
  const unit = f.kind.startsWith("pct") || f.kind.startsWith("bubble") ? "درصد" : f.kind.endsWith("flow_above") ? "میلیارد تومان" : "قیمت";

  return (
    <>
      <h1 className="page-title">هشدارها</h1>
      <p className="page-sub">وقتی شرط برقرار شد، در نماگر{list.data?.push ? " و با اعلان مرورگر" : ""} خبرتان می‌کنیم. هشدار تحویل تضمین‌شده ندارد و جای حد ضرر نیست.</p>
      <div className="grid g2">
        <form className="panel" onSubmit={create}>
          <h2>هشدار جدید</h2>
          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label className="field">نماد<select className="inp" value={f.symbol} onChange={(e) => setF({ ...f, symbol: e.target.value, kind: f.kind.startsWith("bubble") || TSE_KINDS.includes(f.kind) ? "cross_above" : f.kind })}>{instruments.map((i) => <option key={i.symbol} value={i.symbol}>{i.nameFa} ({i.symbol})</option>)}</select></label>
            <label className="field">شرط<select className="inp" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as AlertKind })}>{kinds.map((k) => <option key={k} value={k}>{KIND_FA[k]}</option>)}</select></label>
            <label className="field" style={noValue ? { opacity: 0.4 } : undefined}>{unit}<input className="inp" disabled={noValue} inputMode="decimal" dir="ltr" value={noValue ? "" : f.value} onChange={(e) => setF({ ...f, value: e.target.value })} placeholder={unit === "درصد" ? "3" : "100000"} /></label>
            <label className="field">یادداشت (اختیاری)<input className="inp" maxLength={200} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
            <label className="field">فاصله‌ی دو ارسال (دقیقه)<input className="inp" type="number" min={1} dir="ltr" value={f.cooldownMin} onChange={(e) => setF({ ...f, cooldownMin: Number(e.target.value) || 60 })} /></label>
            <label className="field">انقضا (روز، اختیاری)<input className="inp" type="number" min={1} max={365} dir="ltr" value={f.expiresDays} onChange={(e) => setF({ ...f, expiresDays: e.target.value })} /></label>
          </div>
          <label style={{ display: "flex", gap: 8, fontSize: 13, marginBottom: 8 }}><input type="checkbox" checked={f.repeat} onChange={(e) => setF({ ...f, repeat: e.target.checked })} /> تکرارشونده (بعد از ارسال فعال بماند)</label>
          <label style={{ display: "flex", gap: 8, fontSize: 13, marginBottom: 14, opacity: list.data?.push ? 1 : 0.5 }}>
            <input type="checkbox" disabled={!list.data?.push} checked={f.push} onChange={(e) => setF({ ...f, push: e.target.checked })} /> اعلان مرورگر {!list.data?.push && <Link href="/pricing">(اشتراک پایه به بالا)</Link>}
          </label>
          <label style={{ display: "flex", gap: 8, fontSize: 13, marginBottom: 14 }}><input type="checkbox" checked={f.webhook} onChange={(e) => setF({ ...f, webhook: e.target.checked })} /> ارسال به وب‌هوک خودم <Link href="/developers">(تنظیم)</Link></label>
          {msg && <div className={msg.ok ? "up" : "err"} style={{ marginBottom: 10, fontSize: 13 }}>{msg.t}</div>}
          <button className="btn primary-b">ساخت هشدار</button>
          {list.data && <p className="note">هشدار فعال: {fmtNum(active, p, 0)} از {fmtNum(list.data.limit, p, 0)} · <Link href="/pricing">افزایش سقف</Link></p>}
        </form>
        <div className="panel">
          <h2>تاریخچه‌ی ارسال</h2>
          {events.data?.length ? events.data.map((e) => <div key={e.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--border)", fontSize: 13 }}>{e.message}<div className="muted" style={{ fontSize: 11 }}>{fmtDateTime(new Date(e.created_at).getTime() / 1000, p)}</div></div>) : <p className="muted">هنوز هشداری ارسال نشده.</p>}
        </div>
      </div>
      <div className="panel scroll-x" style={{ marginTop: 16 }}>
        <h2>هشدارهای من</h2>
        <table className="t">
          <thead><tr><th>نماد</th><th>شرط</th><th className="num">مقدار</th><th>نوع</th><th>کانال</th><th>آخرین ارسال</th><th>وضعیت</th><th /></tr></thead>
          <tbody>
            {list.data?.alerts.map((a) => (
              <tr key={a.id}>
                <td><Link href={`/chart/${a.symbol}`}>{a.name ?? a.symbol}</Link></td><td>{KIND_FA[a.kind]}</td><td className="num">{a.kind.startsWith("queue") ? "—" : fmtNum(a.value, p, Math.abs(a.value) < 100 ? 2 : 0)}</td>
                <td>{a.repeat ? "تکرارشونده" : "یک‌بار"}</td><td>{["برنامه", a.channels.includes("push") && "مرورگر", a.channels.includes("webhook") && "وب‌هوک"].filter(Boolean).join(" + ")}</td>
                <td>{a.last_fired_at ? fmtDateTime(new Date(a.last_fired_at).getTime() / 1000, p) : "—"}</td>
                <td><button className="pill" onClick={() => act(a, { active: !a.active })} style={{ color: a.active ? "var(--up)" : "var(--muted)" }}>{a.active ? "فعال" : "متوقف"}</button></td>
                <td><button className="muted" onClick={() => confirm("این هشدار حذف شود؟") && act(a, null)}>حذف</button></td>
              </tr>))}
            {list.data && !list.data.alerts.length && <tr><td colSpan={8} className="muted">هشداری نساخته‌اید.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
