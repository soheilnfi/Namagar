"use client";
import Select from "@/components/ui/Select";
import { Icon } from "@/components/icons";
import { useEffect, useRef, useState } from "react";
import MiniChart from "@/components/MiniChart";
import { RULES, type Rules, type Stats } from "@/lib/backtest/engine";
import type { BtOutput, GridParam, Metric } from "@/lib/backtest/validate";
import type { InputDef } from "@/lib/script/lang";
import type { Timeframe } from "@/lib/market/types";
import { usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtTime } from "@/lib/fmt";

type Mode = "single" | "optimize" | "walkforward" | "portfolio";
const on = { background: "var(--accent)", color: "#fff" };
const MODE_FA: Record<Mode, string> = { single: "یک بار", optimize: "بهینه‌سازی", walkforward: "پیش‌رونده", portfolio: "پرتفوی چند نماد" };
const METRIC_FA: Record<Metric, string> = { sharpe: "شارپ", sortino: "سورتینو", totalReturn: "بازده کل", profitFactor: "ضریب سود", maxDrawdown: "کمترین افت" };

export default function BacktestPanel({ code, listingId, symbol, market, tf, inputs, overrides, isStrategy, loggedIn, instruments }: {
  code: string; listingId?: number; symbol: string; market: Rules["market"]; tf: Timeframe; inputs: InputDef[]; overrides: Record<string, number | boolean>;
  isStrategy: boolean; loggedIn: boolean; instruments: { symbol: string; nameFa: string; market: string; quote: string }[];
}) {
  const [rules, setRules] = useState<Rules>(RULES[market]);
  useEffect(() => setRules(RULES[market]), [market]);
  const [capital, setCapital] = useState(market === "crypto" ? 10_000 : 100_000_000);
  useEffect(() => setCapital(market === "crypto" ? 10_000 : 100_000_000), [market]);
  const [size, setSize] = useState(100);
  const [bars, setBars] = useState(1000);
  const [mode, setMode] = useState<Mode>("single");
  const [metric, setMetric] = useState<Metric>("sharpe");
  const [grid, setGrid] = useState<Record<string, GridParam & { on: boolean }>>({});
  const [mc, setMc] = useState(true);
  const [folds, setFolds] = useState(4);
  const [basket, setBasket] = useState<string[]>([]);
  const [rebalance, setRebalance] = useState(20);
  const [job, setJob] = useState<{ id: string; status: string; ahead?: number; error?: string | null; result?: BtOutput | null } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const poll = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(poll.current), []);
  const numInputs = inputs.filter((i) => typeof i.def === "number");
  const g = (i: InputDef) => grid[i.title] ?? { title: i.title, from: Math.max(i.min ?? 1, Math.round((i.def as number) / 2)), to: Math.min(i.max ?? Infinity, Math.round((i.def as number) * 2)), step: Math.max(1, Math.round((i.def as number) / 4)), on: false };

  const start = async () => {
    setErr(null); setJob(null); clearTimeout(poll.current);
    const body = {
      ...(listingId ? { listingId } : { code }), symbol, tf, bars, inputs: overrides, capital, size: size / 100, market, rules, mode, metric, monteCarlo: mc,
      grid: numInputs.map(g).filter((x) => x.on).map(({ on: _o, ...x }) => x), folds, oosFraction: 0.3,
      symbols: mode === "portfolio" ? [symbol, ...basket.filter((s) => s !== symbol)] : undefined, rebalance,
    };
    const r = await fetch("/api/backtest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json(); if (!r.ok) { setErr(j.error); return; }
    const tick = async () => {
      const s = await fetch(`/api/backtest/${j.id}`).then((x) => x.json()).catch(() => null);
      if (s) setJob({ id: j.id, ...s });
      if (!s || s.status === "queued" || s.status === "running") poll.current = setTimeout(tick, 1200);
    };
    setJob({ id: j.id, status: "queued" }); tick();
  };
  const R = (k: keyof Rules, v: number | boolean) => setRules({ ...rules, [k]: v });
  const pct = (k: "buyFee" | "sellFee" | "slippage" | "priceLimit" | "volumeCap", label: string) => (
    <label className="field"><span>{label} (٪)</span><input className="ltr" type="number" step="0.01" value={+(rules[k] * 100).toFixed(4)} onChange={(e) => R(k, Number(e.target.value) / 100)} /></label>
  );
  const sameMarket = instruments.filter((i) => (i.market === "stock" ? "tse" : i.quote === "IRT" ? "irt" : "crypto") === market && i.symbol !== symbol);

  return (
    <div className="panel" style={{ marginTop: 16 }}>
      <h2 style={{ marginTop: 0 }}>بک‌تست</h2>
      {!isStrategy && <p className="note">برای بک‌تست، اسکریپت باید با buy، sell یا exit سیگنال بدهد.</p>}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        {(Object.keys(MODE_FA) as Mode[]).map((m) => <button key={m} className="pill" style={mode === m ? on : undefined} onClick={() => setMode(m)}>{MODE_FA[m]}</button>)}
      </div>
      <div className="fgrid">
        <label className="field"><span>سرمایه‌ی اولیه</span><input className="ltr" type="number" value={capital} onChange={(e) => setCapital(Number(e.target.value))} /></label>
        <label className="field"><span>سهم هر ورود از سرمایه (٪)</span><input className="ltr" type="number" min={1} max={100} value={size} onChange={(e) => setSize(Number(e.target.value))} /></label>
        <label className="field"><span>تعداد کندل</span><input className="ltr" type="number" min={100} max={5000} step={100} value={bars} onChange={(e) => setBars(Number(e.target.value))} /></label>
        {pct("buyFee", "کارمزد خرید")}{pct("sellFee", market === "tse" ? "کارمزد و مالیات فروش" : "کارمزد فروش")}{pct("slippage", "لغزش قیمت")}
        {pct("volumeCap", "سقف سهم از حجم کندل")}
        {market === "tse" && <>{pct("priceLimit", "دامنه‌ی نوسان")}<label className="field"><span>تسویه (روز کاری)</span><input className="ltr" type="number" min={0} max={5} value={rules.settlement} onChange={(e) => R("settlement", Number(e.target.value))} /></label></>}
        {market === "crypto" && <>
          <label className="field"><span>اهرم</span><input className="ltr" type="number" min={1} max={10} value={rules.leverage} onChange={(e) => R("leverage", Number(e.target.value))} /></label>
          <label className="field"><span>فاندینگ روزانه (٪)</span><input className="ltr" type="number" step="0.001" value={+(rules.fundingPerDay * 100).toFixed(4)} onChange={(e) => R("fundingPerDay", Number(e.target.value) / 100)} /></label>
          <label className="field check"><input type="checkbox" checked={rules.short} onChange={(e) => R("short", e.target.checked)} /><span>فروش استقراضی (sell = پوزیشن فروش)</span></label>
        </>}
      </div>
      {market === "tse" && <p className="note">بورس تهران: فقط خرید، سهم صحیح، سفارش در کندل قفل‌شده در صف خرید یا فروش پر نمی‌شود، پول فروش بعد از تسویه آزاد می‌شود. تاریخچه‌ی تغییر دامنه‌ی نوسان در دسترس نیست و یک دامنه برای کل دوره فرض می‌شود.</p>}

      {(mode === "optimize" || mode === "walkforward") && (
        <div style={{ marginTop: 12 }}>
          <h4 style={{ margin: "6px 0" }}>بازه‌ی پارامترها</h4>
          {!numInputs.length && <p className="note">اسکریپت ورودی عددی ندارد.</p>}
          {numInputs.map((i) => { const x = g(i); const set = (k: keyof GridParam | "on", v: number | boolean) => setGrid({ ...grid, [i.title]: { ...x, [k]: v } }); return (
            <div key={i.title} className="grid-row">
              <label style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 140 }}><input type="checkbox" checked={x.on} onChange={(e) => set("on", e.target.checked)} />{i.title}</label>
              از <input className="inp ltr" type="number" value={x.from} onChange={(e) => set("from", Number(e.target.value))} />
              تا <input className="inp ltr" type="number" value={x.to} onChange={(e) => set("to", Number(e.target.value))} />
              گام <input className="inp ltr" type="number" value={x.step} onChange={(e) => set("step", Number(e.target.value))} />
            </div>); })}
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}>
            معیار: <Select className="inp" value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>{(Object.keys(METRIC_FA) as Metric[]).map((m) => <option key={m} value={m}>{METRIC_FA[m]}</option>)}</Select>
            {mode === "walkforward" && <>تعداد دوره: <input className="inp ltr" type="number" min={2} max={8} value={folds} onChange={(e) => setFolds(Number(e.target.value))} style={{ width: 70 }} /></>}
            {mode === "optimize" && <span className="note">۳۰٪ آخر دیتا برای آزمون خارج از نمونه کنار گذاشته می‌شود.</span>}
          </div>
        </div>
      )}
      {mode === "portfolio" && (
        <div style={{ marginTop: 12 }}>
          <h4 style={{ margin: "6px 0" }}>نمادهای پرتفوی (هم‌وزن، همراه {symbol})</h4>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{sameMarket.map((i) => <button key={i.symbol} className="pill" style={basket.includes(i.symbol) ? on : undefined} onClick={() => setBasket(basket.includes(i.symbol) ? basket.filter((s) => s !== i.symbol) : [...basket, i.symbol].slice(0, 9))}>{i.nameFa}</button>)}</div>
          <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>بازتنظیم وزن‌ها هر <input className="inp ltr" type="number" min={0} max={500} value={rebalance} onChange={(e) => setRebalance(Number(e.target.value))} style={{ width: 80 }} /> کندل (۰ = هرگز)</label>
        </div>
      )}
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 12, flexWrap: "wrap" }}>
        <label style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={mc} onChange={(e) => setMc(e.target.checked)} />شبیه‌سازی مونت‌کارلو</label>
        {loggedIn ? <button className="btn" style={on} disabled={!isStrategy || job?.status === "queued" || job?.status === "running"} onClick={start}>اجرای بک‌تست</button>
          : <a className="btn" href="/login?next=/script">برای بک‌تست وارد شوید</a>}
        {err && <span className="down">{err}</span>}
        {job && (job.status === "queued" || job.status === "running") && <span className="muted">{job.status === "queued" ? `در صف${job.ahead ? ` (${job.ahead.toLocaleString("fa-IR")} کار جلوتر)` : ""}…` : "در حال اجرا…"}</span>}
        {job?.status === "error" && <span className="down">{job.error}</span>}
      </div>
      {job?.result && <Report r={job.result} market={market} />}
      <p className="disclaimer" style={{ marginTop: 12 }}>نتیجه‌ی بک‌تست پیش‌بینی آینده نیست. برای نمادهای کم‌معامله خوش‌بینانه است، چون صف و عمق تاریخی سفارش‌ها در دسترس نیست. فهرست نمادهای حذف‌شده هم در دسترس نیست، پس آزمون روی نمادهایی است که امروز وجود دارند.</p>
    </div>
  );
}

