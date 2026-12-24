"use client";
import { askText } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { Icon } from "@/components/icons";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Candle } from "@/lib/market/types";
import { LIBRARY, GROUP_FA, byId, compute, defaults, type Group } from "@/lib/chart/library";
import { normalizeFa } from "@/lib/fmt";

/** Indicators not in the library but provided by the server (TSE only). */
import { IRAN_INDICATORS, CRYPTO_INDICATORS } from "@/lib/chart/external";
export { IRAN_INDICATORS };
export type Template = { id: number; name: string; data: { overlays: unknown[]; studies: unknown[] } };

/** What the indicator looks like on this chart's own recent bars: price in grey behind the ones drawn on it. */
function Preview({ id, main, candles }: { id: string; main: boolean; candles: Candle[] }) {
  const d = useMemo(() => {
    if (candles.length < 40) return null; const from = Math.max(0, candles.length - 60);
    try {
      const lines = (compute(id, candles, defaults(byId.get(id)!))?.lines ?? []).slice(0, 3).map((l) => ({ hist: l.hist, v: l.values.slice(from) })); const price = candles.slice(from).map((k) => k.c);
      const all = [...lines.flatMap((l) => l.v), ...(main ? price : [])].filter(Number.isFinite); if (!lines.some((l) => l.v.some(Number.isFinite))) return null;
      const lo = Math.min(...all), hi = Math.max(...all), y = (v: number) => (3 + (1 - (v - lo) / (hi - lo || 1)) * 24).toFixed(1), x = (k: number) => ((k / (price.length - 1)) * 72).toFixed(1);
      const path = (v: number[]) => { let on = false; return v.map((n, k) => { if (!Number.isFinite(n)) { on = false; return ""; } const c = `${on ? "L" : "M"}${x(k)},${y(n)}`; on = true; return c; }).join(""); };
      return { price: main ? path(price) : null, lines: lines.map((l) => l.hist ? l.v.map((n, k) => (Number.isFinite(n) ? `M${x(k)},${y(Math.max(lo, 0))}V${y(n)}` : "")).join("") : path(l.v)) };
    } catch { return null; }
  }, [id, main, candles]);
  return <svg className="ip-pre" viewBox="0 0 72 30" width="72" height="30" aria-hidden>{d?.price && <path d={d.price} className="p" />}{d?.lines.map((l, k) => <path key={k} d={l} className={`l${k}`} />)}</svg>;
}
type Tab = Group | "all" | "iran" | "crypto" | "tpl";
const G_ICON: Record<Tab, string> = { all: "apps", ma: "line", band: "area", trend: "long", osc: "pattern", vol: "short", volume: "volume", other: "fx", iran: "users", crypto: "btc", tpl: "star" };
const POPULAR = ["rsi", "macd", "ema", "sma", "bb", "supertrend", "vwap", "ichimoku", "stoch", "atr", "adx"];

