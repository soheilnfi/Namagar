"use client";
import { askText, askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { Icon } from "@/components/icons";
import SymbolIcon from "@/components/SymbolIcon";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { METRICS, PRESETS, CATEGORIES, isGroup, type Cond, type Group, type Metric } from "@/lib/screener/eval";
import { TSE_VARS } from "@/lib/screener/code";
import { MARKET_FA } from "@/lib/market/instruments";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtDateTime } from "@/lib/fmt";

type Row = { symbol: string; nameFa: string; market: keyof typeof MARKET_FA; m: Partial<Record<Metric, number>>; board?: string };
const MKTS = ["crypto", "gold", "fx", "metal", "commodity", "stock"] as const;
const ALL_COLS: Metric[] = ["price", "chg1d", "chg7d", "chg30d", "rsi14", "distSma50", "distSma200", "volRatio", "fromHigh52", "bubble", "pe", "pb", "ps", "roe", "netMargin", "debtEquity", "valueB", "netInflowB", "buyerPower", "indBuyShare"];
const SHORT: Partial<Record<Metric, string>> = { pe: "P/E", valueB: "ارزش (میلیارد)", netInflowB: "ورود حقیقی (میلیارد)", buyerPower: "قدرت خریدار", indBuyShare: "سهم خرید حقیقی", pb: "P/B", ps: "P/S", roe: "ROE", netMargin: "حاشیه‌ی سود خالص", debtEquity: "بدهی به حقوق مالکانه" };
const newCond = (): Cond => ({ metric: "chg7d", op: ">", value: 0 });

function GroupEditor({ g, onChange, onRemove, depth }: { g: Group; onChange: (g: Group) => void; onRemove?: () => void; depth: number }) {
  const set = (i: number, x: Cond | Group) => onChange({ ...g, items: g.items.map((y, j) => (j === i ? x : y)) });
  const del = (i: number) => onChange({ ...g, items: g.items.filter((_, j) => j !== i) });
  return (
    <div style={{ border: depth ? "1px dashed var(--border)" : 0, borderRadius: 8, padding: depth ? 10 : 0, marginTop: depth ? 8 : 0 }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8, fontSize: 13 }}>
        <span className="muted">نمادهایی که</span>
        <Select className="inp" value={g.op} onChange={(e) => onChange({ ...g, op: e.target.value as Group["op"] })}><option value="and">همه‌ی</option><option value="or">دست‌کم یکی از</option></Select>
        <span className="muted">شرط‌های زیر را دارند</span>
        {onRemove && <button className="muted" style={{ marginInlineStart: "auto" }} onClick={onRemove}>حذف گروه</button>}
      </div>
      {g.items.map((x, i) => isGroup(x) ? <GroupEditor key={i} g={x} depth={depth + 1} onChange={(y) => set(i, y)} onRemove={() => del(i)} /> : (
        <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
          <Select className="inp" value={x.metric} onChange={(e) => set(i, { ...x, metric: e.target.value as Metric })}>{(Object.keys(METRICS) as Metric[]).map((k) => <option key={k} value={k}>{METRICS[k].fa}</option>)}</Select>
          <Select className="inp" value={x.op} onChange={(e) => set(i, { ...x, op: e.target.value as Cond["op"] })}><option value=">">بیشتر از</option><option value="<">کمتر از</option></Select>
          <input className="inp" dir="ltr" style={{ width: 110 }} type="number" step="any" value={x.value} onChange={(e) => set(i, { ...x, value: Number(e.target.value) })} />
          <span className="muted" style={{ alignSelf: "center", minWidth: 14 }}>{METRICS[x.metric].unit}</span>
          <button className="muted" onClick={() => del(i)} aria-label="حذف شرط"><Icon n="close" size={13} /></button>
        </div>))}
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        <button className="btn" onClick={() => onChange({ ...g, items: [...g.items, newCond()] })}>+ شرط</button>
        {depth < 2 && <button className="btn" onClick={() => onChange({ ...g, items: [...g.items, { op: "or", items: [newCond()] }] })}>+ گروه</button>}
      </div>
    </div>
  );
}