function StatGrid({ s, p }: { s: Stats; p: ReturnType<typeof usePrefs> }) {
  const n = (x: number, d = 2) => (Number.isFinite(x) ? fmtNum(x, p, d) : "—");
  const items: [string, string, string?][] = [
    ["بازده کل", fmtPct(s.totalReturn, p), s.totalReturn >= 0 ? "up" : "down"], ["خرید و نگهداری", fmtPct(s.buyHold, p)],
    ["بازده سالانه", Number.isFinite(s.cagr) ? fmtPct(s.cagr, p) : "—"], ["بیشترین افت", fmtPct(s.maxDrawdown, p), "down"],
    ["شارپ", n(s.sharpe)], ["سورتینو", n(s.sortino)], ["نوسان سالانه", fmtPct(s.volatility, p)],
    ["معاملات بسته", n(s.trades, 0)], ["نرخ برد", fmtPct(s.winRate, p)], ["امید ریاضی هر معامله", fmtPct(s.expectancy, p)],
    ["میانگین سود / زیان", `${fmtPct(s.avgWin, p)} / ${fmtPct(s.avgLoss, p)}`], ["ضریب سود", n(s.profitFactor)],
    ["زمان در بازار", fmtPct(s.exposure, p)], ["کارمزد پرداختی", n(s.fees, 0)],
  ];
  return <div className="stats-grid">{items.map(([k, v, c]) => <div key={k} className="stat"><span className="muted">{k}</span><b className={c}>{v}</b></div>)}</div>;
}

