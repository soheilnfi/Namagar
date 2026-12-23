"use client";
import { askText } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChartEngine, DARK, LIGHT, OVERLAY_COLORS, type ChartType } from "@/lib/chart/engine";
import { TYPE_FA } from "@/lib/chart/transforms";
import { TIMEFRAMES, TF_SECONDS, tfAvailable, type Timeframe } from "@/lib/market/types";
import { DEFAULT_PREFS, fmtNum, fmtPct, fmtTime, normalizeFa, type Prefs } from "@/lib/fmt";
import { Icon } from "../icons";

type Inst = { symbol: string; nameFa: string; timeframes?: Timeframe[] };
type Cell = { symbol: string; tf: Timeframe; type?: ChartType };
type Grid = "1" | "2" | "2v" | "3" | "4" | "6" | "8" | "9" | "12" | "16";
type Layout = { grid: Grid; sync: { symbol: boolean; tf: boolean; cross: boolean; time?: boolean }; cells: Cell[] };
const GRIDS: { g: Grid; n: number; cols: string; rows: string }[] = [
  { g: "1", n: 1, cols: "1fr", rows: "1fr" }, { g: "2", n: 2, cols: "1fr 1fr", rows: "1fr" }, { g: "2v", n: 2, cols: "1fr", rows: "1fr 1fr" },
  { g: "3", n: 3, cols: "2fr 1fr", rows: "1fr 1fr" }, { g: "4", n: 4, cols: "1fr 1fr", rows: "1fr 1fr" }, { g: "6", n: 6, cols: "repeat(3,1fr)", rows: "1fr 1fr" },
  { g: "8", n: 8, cols: "repeat(4,1fr)", rows: "1fr 1fr" }, { g: "9", n: 9, cols: "repeat(3,1fr)", rows: "repeat(3,1fr)" }, { g: "12", n: 12, cols: "repeat(4,1fr)", rows: "repeat(3,1fr)" },
  { g: "16", n: 16, cols: "repeat(4,1fr)", rows: "repeat(4,1fr)" },
];
const SEED = ["BTCUSDT", "ETHUSDT", "XAUUSD", "USDTIRT", "SOLUSDT", "BTCIRT", "XAUIRT", "BNBUSDT"];
const DEF: Layout = { grid: "4", sync: { symbol: false, tf: true, cross: true }, cells: SEED.map((symbol) => ({ symbol, tf: "1D" as Timeframe })) };

