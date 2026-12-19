"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { METRICS, PRESETS, isGroup, type Cond, type Group, type Metric } from "@/lib/screener/eval";
import { MARKET_FA } from "@/lib/market/instruments";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtDateTime } from "@/lib/fmt";

type Row = { symbol: string; nameFa: string; market: keyof typeof MARKET_FA; m: Partial<Record<Metric, number>>; board?: string };
const MKTS = ["crypto", "gold", "fx", "metal", "stock"] as const;
const ALL_COLS: Metric[] = ["price", "chg1d", "chg7d", "chg30d", "rsi14", "distSma50", "distSma200", "volRatio", "fromHigh52", "bubble", "pe", "valueB", "netInflowB", "buyerPower", "indBuyShare"];
const SHORT: Partial<Record<Metric, string>> = { pe: "P/E", valueB: "ارزش (میلیارد)", netInflowB: "ورود حقیقی (میلیارد)", buyerPower: "قدرت خریدار", indBuyShare: "سهم خرید حقیقی" };
const newCond = (): Cond => ({ metric: "chg7d", op: ">", value: 0 });

function GroupEditor({ g, onChange, onRemove, depth }: { g: Group; onChange: (g: Group) => void; onRemove?: () => void; depth: number }) {
  const set = (i: number, x: Cond | Group) => onChange({ ...g, items: g.items.map((y, j) => (j === i ? x : y)) });
  const del = (i: number) => onChange({ ...g, items: g.items.filter((_, j) => j !== i) });
  return (
    <div style={{ border: depth ? "1px dashed var(--border)" : 0, borderRadius: 8, padding: depth ? 10 : 0, marginTop: depth ? 8 : 0 }}>
      <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8, fontSize: 13 }}>
        <span className="muted">نمادهایی که</span>
        <select className="inp" value={g.op} onChange={(e) => onChange({ ...g, op: e.target.value as Group["op"] })}><option value="and">همه‌ی</option><option value="or">دست‌کم یکی از</option></select>
        <span className="muted">شرط‌های زیر را دارند</span>
        {onRemove && <button className="muted" style={{ marginInlineStart: "auto" }} onClick={onRemove}>حذف گروه</button>}
      </div>
      {g.items.map((x, i) => isGroup(x) ? <GroupEditor key={i} g={x} depth={depth + 1} onChange={(y) => set(i, y)} onRemove={() => del(i)} /> : (
        <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
          <select className="inp" value={x.metric} onChange={(e) => set(i, { ...x, metric: e.target.value as Metric })}>{(Object.keys(METRICS) as Metric[]).map((k) => <option key={k} value={k}>{METRICS[k].fa}</option>)}</select>
          <select className="inp" value={x.op} onChange={(e) => set(i, { ...x, op: e.target.value as Cond["op"] })}><option value=">">بیشتر از</option><option value="<">کمتر از</option></select>
          <input className="inp" dir="ltr" style={{ width: 110 }} type="number" step="any" value={x.value} onChange={(e) => set(i, { ...x, value: Number(e.target.value) })} />
          <span className="muted" style={{ alignSelf: "center", minWidth: 14 }}>{METRICS[x.metric].unit}</span>
          <button className="muted" onClick={() => del(i)} aria-label="حذف شرط">×</button>
        </div>))}
      <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
        <button className="btn" onClick={() => onChange({ ...g, items: [...g.items, newCond()] })}>+ شرط</button>
        {depth < 2 && <button className="btn" onClick={() => onChange({ ...g, items: [...g.items, { op: "or", items: [newCond()] }] })}>+ گروه</button>}
      </div>
    </div>
  );
}