function Report({ r, market }: { r: BtOutput; market: Rules["market"] }) {
  const p = usePrefs(); const m = r.main;
  const pts = (eq: number[], t: number[]) => eq.map((v, i) => ({ t: t[i], v })).filter((x) => Number.isFinite(x.v));
  return (
    <div style={{ marginTop: 16 }}>
      {r.warnings.length > 0 && <div className="warn-box">{r.warnings.map((w, i) => <div key={i}><Icon n="warn" size={15} /> {w}</div>)}</div>}
      {r.portfolio ? <>
        <h3>پرتفوی</h3><StatGrid s={r.portfolio.stats} p={p} />
        <MiniChart points={pts(r.portfolio.equity, r.portfolio.t)} />
        <div className="scroll-x"><table className="t"><thead><tr><th>نماد</th><th className="num">بازده</th><th className="num">بیشترین افت</th><th className="num">شارپ</th><th className="num">معاملات</th></tr></thead>
          <tbody>{r.portfolio.symbols.map((s) => <tr key={s.symbol}><td>{s.symbol}</td><td className="num">{fmtPct(s.stats.totalReturn, p)}</td><td className="num down">{fmtPct(s.stats.maxDrawdown, p)}</td><td className="num">{fmtNum(s.stats.sharpe, p, 2)}</td><td className="num">{fmtNum(s.stats.trades, p, 0)}</td></tr>)}</tbody></table></div>
      </> : <>
        <StatGrid s={m.stats} p={p} />
        <h4>منحنی سرمایه</h4><MiniChart points={pts(m.equity, m.t)} />
        {m.equityUsd && <><h4>منحنی سرمایه به دلار آزاد</h4><MiniChart points={pts(m.equityUsd, m.t)} suffix=" $" />
          <p className="note">بازده دلاری: {fmtPct(((m.equityUsd.filter(Number.isFinite).at(-1)! / m.equityUsd.filter(Number.isFinite)[0]) - 1) * 100, p)}، در برابر بازده تومانی {fmtPct(m.stats.totalReturn, p)}.</p></>}
        <h4>افت سرمایه</h4><MiniChart points={pts(m.drawdown.map((x) => x * 100), m.t)} suffix="٪" />
      </>}
      {m.notes.length > 0 && <ul className="note">{m.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
      {r.monteCarlo && <><h4>مونت‌کارلو ({fmtNum(r.monteCarlo.runs, p, 0)} بار جابه‌جایی معاملات)</h4>
        <div className="stats-grid">
          <div className="stat"><span className="muted">بازده بدبینانه (۵٪)</span><b>{fmtPct(r.monteCarlo.p5, p)}</b></div>
          <div className="stat"><span className="muted">بازده میانه</span><b>{fmtPct(r.monteCarlo.p50, p)}</b></div>
          <div className="stat"><span className="muted">بازده خوش‌بینانه (۹۵٪)</span><b>{fmtPct(r.monteCarlo.p95, p)}</b></div>
          <div className="stat"><span className="muted">افت میانه / بدترین ۵٪</span><b className="down">{fmtPct(r.monteCarlo.ddP50, p)} / {fmtPct(r.monteCarlo.ddP95, p)}</b></div>
          <div className="stat"><span className="muted">احتمال زیان</span><b>{fmtPct(r.monteCarlo.lossProb, p)}</b></div>
        </div></>}
      {r.optimize && <><h4>بهینه‌سازی: {fmtNum(r.optimize.tested, p, 0)} ترکیب (داخل نمونه)</h4>
        <div className="scroll-x"><table className="t"><thead><tr>{Object.keys(r.optimize.best).map((k) => <th key={k}>{k}</th>)}<th className="num">بازده</th><th className="num">شارپ</th><th className="num">افت</th><th className="num">معاملات</th></tr></thead>
          <tbody>{r.optimize.rows.map((row, i) => <tr key={i}>{Object.values(row.params).map((v, j) => <td key={j} className="num">{fmtNum(v, p)}</td>)}<td className="num">{fmtPct(row.stats.totalReturn, p)}</td><td className="num">{fmtNum(row.stats.sharpe, p, 2)}</td><td className="num down">{fmtPct(row.stats.maxDrawdown, p)}</td><td className="num">{fmtNum(row.stats.trades, p, 0)}</td></tr>)}</tbody></table></div></>}
      {r.oos && <><h4>خارج از نمونه (از {fmtTime(r.oos.splitT, p, false)}) با بهترین پارامترها</h4>
        <table className="t"><thead><tr><th></th><th className="num">بازده</th><th className="num">شارپ</th><th className="num">افت</th><th className="num">نرخ برد</th></tr></thead><tbody>
          {([["داخل نمونه", r.oos.inSample], ["خارج از نمونه", r.oos.outSample]] as const).map(([k, s]) => <tr key={k}><td>{k}</td><td className="num">{fmtPct(s.totalReturn, p)}</td><td className="num">{fmtNum(s.sharpe, p, 2)}</td><td className="num down">{fmtPct(s.maxDrawdown, p)}</td><td className="num">{fmtPct(s.winRate, p)}</td></tr>)}
        </tbody></table></>}
      {r.walkforward && <><h4>آزمون پیش‌رونده · کارایی {fmtPct(r.walkforward.efficiency * 100, p)}</h4>
        <MiniChart points={pts(r.walkforward.equity, r.walkforward.t)} />
        <div className="scroll-x"><table className="t"><thead><tr><th>دوره‌ی آزمون</th><th>پارامترها</th><th className="num">داخل نمونه</th><th className="num">خارج از نمونه</th></tr></thead>
          <tbody>{r.walkforward.folds.map((f, i) => <tr key={i}><td>{fmtTime(f.fromT, p, false)} تا {fmtTime(f.toT, p, false)}</td><td>{Object.entries(f.params).map(([k, v]) => `${k}=${fmtNum(v, p)}`).join("، ")}</td><td className="num">{fmtPct(f.inSample.totalReturn, p)}</td><td className="num">{fmtPct(f.outSample.totalReturn, p)}</td></tr>)}</tbody></table></div></>}
      {!r.portfolio && <><h4>معاملات ({fmtNum(m.trades.length, p, 0)})</h4>
        <div className="scroll-x" style={{ maxHeight: 320 }}><table className="t"><thead><tr><th>جهت</th><th>ورود</th><th className="num">قیمت ورود</th><th>خروج</th><th className="num">قیمت خروج</th><th className="num">مقدار</th><th className="num">سود</th><th className="num">٪</th></tr></thead>
          <tbody>{[...m.trades].reverse().map((t, i) => <tr key={i}><td>{t.side === "long" ? "خرید" : "فروش"}{t.label ? ` · ${t.label}` : ""}</td><td>{fmtTime(t.entryT, p, market === "crypto")}</td><td className="num">{fmtNum(t.entryPrice, p)}</td>
            <td>{t.exitT ? fmtTime(t.exitT, p, market === "crypto") : "باز"}</td><td className="num">{t.exitPrice ? fmtNum(t.exitPrice, p) : "—"}</td><td className="num">{fmtNum(t.qty, p)}</td>
            <td className={`num ${t.pnl >= 0 ? "up" : "down"}`}>{fmtNum(t.pnl, p, 0)}</td><td className={`num ${t.pnl >= 0 ? "up" : "down"}`}>{fmtPct(t.pnlPct, p)}</td></tr>)}</tbody></table></div></>}
    </div>
  );
}