export default function MultiChart({ instruments, loggedIn }: { instruments: Inst[]; loggedIn: boolean }) {
  const [L, setL] = useState<Layout>(DEF); const [active, setActive] = useState(0); const [pick, setPick] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ name: string; data: Layout }[]>([]); const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const engines = useRef<(ChartEngine | null)[]>([]);
  useEffect(() => {
    try { const s = localStorage.getItem("ng.multi"); if (s) setL(JSON.parse(s)); setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem("ng.prefs") || "{}") }); } catch {}
    if (loggedIn) fetch("/api/chart/multi").then((r) => (r.ok ? r.json() : [])).then(setSaved).catch(() => {});
  }, [loggedIn]);
  useEffect(() => { document.documentElement.dataset.theme = prefs.theme; }, [prefs.theme]);
  const update = (l: Layout) => { setL(l); try { localStorage.setItem("ng.multi", JSON.stringify(l)); } catch {} };
  const grid = GRIDS.find((g) => g.g === L.grid)!;
  const cells = Array.from({ length: grid.n }, (_, i) => L.cells[i] ?? { symbol: SEED[i % SEED.length], tf: "1D" as Timeframe });
  const setCell = (i: number, c: Partial<Cell>) => {
    const next = cells.map((x, k) => (k === i ? { ...x, ...c } : { ...x, ...(c.symbol && L.sync.symbol ? { symbol: c.symbol } : {}), ...(c.tf && L.sync.tf ? { tf: c.tf } : {}) }));
    update({ ...L, cells: [...next, ...L.cells.slice(grid.n)] });
  };
  // date range sync: the chart being scrolled or zoomed moves the others to the same span
  const activeRef = useRef(active); activeRef.current = active;
  const onRange = useCallback((from: number, a: number, b: number) => { if (!L.sync.time || from !== activeRef.current) return; engines.current.forEach((e, k) => { if (k !== from) e?.setTimeRange(a, b); }); }, [L.sync.time]);
  const onCross = useCallback((from: number, t: number | null) => { if (!L.sync.cross) return; engines.current.forEach((e, k) => { if (k !== from) e?.setCrosshairTime(t); }); }, [L.sync.cross]);
  const saveAs = async () => { const name = await askText("نام این چیدمان:"); if (!name?.trim()) return; const r = await fetch("/api/chart/multi", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: name.trim(), data: { ...L, cells } }) }); if (r.ok) setSaved(await fetch("/api/chart/multi").then((x) => x.json())); };

  return (
    <div className="multi">
      <header className="topbar">
        <a className="brand" href="/market">نماگر</a>
        <span className="muted">چند چارت</span><span className="sep" />
        {GRIDS.map((g) => <button key={g.g} className={`tb-btn ${L.grid === g.g ? "on" : ""}`} onClick={() => update({ ...L, grid: g.g })} title={`${g.n} چارت`}>{g.g === "2v" ? "2↕" : g.g}</button>)}
        <span className="sep" />
        <label className="tb-btn"><input type="checkbox" checked={L.sync.symbol} onChange={(e) => update({ ...L, sync: { ...L.sync, symbol: e.target.checked } })} /> هم‌نماد</label>
        <label className="tb-btn"><input type="checkbox" checked={L.sync.tf} onChange={(e) => update({ ...L, sync: { ...L.sync, tf: e.target.checked } })} /> هم‌تایم‌فریم</label>
        <label className="tb-btn" title="جابه‌جایی و بزرگ‌نمایی یک چارت، بقیه را هم به همان بازه‌ی زمانی می‌برد"><input type="checkbox" checked={!!L.sync.time} onChange={(e) => update({ ...L, sync: { ...L.sync, time: e.target.checked } })} /> هم‌بازه</label>
        <label className="tb-btn"><input type="checkbox" checked={L.sync.cross} onChange={(e) => update({ ...L, sync: { ...L.sync, cross: e.target.checked } })} /> نشانگر هم‌زمان</label>
        <span style={{ flex: 1 }} />
        {loggedIn && <>
          <Select className="tb-btn" value="" onChange={(e) => { const s = saved.find((x) => x.name === e.target.value); if (s) update(s.data); }}><option value="">چیدمان‌های ذخیره‌شده…</option>{saved.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}</Select>
          <button className="tb-btn" onClick={saveAs}>ذخیره‌ی چیدمان</button>
        </>}
        <a className="tb-btn" href={`/chart/${encodeURIComponent(cells[active]?.symbol ?? "BTCUSDT")}`}>چارت کامل</a>
      </header>
      <div className="mgrid" style={{ gridTemplateColumns: grid.cols, gridTemplateRows: grid.rows }}>
        {cells.map((c, i) => (
          <div key={i} className={`mcell ${active === i ? "act" : ""}`} style={L.grid === "3" && i === 0 ? { gridRow: "1 / span 2" } : undefined} onMouseDown={() => setActive(i)}>
            <div className="mbar" dir="rtl">
              <button className="tb-btn ltr" onClick={() => setPick(i)}><Icon n="search" size={13} />{c.symbol}</button>
              <Select value={c.tf} onChange={(e) => setCell(i, { tf: e.target.value as Timeframe })}>{TIMEFRAMES.map((t) => <option key={t} disabled={!tfAvailable(instruments.find((x) => x.symbol === c.symbol) ?? {}, t)}>{t}</option>)}</Select>
              <Select value={c.type ?? "candles"} onChange={(e) => setCell(i, { type: e.target.value as ChartType })}>{(["candles", "hollow", "bars", "line", "area", "heikin"] as ChartType[]).map((t) => <option key={t} value={t}>{TYPE_FA[t]}</option>)}</Select>
            </div>
            <MiniPane cell={c} prefs={prefs} instruments={instruments} register={(e) => (engines.current[i] = e)} onCross={(t) => onCross(i, t)} onRange={(a, b) => onRange(i, a, b)} />
          </div>
        ))}
      </div>
      {pick != null && <Picker instruments={instruments} onClose={() => setPick(null)} onPick={(s) => { setCell(pick, { symbol: s }); setPick(null); }} />}
      <button className="tb-btn" style={{ position: "fixed", bottom: 8, left: 8 }} onClick={() => { const p = { ...prefs, theme: prefs.theme === "dark" ? "light" as const : "dark" as const }; setPrefs(p); localStorage.setItem("ng.prefs", JSON.stringify(p)); }}><Icon n={prefs.theme === "dark" ? "sun" : "moon"} /></button>
    </div>
  );
}

