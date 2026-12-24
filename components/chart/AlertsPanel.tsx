"use client";
// This symbol's alerts beside the chart: list, create, edit, pause and delete without leaving it. The rarer kinds
// (portfolio, saved filter, script) stay on the alerts page.
import Select from "@/components/ui/Select";
import { useCallback, useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { enablePush } from "@/components/pwa/RegisterSW";
import { PORTFOLIO_KINDS, type AlertKind } from "@/lib/alerts/eval";
import { isPercent, kindOk, NO_VALUE, num, OPS, PATTERNS, unitOf } from "@/lib/alerts/form";
import { LIBRARY, byId, defaults } from "@/lib/chart/library";
import { TIMEFRAMES, tfAvailable, type Instrument, type Timeframe } from "@/lib/market/types";

type Params = Record<string, unknown>;
type Alert = { id: number; symbol: string; kind: AlertKind; value: number; note: string | null; repeat: boolean; cooldown_sec: number; expires_at: string | null; channels: string[]; params: Params; active: boolean; paused: boolean; overPlan?: boolean; last_fired_at: string | null };
type Data = { alerts: Alert[]; limit: number; push: boolean; groups: { fa: string; kinds: AlertKind[] }[]; kindFa: Record<string, string>; channels: { ready: Record<string, boolean>; fa: Record<string, string> } };
/** What the chart hands over: a line, an indicator or a price. n makes every click a new draft. */
export type AlertDraft = { kind: AlertKind; value?: number; params?: Params; n: number };
type Form = { id: number | null; kind: AlertKind; value: string; hi: string; params: Params; note: string; repeat: boolean; cooldownMin: number; expires: string; channels: string[] };

const HERE_NOT: AlertKind[] = [...PORTFOLIO_KINDS, "screener", "script"];
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - +new Date(iso)) / 60000)); const f = (n: number) => n.toLocaleString("fa-IR"); return m < 60 ? `${f(m)} دقیقه پیش` : m < 1440 ? `${f(Math.round(m / 60))} ساعت پیش` : `${f(Math.round(m / 1440))} روز پیش`; };

