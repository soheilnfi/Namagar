"use client";
// Chart side panels next to the symbol card: data window (values under the crosshair), object tree (drawings,
// indicators, comparisons with show / lock / delete), this symbol's alerts and its news.
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import type { Drawing, HoverInfo, Overlay, Study } from "@/lib/chart/engine";
import type { Candle } from "@/lib/market/types";

const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - +new Date(iso)) / 60000)); return m < 60 ? `${m.toLocaleString("fa-IR")} دقیقه پیش` : m < 1440 ? `${Math.round(m / 60).toLocaleString("fa-IR")} ساعت پیش` : `${Math.round(m / 1440).toLocaleString("fa-IR")} روز پیش`; };

export function DataWindow({ hover, last, prev, P, when, symbol }: { hover: HoverInfo; last?: Candle; prev?: Candle; P: (n: number) => string; when: (t: number) => string; symbol: string }) {
  const c = hover?.candle ?? last; if (!c) return <p className="muted sp-empty">دیتایی نیست.</p>;
  const ch = prev ? c.c - prev.c : c.c - c.o; const chp = (ch / (prev?.c ?? c.o)) * 100; const rng = c.h - c.l; const body = Math.abs(c.c - c.o);
  const rows: [string, string, string?][] = [["زمان", when(c.t)], ["باز", P(c.o)], ["بیشترین", P(c.h)], ["کمترین", P(c.l)], ["پایانی", P(c.c), c.c >= c.o ? "up" : "down"],
    ["تغییر", `${ch >= 0 ? "+" : ""}${P(ch)} (${chp >= 0 ? "+" : ""}${chp.toFixed(2)}%)`, ch >= 0 ? "up" : "down"], ["دامنه", `${P(rng)} (${((rng / c.l) * 100).toFixed(2)}%)`], ["بدنه به دامنه", rng ? `${Math.round((body / rng) * 100)}%` : "—"]];
  if (c.v) rows.push(["حجم", c.v.toLocaleString("fa-IR", { maximumFractionDigits: 2 })]);
  return <div className="spn">
    <div className="spn-h"><b className="ltr">{symbol.replace(/^TSE_/, "")}</b><span className="muted">{hover ? "زیر نشانگر" : "آخرین کندل"}</span></div>
    <dl className="spn-dl">{rows.map(([k, v, cl]) => <div key={k}><dt>{k}</dt><dd className={`ltr ${cl ?? ""}`}>{v}</dd></div>)}</dl>
    {hover && hover.values.length > 0 && <><div className="spn-sub">اندیکاتورها</div>
      <dl className="spn-dl">{hover.values.map((v, i) => <div key={i}><dt style={{ color: v.color }}><i className="spn-sw" style={{ background: v.color }} />{v.label}</dt><dd className="ltr">{Number.isNaN(v.value) ? "—" : P(v.value)}</dd></div>)}</dl></>}
    {!hover && <p className="muted spn-tip">نشانگر را روی چارت ببرید تا مقدارهای هر کندل اینجا دیده شود.</p>}
  </div>;
}

export function ObjectTree({ drawings, setDrawings, toolFa, onSelect, selId, overlays, setOverlays, studies, setStudies, compares, removeCompare, indName, onEdit, allHidden, setAllHidden }: {
  drawings: Drawing[]; setDrawings: (d: Drawing[]) => void; toolFa: (id: string) => string; onSelect: (id: string) => void; selId: string | null;
  overlays: Overlay[]; setOverlays: (o: Overlay[]) => void; studies: Study[]; setStudies: (s: Study[]) => void; compares: { symbol: string; color: string }[]; removeCompare: (s: string) => void;
  indName: (x: Overlay | Study) => string; onEdit: (id: string) => void; allHidden: boolean; setAllHidden: (v: boolean) => void;
}) {
  const patch = (id: string, p: Partial<Drawing>) => setDrawings(drawings.map((d) => (d.id === id ? { ...d, ...p } : d)));
  const Row = ({ name, color, hidden, locked, onEye, onLock, onDel, onGear, onClick, on }: { name: string; color?: string; hidden?: boolean; locked?: boolean; onEye?: () => void; onLock?: () => void; onDel: () => void; onGear?: () => void; onClick?: () => void; on?: boolean }) =>
    <div className={`spn-row ${on ? "on" : ""} ${hidden ? "off" : ""}`} onClick={onClick}>
      <i className="spn-sw" style={{ background: color ?? "var(--muted)" }} /><span className="spn-nm">{name}</span>
      <span className="spn-act" onClick={(e) => e.stopPropagation()}>
        {onGear && <button title="تنظیمات" onClick={onGear}><Icon n="gear" size={13} /></button>}
        {onLock && <button title={locked ? "باز کردن قفل" : "قفل"} className={locked ? "lit" : ""} onClick={onLock}><Icon n="lock" size={13} /></button>}
        {onEye && <button title={hidden ? "نمایش" : "پنهان"} onClick={onEye}><Icon n={hidden ? "eyeoff" : "eye"} size={13} /></button>}
        <button title="حذف" onClick={onDel}><Icon n="trash" size={13} /></button>
      </span></div>;
  return <div className="spn">
    <div className="spn-h"><b>درخت اشیا</b><span className="spn-tools">
      <button title={allHidden ? "نمایش همه‌ی رسم‌ها" : "پنهان کردن همه‌ی رسم‌ها"} className={allHidden ? "lit" : ""} onClick={() => setAllHidden(!allHidden)}><Icon n={allHidden ? "eyeoff" : "eye"} size={14} /></button>
      <button title="قفل همه‌ی رسم‌ها" onClick={() => { const all = drawings.every((d) => d.locked); setDrawings(drawings.map((d) => ({ ...d, locked: !all }))); }}><Icon n="lockall" size={14} /></button>
    </span></div>
    <div className="spn-sub">رسم‌ها <span className="muted">{drawings.length.toLocaleString("fa-IR")}</span></div>
    {drawings.length ? [...drawings].reverse().map((d) => <Row key={d.id} name={toolFa(d.tool) + (d.text ? ` · ${d.text}` : "")} color={d.color} hidden={d.hidden} locked={d.locked} on={selId === d.id}
      onClick={() => onSelect(d.id)} onEye={() => patch(d.id, { hidden: !d.hidden })} onLock={() => patch(d.id, { locked: !d.locked })} onDel={() => setDrawings(drawings.filter((x) => x.id !== d.id))} />)
      : <p className="muted spn-tip">هنوز چیزی رسم نشده.</p>}
    <div className="spn-sub">اندیکاتورها <span className="muted">{(overlays.length + studies.length).toLocaleString("fa-IR")}</span></div>
    {overlays.map((o) => <Row key={o.id} name={indName(o)} color={o.color} hidden={o.hidden} onEye={() => setOverlays(overlays.map((x) => (x.id === o.id ? { ...x, hidden: !x.hidden } : x)))} onGear={() => onEdit(o.id)} onDel={() => setOverlays(overlays.filter((x) => x.id !== o.id))} />)}
    {studies.map((s) => <Row key={s.id} name={"▭ " + indName(s)} hidden={s.hidden} onEye={() => setStudies(studies.map((x) => (x.id === s.id ? { ...x, hidden: !x.hidden } : x)))} onGear={s.kind === "script" ? undefined : () => onEdit(s.id)} onDel={() => setStudies(studies.filter((x) => x.id !== s.id))} />)}
    {!overlays.length && !studies.length && <p className="muted spn-tip">اندیکاتوری اضافه نشده.</p>}
    {compares.length > 0 && <><div className="spn-sub">مقایسه‌ها</div>{compares.map((c) => <Row key={c.symbol} name={c.symbol} color={c.color} onDel={() => removeCompare(c.symbol)} />)}</>}
  </div>;
}

