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

// ——— market screener beside the chart: quick presets and the user's saved filters, one click opens the chart ———
type ScrRow = { symbol: string; nameFa: string; market: string; m: Record<string, number | undefined> };
type Grp = { op: "and" | "or"; items: unknown[] };
const PRESETS: { k: string; fa: string; group: Grp; sort: string; desc: boolean }[] = [
  { k: "gain", fa: "بیشترین رشد امروز", group: { op: "and", items: [{ metric: "chg1d", op: ">", value: 0 }] }, sort: "chg1d", desc: true },
  { k: "loss", fa: "بیشترین افت امروز", group: { op: "and", items: [{ metric: "chg1d", op: "<", value: 0 }] }, sort: "chg1d", desc: false },
  { k: "oversold", fa: "اشباع فروش (RSI زیر ۳۰)", group: { op: "and", items: [{ metric: "rsi14", op: "<", value: 30 }] }, sort: "rsi14", desc: false },
  { k: "overbought", fa: "اشباع خرید (RSI بالای ۷۰)", group: { op: "and", items: [{ metric: "rsi14", op: ">", value: 70 }] }, sort: "rsi14", desc: true },
  { k: "volume", fa: "حجم غیرعادی (۲ برابر میانگین)", group: { op: "and", items: [{ metric: "volRatio", op: ">", value: 2 }] }, sort: "volRatio", desc: true },
  { k: "high", fa: "نزدیک سقف ۵۲ هفته", group: { op: "and", items: [{ metric: "fromHigh52", op: ">", value: -3 }] }, sort: "fromHigh52", desc: true },
  { k: "above200", fa: "بالای میانگین ۲۰۰", group: { op: "and", items: [{ metric: "distSma200", op: ">", value: 0 }, { metric: "chg7d", op: ">", value: 0 }] }, sort: "chg7d", desc: true },
  { k: "inflow", fa: "ورود پول حقیقی (بورس)", group: { op: "and", items: [{ metric: "netInflowB", op: ">", value: 0 }] }, sort: "netInflowB", desc: true },
];
const MARKETS: [string, string][] = [["", "همه"], ["stock", "بورس"], ["crypto", "رمزارز"], ["gold", "طلا و سکه"], ["fx", "ارز"]];
const METRIC_FA: Record<string, string> = { chg1d: "تغییر روز", rsi14: "RSI", volRatio: "حجم/میانگین", fromHigh52: "تا سقف", chg7d: "۷ روز", netInflowB: "ورود پول (میلیارد)" };
const num = (v: number | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString("fa-IR", { maximumFractionDigits: d }));

