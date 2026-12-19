"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChartEngine, DARK, LIGHT, OVERLAY_COLORS, type ChartType, type Drawing, type HoverInfo, type Overlay, type Study, type Tool } from "@/lib/chart/engine";
import { TIMEFRAMES, TF_SECONDS, type Instrument, type Quote, type SeriesResult, type Timeframe } from "@/lib/market/types";
import { MARKET_FA } from "@/lib/market/instruments";
import { DEFAULT_PREFS, fmtCompact, fmtDateTime, fmtNum, fmtPct, fmtTime, normalizeFa, type Prefs } from "@/lib/fmt";
import { Icon } from "./icons";

type Props = { instrument: Instrument; instruments: Instrument[]; user: { displayName: string } | null };
const TF_FA: Record<Timeframe, string> = { "1m": "1m", "5m": "5m", "15m": "15m", "1h": "1h", "4h": "4h", "1D": "1D", "1W": "1W" };
const TYPES: { id: ChartType; fa: string; icon: string }[] = [
  { id: "candles", fa: "شمعی", icon: "candles" }, { id: "heikin", fa: "هیکن‌آشی", icon: "candles" },
  { id: "bars", fa: "میله‌ای", icon: "bars" }, { id: "line", fa: "خطی", icon: "line" }, { id: "area", fa: "سطحی", icon: "area" },
];
const TOOLS: { id: Tool; fa: string; icon: string }[] = [
  { id: "cursor", fa: "نشانگر", icon: "cursor" }, { id: "trend", fa: "خط روند", icon: "trend" }, { id: "ray", fa: "پرتو", icon: "ray" },
  { id: "hline", fa: "خط افقی", icon: "hline" }, { id: "vline", fa: "خط عمودی", icon: "vline" }, { id: "rect", fa: "مستطیل", icon: "rect" },
  { id: "fib", fa: "فیبوناچی اصلاحی", icon: "fib" },
];
const DEFAULT_WL = ["BTCUSDT", "ETHUSDT", "XAUUSD", "USDTIRT", "BTCIRT", "XAUIRT", "SOLUSDT"];

function useLocal<T>(key: string, init: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(init);
  useEffect(() => { try { const s = localStorage.getItem(key); if (s) setV(JSON.parse(s)); } catch {} }, [key]);
  const set = useCallback((x: T) => { setV(x); try { localStorage.setItem(key, JSON.stringify(x)); } catch {} }, [key]);
  return [v, set];
}