export default function Screener() {
  const p = usePrefs();
  const [group, setGroup] = useState<Group>(PRESETS[2].group);
  const [markets, setMarkets] = useState<string[]>([]);
  const [res, setRes] = useState<{ rows: Row[]; total: number; asOf: number; maxConditions: number } | null>(null);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<{ k: Metric; desc: boolean }>({ k: "chg7d", desc: true });
  const saved = useJson<{ id: string; name: string; definition: { group: Group; markets: string[] } }[]>("/api/screener/saved");

  const run = async (g = group, m = markets) => {
    setBusy(true); setErr(null);
    const r = await fetch("/api/screener", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ group: g, markets: m }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) { setErr(j.error); return; } setRes(j);
  };
  useEffect(() => { run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const COLS = useMemo(() => ALL_COLS.filter((k) => !res || res.rows.some((r) => r.m[k] != null)), [res]);
  const rows = useMemo(() => [...(res?.rows ?? [])].sort((a, b) => ((a.m[sort.k] ?? -Infinity) - (b.m[sort.k] ?? -Infinity)) * (sort.desc ? -1 : 1)), [res, sort]);
  const save = async () => {
    const name = prompt("نام این فیلتر:"); if (!name) return;
    const r = await fetch("/api/screener/saved", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, definition: { group, markets } }) });
    if (!r.ok) setErr((await r.json()).error); else saved.reload();
  };
  const fmtM = (k: Metric, v?: number) => v == null ? "—" : fmtNum(v, p, k === "price" ? undefined : k === "volRatio" ? 2 : 1) + (METRICS[k].unit === "٪" ? "٪" : METRICS[k].unit === "×" ? "×" : "");

  return (
    <>
      <h1 className="page-title">فیلتر بازار</h1>
      <p className="page-sub">شرط‌ها را بچینید؛ محاسبه روی سرور و روی کندل‌های روزانه‌ی همه‌ی بازارها انجام می‌شود.</p>
      <div className="grid" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(220px, 1fr)", alignItems: "start" }}>
        <div className="panel">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
            <span className="muted" style={{ fontSize: 13, alignSelf: "center" }}>بازار:</span>
            {MKTS.map((m) => <button key={m} className={`pill`} style={markets.includes(m) ? { background: "var(--accent)", color: "#fff" } : undefined}
              onClick={() => setMarkets(markets.includes(m) ? markets.filter((x) => x !== m) : [...markets, m])}>{MARKET_FA[m]}</button>)}
            {!markets.length && <span className="muted" style={{ fontSize: 12, alignSelf: "center" }}>(همه)</span>}
          </div>
          <GroupEditor g={group} onChange={setGroup} depth={0} />
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button className="btn primary-b" disabled={busy} onClick={() => run()}>{busy ? "…" : "اجرای فیلتر"}</button>
            <button className="btn" onClick={save}>ذخیره</button>
          </div>
          {err && <div className="err" style={{ marginTop: 10 }}>{err} {err.includes("اشتراک") && <Link href="/pricing">ارتقا</Link>}</div>}
        </div>
        <div className="panel">
          <h2>فیلترهای آماده</h2>
          {PRESETS.map((x) => <button key={x.id} className="btn" style={{ display: "block", width: "100%", textAlign: "start", marginBottom: 6, fontWeight: 400 }} onClick={() => { setGroup(x.group); run(x.group); }}>{x.fa}</button>)}
          {!!saved.data?.length && <><h2 style={{ marginTop: 14 }}>ذخیره‌شده‌ها</h2>{saved.data.map((s) => (
            <div key={s.id} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
              <button className="btn" style={{ flex: 1, textAlign: "start", fontWeight: 400 }} onClick={() => { setGroup(s.definition.group); setMarkets(s.definition.markets); run(s.definition.group, s.definition.markets); }}>{s.name}</button>
              <button className="muted" onClick={async () => { await fetch(`/api/screener/saved?id=${s.id}`, { method: "DELETE" }); saved.reload(); }}>×</button>
            </div>))}</>}
        </div>
      </div>
      <div className="panel scroll-x" style={{ marginTop: 16 }}>
        <h2>نتیجه: {fmtNum(res?.total ?? 0, p, 0)} نماد{res && res.total > res.rows.length && <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}> (نمایش {fmtNum(res.rows.length, p, 0)} نماد پرمعامله‌تر)</span>} {res && <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>· {fmtDateTime(res.asOf, p)}</span>}</h2>
        <table className="t">
          <thead><tr><th>نماد</th>{COLS.map((k) => <th key={k} className="num" style={{ cursor: "pointer" }} onClick={() => setSort({ k, desc: sort.k === k ? !sort.desc : true })}>{SHORT[k] ?? METRICS[k].fa}{sort.k === k ? (sort.desc ? " ▼" : " ▲") : ""}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.symbol}><td>{r.board ? <><Link href={r.board}><b>{r.nameFa.split(" — ")[0]}</b></Link><div className="muted" style={{ fontSize: 11 }}>{r.nameFa.split(" — ")[1]}</div></> : <><Link href={`/chart/${r.symbol}`}><b className="ltr">{r.symbol}</b></Link><div className="muted" style={{ fontSize: 11 }}>{r.nameFa}</div></>}</td>
              {COLS.map((k) => <td key={k} className={`num ${k.startsWith("chg") ? ((r.m[k] ?? 0) >= 0 ? "up" : "down") : ""}`}>{fmtM(k, r.m[k])}</td>)}</tr>))}
            {res && !rows.length && <tr><td colSpan={COLS.length + 1} className="muted">نمادی با این شرط‌ها پیدا نشد.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