export default function AlertsPanel({ inst, loggedIn, P, price, draft, onDraftUsed }: { inst: Instrument; loggedIn: boolean; P: (n: number) => string; price: number | null; draft: AlertDraft | null; onDraftUsed: () => void }) {
  const symbol = inst.symbol; const tse = inst.sources.some((x) => x.provider === "tsetmc");
  const [d, setD] = useState<Data | null>(null); const [f, setF] = useState<Form | null>(null); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [busy, setBusy] = useState(false); const [sure, setSure] = useState<number | null>(null);
  const load = useCallback(() => fetch("/api/alerts").then((r) => (r.ok ? r.json() : null)).then((j) => { if (j) setD(j); else setMsg({ ok: false, t: "هشدارها بارگذاری نشد" }); }).catch(() => setMsg({ ok: false, t: "هشدارها بارگذاری نشد" })), []);
  useEffect(() => { if (loggedIn) load(); }, [loggedIn, load]);
  useEffect(() => { setF(null); setMsg(null); setSure(null); }, [symbol]);
  const priceText = (v: number | null | undefined) => (v == null ? "" : String(+v.toFixed(Math.max(inst.decimals, v < 1 ? 6 : 0))));
  const blank = (x: Omit<AlertDraft, "n">): Form => ({ id: null, kind: x.kind, value: x.kind === "indicator" ? "" : priceText(x.value ?? price), hi: "", params: x.kind === "indicator" ? { op: "cross_above", target: "value", ...x.params } : x.params ?? {}, note: "", repeat: false, cooldownMin: 60, expires: "", channels: ["inapp"] });
  useEffect(() => { if (draft && loggedIn) { setF(blank(draft)); setMsg(null); onDraftUsed(); } }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!loggedIn) return <div className="spn"><div className="spn-h"><b>هشدارها</b></div><p className="muted spn-tip">برای ساختن هشدار وارد شوید.</p><a className="btn sm spn-btn" href={`/login?next=/chart/${encodeURIComponent(symbol)}`}>ورود</a></div>;

  const list = d?.alerts.filter((a) => a.symbol === symbol) ?? null; const used = d?.alerts.filter((a) => a.active).length ?? 0;
  const set = (x: Partial<Form>) => setF((o) => o && { ...o, ...x }); const setP = (x: Params) => setF((o) => o && { ...o, params: { ...o.params, ...x } });
  const setKind = (kind: AlertKind) => f && set({ kind, hi: "", value: unitOf(kind) === "قیمت" || kind === "in_range" ? priceText(price) : isPercent(kind) ? "5" : kind === "volume_spike" ? "2" : "",
    params: kind === "indicator" ? { ind: "rsi", tf: "1D", op: "cross_above", target: "value" } : kind === "pattern" ? { tf: "1D" } : {} });
  const edit = (a: Alert) => { setMsg(null); setF({ id: a.id, kind: a.kind, value: NO_VALUE.includes(a.kind) ? "" : String(a.value), hi: a.params.hi == null ? "" : String(a.params.hi), params: a.params, note: a.note ?? "", repeat: a.repeat, cooldownMin: Math.round(a.cooldown_sec / 60), expires: a.expires_at ? "keep" : "", channels: a.channels }); };
  const noValue = !!f && (NO_VALUE.includes(f.kind) || (f.kind === "indicator" && f.params.target === "price"));
  const describe = (a: Alert) => a.kind === "in_range" ? `${P(a.value)} تا ${P(Number(a.params.hi))}` : a.kind === "indicator" ? `${byId.get(String(a.params.ind))?.fa ?? a.params.ind} ${OPS[String(a.params.op)] ?? ""} ${a.params.target === "price" ? "قیمت" : a.value.toLocaleString("fa-IR")} · ${a.params.tf}`
    : a.kind === "pattern" ? ((a.params.kinds as string[] | undefined)?.map((k) => PATTERNS.find((x) => x[0] === k)?.[1] ?? k).join("، ") || "همه‌ی الگوها") : NO_VALUE.includes(a.kind) ? "" : unitOf(a.kind) === "قیمت" ? P(a.value) : `${a.value.toLocaleString("fa-IR")} ${unitOf(a.kind)}`;

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); if (!f || busy) return; setMsg(null);
    const value = num(f.value), hi = num(f.hi);
    if (!noValue && (!f.value.trim() || !Number.isFinite(value))) return setMsg({ ok: false, t: `${unitOf(f.kind)} را وارد کنید` });
    if (f.kind === "in_range" && (!f.hi.trim() || !Number.isFinite(hi))) return setMsg({ ok: false, t: "سقف بازه را وارد کنید" });
    setBusy(true);
    try {
      if (f.channels.includes("push")) { const err = await enablePush(); if (err) return setMsg({ ok: false, t: err }); }
      const body = { symbol, kind: f.kind, value: noValue ? 0 : value, params: f.kind === "in_range" ? { hi } : f.params, note: f.note, repeat: f.repeat || f.kind === "codal", cooldownMin: f.cooldownMin, expiresDays: f.expires && f.expires !== "keep" ? Number(f.expires) : undefined, channels: f.channels };
      const r = await fetch(f.id ? `/api/alerts/${f.id}` : "/api/alerts", { method: f.id ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f.id ? { edit: body, keepExpiry: f.expires === "keep" } : body) });
      if (!r.ok) return setMsg({ ok: false, t: (await r.json().catch(() => null))?.error ?? "ذخیره نشد" });
      await load(); setF(null); setMsg({ ok: true, t: f.id ? "هشدار ویرایش شد" : "هشدار ساخته شد" });
    } catch { setMsg({ ok: false, t: "ارتباط برقرار نشد؛ دوباره امتحان کنید" }); } finally { setBusy(false); }
  };
  const act = async (a: Alert, body: object | null) => {
    setMsg(null); setSure(null);
    const r = await fetch(`/api/alerts/${a.id}`, body ? { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { method: "DELETE" }).catch(() => null);
    if (!r?.ok) setMsg({ ok: false, t: (await r?.json().catch(() => null))?.error ?? "انجام نشد" }); else if (f?.id === a.id) setF(null); load();
  };
  const tfs = TIMEFRAMES.slice(TIMEFRAMES.indexOf("5m")).filter((t) => tfAvailable(inst, t)); const pInd = f && byId.get(String(f.params.ind));

  return <div className="spn">
    <div className="spn-h"><b>{f ? (f.id ? "ویرایش هشدار" : "هشدار جدید") : "هشدارهای این نماد"}</b>{f ? <button className="btn sm spn-btn" onClick={() => { setF(null); setMsg(null); }}>انصراف</button> : <button className="btn sm spn-btn" onClick={() => { setMsg(null); setF(blank({ kind: "cross_above" })); }}><Icon n="plus" size={13} /> هشدار جدید</button>}</div>
    {f && <form className="al-form" onSubmit={save}>
      <label className="field">شرط<Select className="inp" value={f.kind} disabled={!d} onChange={(e) => setKind(e.target.value as AlertKind)}>
        {!d && <option value={f.kind}>…</option>}
        {d?.groups.map((g) => { const ks = g.kinds.filter((k) => k === f.kind || (kindOk(k, symbol, tse) && !HERE_NOT.includes(k) && k !== "line")); return ks.length > 0 && <optgroup key={g.fa} label={g.fa}>{ks.map((k) => <option key={k} value={k}>{d.kindFa[k]}</option>)}</optgroup>; })}</Select></label>
      {f.kind === "indicator" && <>
        <label className="field">اندیکاتور<Select className="inp" value={String(f.params.ind)} onChange={(e) => { const i = byId.get(e.target.value); setP({ ind: e.target.value, p: i ? defaults(i) : undefined, target: "value" }); }}>{LIBRARY.map((x) => <option key={x.id} value={x.id}>{x.fa}</option>)}</Select></label>
        <div className="al-two"><label className="field">حالت<Select className="inp" value={String(f.params.op)} onChange={(e) => setP({ op: e.target.value })}>{Object.entries(OPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></label>
          <label className="field">مقایسه با<Select className="inp" value={String(f.params.target ?? "value")} onChange={(e) => setP({ target: e.target.value })}><option value="value">یک عدد</option>{pInd?.pane === "main" && <option value="price">قیمت</option>}</Select></label></div>
      </>}
      {(f.kind === "indicator" || f.kind === "pattern") && <label className="field">تایم‌فریم<Select className="inp" value={String(f.params.tf ?? "1D")} onChange={(e) => setP({ tf: e.target.value as Timeframe })}>{tfs.map((t) => <option key={t}>{t}</option>)}</Select></label>}
      {f.kind === "pattern" && <div className="spn-chips">{PATTERNS.map(([k, v]) => { const ks = (f.params.kinds as string[] | undefined) ?? []; const on = ks.includes(k); return <button type="button" key={k} className={on ? "on" : ""} aria-pressed={on} onClick={() => { const n = on ? ks.filter((x) => x !== k) : [...ks, k]; setP({ kinds: n.length ? n : undefined }); }}>{v}</button>; })}</div>}
      {f.kind === "line" && <p className="muted spn-tip">وقتی قیمت از یک طرف خط رسم‌شده به طرف دیگر برود، خبر می‌دهیم. جابه‌جا کردن خط روی چارت، هشدار را عوض نمی‌کند.</p>}
      {f.kind === "codal" && <label className="field">فقط عنوان‌های شامل (اختیاری)<input className="inp" maxLength={60} value={String(f.params.keyword ?? "")} onChange={(e) => setP({ keyword: e.target.value || undefined })} placeholder="مثلاً: مجمع" /></label>}
      {!noValue && <div className={f.kind === "in_range" ? "al-two" : ""}><label className="field">{unitOf(f.kind)}<input className="inp" inputMode="decimal" dir="ltr" value={f.value} onChange={(e) => set({ value: e.target.value })} /></label>
        {f.kind === "in_range" && <label className="field">سقف بازه<input className="inp" inputMode="decimal" dir="ltr" value={f.hi} onChange={(e) => set({ hi: e.target.value })} /></label>}</div>}
      <div className="al-two">
        <label className="field">تکرار<Select className="inp" value={f.repeat ? "1" : ""} onChange={(e) => set({ repeat: !!e.target.value })}><option value="">فقط یک بار</option><option value="1">هر بار</option></Select></label>
        <label className="field">انقضا<Select className="inp" value={f.expires} onChange={(e) => set({ expires: e.target.value })}>{f.expires === "keep" && <option value="keep">همان قبلی</option>}<option value="">ندارد</option><option value="1">۱ روز</option><option value="7">۱ هفته</option><option value="30">۱ ماه</option><option value="90">۳ ماه</option></Select></label></div>
      {f.repeat && <label className="field">کمترین فاصله‌ی دو ارسال<Select className="inp" value={f.cooldownMin} onChange={(e) => set({ cooldownMin: Number(e.target.value) })}>{[...new Set([5, 15, 60, 240, 1440, f.cooldownMin])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m < 60 ? `${m.toLocaleString("fa-IR")} دقیقه` : `${(m / 60).toLocaleString("fa-IR")} ساعت`}</option>)}</Select></label>}
      <label className="field">یادداشت (اختیاری)<input className="inp" maxLength={300} value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
      <div className="al-lb">ارسال به</div>
      <div className="spn-chips">{d && Object.entries(d.channels.fa).filter(([c]) => c === "inapp" || f.channels.includes(c) || (c === "push" ? d.push : d.channels.ready[c])).map(([c, fa]) => { const on = f.channels.includes(c); return <button type="button" key={c} className={on ? "on" : ""} aria-pressed={on} disabled={c === "inapp"} onClick={() => set({ channels: on ? f.channels.filter((x) => x !== c) : [...f.channels, c] })}>{fa}</button>; })}<a className="al-more" href="/alerts">کانال‌های دیگر</a></div>
      {msg && <p className={`spn-tip ${msg.ok ? "up" : "down"}`} role="status">{msg.t}</p>}
      <button className="btn primary-b al-save" disabled={busy || !d}>{busy ? "…" : f.id ? "ذخیره" : "ساخت هشدار"}</button>
    </form>}
    {!f && msg && <p className={`spn-tip ${msg.ok ? "up" : "down"}`} role="status">{msg.t}</p>}
    {f && list && list.length > 0 && <div className="spn-sub">هشدارهای این نماد</div>}
    {!list ? !msg && <div className="spn-skel"><i /><i /><i /></div> : list.length ? list.map((a) => { const on = a.active && !a.paused; const here = !HERE_NOT.includes(a.kind);
      return <div key={a.id} className={`al-row ${on ? "" : "off"} ${f?.id === a.id ? "sel" : ""}`}><span className={`spn-dot ${on ? "on" : ""}`} />
        <button className="al-main" disabled={!here} title={here ? "ویرایش" : undefined} onClick={() => edit(a)}><b>{d!.kindFa[a.kind] ?? a.kind} {describe(a)}</b>
          <em>{a.paused ? "متوقف" : !a.active ? "غیرفعال" : a.overPlan ? "خارج از سقف اشتراک" : a.last_fired_at ? `آخرین بار ${ago(a.last_fired_at)}` : "فعال"}{a.repeat ? " · هر بار" : ""}{a.note ? ` · ${a.note}` : ""}</em></button>
        {sure === a.id ? <span className="al-act sure"><button className="down" onClick={() => act(a, null)}>پاک شود</button><button onClick={() => setSure(null)}>نه</button></span>
          : <span className="al-act">{here && <button title="ویرایش" onClick={() => edit(a)}><Icon n="edit" size={14} /></button>}<button title={on ? "توقف" : "فعال کردن"} onClick={() => act(a, a.active ? { paused: !a.paused } : { active: true, paused: false })}><Icon n={on ? "pause" : "play"} size={14} /></button><button title="حذف" onClick={() => setSure(a.id)}><Icon n="trash" size={14} /></button></span>}
      </div>; }) : !f && <p className="muted spn-tip">هشداری برای این نماد ندارید. روی هر خط افقی یا خط روند هم می‌شود هشدار گذاشت.</p>}
    {d && <p className="muted al-foot"><span>{used.toLocaleString("fa-IR")} از {d.limit.toLocaleString("fa-IR")} هشدار فعال</span><a href="/alerts">همه‌ی هشدارها</a></p>}
  </div>;
}