export function IndicatorPicker({ onAdd, onClose, tse, templates, onSaveTemplate, onApplyTemplate, onDeleteTemplate, loggedIn, candles, active, on }: {
  onAdd: (id: string) => void; onClose: () => void; tse: boolean; /** symbol priced on Binance: order-flow and futures studies */ crypto?: boolean; loggedIn: boolean; candles: Candle[]; /** how many of each kind are on the chart */ active: Record<string, number>; /** name of the indicator the new one is computed from */ on?: string;
  templates: Template[]; onSaveTemplate: (name: string) => void; onApplyTemplate: (t: Template) => void; onDeleteTemplate: (id: number) => void;
}) {
  const [q, setQ] = useState(""); const [g, setG] = useState<Tab>("all"); const [act, setAct] = useState(0); const box = useRef<HTMLDivElement>(null);
  const bars = useMemo(() => candles.slice(-320), []); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => {
    const n = normalizeFa(q); const rank = (id: string) => { const k = POPULAR.indexOf(id); return k < 0 ? 99 : k; };
    const hit = LIBRARY.filter((i) => (g === "all" || n || i.group === g) && (!n || normalizeFa(i.fa).includes(n) || i.en.toLowerCase().includes(n) || i.id.includes(n)));
    return g === "all" && !n ? [...hit].sort((a, b) => rank(a.id) - rank(b.id)) : hit;
  }, [q, g]);
  const go = (k: Tab) => { setG(k); setQ(""); setAct(0); box.current?.scrollTo(0, 0); };
  const tabs: [Tab, string, number | null][] = [["all", "همه", LIBRARY.length], ...(Object.keys(GROUP_FA) as Group[]).map((k): [Tab, string, number] => [k, GROUP_FA[k], LIBRARY.filter((i) => i.group === k).length]).filter(([, , n]) => n), ...(tse ? [["iran", "ویژه‌ی بورس ایران", IRAN_INDICATORS.length] as [Tab, string, number]] : []), ...(crypto ? [["crypto", "جریان سفارش و بازار آتی", CRYPTO_INDICATORS.length] as [Tab, string, number]] : []), ["tpl", "قالب‌های من", templates.length || null]];
  const showLib = !!q || (g !== "iran" && g !== "crypto" && g !== "tpl");
  useEffect(() => { box.current?.querySelector(".ip-row.act")?.scrollIntoView({ block: "nearest" }); }, [act]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal ind-modal ip" role="dialog" aria-modal="true" aria-label="اندیکاتورها" onClick={(e) => e.stopPropagation()}>
        <div className="ip-top">
          <div className="ip-head"><div><b>اندیکاتورها</b>{on && <span>روی {on} محاسبه می‌شود</span>}</div><button className="ip-x" onClick={onClose} aria-label="بستن"><Icon n="close" size={15} /></button></div>
          <div className="ip-q"><Icon n="search" size={17} /><input autoFocus placeholder="نام فارسی یا انگلیسی، مثلاً RSI" value={q} onChange={(e) => { setQ(e.target.value); setAct(0); }} onKeyDown={(e) => {
            if (e.key === "Escape") onClose(); else if (e.key === "ArrowDown") { e.preventDefault(); setAct((a) => Math.min(list.length - 1, a + 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAct((a) => Math.max(0, a - 1)); }
            else if (e.key === "Enter" && showLib && list[act]) onAdd(list[act].id); }} />{q && <button onClick={() => { setQ(""); setAct(0); }} aria-label="پاک کردن"><Icon n="close" size={12} /></button>}</div>
        </div>
        <div className="ip-body">
          <nav className="ip-tabs">{tabs.map(([k, fa, n]) => <button key={k} className={!q && g === k ? "on" : ""} aria-pressed={!q && g === k} onClick={() => go(k)}><Icon n={G_ICON[k]} size={16} /><span>{fa}</span>{n != null && <em>{n.toLocaleString("fa-IR")}</em>}</button>)}</nav>
          <div className="ip-list" ref={box}>
            {showLib ? <>
              {list.map((i, k) => <button key={i.id} className={`ip-row ${k === act ? "act" : ""}`} onPointerMove={() => k !== act && setAct(k)} onClick={() => onAdd(i.id)}>
                <Preview id={i.id} main={i.pane === "main"} candles={bars} />
                <span className="ip-n"><b>{i.fa}</b><em><bdi>{i.en}</bdi> · {i.pane === "main" ? "روی قیمت" : "پنل جدا"}</em></span>
                {active[i.id] ? <span className="ip-on"><Icon n="check" size={12} />{active[i.id] > 1 ? `${active[i.id].toLocaleString("fa-IR")} بار روی چارت` : "روی چارت"}</span> : null}
                <span className="ip-add"><Icon n="plus" size={15} /></span></button>)}
              {!list.length && <p className="muted ip-none">اندیکاتوری با «{q}» پیدا نشد.</p>}
            </> : g === "iran" ? IRAN_INDICATORS.map((i) => <button key={i.id} className="ip-row" onClick={() => onAdd(i.id)}><span className="ip-ic"><Icon n="users" size={18} /></span><span className="ip-n"><b>{i.fa}</b><em><bdi>{i.en}</bdi> · پنل جدا</em></span><span className="ip-add"><Icon n="plus" size={15} /></span></button>)
              : g === "crypto" ? <>{CRYPTO_INDICATORS.map((i) => <button key={i.id} className={`ip-row ${active[i.id] ? "has" : ""}`} onClick={() => onAdd(i.id)}><span className="ip-ic"><Icon n={i.id.startsWith("flow_") ? "volume" : "flow"} size={18} /></span><span className="ip-n"><b>{i.fa}</b><em><bdi>{i.en}</bdi> · {i.sub}</em></span><span className="ip-add"><Icon n="plus" size={15} /></span></button>)}<a className="ip-row" href="/tools/orderflow"><span className="ip-ic"><Icon n="volume" size={18} /></span><span className="ip-n"><b>فوت‌پرینت، عمق بازار و نقشه‌ی گرمایی</b><em>صفحه‌ی جریان سفارش</em></span><span className="ip-add"><Icon n="chev" size={15} /></span></a></>
              : <>
                {!loggedIn ? <p className="muted ip-none">برای ذخیره‌ی مجموعه‌ی اندیکاتورها، وارد حساب شوید.</p> : <button className="ip-row" onClick={async () => { const n = await askText("نام قالب (مجموعه‌ی فعلی اندیکاتورها ذخیره می‌شود)"); if (n?.trim()) onSaveTemplate(n.trim()); }}><span className="ip-ic"><Icon n="plus" size={17} /></span><span className="ip-n"><b>ذخیره‌ی اندیکاتورهای فعلی</b><em>به‌عنوان یک قالب تازه</em></span></button>}
                {templates.map((t) => <div key={t.id} className="ip-tpl"><button className="ip-row" onClick={() => onApplyTemplate(t)}><span className="ip-ic"><Icon n="star" size={17} /></span><span className="ip-n"><b>{t.name}</b><em>{(t.data.overlays.length + t.data.studies.length).toLocaleString("fa-IR")} اندیکاتور</em></span></button><button className="ip-x" title="حذف قالب" onClick={() => onDeleteTemplate(t.id)}><Icon n="trash" size={15} /></button></div>)}
              </>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Parameter editor for one indicator instance. */
export function ParamsEditor({ kind, params, color, onSave, onClose, src, tf, sources = [], timeframes = [], onExtra }: { kind: string; params: Record<string, number>; color?: string; onSave: (p: Record<string, number>, color?: string) => void; onClose: () => void;
  src?: string; tf?: string; sources?: { id: string; name: string }[]; timeframes?: string[]; onExtra?: (x: { src?: string; tf?: string }) => void }) {
  const ind = byId.get(kind); const [v, setV] = useState(params); const [c, setC] = useState(color); const [sv, setSv] = useState(src ?? ""); const [tv, setTv] = useState(tf ?? "");
  if (!ind) return null;
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
        <div className="ind-head"><b>{ind.fa} <span className="ltr muted">{ind.en}</span></b><button className="x" onClick={onClose}><Icon n="close" size={13} /></button></div>
        <div style={{ padding: 14, display: "grid", gap: 10 }}>
          {ind.params.map((p) => (
            <label key={p.key} className="param-row"><span>{p.fa}</span>
              <input type="number" className="num" value={v[p.key] ?? p.def} min={p.min} max={p.max} step={p.step ?? 1} onChange={(e) => setV({ ...v, [p.key]: Number(e.target.value) })} />
            </label>
          ))}
          {color !== undefined && <label className="param-row"><span>رنگ</span><input type="color" value={c} onChange={(e) => setC(e.target.value)} /></label>}
          {onExtra && <label className="param-row"><span>ورودی</span><Select value={sv} onChange={(e) => { setSv(e.target.value); if (e.target.value) setTv(""); }}>
            <option value="">قیمت نماد</option>{sources.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></label>}
          {onExtra && !sv && <label className="param-row"><span>تایم‌فریم</span><Select value={tv} onChange={(e) => setTv(e.target.value)}>
            <option value="">همان چارت</option>{timeframes.map((t) => <option key={t} value={t}>{t}</option>)}{tv && !timeframes.includes(tv) && <option value={tv}>{tv}</option>}</Select></label>}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button className="btn sm" onClick={() => { setV(Object.fromEntries(ind.params.map((p) => [p.key, p.def]))); }}>پیش‌فرض</button>
            <button className="btn sm primary" onClick={() => { onExtra?.({ src: sv || undefined, tf: sv ? undefined : tv || undefined }); const clean: Record<string, number> = {}; for (const p of ind.params) { let x = Number(v[p.key] ?? p.def); if (!Number.isFinite(x)) x = p.def; if (p.min != null) x = Math.max(p.min, x); if (p.max != null) x = Math.min(p.max, x); clean[p.key] = x; } onSave(clean, c); }}>ذخیره</button>
          </div>
        </div>
      </div>
    </div>
  );
}