type Alert = { id: number; symbol: string; kind: string; value: number | null; note: string | null; active: boolean; paused: boolean; last_fired_at: string | null };
export function AlertsPanel({ symbol, loggedIn, P }: { symbol: string; loggedIn: boolean; P: (n: number) => string }) {
  const [list, setList] = useState<Alert[] | null>(null); const [kindFa, setKindFa] = useState<Record<string, string>>({});
  useEffect(() => { if (!loggedIn) return; fetch("/api/alerts").then((r) => (r.ok ? r.json() : null)).then((j) => { setList((j?.alerts ?? []).filter((a: Alert) => a.symbol === symbol)); setKindFa(j?.kindFa ?? {}); }).catch(() => setList([])); }, [symbol, loggedIn]);
  const add = <a className="btn sm spn-btn" href={`/alerts?symbol=${encodeURIComponent(symbol)}`}><Icon n="plus" size={13} /> هشدار جدید</a>;
  if (!loggedIn) return <div className="spn"><div className="spn-h"><b>هشدارها</b></div><p className="muted spn-tip">برای ساختن هشدار وارد شوید.</p><a className="btn sm spn-btn" href={`/login?next=/chart/${encodeURIComponent(symbol)}`}>ورود</a></div>;
  return <div className="spn"><div className="spn-h"><b>هشدارهای این نماد</b>{add}</div>
    {!list ? <div className="spn-skel" /> : list.length ? list.map((a) => <a key={a.id} href="/alerts" className={`spn-alert ${a.active && !a.paused ? "" : "off"}`}>
      <span className={`spn-dot ${a.active && !a.paused ? "on" : ""}`} /><span><b>{kindFa[a.kind] ?? a.kind}{a.value != null ? <span className="ltr"> {P(a.value)}</span> : null}</b>
        <em>{a.paused ? "متوقف" : !a.active ? "غیرفعال" : a.last_fired_at ? `آخرین فعال‌شدن ${ago(a.last_fired_at)}` : "فعال، هنوز فعال نشده"}{a.note ? ` · ${a.note}` : ""}</em></span></a>)
      : <p className="muted spn-tip">هشداری برای این نماد ندارید. روی هر خط افقی یا خط روند هم می‌شود هشدار گذاشت.</p>}
  </div>;
}

export function NewsPanel({ symbol }: { symbol: string }) {
  const [items, setItems] = useState<{ id: number; title: string; link: string; source: string; summary?: string; published_at: string }[] | null>(null); const [all, setAll] = useState(false);
  useEffect(() => { setItems(null); fetch(`/api/news?limit=25${all || symbol.startsWith("=") ? "" : `&symbol=${encodeURIComponent(symbol)}`}`).then((r) => (r.ok ? r.json() : null)).then((j) => setItems(j?.items ?? [])).catch(() => setItems([])); }, [symbol, all]);
  return <div className="spn"><div className="spn-h"><b>اخبار</b><span className="spn-seg"><button className={!all ? "on" : ""} onClick={() => setAll(false)}>این نماد</button><button className={all ? "on" : ""} onClick={() => setAll(true)}>همه</button></span></div>
    {!items ? <div className="spn-skel" /> : items.length ? items.map((n, i) => <a key={n.id} href={n.link} target="_blank" rel="noopener nofollow" className="spn-news" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
      <b>{n.title}</b><em>{n.source} · {ago(n.published_at)}</em></a>) : <p className="muted spn-tip">{all ? "خبری نیست." : "خبری با برچسب این نماد نیست."}</p>}
  </div>;
}