export default function Workspace({ instrument: inst, instruments, user }: Props) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ChartEngine | null>(null);
  const [prefs, setPrefs] = useLocal<Prefs>("ng.prefs", DEFAULT_PREFS);
  const [tfPref, setTf] = useLocal<Timeframe>("ng.tf", "1D");
  const tf: Timeframe = inst.timeframes && !inst.timeframes.includes(tfPref) ? inst.timeframes[0] : tfPref;
  const [type, setType] = useLocal<ChartType>("ng.type", "candles");
  const [overlays, setOverlays] = useLocal<Overlay[]>("ng.overlays", [{ id: "ema20", kind: "ema", period: 20, color: OVERLAY_COLORS[1] }]);
  const [studies, setStudies] = useLocal<Study[]>("ng.studies", [{ id: "rsi", kind: "rsi" }]);
  const [logScale, setLog] = useLocal("ng.log", false);
  const [watch, setWatch] = useLocal<string[]>("ng.watch", DEFAULT_WL);
  const [drawings, setDrawings] = useLocal<Drawing[]>(`ng.draw.${inst.symbol}`, []);
  const [tool, setTool] = useState<Tool>("cursor");
  const [series, setSeries] = useState<SeriesResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverInfo>(null);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [menu, setMenu] = useState<null | "type" | "ind" | "settings" | "account">(null);
  const [search, setSearch] = useState(false);
  const [mobile, setMobile] = useState<"chart" | "watch">("chart");
  const [mTools, setMTools] = useState(false);
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const drawingsRef = useRef(drawings); drawingsRef.current = drawings;
  const dec = inst.decimals;

  // engine lifecycle
  useEffect(() => {
    const e = new ChartEngine(canvasRef.current!, {
      formatPrice: (p) => fmtNum(p, prefsRef.current, Math.abs(p) >= 10000 ? 0 : Math.abs(p) >= 1000 ? Math.min(dec, 2) : undefined),
      formatTime: (t, wt) => fmtTime(t, prefsRef.current, wt),
      onHover: setHover,
      onDrawingsChange: (d) => { setDrawings(d); setTool("cursor"); },
    });
    engine.current = e;
    return () => e.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inst.symbol]);
  useEffect(() => { const e = engine.current; if (!e) return; e.overlays = overlays; e.studies = studies; e.logScale = logScale; e.request(); }, [overlays, studies, logScale]);
  useEffect(() => { engine.current?.setType(type); }, [type]);
  useEffect(() => { engine.current?.setDrawings(drawings); }, [drawings]);
  useEffect(() => { if (engine.current) engine.current.tool = tool; }, [tool]);
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
    engine.current?.setTheme(prefs.theme === "dark" ? DARK : LIGHT);
  }, [prefs]);

  // data: full load, then a live stream (SSE); after a reconnect, refetch to fill the gap
  const [live, setLive] = useState(false);
  useEffect(() => {
    let dead = false; setErr(null); setLive(false);
    const load = async (full: boolean) => {
      try {
        const r = await fetch(`/api/candles?symbol=${inst.symbol}&tf=${tf}&limit=${full ? 1000 : 5}`);
        const j = await r.json(); if (!r.ok) throw new Error(j.error);
        if (dead) return;
        if (full) { engine.current?.setData(j.candles, TF_SECONDS[tf]); setSeries(j); }
        else for (const c of j.candles) engine.current?.update(c);
        setErr(null);
      } catch (e) { if (!dead) setErr((e as Error).message); }
    };
    load(true);
    const es = new EventSource(`/api/stream?symbol=${inst.symbol}&tf=${tf}`);
    let dropped = false;
    es.addEventListener("bar", (m) => {
      const e = JSON.parse((m as MessageEvent).data);
      engine.current?.update(e.candle);
      setSeries((s) => s && { ...s, source: e.source, freshness: e.live ? "live" : s.freshness === "eod" ? "eod" : "delayed", asOf: Math.floor(Date.now() / 1000) });
    });
    es.addEventListener("status", (m) => setLive(JSON.parse((m as MessageEvent).data).live));
    es.onopen = () => { if (dropped) { dropped = false; load(false); } };
    es.onerror = () => { dropped = true; setLive(false); };
    return () => { dead = true; es.close(); };
  }, [inst.symbol, tf]);

  // account layout: load once per symbol, then save changes (debounced)
  const loaded = useRef<string | null>(null);
  useEffect(() => {
    if (!user) return;
    loaded.current = null;
    fetch(`/api/layout?symbol=${inst.symbol}`).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (j?.settings) { setTf(j.settings.tf); setType(j.settings.type); setOverlays(j.settings.overlays); setStudies(j.settings.studies); setLog(j.settings.logScale); }
      if (j?.drawings) setDrawings(j.drawings);
      else if (j && drawingsRef.current.length) put({ symbol: inst.symbol, drawings: drawingsRef.current }); // first sign-in: keep local work
      loaded.current = inst.symbol;
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, inst.symbol]);
  const put = (body: unknown) => fetch("/api/layout", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  useEffect(() => {
    if (!user || loaded.current !== inst.symbol) return;
    const id = setTimeout(() => put({ settings: { tf: tfPref, type, overlays, studies, logScale } }), 800);
    return () => clearTimeout(id);
  }, [user, inst.symbol, tfPref, type, overlays, studies, logScale]);
  useEffect(() => {
    if (!user || loaded.current !== inst.symbol) return;
    const id = setTimeout(() => put({ symbol: inst.symbol, drawings }), 800);
    return () => clearTimeout(id);
  }, [user, inst.symbol, drawings]);

  // watchlist: server copy wins when signed in
  useEffect(() => {
    if (!user) return;
    fetch("/api/watchlist").then((r) => (r.ok ? r.json() : null)).then((s) => { if (s?.length) setWatch(s); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
  const saveWatch = (s: string[]) => {
    setWatch(s);
    if (user) fetch("/api/watchlist", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ symbols: s }) });
  };
  useEffect(() => {
    let dead = false;
    const load = () => fetch(`/api/quotes?symbols=${watch.join(",")}`).then((r) => r.json()).then((rows: Quote[]) => {
      if (!dead) setQuotes(Object.fromEntries(rows.filter((q) => !("error" in q)).map((q) => [q.symbol, q])));
    }).catch(() => {});
    load(); const id = setInterval(load, 15_000);
    return () => { dead = true; clearInterval(id); };
  }, [watch]);

  // keyboard: typing opens symbol search (TradingView habit)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (search || e.metaKey || e.ctrlKey || (e.target as HTMLElement).tagName === "INPUT") return;
      if (/^[a-zA-Z]$/.test(e.key)) setSearch(true);
      if (e.key === "Escape") { setMenu(null); setTool("cursor"); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [search]);

  const last = series?.candles[series.candles.length - 1];
  const h = hover?.candle ?? last;
  const prevClose = series && h ? series.candles[Math.max(0, (hover?.index ?? series.candles.length - 1) - 1)]?.c : undefined;
  const chg = h && prevClose ? ((h.c - prevClose) / prevClose) * 100 : 0;
  const q = quotes[inst.symbol];
  const P = (n: number) => fmtNum(n, prefs, Math.abs(n) >= 1000 ? Math.min(dec, 2) : undefined);
  const toggleOverlay = (o: Omit<Overlay, "id" | "color">) => {
    const id = `${o.kind}${o.period}`;
    setOverlays(overlays.some((x) => x.id === id) ? overlays.filter((x) => x.id !== id) : [...overlays, { ...o, id, color: OVERLAY_COLORS[overlays.length % OVERLAY_COLORS.length] }]);
  };
  const toggleStudy = (kind: Study["kind"]) => setStudies(studies.some((s) => s.kind === kind) ? studies.filter((s) => s.kind !== kind) : [...studies, { id: kind, kind }]);
  const stale = series ? Date.now() / 1000 - series.asOf > 120 : false;

  return (
    <div className={`ws ${mobile === "watch" ? "m-watch" : ""} ${mTools ? "m-tools" : ""}`} onClick={() => setMenu(null)}>
      <header className="topbar" onClick={(e) => e.stopPropagation()}>
        <span className="brand">نماگر</span>
        <button className="tb-btn sym-btn" onClick={() => setSearch(true)}><Icon n="search" /><span className="ltr">{inst.symbol}</span></button>
        <button className="tb-btn hide-sm" title="افزودن به واچ‌لیست" onClick={() => !watch.includes(inst.symbol) && saveWatch([...watch, inst.symbol])}><Icon n="plus" /></button>
        <span className="sep" />
        {TIMEFRAMES.map((t) => { const off = !!inst.timeframes && !inst.timeframes.includes(t); return (
          <button key={t} className={`tb-btn ${t === tf ? "on" : ""}`} disabled={off} style={off ? { opacity: 0.3, cursor: "default" } : undefined}
            onClick={() => setTf(t)} title={off ? "این نماد فقط دیتای پایان‌روز دارد" : t}>{TF_FA[t]}</button>); })}
        <span className="sep" />
        <div style={{ position: "relative" }}>
          <button className="tb-btn" onClick={() => setMenu(menu === "type" ? null : "type")}><Icon n={TYPES.find((t) => t.id === type)!.icon} /></button>
          {menu === "type" && <div className="menu">{TYPES.map((t) => <button key={t.id} onClick={() => { setType(t.id); setMenu(null); }}><span><Icon n={t.icon} /> {t.fa}</span>{t.id === type && "✓"}</button>)}</div>}
        </div>
        <div style={{ position: "relative" }}>
          <button className="tb-btn" onClick={() => setMenu(menu === "ind" ? null : "ind")}><Icon n="fx" /><span className="hide-sm">اندیکاتورها</span></button>
          {menu === "ind" && (
            <div className="menu">
              <h4>روی چارت</h4>
              {[{ kind: "sma", period: 20 }, { kind: "sma", period: 50 }, { kind: "sma", period: 200 }, { kind: "ema", period: 20 }, { kind: "ema", period: 50 }, { kind: "bb", period: 20 }].map((o) => {
                const on = overlays.some((x) => x.id === `${o.kind}${o.period}`);
                const name = o.kind === "bb" ? "باند بولینگر" : o.kind === "sma" ? "میانگین متحرک ساده" : "میانگین متحرک نمایی";
                return <button key={o.kind + o.period} onClick={() => toggleOverlay(o as Overlay)}><span>{name} <span className="ltr muted">{o.period}</span></span>{on && "✓"}</button>;
              })}
              <h4>پنل جدا</h4>
              <button onClick={() => toggleStudy("rsi")}><span>شاخص قدرت نسبی <span className="ltr muted">RSI</span></span>{studies.some((s) => s.kind === "rsi") && "✓"}</button>
              <button onClick={() => toggleStudy("macd")}><span>مکدی <span className="ltr muted">MACD</span></span>{studies.some((s) => s.kind === "macd") && "✓"}</button>
            </div>
          )}
        </div>
        <a className="tb-btn" href={`/alerts?symbol=${inst.symbol}`} title="هشدار قیمت برای این نماد">⏰<span className="hide-sm">هشدار</span></a>
        <button className="tb-btn" title="انتشار تحلیل با همین چارت و رسم‌ها" onClick={() => { localStorage.setItem("ng.idea.draft", JSON.stringify({ symbol: inst.symbol, tf, type, overlays, studies: studies.filter((x) => x.kind !== "script"), drawings })); location.href = `/ideas/new?symbol=${inst.symbol}`; }}>💡<span className="hide-sm">انتشار تحلیل</span></button>
        <a className="tb-btn hide-sm" href={`/ideas?symbol=${inst.symbol}`} title="تحلیل‌ها و گفت‌وگوی این نماد">تحلیل‌ها</a>
        <span style={{ flex: 1 }} />
        <nav className="hide-sm" style={{ display: "flex", gap: 2 }}>
          <a className="tb-btn" href="/tools/gold">طلا و سکه</a><a className="tb-btn" href="/tools/crypto">تتر</a><a className="tb-btn" href="/screener">فیلتر</a><a className="tb-btn" href="/portfolio">پرتفوی</a>
        </nav>
        <button className={`tb-btn hide-sm ${logScale ? "on" : ""}`} onClick={() => setLog(!logScale)} title="مقیاس لگاریتمی">log</button>
        <button className="tb-btn" title="تغییر پوسته" onClick={() => setPrefs({ ...prefs, theme: prefs.theme === "dark" ? "light" : "dark" })}><Icon n={prefs.theme === "dark" ? "sun" : "moon"} /></button>
        <div style={{ position: "relative" }}>
          <button className="tb-btn" onClick={() => setMenu(menu === "settings" ? null : "settings")}><Icon n="gear" /></button>
          {menu === "settings" && (
            <div className="menu" style={{ left: 0 }}>
              <h4>تقویم</h4>
              <button onClick={() => setPrefs({ ...prefs, calendar: "jalali" })}>جلالی {prefs.calendar === "jalali" && "✓"}</button>
              <button onClick={() => setPrefs({ ...prefs, calendar: "gregorian" })}>میلادی {prefs.calendar === "gregorian" && "✓"}</button>
              <h4>ارقام</h4>
              <button onClick={() => setPrefs({ ...prefs, digits: "fa" })}>فارسی ۱۲۳ {prefs.digits === "fa" && "✓"}</button>
              <button onClick={() => setPrefs({ ...prefs, digits: "latn" })}>لاتین 123 {prefs.digits === "latn" && "✓"}</button>
            </div>
          )}
        </div>
        <div style={{ position: "relative" }}>
          {user ? <button className="tb-btn" onClick={() => setMenu(menu === "account" ? null : "account")}><Icon n="user" /><span className="hide-sm">{user.displayName}</span></button>
            : <a className="tb-btn" href={`/login?next=/chart/${inst.symbol}`} style={{ background: "var(--accent)", color: "#fff" }}>ورود</a>}
          {menu === "account" && <div className="menu" style={{ left: 0 }}><button onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); router.refresh(); }}>خروج</button></div>}
        </div>
      </header>

      <div className="body" dir="ltr">
        <nav className="lefttools">
          {TOOLS.map((t) => <button key={t.id} className={`tool ${tool === t.id ? "on" : ""}`} title={t.fa} onClick={() => { setTool(t.id); setMTools(false); }}><Icon n={t.icon} /></button>)}
          <span style={{ height: 8 }} />
          <button className="tool" title="پاک‌کردن همه‌ی رسم‌ها" onClick={() => engine.current?.clearDrawings()}><Icon n="trash" /></button>
        </nav>

        <main className="chartwrap">
          <canvas ref={canvasRef} />
          <div className="legend">
            <div className="title"><span>{inst.symbol}</span><span className="muted">· <span className="ltr">{TF_FA[tf]}</span> · {series?.source ?? "…"}</span>
              {h && <span className={chg >= 0 ? "up" : "down"} style={{ fontSize: 12 }}>{fmtPct(chg, prefs)}</span>}</div>
            {h && <div className="ohlc" style={{ color: h.c >= h.o ? "var(--up)" : "var(--down)" }}>
              <span><b className="muted">O</b> {P(h.o)}</span><span><b className="muted">H</b> {P(h.h)}</span><span><b className="muted">L</b> {P(h.l)}</span><span><b className="muted">C</b> {P(h.c)}</span><span><b className="muted">Vol</b> {fmtCompact(h.v, prefs)}</span>
            </div>}
            {hover?.values.map((v) => <div key={v.label} style={{ color: v.color }}>{v.label} {Number.isNaN(v.value) ? "—" : P(v.value)}</div>)}
            {err && <div className="down" dir="rtl">دیتای این نماد الان در دسترس نیست. {series ? "آخرین دیتای دریافتی نمایش داده می‌شود." : ""}</div>}
          </div>
        </main>

        <div className="gutter" />

        <aside className="rightpanel" dir="rtl">
          <div className="wl-head"><span>واچ‌لیست</span><button className="tb-btn" title="افزودن نماد" onClick={() => setSearch(true)}><Icon n="plus" /></button></div>
          <div className="wl-cols"><span>نماد</span><span style={{ textAlign: "left" }}>آخرین</span><span style={{ textAlign: "left" }}>تغییر</span></div>
          <div className="wl-list">
            {watch.map((s) => { const qq = quotes[s]; const ins = instruments.find((i) => i.symbol === s); return (
              <div key={s} className={`wl-row ${s === inst.symbol ? "sel" : ""}`} onClick={() => router.push(`/chart/${s}`)}>
                <span><span className="ltr" style={{ fontWeight: 600 }}>{s}</span><br /><span className="muted" style={{ fontSize: 10 }}>{ins ? MARKET_FA[ins.market] : ""}</span></span>
                <span className="ltr" style={{ textAlign: "left" }}>{qq ? fmtNum(qq.last, prefs, ins && qq.last >= 1000 ? Math.min(ins.decimals, 2) : undefined) : "…"}</span>
                <span style={{ textAlign: "left", display: "flex", justifyContent: "space-between" }}>
                  <button className="x" title="حذف" onClick={(e) => { e.stopPropagation(); saveWatch(watch.filter((x) => x !== s)); }}>×</button>
                  <span className={qq && qq.changePct >= 0 ? "up" : "down"}>{qq ? fmtPct(qq.changePct, prefs) : ""}</span></span>
              </div>); })}
          </div>
          <div className="details">
            <div className="muted">{inst.nameFa} · {MARKET_FA[inst.market]} · {inst.quote === "IRT" ? "تومان" : inst.quote}</div>
            <div className="big ltr" style={{ textAlign: "right" }}>{last ? P(last.c) : "…"}</div>
            {q && <div className={q.changePct >= 0 ? "up" : "down"}>{fmtPct(q.changePct, prefs)} <span className="muted">امروز</span></div>}
            <p className="disclaimer">نماگر ابزار تحلیل است. هیچ عدد یا نمودار این صفحه توصیه‌ی خرید یا فروش نیست.</p>
          </div>
        </aside>
      </div>

      <footer className="status">
        <span><span className="dot" style={{ background: err || stale ? "var(--down)" : live ? "var(--up)" : "#f7a600" }} />{err ? "قطع از منبع" : series?.freshness === "eod" ? "پایان‌روز" : stale ? "دیتای قدیمی" : live ? "زنده" : "تأخیری"}</span>
        <span>منبع: <span className="ltr">{series?.source ?? "—"}</span></span>
        <span>آخرین به‌روزرسانی: {series ? fmtDateTime(series.asOf, prefs) : "—"}</span>
        <span className="hide-sm">وقت تهران</span>
        <span style={{ flex: 1 }} />
        <span className="hide-sm">{tool !== "cursor" ? "برای لغو رسم، Esc را بزنید" : "برای بزرگ‌نمایی، چرخ ماوس · برای بازنشانی، دوبار کلیک"}</span>
      </footer>

      <nav className="mnav">
        <button className={mobile === "chart" ? "on" : ""} onClick={() => setMobile("chart")}><Icon n="candles" />چارت</button>
        <button className={mTools ? "on" : ""} onClick={() => { setMobile("chart"); setMTools(!mTools); }}><Icon n="trend" />رسم</button>
        <button className={mobile === "watch" ? "on" : ""} onClick={() => { setMobile("watch"); setMTools(false); }}><Icon n="list" />واچ‌لیست</button>
        <button onClick={() => setSearch(true)}><Icon n="search" />جست‌وجو</button>
      </nav>

      {search && <SymbolSearch instruments={instruments} quotes={quotes} prefs={prefs} onClose={() => setSearch(false)}
        onPick={(s, add) => { setSearch(false); if (add && !watch.includes(s)) saveWatch([...watch, s]); else router.push(`/chart/${s}`); }} />}
    </div>
  );
}

