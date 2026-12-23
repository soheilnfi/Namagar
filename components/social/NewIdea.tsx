"use client";
import Select from "@/components/ui/Select";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, autoDecimals } from "@/lib/fmt";
import { levelsError, type Dir } from "@/lib/social/outcome";
import type { ChartType, Drawing, Overlay, Study } from "@/lib/chart/engine";
import { IdeaChart, TF_FA } from "./IdeaParts";

type Draft = { symbol: string; tf: string; type?: ChartType; overlays?: Overlay[]; studies?: Study[]; drawings?: Drawing[] };
const TFS = ["15m", "1h", "4h", "1D", "1W"];

export default function NewIdea({ handle, symbol: initialSymbol }: { handle: string | null; symbol?: string }) {
  const p = usePrefs(); const router = useRouter();
  const [draft, setDraft] = useState<Draft>({ symbol: initialSymbol || "BTCUSDT", tf: "1D" });
  const [price, setPrice] = useState<number | null>(null);
  const [f, setF] = useState({ direction: "long" as Dir, title: "", body: "", target: "", stop: "", horizonDays: 30 });
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [agree, setAgree] = useState(false);
  useEffect(() => { // chart state handed over from the chart page ("publish idea")
    try { const d = JSON.parse(localStorage.getItem("ng.idea.draft") || "null"); if (d && (!initialSymbol || d.symbol === initialSymbol)) setDraft(d); } catch {}
  }, [initialSymbol]);
  useEffect(() => { setPrice(null); fetch(`/api/candles?symbol=${draft.symbol}&tf=${draft.tf}&limit=2`).then((r) => r.json()).then((s) => setPrice(s.candles?.at(-1)?.c ?? null)).catch(() => 0); }, [draft.symbol, draft.tf]);
  const num = (s: string) => (s.trim() ? Number(s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[,٬]/g, "")) : null);
  const lvErr = price ? levelsError(f.direction, price, f.direction === "neutral" ? null : num(f.target), f.direction === "neutral" ? null : num(f.stop)) : null;
  const rr = price && f.direction !== "neutral" && num(f.target) && num(f.stop) ? Math.abs(num(f.target)! - price) / Math.abs(price - num(f.stop)!) : null;
  const chart = useMemo(() => ({ type: draft.type, overlays: draft.overlays, studies: draft.studies, drawings: draft.drawings }), [draft]);
  const now = useMemo(() => Math.floor(Date.now() / 1000), []);
  if (!handle) return <div className="panel">برای انتشار تحلیل، اول در <Link href="/profile">پروفایل</Link> یک شناسه‌ی عمومی انتخاب کنید.</div>;
  const submit = async () => {
    setErr(null); setBusy(true);
    const r = await fetch("/api/ideas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
      symbol: draft.symbol, tf: draft.tf, direction: f.direction, title: f.title, body: f.body, horizonDays: f.horizonDays,
      target: f.direction === "neutral" ? null : num(f.target), stop: f.direction === "neutral" ? null : num(f.stop),
      chart: { type: draft.type ?? "candles", overlays: draft.overlays ?? [], studies: (draft.studies ?? []).filter((s) => s.kind !== "script"), drawings: draft.drawings ?? [] } }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) { setErr(j.error); return; }
    localStorage.removeItem("ng.idea.draft"); router.push(`/ideas/${j.id}`);
  };
  const dec = price ? autoDecimals(price) : 2;
  return (
    <>
      <h1 className="page-title">انتشار تحلیل</h1>
      <p className="page-sub">چارت با رسم‌های شما ذخیره می‌شود. قیمت ورود همان قیمت لحظه‌ی انتشار است و هدف و حد ضرر بعداً قابل تغییر نیست؛ نتیجه خودکار سنجیده و در پروفایل شما ثبت می‌شود. برای رسم روی چارت، از صفحه‌ی <Link href={`/chart/${draft.symbol}`}>چارت</Link> دکمه‌ی «انتشار تحلیل» را بزنید.</p>
      <div className="grid g2" style={{ alignItems: "start" }}>
        <div className="panel">
          <IdeaChart symbol={draft.symbol} tf={draft.tf} chart={chart} publishedAt={now} target={f.direction === "neutral" ? null : num(f.target)} stop={f.direction === "neutral" ? null : num(f.stop)} direction={f.direction} />
          <div className="fgrid" style={{ marginTop: 12 }}>
            <label className="field"><span>نماد</span><input className="ltr" value={draft.symbol} onChange={(e) => setDraft({ symbol: e.target.value.toUpperCase(), tf: draft.tf })} /></label>
            <label className="field"><span>تایم‌فریم</span><Select value={draft.tf} onChange={(e) => setDraft({ ...draft, tf: e.target.value })}>{TFS.map((t) => <option key={t} value={t}>{TF_FA[t]}</option>)}</Select></label>
          </div>
          <p className="note">قیمت فعلی: {price ? fmtNum(price, p, dec) : "…"} · رسم‌ها: {(draft.drawings ?? []).length.toLocaleString("fa-IR")}</p>
        </div>
        <div className="panel">
          <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
            {(["long", "short", "neutral"] as Dir[]).map((d) => <button key={d} className={`seg ${d} ${f.direction === d ? "on" : ""}`} onClick={() => setF({ ...f, direction: d })}>{d === "long" ? "▲ صعودی" : d === "short" ? "▼ نزولی" : "◆ خنثی / آموزشی"}</button>)}
          </div>
          <label className="field"><span>عنوان</span><input value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="مثلاً: شکست مقاومت ۶۵ هزار دلاری در تایم روزانه" /></label>
          <label className="field"><span>متن تحلیل</span><textarea rows={9} value={f.body} maxLength={8000} onChange={(e) => setF({ ...f, body: e.target.value })} placeholder="استدلال خود را بنویسید: چه دیدید، چه چیزی تحلیل را باطل می‌کند. **پررنگ** و فهرست با - پشتیبانی می‌شود." /></label>
          {f.direction !== "neutral" && <div className="fgrid">
            <label className="field"><span>هدف</span><input className="ltr" inputMode="decimal" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} /></label>
            <label className="field"><span>حد ضرر</span><input className="ltr" inputMode="decimal" value={f.stop} onChange={(e) => setF({ ...f, stop: e.target.value })} /></label>
          </div>}
          <label className="field" style={{ marginTop: 10 }}><span>مهلت (روز)</span><input type="number" min={1} max={365} value={f.horizonDays} onChange={(e) => setF({ ...f, horizonDays: Math.max(1, Math.min(365, Number(e.target.value) || 30)) })} /></label>
          {lvErr && (f.target || f.stop) && <div className="down" style={{ fontSize: 13 }}>{lvErr}</div>}
          {rr != null && !lvErr && <div className="muted" style={{ fontSize: 13 }}>نسبت سود به زیان: {fmtNum(rr, p, 2)}</div>}
          <label style={{ display: "flex", gap: 8, fontSize: 13, margin: "14px 0", alignItems: "flex-start" }}><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /><span>این تحلیل نظر شخصی من است، توصیه‌ی خرید و فروش نیست و تبلیغ کانال یا سیگنال‌فروشی ندارد. <Link href="/rules">قواعد</Link> را خوانده‌ام.</span></label>
          <button className="btn primary-b" disabled={busy || !agree || f.title.trim().length < 5 || f.body.trim().length < 30 || (!!lvErr && f.direction !== "neutral")} onClick={submit}>{busy ? "در حال انتشار…" : "انتشار"}</button>
          {err && <div className="down" style={{ marginTop: 10, fontSize: 13 }}>{err}</div>}
        </div>
      </div>
    </>
  );
}