function MiniPane({ cell, prefs, instruments, register, onCross, onRange }: { cell: Cell; prefs: Prefs; instruments: Inst[]; register: (e: ChartEngine | null) => void; onCross: (t: number | null) => void; onRange: (a: number, b: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null); const eng = useRef<ChartEngine | null>(null); const [info, setInfo] = useState<{ last: number; chg: number } | null>(null); const [err, setErr] = useState<string | null>(null);
  const crossRef = useRef(onCross); crossRef.current = onCross; const rangeRef = useRef(onRange); rangeRef.current = onRange;
  const inst = instruments.find((i) => i.symbol === cell.symbol); const tf = inst && !tfAvailable(inst, cell.tf) ? inst.timeframes![0] : cell.tf;
  useEffect(() => {
    const e = new ChartEngine(ref.current!, { theme: prefs.theme === "light" ? LIGHT : DARK, formatPrice: (x) => fmtNum(x, prefs, Math.abs(x) >= 1000 ? 0 : undefined), formatTime: (t, w) => fmtTime(t, prefs, w), onCrosshair: (t) => crossRef.current(t), onRange: (a, b) => rangeRef.current(a, b) });
    e.overlays = [{ id: "ema20", kind: "ema", params: { length: 20 }, color: OVERLAY_COLORS[1] }]; eng.current = e; register(e);
    return () => { register(null); e.destroy(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { eng.current?.setTheme(prefs.theme === "light" ? LIGHT : DARK); }, [prefs.theme]);
  useEffect(() => { eng.current?.setType(cell.type ?? "candles"); }, [cell.type]);
  useEffect(() => {
    let dead = false; setErr(null);
    const load = () => fetch(`/api/candles?symbol=${encodeURIComponent(cell.symbol)}&tf=${tf}&limit=400`).then((r) => r.json()).then((s) => {
      if (dead) return; if (!s.candles?.length) return setErr(s.error ?? "دیتا در دسترس نیست");
      eng.current?.setData(s.candles, TF_SECONDS[tf], true); const c = s.candles; const a = c[c.length - 1], b = c[c.length - 2];
      setInfo({ last: a.c, chg: b ? (a.c / b.c - 1) * 100 : 0 });
    }).catch(() => !dead && setErr("دیتا در دسترس نیست"));
    eng.current?.fit(); load(); const id = setInterval(load, 30_000);
    return () => { dead = true; clearInterval(id); };
  }, [cell.symbol, tf]);
  return (
    <div className="mpane">
      <canvas ref={ref} />
      {info && <div className="mlegend ltr"><span className={info.chg >= 0 ? "up" : "down"}>{fmtNum(info.last, prefs, info.last >= 1000 ? 0 : undefined)} ({fmtPct(info.chg, prefs)})</span></div>}
      {err && <div className="mlegend down" dir="rtl" style={{ top: 22 }}>{err}</div>}
    </div>
  );
}

function Picker({ instruments, onPick, onClose }: { instruments: Inst[]; onPick: (s: string) => void; onClose: () => void }) {
  const [q, setQ] = useState(""); const n = normalizeFa(q); const isF = q.trim().startsWith("=");
  const list = isF ? [] : instruments.filter((i) => !n || i.symbol.toLowerCase().includes(n) || normalizeFa(i.nameFa).includes(n)).slice(0, 80);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <input autoFocus placeholder="نماد یا فرمول (=A/B)…" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") onClose(); if (e.key === "Enter") { if (isF) onPick(q.trim().toUpperCase().replace(/\s+/g, "")); else if (list[0]) onPick(list[0].symbol); } }} />
        <div style={{ maxHeight: "50vh", overflow: "auto" }}>
          {list.map((i) => <div key={i.symbol} className="row" onClick={() => onPick(i.symbol)}><span className="ltr" style={{ fontWeight: 700 }}>{i.symbol}</span><span>{i.nameFa}</span><span /></div>)}
        </div>
      </div>
    </div>
  );
}