type Saved = { id: string; name: string; definition: { group: Group; markets: string[]; code?: string }; visibility: "private" | "link" | "public"; share_token: string | null; description: string; category: string | null; copies: number };
type Shared = { id: string; name: string; definition: Saved["definition"]; description: string; category: string | null; copies: number; token: string; author: string; handle: string | null; rating: number | null; votes: number; comments: number | { id: number; body: string; created_at: string; author: string }[]; myStars?: number | null };
type Hist = { rows: (Row & { fwd: (number | null)[] })[]; stats: { h: number; n: number; avg: number | null; win: number | null }[]; tested: number; boardDay: string | null };
const post = (url: string, body: unknown, method = "POST") => fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export default function Screener() {
  const p = usePrefs();
  const [group, setGroup] = useState<Group>(PRESETS[2].group);
  const [code, setCode] = useState(""); const [mode, setMode] = useState<"visual" | "code">("visual"); const [help, setHelp] = useState(false);
  const [markets, setMarkets] = useState<string[]>([]);
  const [res, setRes] = useState<{ rows: Row[]; total: number; asOf: number; maxConditions: number } | null>(null);
  const [err, setErr] = useState<string | null>(null); const [info, setInfo] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<{ k: Metric; desc: boolean }>({ k: "chg7d", desc: true });
  const [side, setSide] = useState<"presets" | "saved" | "library">("presets");
  const [current, setCurrent] = useState<string | null>(null); // id of the loaded saved filter
  const [shared, setShared] = useState<Shared | null>(null);
  const [hist, setHist] = useState<{ date: string; h: string; out: Hist | null; busy: boolean }>({ date: "", h: "5,20", out: null, busy: false });
  const saved = useJson<Saved[]>("/api/screener/saved");
  const [libQ, setLibQ] = useState({ q: "", category: "", sort: "rating" });
  const library = useJson<Shared[]>(side === "library" ? `/api/screener/shared?sort=${libQ.sort}${libQ.category ? `&category=${libQ.category}` : ""}${libQ.q ? `&q=${encodeURIComponent(libQ.q)}` : ""}` : null);
  const def = (g = group, m = markets, c = code) => ({ group: g, markets: m, code: c.trim() || undefined });

  const run = async (g = group, m = markets, c = code) => {
    setBusy(true); setErr(null); setInfo(null);
    const r = await post("/api/screener", def(g, m, c)); const j = await r.json(); setBusy(false);
    if (!r.ok) { setErr(j.error); return; } setRes(j);
  };
  const load = (d: Saved["definition"], id: string | null = null) => { setGroup(d.group); setMarkets(d.markets); setCode(d.code ?? ""); if (d.code) setMode("code"); setCurrent(id); run(d.group, d.markets, d.code ?? ""); };
  const openShared = async (token: string) => {
    const r = await fetch(`/api/screener/shared?token=${encodeURIComponent(token)}`); const j = await r.json();
    if (!r.ok) { setErr(j.error); return; } setShared(j); load(j.definition);
  };
  useEffect(() => { const t = new URLSearchParams(location.search).get("s"); if (t) openShared(t); else run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const COLS = useMemo(() => ALL_COLS.filter((k) => !res || res.rows.some((r) => r.m[k] != null)), [res]);
  const rows = useMemo(() => [...(res?.rows ?? [])].sort((a, b) => ((a.m[sort.k] ?? -Infinity) - (b.m[sort.k] ?? -Infinity)) * (sort.desc ? -1 : 1)), [res, sort]);
  const save = async () => {
    if (current && (await askYes("این تغییرات روی فیلتر فعلی ذخیره شود؟", { ok: "ذخیره روی همین", cancel: "فیلتر تازه" }))) {
      const r = await post("/api/screener/saved", { id: current, definition: def() }, "PATCH"); if (!r.ok) setErr((await r.json()).error); else { setInfo("ذخیره شد"); saved.reload(); } return;
    }
    const name = await askText("نام این فیلتر:"); if (!name) return;
    const r = await post("/api/screener/saved", { name, definition: def() }); const j = await r.json();
    if (!r.ok) setErr(j.error); else { setCurrent(j.id); setInfo("ذخیره شد"); saved.reload(); setSide("saved"); }
  };
  const fmtM = (k: Metric, v?: number) => v == null ? "—" : fmtNum(v, p, k === "price" ? undefined : k === "volRatio" || k === "pb" || k === "ps" || k === "debtEquity" ? 2 : 1) + (METRICS[k].unit === "٪" ? "٪" : METRICS[k].unit === "×" ? "×" : "");
  const csv = () => {
    const esc = (x: string) => (/^[=+\-@\t\r]/.test(x) ? `'${x}` : x).replace(/"/g, '""');
    const lines = [["symbol", "name", ...COLS.map((k) => METRICS[k].fa)], ...rows.map((r) => [r.symbol, r.nameFa, ...COLS.map((k) => (r.m[k] == null ? "" : String(+r.m[k]!.toFixed(4))))])];
    const blob = new Blob(["﻿" + lines.map((l) => l.map((x) => `"${esc(x)}"`).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `namagar-screener-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };
  const toWatchlist = async () => {
    const name = await askText("نام واچ‌لیست تازه:", "نتیجه‌ی فیلتر"); if (!name) return;
    const r = await post("/api/watchlists", { name: name.slice(0, 40), items: rows.slice(0, 300).map((x) => ({ symbol: x.symbol })) }, "PUT");
    if (!r.ok) setErr((await r.json()).error ?? "ساخت واچ‌لیست نشد"); else setInfo(`واچ‌لیست «${name}» با ${fmtNum(Math.min(rows.length, 300), p, 0)} نماد ساخته شد`);
  };
  const runHist = async () => {
    if (!hist.date) return setErr("تاریخ را انتخاب کنید");
    const horizons = hist.h.split(/[,،\s]+/).map(Number).filter((x) => x > 0).slice(0, 4);
    setHist({ ...hist, busy: true }); setErr(null);
    const r = await post("/api/screener/history", { ...def(), date: hist.date, horizons }); const j = await r.json();
    setHist((h) => ({ ...h, busy: false, out: r.ok ? j : null })); if (!r.ok) setErr(j.error);
  };
  const share = async (s: Saved, visibility: Saved["visibility"]) => {
    let description = s.description; let category = s.category;
    if (visibility === "public") { const text = await askText("توضیح کوتاه برای کتابخانه‌ی عمومی", s.description, { multiline: true, max: 300, empty: true, ok: "ادامه" }); if (text == null) return; const cat = await askText("دسته‌ی این فیلتر", s.category ?? "other", { options: Object.entries(CATEGORIES), ok: "انتشار" }); if (cat == null) return; description = text; category = cat; if (!CATEGORIES[category]) category = "other"; }
    const r = await post("/api/screener/saved", { id: s.id, visibility, description, category }, "PATCH"); const j = await r.json();
    if (!r.ok) return setErr(j.error);
    if (j.share_token) { const url = `${location.origin}/screener?s=${j.share_token}`; await navigator.clipboard?.writeText(url).catch(() => 0); setInfo(`لینک کپی شد: ${url}`); } else setInfo("اشتراک‌گذاری خاموش شد");
    saved.reload();
  };
  const sharedAct = async (body: object, ok: string) => { const r = await post("/api/screener/shared", body); const j = await r.json(); if (!r.ok) return setErr(j.error); setInfo(ok); if (shared) openShared(shared.token); saved.reload(); };

  return (
    <>
      <h1 className="page-title">فیلتر بازار</h1>
      <p className="page-sub">شرط‌ها را بچینید یا فیلتر را با کد بنویسید؛ محاسبه روی سرور و روی همه‌ی بازارها انجام می‌شود.</p>
      {shared && <SharedBox s={shared} p={p} onCopy={() => sharedAct({ act: "copy", token: shared.token }, "در فیلترهای شما کپی شد")} onRate={(n) => sharedAct({ act: "rate", token: shared.token, stars: n }, "امتیاز ثبت شد")}
        onComment={(b) => sharedAct({ act: "comment", token: shared.token, body: b }, "نظر ثبت شد")} onClose={() => { setShared(null); history.replaceState(null, "", "/screener"); }} />}
      <div className="grid" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(240px, 1fr)", alignItems: "start" }}>
        <div className="panel">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
            <span className="muted" style={{ fontSize: 13, alignSelf: "center" }}>بازار:</span>
            {MKTS.map((m) => <button key={m} className={`pill`} style={markets.includes(m) ? { background: "var(--accent)", color: "#fff" } : undefined}
              onClick={() => setMarkets(markets.includes(m) ? markets.filter((x) => x !== m) : [...markets, m])}>{MARKET_FA[m]}</button>)}
            {!markets.length && <span className="muted" style={{ fontSize: 12, alignSelf: "center" }}>(همه)</span>}
            <span style={{ flex: 1 }} />
            <div className="segbar"><button className={mode === "visual" ? "on" : ""} onClick={() => setMode("visual")}>ساخت بصری</button><button className={mode === "code" ? "on" : ""} onClick={() => setMode("code")}>کد{code.trim() && mode !== "code" ? " •" : ""}</button></div>
          </div>
          {mode === "visual" ? <GroupEditor g={group} onChange={setGroup} depth={0} /> : <>
            <textarea className="inp" dir="ltr" spellCheck={false} rows={6} style={{ width: "100%", fontFamily: "monospace", fontSize: 13 }} value={code} onChange={(e) => setCode(e.target.value)}
              placeholder={"rsi14 < 35 and volRatio > 1.5\n// یا به سبک فیلترهای تابلوی بورس:\n(pl)>(py) && (ct.Buy_I_Volume)>(ct.Sell_I_Volume)"} />
            <div style={{ fontSize: 12, marginTop: 4 }} className="muted">کد همراه با شرط‌های بصری اجرا می‌شود (هر دو باید برقرار باشند). <button style={{ color: "var(--accent)" }} onClick={() => setHelp(!help)}>{help ? "بستن راهنما" : "متغیرها و راهنما"}</button></div>
            {help && <div style={{ fontSize: 12, marginTop: 8, maxHeight: 260, overflow: "auto", border: "1px solid var(--border)", borderRadius: 8, padding: 10 }}>
              <p>عملگرها: <code dir="ltr">{"+ - * / % > < >= <= == != && || ! and or not"}</code> · توابع: <code dir="ltr">abs min max round sqrt between(x,a,b)</code> · نام ناشناخته خطا می‌دهد و مقدار ناموجود شرط را نادرست می‌کند. سازگاری با فیلترهای تابلوی بورس کامل نیست (آرایه‌های تاریخچه مثل <code dir="ltr">[ih]</code> پشتیبانی نمی‌شوند).</p>
              <p>سنجه‌های بنیادی (<code dir="ltr">pb ps roe roa netMargin opMargin grossMargin debtEquity</code>) از آخرین صورت مالی منتشرشده‌ی هر شرکت در کدال حساب می‌شوند: سود و فروش دوره‌های میان‌دوره‌ای به نسبت ماه‌ها سالانه شده و حقوق مالکانه و دارایی، مانده‌ی پایان دوره است. بانک‌ها، بیمه‌ها و شرکت‌هایی که صورت مالی‌شان هنوز خوانده نشده این سنجه‌ها را ندارند. در اجرای تاریخی فقط صورتی به کار می‌رود که تا آن روز منتشر شده بود.</p>
              <table className="t"><tbody>{(Object.keys(METRICS) as Metric[]).map((k) => <tr key={k}><td dir="ltr"><code>{k}</code></td><td>{METRICS[k].fa}</td></tr>)}
                {Object.entries(TSE_VARS).map(([k, v]) => <tr key={k}><td dir="ltr"><code>{k}</code></td><td>{v}</td></tr>)}</tbody></table>
            </div>}
          </>}
          <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            <button className="btn primary-b" disabled={busy} onClick={() => run()}>{busy ? "…" : "اجرای فیلتر"}</button>
            <button className="btn" onClick={save}>ذخیره</button>
            {current && <Link className="btn" href={`/alerts?screener=${current}`} title="وقتی نمادی وارد یا خارج نتیجه شد خبرتان می‌کنیم"><Icon n="bell" size={15} /> هشدار ورود و خروج</Link>}
          </div>
          {err && <div className="err" style={{ marginTop: 10 }}>{err} {err.includes("اشتراک") && <Link href="/pricing">ارتقا</Link>}</div>}
          {info && <div className="up" style={{ marginTop: 10, fontSize: 13, wordBreak: "break-all" }}>{info}</div>}
        </div>
        <div className="panel">
          <div className="segbar" style={{ marginBottom: 10 }}>{([["presets", "آماده"], ["saved", "ذخیره‌شده"], ["library", "کتابخانه"]] as const).map(([k, v]) => <button key={k} className={side === k ? "on" : ""} onClick={() => setSide(k)}>{v}</button>)}</div>
          {side === "presets" && Object.entries(CATEGORIES).map(([c, fa]) => { const xs = PRESETS.filter((x) => x.cat === c); if (!xs.length && c !== "options") return null; return <div key={c}>
            <div className="muted" style={{ fontSize: 12, margin: "8px 0 4px" }}>{fa}</div>
            {c === "options" && <Link className="btn" style={{ display: "block", textAlign: "start", marginBottom: 6, fontWeight: 400 }} href="/options">اسکرینر آپشن (کاورد کال، برابری، اسپرد) <Icon n="left" size={14} /></Link>}
            {xs.map((x) => <button key={x.id} className="btn" style={{ display: "block", width: "100%", textAlign: "start", marginBottom: 6, fontWeight: 400, height: "auto", minHeight: 34, whiteSpace: "normal", padding: "6px 12px" }} onClick={() => load({ group: x.group, markets: [], code: x.code })}>{x.fa}</button>)}
          </div>; })}
          {side === "saved" && (saved.data?.length ? saved.data.map((s) => (
            <div key={s.id} style={{ borderBottom: "1px solid var(--border)", padding: "6px 0" }}>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="btn" style={{ flex: 1, textAlign: "start", fontWeight: current === s.id ? 700 : 400 }} onClick={() => load(s.definition, s.id)}>{s.name}</button>
                <button className="muted" onClick={async () => { if (!(await askYes("حذف شود؟"))) return; await fetch(`/api/screener/saved?id=${s.id}`, { method: "DELETE" }); if (current === s.id) setCurrent(null); saved.reload(); }}><Icon n="close" size={13} /></button>
              </div>
              <div style={{ display: "flex", gap: 4, fontSize: 12, marginTop: 4, alignItems: "center", flexWrap: "wrap" }}>
                <span className="muted">اشتراک:</span>
                {(["private", "link", "public"] as const).map((v) => <button key={v} className="pill" style={s.visibility === v ? { background: "var(--accent)", color: "#fff" } : undefined} onClick={() => share(s, v)}>{v === "private" ? "خصوصی" : v === "link" ? "با لینک" : "عمومی"}</button>)}
                {s.copies > 0 && <span className="muted">· {fmtNum(s.copies, p, 0)} کپی</span>}
              </div>
            </div>)) : <p className="muted">فیلتری ذخیره نکرده‌اید.</p>)}
          {side === "library" && <>
            <input className="inp" placeholder="جستجو در فیلترهای عمومی" value={libQ.q} onChange={(e) => setLibQ({ ...libQ, q: e.target.value })} style={{ width: "100%", marginBottom: 6 }} />
            <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
              <Select className="inp" value={libQ.category} onChange={(e) => setLibQ({ ...libQ, category: e.target.value })}><option value="">همه‌ی دسته‌ها</option>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
              <Select className="inp" value={libQ.sort} onChange={(e) => setLibQ({ ...libQ, sort: e.target.value })}><option value="rating">بیشترین امتیاز</option><option value="copies">بیشترین کپی</option><option value="new">تازه‌ترین</option></Select>
            </div>
            {library.data?.length ? library.data.map((s) => <button key={s.id} className="btn" style={{ display: "block", width: "100%", textAlign: "start", marginBottom: 6, fontWeight: 400, height: "auto", padding: "6px 12px", whiteSpace: "normal" }} onClick={() => { history.replaceState(null, "", `/screener?s=${s.token}`); openShared(s.token); }}>
              <b>{s.name}</b><div className="muted" style={{ fontSize: 11 }}>{s.author}{s.rating ? ` · ★ ${fmtNum(s.rating, p, 1)} (${fmtNum(s.votes, p, 0)})` : ""} · {fmtNum(s.copies, p, 0)} کپی{s.category ? ` · ${CATEGORIES[s.category] ?? ""}` : ""}</div></button>) : <p className="muted">فیلتر عمومی‌ای پیدا نشد.</p>}
          </>}
        </div>
      </div>
      <div className="panel scroll-x" style={{ marginTop: 16 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <h2 style={{ margin: 0 }}>نتیجه: {fmtNum(res?.total ?? 0, p, 0)} نماد{res && res.total > res.rows.length && <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}> (نمایش {fmtNum(res.rows.length, p, 0)} نماد پرمعامله‌تر)</span>}</h2>
          <span style={{ flex: 1 }} />
          {res && <span className="muted" style={{ fontSize: 12 }}>به‌روز: {fmtDateTime(res.asOf, p)}</span>}
          <button className="btn" disabled={!rows.length} onClick={csv}>خروجی CSV</button>
          <button className="btn" disabled={!rows.length} onClick={toWatchlist}>افزودن به واچ‌لیست</button>
        </div>
        <table className="t">
          <thead><tr><th>نماد</th>{COLS.map((k) => <th key={k} className="num" style={{ cursor: "pointer" }} onClick={() => setSort({ k, desc: sort.k === k ? !sort.desc : true })}>{SHORT[k] ?? METRICS[k].fa}{sort.k === k ? (sort.desc ? " ▼" : " ▲") : ""}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.symbol}><td><SymCell r={r} /></td>
              {COLS.map((k) => <td key={k} className={`num ${k.startsWith("chg") ? ((r.m[k] ?? 0) >= 0 ? "up" : "down") : ""}`}>{fmtM(k, r.m[k])}</td>)}</tr>))}
            {res && !rows.length && <tr><td colSpan={COLS.length + 1} className="muted">نمادی با این شرط‌ها پیدا نشد.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="panel scroll-x" style={{ marginTop: 16 }}>
        <h2>اجرای تاریخی</h2>
        <p className="muted" style={{ fontSize: 12 }}>همین فیلتر روی یک روز گذشته اجرا می‌شود و بازده نمادهای خروجی چند روز بعد را نشان می‌دهد. سهام بورس روی تابلوی بایگانی‌شده‌ی همان روز (حقیقی و حقوقی، ارزش معاملات، P/E و صف) سنجیده می‌شوند؛ برای روزهایی که بایگانی به آن‌ها نمی‌رسد فقط نمادهای دارای کندل روزانه بررسی می‌شوند. صف روزهای پیش از شروع بایگانی در دسترس نیست.</p>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <label className="field" style={{ margin: 0 }}>تاریخ (میلادی)<input className="inp" type="date" dir="ltr" value={hist.date} max={new Date(Date.now() - 864e5).toISOString().slice(0, 10)} onChange={(e) => setHist({ ...hist, date: e.target.value })} /></label>
          <label className="field" style={{ margin: 0 }}>بازده پس از (روز)<input className="inp" dir="ltr" value={hist.h} onChange={(e) => setHist({ ...hist, h: e.target.value })} style={{ width: 120 }} /></label>
          <button className="btn primary-b" style={{ alignSelf: "end" }} disabled={hist.busy} onClick={runHist}>{hist.busy ? "…" : "اجرا"}</button>
        </div>
        {hist.out && <>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", margin: "12px 0", fontSize: 13 }}>
            <span>{fmtNum(hist.out.rows.length, p, 0)} نماد از {fmtNum(hist.out.tested, p, 0)} نماد بررسی‌شده</span>
            <span className="muted">{hist.out.boardDay ? <>تابلوی بورس: روز <bdi>{hist.out.boardDay}</bdi></> : "تابلوی بورس برای این روز بایگانی نشده است"}</span>
            {hist.out.stats.map((s) => <span key={s.h}>پس از {fmtNum(s.h, p, 0)} روز: میانگین <b className={(s.avg ?? 0) >= 0 ? "up" : "down"}>{s.avg == null ? "—" : `${fmtNum(s.avg, p, 2)}٪`}</b> · برد {s.win == null ? "—" : `${fmtNum(s.win, p, 0)}٪`}</span>)}
          </div>
          <table className="t"><thead><tr><th>نماد</th><th className="num">قیمت آن روز</th>{hist.out.stats.map((s) => <th key={s.h} className="num">بازده {fmtNum(s.h, p, 0)} روز</th>)}</tr></thead>
            <tbody>{hist.out.rows.map((r) => <tr key={r.symbol}><td><SymCell r={r} /></td><td className="num">{fmtM("price", r.m.price)}</td>{r.fwd.map((x, j) => <td key={j} className={`num ${x == null ? "" : x >= 0 ? "up" : "down"}`}>{x == null ? "—" : `${fmtNum(x, p, 2)}٪`}</td>)}</tr>)}
              {!hist.out.rows.length && <tr><td colSpan={2 + hist.out.stats.length} className="muted">آن روز نمادی در فیلتر نبود.</td></tr>}</tbody></table>
        </>}
      </div>
    </>
  );
}
function SymCell({ r }: { r: Row }) {
  return <span className="sym-cell"><SymbolIcon symbol={r.symbol} name={r.nameFa} market={r.market} size={26} /><span>{r.board ? <><Link href={r.board}><b>{r.nameFa.split(" — ")[0]}</b></Link><div className="muted" style={{ fontSize: 11 }}>{r.nameFa.split(" — ")[1]}</div></>
    : <><Link href={`/symbols/${r.symbol}`}><b>{r.nameFa}</b></Link><div className="muted" style={{ fontSize: 11 }}>{MARKET_FA[r.market]}</div></>}</span></span>;
}
function SharedBox({ s, p, onCopy, onRate, onComment, onClose }: { s: Shared; p: ReturnType<typeof usePrefs>; onCopy: () => void; onRate: (n: number) => void; onComment: (b: string) => void; onClose: () => void }) {
  const [c, setC] = useState("");
  const list = Array.isArray(s.comments) ? s.comments : [];
  return (
    <div className="panel" style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <h2 style={{ margin: 0 }}>{s.name}</h2><span className="muted" style={{ fontSize: 12 }}>از {s.handle ? <Link href={`/u/${s.handle}`}>{s.author}</Link> : s.author}{s.category ? ` · ${CATEGORIES[s.category] ?? ""}` : ""} · {fmtNum(s.copies, p, 0)} کپی</span>
        <span style={{ flex: 1 }} />
        <span title="امتیاز شما">{[1, 2, 3, 4, 5].map((n) => <button key={n} onClick={() => onRate(n)} style={{ color: n <= (s.myStars ?? 0) ? "var(--accent)" : "var(--muted)", fontSize: 18 }} aria-label={`${n} ستاره`}><Icon n="star" size={18} /></button>)}</span>
        <span className="muted" style={{ fontSize: 12 }}>{s.rating ? `${fmtNum(s.rating, p, 1)} از ${fmtNum(s.votes, p, 0)} رأی` : "بدون رأی"}</span>
        <button className="btn primary-b" onClick={onCopy}>کپی در فیلترهای من</button><button className="muted" onClick={onClose}><Icon n="close" size={13} /></button>
      </div>
      {s.description && <p style={{ whiteSpace: "pre-wrap", fontSize: 13 }}>{s.description}</p>}
      <details style={{ marginTop: 8 }}><summary style={{ cursor: "pointer", fontSize: 13 }}>نظرها ({fmtNum(list.length, p, 0)})</summary>
        <form style={{ display: "flex", gap: 6, margin: "8px 0" }} onSubmit={(e) => { e.preventDefault(); if (c.trim()) { onComment(c); setC(""); } }}><input className="inp" style={{ flex: 1 }} maxLength={1000} value={c} onChange={(e) => setC(e.target.value)} placeholder="نظر شما درباره‌ی این فیلتر" /><button className="btn">ثبت</button></form>
        {list.map((x) => <div key={x.id} style={{ fontSize: 13, padding: "6px 0", borderBottom: "1px solid var(--border)" }}><b>{x.author}</b> <span className="muted" style={{ fontSize: 11 }}>{fmtDateTime(new Date(x.created_at).getTime() / 1000, p)}</span><div style={{ whiteSpace: "pre-wrap" }}>{x.body}</div></div>)}
      </details>
    </div>
  );
}