function SymbolSearch({ instruments, onPick, onClose }: { instruments: Instrument[]; quotes: Record<string, Quote>; prefs: Prefs; onPick: (s: string, add: boolean) => void; onClose: () => void }) {
  const [q, setQ] = useState(""); const [act, setAct] = useState(0); const [mk, setMk] = useState<string>("all");
  const list = useMemo(() => {
    const n = normalizeFa(q);
    return instruments.filter((i) => (mk === "all" || i.market === mk) && (!n || i.symbol.toLowerCase().includes(n) || normalizeFa(i.nameFa).includes(n)));
  }, [q, mk, instruments]);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <input autoFocus placeholder="جست‌وجوی نماد یا نام…" value={q} onChange={(e) => { setQ(e.target.value); setAct(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            if (e.key === "ArrowDown") setAct((a) => Math.min(list.length - 1, a + 1));
            if (e.key === "ArrowUp") setAct((a) => Math.max(0, a - 1));
            if (e.key === "Enter" && list[act]) onPick(list[act].symbol, false);
          }} />
        <div style={{ display: "flex", gap: 4, padding: "8px 12px", borderBottom: "1px solid var(--border)" }}>
          {["all", "crypto", "gold", "fx", "stock"].map((m) => <button key={m} className={`tb-btn ${mk === m ? "on" : ""}`} style={{ height: 26 }} onClick={() => setMk(m)}>{m === "all" ? "همه" : MARKET_FA[m as Instrument["market"]]}</button>)}
        </div>
        <div style={{ maxHeight: "50vh", overflow: "auto" }}>
          {list.map((i, k) => (
            <div key={i.symbol} className={`row ${k === act ? "act" : ""}`} onMouseEnter={() => setAct(k)} onClick={() => onPick(i.symbol, false)}>
              <span className="ltr" style={{ fontWeight: 700 }}>{i.symbol}</span>
              <span>{i.nameFa}</span>
              <span style={{ display: "flex", gap: 6, justifyContent: "end" }}><span className="chip">{MARKET_FA[i.market]}</span>
                <button title="افزودن به واچ‌لیست" onClick={(e) => { e.stopPropagation(); onPick(i.symbol, true); }}><Icon n="plus" /></button></span>
            </div>
          ))}
          {!list.length && <div className="row muted">نمادی پیدا نشد</div>}
        </div>
      </div>
    </div>
  );
}