export function ScreenerPanel({ current, loggedIn, onPick }: { current: string; loggedIn: boolean; onPick: (s: string) => void }) {
  const [preset, setPreset] = useState(() => (typeof localStorage !== "undefined" && localStorage.getItem("ng.scr.preset")) || "gain");
  const [market, setMarket] = useState(() => (typeof localStorage !== "undefined" && localStorage.getItem("ng.scr.market")) || "");
  const [saved, setSaved] = useState<{ id: string; name: string; definition: { group: Grp; markets: string[]; code?: string } }[]>([]);
  const [rows, setRows] = useState<ScrRow[] | null>(null); const [err, setErr] = useState<string | null>(null); const [total, setTotal] = useState(0);
  useEffect(() => { if (loggedIn) fetch("/api/screener/saved").then((r) => (r.ok ? r.json() : [])).then(setSaved).catch(() => {}); }, [loggedIn]);
  const sv = saved.find((x) => `s:${x.id}` === preset); const pr = PRESETS.find((p) => p.k === preset) ?? PRESETS[0];
  const sortKey = sv ? "chg1d" : pr.sort; const desc = sv ? true : pr.desc;
  useEffect(() => {
    try { localStorage.setItem("ng.scr.preset", preset); localStorage.setItem("ng.scr.market", market); } catch {}
    let dead = false; setRows(null); setErr(null);
    const body = sv ? { group: sv.definition.group, markets: market ? [market] : sv.definition.markets, code: sv.definition.code } : { group: pr.group, markets: market ? [market] : [] };
    const load = () => fetch("/api/screener", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => {
      const j = await r.json(); if (dead) return; if (!r.ok) { setErr(j.error ?? "اجرا نشد"); return; }
      const list = (j.rows as ScrRow[]).filter((x) => x.m[sortKey] != null).sort((a, b) => ((a.m[sortKey] ?? 0) - (b.m[sortKey] ?? 0)) * (desc ? -1 : 1));
      setRows(list.length ? list : j.rows); setTotal(j.total);
    }).catch(() => !dead && setErr("اجرا نشد"));
    load(); const id = setInterval(load, 60_000); return () => { dead = true; clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, market, saved.length]);
  return (
    <div className="spn">
      <div className="spn-h"><Icon n="filter" size={15} /><b>فیلتر بازار</b><a className="muted" style={{ fontSize: 11 }} href="/screener">فیلتر کامل</a></div>
      <select className="inp spn-sel" value={preset} onChange={(e) => setPreset(e.target.value)}>
        <optgroup label="آماده">{PRESETS.map((p) => <option key={p.k} value={p.k}>{p.fa}</option>)}</optgroup>
        {saved.length > 0 && <optgroup label="فیلترهای من">{saved.map((s) => <option key={s.id} value={`s:${s.id}`}>{s.name}</option>)}</optgroup>}
      </select>
      <div className="spn-chips">{MARKETS.map(([k, fa]) => <button key={k} className={market === k ? "on" : ""} onClick={() => setMarket(k)}>{fa}</button>)}</div>
      {err && <p className="down spn-tip">{err}</p>}
      {!rows && !err && <div className="spn-skel">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div>}
      {rows && <>
        <div className="spn-sub"><span>{num(total, 0)} نماد</span><span style={{ marginInlineStart: "auto" }}>{METRIC_FA[sortKey] ?? ""}</span></div>
        {rows.length === 0 && <p className="muted spn-tip">نمادی با این شرط پیدا نشد.</p>}
        {rows.slice(0, 40).map((r) => { const v = r.m[sortKey]; const pct = sortKey === "chg1d" || sortKey === "chg7d" || sortKey === "fromHigh52";
          return <div key={r.symbol} className={`spn-row ${r.symbol === current ? "on" : ""}`} onClick={() => onPick(r.symbol)}>
            <span className="spn-nm"><b>{r.nameFa}</b> <span className="muted ltr" style={{ fontSize: 10.5 }}>{r.symbol.startsWith("TSE_") ? "" : r.symbol}</span></span>
            <span className={`ltr ${pct ? ((v ?? 0) >= 0 ? "up" : "down") : ""}`} style={{ fontWeight: 700 }}>{pct && (v ?? 0) > 0 ? "+" : ""}{num(v)}{pct ? "٪" : ""}</span>
          </div>; })}
      </>}
    </div>
  );
}

// ——— economic calendar: the coming days' events (entered in the admin panel), grouped by day ———
type Ev = { id: number; at: string; country: string; title: string; importance: number; actual: string | null; forecast: string | null; previous: string | null; note: string | null };
const FLAG: Record<string, string> = { IR: "🇮🇷", US: "🇺🇸", EU: "🇪🇺", CN: "🇨🇳", GB: "🇬🇧", JP: "🇯🇵", DE: "🇩🇪" };
export function CalendarPanel() {
  const [imp, setImp] = useState(1); const [items, setItems] = useState<Ev[] | null>(null);
  useEffect(() => { setItems(null); fetch(`/api/calendar?days=10&importance=${imp}`).then((r) => (r.ok ? r.json() : null)).then((j) => setItems(j?.items ?? [])).catch(() => setItems([])); }, [imp]);
  const day = (iso: string) => new Date(iso).toLocaleDateString("fa-IR", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Tehran" });
  const groups: [string, Ev[]][] = []; for (const e of items ?? []) { const d = day(e.at); const g = groups.find((x) => x[0] === d); if (g) g[1].push(e); else groups.push([d, [e]]); }
  const now = Date.now();
  return (
    <div className="spn">
      <div className="spn-h"><Icon n="calendar" size={15} /><b>تقویم اقتصادی</b><a className="muted" style={{ fontSize: 11 }} href="/calendar">تقویم کامل</a></div>
      <div className="spn-chips">{[[1, "همه"], [2, "متوسط و مهم"], [3, "فقط مهم"]].map(([k, fa]) => <button key={k} className={imp === k ? "on" : ""} onClick={() => setImp(k as number)}>{fa}</button>)}</div>
      {!items && <div className="spn-skel">{Array.from({ length: 5 }, (_, i) => <i key={i} />)}</div>}
      {items?.length === 0 && <p className="muted spn-tip">رویدادی در روزهای پیش رو ثبت نشده است.</p>}
      {groups.map(([d, evs]) => <div key={d}>
        <div className="spn-sub">{d}</div>
        {evs.map((e) => { const past = +new Date(e.at) < now;
          return <div key={e.id} className={`cal-ev ${past ? "past" : ""}`} title={e.note ?? undefined}>
            <span className="cal-t ltr">{new Date(e.at).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tehran" })}</span>
            <span className="cal-imp" aria-label={`اهمیت ${e.importance}`}>{[1, 2, 3].map((k) => <i key={k} className={k <= e.importance ? "on" : ""} />)}</span>
            <span className="cal-body"><span>{FLAG[e.country] ?? e.country} {e.title}</span>
              {(e.actual || e.forecast || e.previous) && <span className="cal-nums">{e.actual && <b>واقعی {e.actual}</b>}{e.forecast && <span>پیش‌بینی {e.forecast}</span>}{e.previous && <span>قبلی {e.previous}</span>}</span>}</span>
          </div>; })}
      </div>)}
    </div>
  );
}

// ——— financials of a Tehran Stock Exchange company: key figures from Codal, monthly sales, sector peers ———
type Fund = { symbol: string; price: number; figures: Record<string, number | null> | null; monthly: { period: string; sales: number }[]; peers: { c: string; s: string; n: string; close: number; cp: number; pe: number | null }[]; sectorPE: number | null; error?: string };
const big = (toman: number | null | undefined) => { if (toman == null || !Number.isFinite(toman)) return "—"; const a = Math.abs(toman);
  return a >= 1e12 ? `${num(toman / 1e12, 1)} هزار میلیارد` : a >= 1e9 ? `${num(toman / 1e9, 1)} میلیارد` : a >= 1e6 ? `${num(toman / 1e6, 1)} میلیون` : num(toman, 0); };
export function FinancialsPanel({ code, onPick }: { code: string | null; onPick: (insCode: string) => void }) {
  const [d, setD] = useState<Fund | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!code) return; setD(null); setErr(null); fetch(`/api/tse/fundamental/${code}`).then(async (r) => { const j = await r.json(); if (r.ok) setD(j); else setErr(j.error ?? "در دسترس نیست"); }).catch(() => setErr("در دسترس نیست")); }, [code]);
  if (!code) return <div className="spn"><div className="spn-h"><Icon n="data" size={15} /><b>صورت‌های مالی</b></div><p className="muted spn-tip">صورت‌های مالی فقط برای سهام بورس و فرابورس تهران نمایش داده می‌شود.</p></div>;
  const f = d?.figures; const ms = d?.monthly ?? []; const mx = Math.max(1, ...ms.map((m) => m.sales));
  const pct = (v: number | null | undefined) => (v == null ? "—" : `${num(v, 1)}٪`);
  return (
    <div className="spn">
      <div className="spn-h"><Icon n="data" size={15} /><b>صورت‌های مالی</b><a className="muted" style={{ fontSize: 11 }} href={`/symbol/${code}`}>تابلو و جزئیات</a></div>
      {err && <p className="down spn-tip">{err}</p>}
      {!d && !err && <div className="spn-skel">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</div>}
      {d && !f && <p className="muted spn-tip">صورت مالی این نماد در کدال پیدا نشد.</p>}
      {f && <>
        <div className="spn-sub">آخرین صورت مالی {f.annualisedFrom ? `(${num(f.annualisedFrom, 0)} ماهه)` : ""}</div>
        <dl className="spn-dl">
          <div><dt>درآمد</dt><dd>{big(f.revenue)}</dd></div>
          <div><dt>سود خالص</dt><dd className={(f.netProfit ?? 0) >= 0 ? "up" : "down"}>{big(f.netProfit)}</dd></div>
          <div><dt>سود هر سهم (EPS)</dt><dd>{num(f.eps ?? undefined, 0)} تومان</dd></div>
          <div><dt>حاشیه‌ی سود خالص</dt><dd>{pct(f.netMargin)}</dd></div>
          <div><dt>بازده حقوق صاحبان سهام</dt><dd>{pct(f.roe)}</dd></div>
          <div><dt>نسبت بدهی به حقوق</dt><dd>{num(f.debtToEquity ?? undefined)}</dd></div>
        </dl>
        <div className="spn-sub">ارزش‌گذاری</div>
        <dl className="spn-dl">
          <div><dt>P/E</dt><dd>{num(f.pe ?? undefined, 1)}{d.sectorPE ? <span className="muted" style={{ fontWeight: 400 }}> · گروه {num(d.sectorPE, 1)}</span> : null}</dd></div>
          <div><dt>P/S</dt><dd>{num(f.ps ?? undefined, 1)}</dd></div>
          <div><dt>P/B</dt><dd>{num(f.pb ?? undefined, 1)}</dd></div>
        </dl>
      </>}
      {ms.length > 0 && <>
        <div className="spn-sub">فروش ماهانه (میلیارد تومان)</div>
        <div className="fin-bars">{ms.map((m) => <div key={m.period} title={`${m.period}: ${num(m.sales / 1e4, 1)} میلیارد تومان`}><i style={{ height: `${Math.max(4, (m.sales / mx) * 100)}%` }} /><span>{m.period.slice(-5)}</span></div>)}</div>
      </>}
      {d && d.peers.length > 1 && <>
        <div className="spn-sub">هم‌گروه‌ها</div>
        {d.peers.slice(0, 8).map((p) => <div key={p.c} className={`spn-row ${p.c === code ? "on" : ""}`} onClick={() => onPick(p.c)}>
          <span className="spn-nm"><b>{p.s}</b></span><span className="muted">P/E {num(p.pe ?? undefined, 1)}</span><span className={`ltr ${p.cp >= 0 ? "up" : "down"}`}>{p.cp > 0 ? "+" : ""}{num(p.cp)}٪</span>
        </div>)}
      </>}
      <p className="muted spn-tip">ارقام از گزارش‌های کدال است و نسبت‌ها از دوره‌ی گزارش به سالانه تبدیل شده‌اند.</p>
    </div>
  );
}
