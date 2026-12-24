"use client";
import { jalaliToGregorian } from "@/lib/tse/jalali";
import { askText, askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import SymbolIcon from "@/components/SymbolIcon";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChartEngine, DARK, LIGHT, OVERLAY_COLORS, TOOL_POINTS, type ChartType, type Drawing, type HoverInfo, type Marker, type Overlay, type Study, type Tool, type ChartZone } from "@/lib/chart/engine";
import { TYPE_FA, NON_TIME } from "@/lib/chart/transforms";
import { byId, defaults } from "@/lib/chart/library";
import { candlePatterns, chartPatterns, divergences, hitRate, trendlines, zones, type Hit } from "@/lib/chart/patterns";
import { TIMEFRAMES, TF_SECONDS, TF_FA as TF_NAME, tfAvailable, type Candle, type Instrument, type Quote, type SeriesResult, type Timeframe } from "@/lib/market/types";
import { MARKET_FA } from "@/lib/market/instruments";
import { DEFAULT_PREFS, fmtCompact, fmtDateTime, fmtNum, fmtPct, fmtTime, normalizeFa, type Prefs } from "@/lib/fmt";
import { Icon } from "./icons";
import { IndicatorPicker, ParamsEditor, type Template } from "./chart/IndicatorPicker";
import { EXTERNAL_INDICATORS, isCrypto, isExternal, isIran } from "@/lib/chart/external";
import { marketStructure } from "@/lib/chart/smc";
import Mtf from "./chart/Mtf";
import PositionSize from "./tools/PositionSize";
import { WatchPanel } from "./chart/WatchPanel";
import SideCards from "./chart/SideCards";
import { DataWindow, ObjectTree, NewsPanel, ScreenerPanel, CalendarPanel, FinancialsPanel } from "./chart/SidePanels";
import AlertsPanel, { type AlertDraft } from "./chart/AlertsPanel";

type Props = { instrument: Instrument; instruments: Instrument[]; user: { displayName: string } | null; disclaimer?: string };
const TF_FA = Object.fromEntries(TIMEFRAMES.map((t) => [t, t])) as Record<Timeframe, string>;
const TYPE_ICON: Partial<Record<ChartType, string>> = { bars: "bars", line: "line", stepline: "line", area: "area", baseline: "area" };
type TT = Exclude<Tool, "cursor">;
const TOOL_GROUPS: { fa: string; tools: { id: TT; fa: string; key?: string }[] }[] = [
  { fa: "خطوط", tools: [{ id: "trend", fa: "خط روند", key: "T" }, { id: "ray", fa: "پرتو" }, { id: "extended", fa: "خط ممتد" }, { id: "hline", fa: "خط افقی", key: "H" }, { id: "hray", fa: "پرتو افقی" }, { id: "regression", fa: "کانال رگرسیون" }, { id: "avwap", fa: "VWAP لنگری" }, { id: "vline", fa: "خط عمودی", key: "V" }, { id: "arrow", fa: "پیکان" }, { id: "channel", fa: "کانال موازی" }] },
  { fa: "فیبوناچی و گن", tools: [{ id: "fib", fa: "فیبوناچی اصلاحی", key: "F" }, { id: "fibext", fa: "فیبوناچی گسترشی" }, { id: "fibfan", fa: "بادبزن فیبوناچی" }, { id: "pitchfork", fa: "چنگال اندروز" }, { id: "fibchannel", fa: "کانال فیبوناچی" }, { id: "fibtime", fa: "مناطق زمانی فیبوناچی" }, { id: "fibcircle", fa: "دایره‌های فیبوناچی" }, { id: "gannfan", fa: "بادبزن گن" }, { id: "gannbox", fa: "جعبه‌ی گن" }, { id: "gannsquare", fa: "مربع گن" }, { id: "cycles", fa: "خطوط چرخه‌ای" }, { id: "sine", fa: "موج سینوسی" }] },
  { fa: "الگوها", tools: [{ id: "xabcd", fa: "الگوی هارمونیک XABCD" }, { id: "abcd", fa: "الگوی ABCD" }, { id: "elliott", fa: "امواج الیوت ۰ تا ۵" }, { id: "elliottabc", fa: "موج اصلاحی ABC" }, { id: "headshoulders", fa: "سر و شانه" }, { id: "threedrives", fa: "الگوی سه حرکت" }] },
  { fa: "پیش‌بینی و اندازه", tools: [{ id: "long", fa: "موقعیت خرید (ریسک به بازده)" }, { id: "short", fa: "موقعیت فروش (ریسک به بازده)" }, { id: "measure", fa: "خط‌کش (قیمت و زمان)" }, { id: "pricerange", fa: "بازه‌ی قیمت" }, { id: "daterange", fa: "بازه‌ی زمان" }, { id: "fixedvp", fa: "پروفایل حجم بازه" }] },
  { fa: "اشکال و متن", tools: [{ id: "rect", fa: "مستطیل", key: "R" }, { id: "ellipse", fa: "بیضی" }, { id: "circle", fa: "دایره" }, { id: "triangle", fa: "مثلث" }, { id: "path", fa: "مسیر آزاد" }, { id: "highlighter", fa: "ماژیک" }, { id: "callout", fa: "حباب متن" }, { id: "note", fa: "یادداشت" }, { id: "text", fa: "متن" }, { id: "label", fa: "برچسب قیمت" }] },
];
const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools);
const DRAW_COLORS = ["#2962ff", "#f23645", "#089981", "#ff9800", "#9c27b0", "#00bcd4", "#787b86", "#ffffff"];
const DEFAULT_WL = ["BTCUSDT", "ETHUSDT", "XAUUSD", "USDTIRT", "BTCIRT", "XAUIRT", "SOLUSDT"];
const EV_COLOR: Record<string, string> = { dividend: "#089981", capital: "#2962ff", codal: "#ff9800" };
const EV_LETTER: Record<string, string> = { dividend: "س", capital: "ا", codal: "ک" };
const uid = () => Math.random().toString(36).slice(2, 10);

function useLocal<T>(key: string, init: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(init);
  useEffect(() => { try { const s = localStorage.getItem(key); if (s) setV(JSON.parse(s)); } catch {} }, [key]);
  const set = useCallback((x: T) => { setV(x); try { localStorage.setItem(key, JSON.stringify(x)); } catch {} }, [key]);
  return [v, set];
}
const send = (url: string, body: unknown, method = "PUT") => fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** What people call a symbol: the ticker for exchange codes (TSE_123… → فولاد), else the symbol itself. */
const ticker = (symbol: string, nameFa?: string) => (symbol.startsWith("TSE_") ? nameFa?.split(" — ")[0] || symbol.slice(4) : symbol);
type SetPage = "date" | "lines" | "look" | "show" | "keys";
const SET_PAGES: { k: SetPage; fa: string; sub: string; ic: string }[] = [{ k: "date", fa: "تاریخ و ارقام", sub: "", ic: "calendar" }, { k: "lines", fa: "خط‌ها و شمارش", sub: "شبکه، آخرین قیمت، شمارش معکوس", ic: "line" },
  { k: "look", fa: "رنگ و ظاهر", sub: "رنگ کندل، پس‌زمینه، اندازه‌ی متن", ic: "image" }, { k: "show", fa: "نمایش روی چارت", sub: "پروفایل حجم، رویدادها، آهنربا", ic: "eye" }, { k: "keys", fa: "میانبرهای صفحه‌کلید", sub: "رسم، بزرگ‌نمایی، برگشت", ic: "help" }];
const KEYS: [string, string][] = [["Alt T", "خط روند"], ["Alt H", "خط افقی"], ["Alt V", "خط عمودی"], ["Alt F", "فیبوناچی"], ["Alt R", "مستطیل"], ["Alt G", "رفتن به تاریخ"], ["/", "اندیکاتورها"], ["+ −", "بزرگ‌نمایی"], ["← →", "جابه‌جایی"], ["Ctrl D", "کپی رسم"], ["Delete", "حذف رسم"], ["Ctrl Z", "برگشت"], ["Ctrl Shift Z", "دوباره"]];
type RTrade = { side: "long" | "short"; t: number; price: number; exitT: number; exitPrice: number };
type Replay = { start: number; idx: number; playing: boolean; speed: number; pos: { side: "long" | "short"; t: number; price: number } | null; trades: RTrade[] };

/** A typed date, Jalali (year below 1700) or Gregorian, Persian digits allowed. */
const anyDate = (v: string) => { const m = v.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).trim().match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/); if (!m) return NaN; const [y, mo, d] = [+m[1], +m[2], +m[3]]; if (mo < 1 || mo > 12 || d < 1 || d > 31) return NaN; return y < 1700 ? +jalaliToGregorian(y, mo, d) : Date.UTC(y, mo - 1, d); };
const DRAW_TEXT: Record<string, [string, string]> = { text: ["متن روی چارت", "مثلاً سقف سال قبل"], label: ["برچسب قیمت", "خالی بماند، فقط قیمت نوشته می‌شود"], callout: ["حباب متن", "مثلاً شکست مقاومت با حجم بالا"], note: ["یادداشت", "این یادداشت کنار همین نقطه می‌ماند"] };
const drawText = (init: string, tool: string) => { const [title, placeholder] = DRAW_TEXT[tool] ?? DRAW_TEXT.text; return askText(title, init, { placeholder, max: 200, empty: tool === "label", ok: init ? "ذخیره" : "گذاشتن روی چارت" }); };
export default function Workspace({ instrument: inst, instruments, user, disclaimer }: Props) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<ChartEngine | null>(null);
  const formula = inst.symbol.startsWith("=");
  const [prefs, setPrefs] = useLocal<Prefs>("ng.prefs", DEFAULT_PREFS);
  const [tfPref, setTf] = useLocal<Timeframe>("ng.tf", "1D");
  const tf: Timeframe = !tfAvailable(inst, tfPref) || !TIMEFRAMES.includes(tfPref) ? (inst.timeframes?.[0] ?? "1D") : tfPref;
  // range buttons under the chart: pick a sensible timeframe, then fit that span once the data is in
  const [range, setRange] = useState<string | null>(null); const pendingRange = useRef<{ since: number | null } | null>(null);
  const pickRange = (k: string) => {
    const r = RANGES.find((x) => x.k === k)!; const now = Date.now() / 1000;
    const since = r.k === "ALL" ? null : r.k === "YTD" ? Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000 : now - r.sec;
    const want = inst.timeframes && !inst.timeframes.includes(r.tf) ? (inst.timeframes.includes("1D") ? "1D" : inst.timeframes[0]) : r.tf;
    setRange(k);
    if (want === tf) engine.current?.showSince(since); else { pendingRange.current = { since }; setTf(want); }
  };
  const [type, setType] = useLocal<ChartType>("ng.type", "candles");
  const [box, setBox] = useLocal("ng.box", 0);
  const [overlays, setOverlays] = useLocal<Overlay[]>("ng.overlays", [{ id: "ema20", kind: "ema", period: 20, color: OVERLAY_COLORS[1] }]);
  const [studies, setStudies] = useLocal<Study[]>("ng.studies", [{ id: "rsi", kind: "rsi" }]);
  const [logScale, setLog] = useLocal("ng.log", false);
  const [scaleMode, setScaleMode] = useLocal<"price" | "percent" | "indexed">("ng.scale", "price");
  const [vp, setVp] = useLocal("ng.vp", false);
  const [sp, setSp] = useLocal<"" | "vp" | "tpo">("ng.sp", "");
  const [watch, setWatch] = useLocal<string[]>("ng.watch", DEFAULT_WL);
  const [drawings, setDrawings] = useLocal<Drawing[]>(`ng.draw.${inst.symbol}`, []);
  const [compares, setCompares] = useLocal<{ symbol: string; color: string; nameFa?: string }[]>("ng.compare", []);
  const [showPatterns, setShowPatterns] = useLocal("ng.patterns", false);
  const [showSmc, setShowSmc] = useLocal("ng.smc", false);
  const [showEvents, setShowEvents] = useLocal("ng.events", true);
  const [magnet, setMagnet] = useLocal("ng.magnet", false);
  const [lastTool, setLastTool] = useLocal<Record<number, TT>>("ng.lasttools", {});
  const [favTools, setFavTools] = useLocal<TT[]>("ng.favtools", []);
  // named layouts and drawing style templates (account)
  type DS = { tool: string; color?: string; dash?: boolean; width?: number; def?: boolean };
  const [layouts, setLayouts] = useState<{ name: string; data: { symbol: string; settings: Record<string, unknown> } }[]>([]);
  const [styles, setStyles] = useState<{ name: string; data: DS }[]>([]);
  const [tool, setTool] = useState<Tool>("cursor");
  const [series, setSeries] = useState<SeriesResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverInfo>(null);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [menu, setMenu] = useState<null | string>(null);
  const [modal, setModal] = useState<null | "ind" | "search" | "compare" | { edit: string } | { size: { entry: number; stop: number; target: number } }>(null);
  const [mobile, setMobile] = useState<"chart" | "watch">("chart");
  const [mTools, setMTools] = useState(false);
  const [setPage, setSetPage] = useState<SetPage | null>(null);
  const [sel, setSel] = useState<Drawing | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [events, setEvents] = useState<{ t: number; kind: string; label: string; url?: string }[]>([]);
  const [hits, setHits] = useState<{ list: Hit[]; rates: Map<string, { n: number; ok: number }> } | null>(null);
  const [replay, setReplay] = useState<Replay | null>(null);
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const drawingsRef = useRef(drawings); drawingsRef.current = drawings;
  const replayRef = useRef(replay); replayRef.current = replay;
  const fullRef = useRef<Candle[]>([]);
  const undoRef = useRef<Drawing[][]>([]); const redoRef = useRef<Drawing[][]>([]);
  const [side, setSide] = useLocal<"sym" | "data" | "tree" | "alerts" | "news" | "scr" | "cal" | "fin">("ng.side", "sym");
  const [vo, setVo] = useLocal("ng.chartopts", { countdown: true, sessions: false, grid: true, priceLine: true, up: "#089981", down: "#f23645", bgLight: "", bgDark: "", fontPx: 11, watermark: false });
  const [allHidden, setAllHidden] = useState(false);
  const dec = inst.decimals;
  const tse = inst.market === "stock" && !formula;
  /** priced on Binance: order-flow and futures studies are available */
  const cryptoX = !formula && inst.sources[0]?.provider === "binance";
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2800); };

  // engine lifecycle
  useEffect(() => {
    const e = new ChartEngine(canvasRef.current!, {
      formatPrice: (p) => fmtNum(p, prefsRef.current, Math.abs(p) >= 10000 ? 0 : Math.abs(p) >= 1000 ? Math.min(dec, 2) : formula && Math.abs(p) < 10 ? 4 : undefined),
      formatTime: (t, wt) => fmtTime(t, prefsRef.current, wt),
      onHover: setHover,
      onDrawingsChange: (d) => { redoRef.current = []; undoRef.current.push(drawingsRef.current); if (undoRef.current.length > 50) undoRef.current.shift(); setDrawings(d); setTool("cursor"); },
      onSelect: setSel,
      askText: drawText,
    });
    engine.current = e; for (const i of EXTERNAL_INDICATORS) e.labels.set(i.id, i.fa);
    if (process.env.NODE_ENV !== "production") (window as unknown as { __chart?: ChartEngine }).__chart = e; // for checks in development
    return () => e.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inst.symbol]);
  // legacy overlays were saved as {kind, period}; unknown kinds are dropped
  const ovs = useMemo(() => overlays.filter((o) => byId.has(o.kind)), [overlays]);
  const sts = useMemo(() => studies.filter((s) => s.kind === "script" || byId.has(s.kind) || (tse && isIran(s.kind)) || (cryptoX && isCrypto(s.kind))), [studies, tse, cryptoX]);
  useEffect(() => { const e = engine.current; if (!e) return; e.overlays = ovs; e.studies = sts; e.logScale = logScale; e.scaleMode = scaleMode; e.volumeProfile = vp; e.sessionProfile = sp; e.magnet = magnet; e.request(); }, [ovs, sts, logScale, scaleMode, vp, sp, magnet]);
  useEffect(() => { const e = engine.current; if (!e) return; e.box = box; e.setType(type); }, [type, box]);
  useEffect(() => { engine.current?.setDrawings(drawings); }, [drawings]);
  useEffect(() => { if (engine.current) engine.current.tool = tool; }, [tool]);
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
    const base = prefs.theme === "dark" ? DARK : LIGHT; const a = (c: string) => c + "4d";
    const bg = (prefs.theme === "dark" ? vo.bgDark : vo.bgLight) || base.bg;
    engine.current?.setTheme({ ...base, bg, up: vo.up, down: vo.down, upVol: a(vo.up), downVol: a(vo.down) });
  }, [prefs, vo.up, vo.down, vo.bgLight, vo.bgDark]);
  const watermark = vo.watermark ? (tse ? `${inst.nameFa}\n${TF_NAME[tf]}` : `${inst.symbol}\n${inst.nameFa} · ${TF_NAME[tf]}`) : "";
  useEffect(() => { engine.current?.setViewOpts({ countdown: vo.countdown, sessions: vo.sessions, grid: vo.grid, priceLine: vo.priceLine, drawingsHidden: allHidden, watermark, fontPx: vo.fontPx ?? 11 }); }, [vo, allHidden, watermark]);

  // data: full load, then a live stream (SSE); after a reconnect, refetch to fill the gap. Replay ignores live bars.
  const [live, setLive] = useState(false); const reloadRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => {
    let dead = false, ready = false; setErr(null); setLive(false); setReplay(null);
    const enc = encodeURIComponent(inst.symbol);
    let source = "", reloadAt = 0, retry: ReturnType<typeof setTimeout> | undefined; const base = (x: string) => x.replace(" (آرشیو)", "");
    const load = async (full: boolean, keepView = false) => {
      try {
        const r = await fetch(`/api/candles?symbol=${enc}&tf=${tf}&limit=${full ? 1000 : 5}`);
        const j = await r.json(); if (!r.ok) throw new Error(j.error);
        if (dead) return;
        if (full) { fullRef.current = j.candles; ready = true; source = j.source; if (!replayRef.current) engine.current?.setData(j.candles, TF_SECONDS[tf], keepView); setSeries(j); if (pendingRange.current) { engine.current?.showSince(pendingRange.current.since); pendingRange.current = null; } }
        else if (!replayRef.current) for (const c of j.candles) engine.current?.update(c);
        setErr(null);
      } catch (e) {
        if (dead) return; const x = e as Error; setErr(!navigator.onLine ? "اینترنت شما قطع است." : x.name === "TypeError" || x.name === "SyntaxError" ? "ارتباط با سرور نماگر برقرار نشد." : x.message);
        // never leave another symbol's candles under this one's name; keep trying until the first load works
        if (full && !ready) { fullRef.current = []; setSeries(null); engine.current?.setData([], TF_SECONDS[tf]); clearTimeout(retry); retry = setTimeout(() => load(true), 30_000); }
      }
    };
    load(true); reloadRef.current = () => { setErr(null); return load(true); };
    if (formula) return () => { dead = true; clearTimeout(retry); };
    const es = new EventSource(`/api/stream?symbol=${enc}&tf=${tf}`);
    let dropped = false;
    es.addEventListener("bar", (m) => {
      // live bars wait for this timeframe's history; until then fullRef still holds the previous one
      if (dead || !ready) return;
      const e = JSON.parse((m as MessageEvent).data);
      // another source took over (global ↔ domestic): load its own history instead of mixing two markets in one line
      if (base(e.source) !== base(source)) { if (Date.now() - reloadAt > 15_000) { reloadAt = Date.now(); load(true, true); } return; }
      const f = fullRef.current; const last = f[f.length - 1];
      if (last && last.t === e.candle.t) f[f.length - 1] = e.candle; else if (!last || e.candle.t > last.t) f.push(e.candle);
      if (replayRef.current) return;
      engine.current?.setData(f, TF_SECONDS[tf], true);
      setSeries((s) => s && { ...s, candles: f, source: e.source, backup: e.backup, freshness: e.live ? "live" : s.freshness === "eod" ? "eod" : "delayed", asOf: Math.floor(Date.now() / 1000) });
    });
    es.addEventListener("status", (m) => setLive(JSON.parse((m as MessageEvent).data).live));
    es.onopen = () => { if (dropped) { dropped = false; load(false); } };
    es.onerror = () => { dropped = true; setLive(false); };
    return () => { dead = true; clearTimeout(retry); es.close(); };
  }, [inst.symbol, tf, formula]);

  // compared symbols. One without this timeframe (stocks, gold) is drawn from its daily closes, each shown from the
  // next day on, so an intraday bar never shows a close that had not happened yet.
  const shownCompares = useMemo(() => compares.filter((c) => c.symbol !== inst.symbol), [compares, inst.symbol]);
  const [cmpState, setCmpState] = useState<Record<string, "ok" | "daily" | "error">>({});
  useEffect(() => {
    let dead = false, es: EventSource | null = null; setCmpState({}); if (engine.current) { engine.current.compares = []; engine.current.request(); }
    const get = (sy: string, t: Timeframe) => fetch(`/api/candles?symbol=${encodeURIComponent(sy)}&tf=${t}&limit=1000`).then((r) => (r.ok ? r.json() : null)).then((j) => ({ candles: (j?.candles ?? []) as Candle[], source: (j?.source ?? "") as string })).catch(() => ({ candles: [] as Candle[], source: "" }));
    const load = async () => {
      const list = await Promise.all(shownCompares.map(async (c) => {
        const i = instruments.find((x) => x.symbol === c.symbol); const daily = i ? !tfAvailable(i, tf) : c.symbol.startsWith("TSE_") && !["1D", "1W", "1M"].includes(tf);
        const r = await get(c.symbol, daily ? "1D" : tf); const candles = daily ? r.candles.map((k) => ({ ...k, t: k.t + 86400 })) : r.candles;
        return { ...c, candles, source: r.source, state: candles.length ? (daily ? "daily" as const : "ok" as const) : "error" as const };
      }));
      if (dead || !engine.current) return list; engine.current.compares = list.filter((x) => x.candles.length); engine.current.request(); setCmpState(Object.fromEntries(list.map((x) => [x.symbol, x.state]))); return list;
    };
    if (shownCompares.length) load().then((first) => {
      let list = first; const live = list.filter((x) => x.state === "ok" && !x.symbol.startsWith("=")); if (dead || !live.length) return;
      // their live bars, all on one connection; after a drop, or when another source takes over, the history is loaded again
      let dropped = false, reloadAt = 0; const again = () => { if (Date.now() - reloadAt < 15_000) return; reloadAt = Date.now(); load().then((l) => { list = l; }); };
      es = new EventSource(`/api/stream?symbols=${encodeURIComponent(live.map((x) => x.symbol).join(","))}&tf=${tf}`);
      es.addEventListener("bar", (m) => {
        const e = JSON.parse((m as MessageEvent).data); const c = list.find((x) => x.symbol === e.symbol); if (dead || !c?.candles.length) return; if (c.source.replace(" (آرشیو)", "") !== e.source.replace(" (آرشیو)", "")) return again();
        const f = c.candles, last = f[f.length - 1]; if (last.t === e.candle.t) f[f.length - 1] = e.candle; else if (e.candle.t > last.t) f.push(e.candle); else return;
        engine.current?.request();
      });
      es.onerror = () => { dropped = true; }; es.onopen = () => { if (dropped) { dropped = false; again(); } };
    });
    return () => { dead = true; es?.close(); };
  }, [shownCompares, tf, instruments]);
  const removeCompare = (sy: string) => { const left = compares.filter((c) => c.symbol !== sy); setCompares(left); if (!left.length && scaleMode === "percent") setScaleMode("price"); };
  const addCompare = (sy: string, _add?: boolean, nameFa?: string) => {
    setModal(null);
    if (sy === inst.symbol) return flash("این همان نماد روی چارت است؛ نماد دیگری انتخاب کنید");
    if (compares.some((c) => c.symbol === sy)) return flash("این نماد از قبل روی چارت است؛ اسمش بالای چارت نوشته شده");
    if (compares.length >= 5) return flash("حداکثر ۵ نماد مقایسه");
    setCompares([...compares, { symbol: sy, nameFa, color: OVERLAY_COLORS[(compares.length + 2) % OVERLAY_COLORS.length] }]); if (scaleMode === "price") setScaleMode("percent");
    flash(`${instruments.find((x) => x.symbol === sy)?.nameFa ?? nameFa ?? sy} به چارت اضافه شد`);
  };

  // Iran-specific series (TSE only)
  const iranOn = tse && studies.some((s) => isIran(s.kind));
  useEffect(() => {
    const e = engine.current; if (!e) return; for (const k of [...e.external.keys()]) if (isIran(k)) e.external.delete(k); e.request();
    if (!iranOn) return;
    fetch(`/api/chart/iran?symbol=${inst.symbol}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!j || !engine.current) return; for (const k of Object.keys(j)) engine.current.external.set(k, j[k]); engine.current.request(); }).catch(() => {});
  }, [iranOn, inst.symbol]);
  // order flow and futures statistics (symbols priced on Binance), refreshed every minute
  const cryptoKinds = cryptoX ? [...new Set(studies.filter((s) => isCrypto(s.kind) && !s.hidden).map((s) => s.kind))].sort().join(",") : "";
  useEffect(() => {
    const e = engine.current; if (!e) return; for (const k of [...e.external.keys()]) if (isCrypto(k)) e.external.delete(k); e.request();
    if (!cryptoKinds) return; let dead = false;
    const load = () => fetch(`/api/chart/crypto?symbol=${inst.symbol}&tf=${tf}&kinds=${cryptoKinds}`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (dead || !j || !engine.current) return; for (const k of Object.keys(j)) engine.current.external.set(k, j[k]); engine.current.request(); }).catch(() => {});
    load(); const id = setInterval(load, 60_000); return () => { dead = true; clearInterval(id); };
  }, [cryptoKinds, inst.symbol, tf]);

  // events (dividends, capital increases, Codal, own trades)
  useEffect(() => {
    setEvents([]); if (formula) return;
    fetch(`/api/chart/events?symbol=${inst.symbol}`).then((r) => (r.ok ? r.json() : [])).then(setEvents).catch(() => {});
  }, [inst.symbol, formula, user]);

  // the person's own position, open orders and stop/take orders as lines (trading account, if connected)
  const [tradeLines, setTradeLines] = useState<{ p: number; kind: string; label: string }[]>([]);
  useEffect(() => {
    setTradeLines([]); if (!user || formula) return;
    const load = () => fetch(`/api/trade/chart?symbol=${inst.symbol}`).then((r) => (r.ok ? r.json() : { lines: [] })).then((j) => setTradeLines(j.lines ?? [])).catch(() => {});
    load(); const id = setInterval(load, 15_000); return () => clearInterval(id);
  }, [user, inst.symbol, formula]);
  // markers, pattern levels and auto trendlines
  const shown = useMemo(() => (replay ? fullRef.current.slice(0, replay.idx + 1) : series?.candles ?? []), [replay, series]);
  useEffect(() => {
    const e = engine.current; if (!e) return;
    const c = shown; const m: Marker[] = [];
    if (showEvents) for (const ev of events) {
      if (ev.kind === "buy" || ev.kind === "sell") m.push({ t: ev.t, kind: ev.kind, label: ev.label });
      else m.push({ t: ev.t, kind: "event", label: EV_LETTER[ev.kind] ?? "•", color: EV_COLOR[ev.kind] });
    }
    for (const t of replay?.trades ?? []) { m.push({ t: t.t, kind: t.side === "long" ? "buy" : "sell", label: "" }); m.push({ t: t.exitT, kind: "exit", label: "" }); }
    if (replay?.pos) m.push({ t: replay.pos.t, kind: replay.pos.side === "long" ? "buy" : "sell", label: "" });
    e.levels = []; e.custom = [];
    if (showPatterns && c.length > 40 && !NON_TIME.includes(type)) {
      const from = Math.max(0, c.length - 300);
      const all = [...candlePatterns(c), ...chartPatterns(c)];
      const list = all.filter((h) => h.i >= from);
      const recent = Math.max(0, c.length - 150); // labels only on recent bars, strongest rules: keeps the chart readable
      for (const h of list.filter((h) => h.i >= recent && h.conf >= 0.6).slice(-12)) m.push({ t: c[h.i].t, kind: "pattern", label: h.fa, color: h.bull == null ? "#787b86" : h.bull ? "#089981" : "#f23645", above: h.bull === false });
      for (const d of divergences(c).filter((d) => d.i2 >= from && d.kind === "regular")) m.push({ t: c[d.i2].t, kind: "pattern", label: d.bull ? "واگرایی مثبت" : "واگرایی منفی", color: d.bull ? "#00897b" : "#c62828", above: !d.bull });
      e.levels = zones(c).map((z) => ({ p: z.p, color: z.kind === "support" ? "rgba(8,153,129,.8)" : "rgba(242,54,69,.8)", label: `${z.kind === "support" ? "حمایت" : "مقاومت"} · ${z.touches} برخورد · اطمینان ${Math.round(z.conf * 100)}٪` }));
      e.custom = trendlines(c).map((l) => ({ label: l.kind === "support" ? "روند حمایتی" : "روند مقاومتی", color: l.kind === "support" ? "#26a69a" : "#ef5350", pane: 0 as const, values: c.map((_, i) => (i < l.i1 ? NaN : l.p1 + ((l.p2 - l.p1) / (l.i2 - l.i1)) * (i - l.i1))) }));
      setHits({ list: list.slice(-40).reverse(), rates: hitRate(c, all) });
    } else setHits(null);
    // market structure: swing breaks, order blocks, fair value gaps and liquidity sweeps of the last 400 bars
    e.zones = [];
    if (showSmc && c.length > 40 && !NON_TIME.includes(type)) {
      const base = Math.max(0, c.length - 400); const w = c.slice(base); const ms = marketStructure(w); const UP = "#089981", DN = "#f23645"; const z: ChartZone[] = [];
      for (const b of ms.breaks.slice(-8)) z.push({ t1: w[b.from].t, t2: w[b.i].t, p1: b.p, p2: b.p, color: b.up ? UP : DN, label: b.choch ? "CHoCH" : "BOS", line: true });
      // blocks and gaps that price has closed through are history: only the last few are kept, faded
      for (const o of [...ms.blocks.filter((x) => x.broken == null).slice(-4), ...ms.blocks.filter((x) => x.broken != null).slice(-2)]) z.push({ t1: w[o.i].t, t2: o.broken == null ? null : w[o.broken].t, p1: o.bottom, p2: o.top, color: o.bull ? UP : DN, label: "OB", faint: o.broken != null });
      for (const g of [...ms.gaps.filter((x) => x.broken == null).slice(-4), ...ms.gaps.filter((x) => x.broken != null).slice(-2)]) z.push({ t1: w[g.i].t, t2: g.broken == null ? null : w[g.broken].t, p1: g.bottom, p2: g.top, color: g.bull ? "#2962ff" : "#ff9800", label: "FVG", faint: g.broken != null });
      for (const sw of ms.sweeps.slice(-5)) { z.push({ t1: w[sw.from].t, t2: w[sw.i].t, p1: sw.p, p2: sw.p, color: "#9c27b0", line: true }); m.push({ t: w[sw.i].t, kind: "pattern", label: sw.high ? "جاروی سقف" : "جاروی کف", color: "#9c27b0", above: sw.high }); }
      e.zones = z;
    }
    const TL: Record<string, string> = { position: "#2962ff", buy: "#089981", sell: "#f23645", stop: "#f23645", take: "#089981" };
    e.levels = [...e.levels, ...tradeLines.map((l) => ({ p: l.p, color: TL[l.kind] ?? "#787b86", label: l.label, dash: l.kind !== "position" }))];
    e.markers = m; e.request();
  }, [shown, showPatterns, showSmc, showEvents, events, replay, type, tradeLines]);

  // account layout: load once per symbol, then save changes (debounced)
  const loaded = useRef<string | null>(null);
  useEffect(() => {
    if (!user || formula) return;
    loaded.current = null;
    fetch(`/api/layout?symbol=${inst.symbol}`).then((r) => (r.ok ? r.json() : null)).then((j) => {
      const s = j?.settings;
      if (s) { setTf(s.tf); setType(s.type); setOverlays(s.overlays); setStudies(s.studies); setLog(s.logScale); if (s.scaleMode) setScaleMode(s.scaleMode); if (s.volumeProfile != null) setVp(s.volumeProfile); if (s.box != null) setBox(s.box); }
      if (j?.drawings) setDrawings(j.drawings);
      else if (j && drawingsRef.current.length) send("/api/layout", { symbol: inst.symbol, drawings: drawingsRef.current });
      loaded.current = inst.symbol;
    }).catch(() => {});
    fetch("/api/chart/templates").then((r) => (r.ok ? r.json() : [])).then(setTemplates).catch(() => {});
    fetch("/api/chart/saved?kind=layout").then((r) => (r.ok ? r.json() : [])).then(setLayouts).catch(() => {});
    fetch("/api/chart/saved?kind=drawstyle").then((r) => (r.ok ? r.json() : [])).then(setStyles).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, inst.symbol]);
  useEffect(() => {
    if (!user || loaded.current !== inst.symbol) return;
    const id = setTimeout(() => send("/api/layout", { settings: { tf: tfPref, type, overlays: ovs, studies: sts.filter((s) => s.kind !== "script"), logScale, scaleMode, volumeProfile: vp, box } }), 800);
    return () => clearTimeout(id);
  }, [user, inst.symbol, tfPref, type, ovs, sts, logScale, scaleMode, vp, box]);
  useEffect(() => {
    if (!user || loaded.current !== inst.symbol) return;
    const id = setTimeout(() => send("/api/layout", { symbol: inst.symbol, drawings }), 800);
    return () => clearTimeout(id);
  }, [user, inst.symbol, drawings]);

  useEffect(() => {
    let dead = false; const syms = [...new Set([...watch, inst.symbol])].filter((s) => !s.startsWith("="));
    const load = () => fetch(`/api/quotes?symbols=${syms.join(",")}`).then((r) => r.json()).then((rows: Quote[]) => {
      if (!dead) setQuotes(Object.fromEntries(rows.filter((q) => !("error" in q)).map((q) => [q.symbol, q])));
    }).catch(() => {});
    load(); const id = setInterval(load, 15_000);
    return () => { dead = true; clearInterval(id); };
  }, [watch, inst.symbol]);

  // replay: step through history bar by bar, with practice trades
  const replayTo = (r: Replay) => { setReplay(r); engine.current?.setData(fullRef.current.slice(0, r.idx + 1), TF_SECONDS[tf], true); };
  const startReplay = () => {
    const n = fullRef.current.length; if (n < 60) return flash("برای بازپخش دیتای کافی نیست");
    const start = Math.floor(n * 0.6); replayTo({ start, idx: start, playing: false, speed: 1, pos: null, trades: [] });
    setTool("cursor"); flash("بازپخش: دکمه‌ی پخش یا کلید → برای جلو رفتن؛ نقطه‌ی شروع را با اسلایدر عوض کنید.");
  };
  const stopReplay = async () => {
    const r = replayRef.current; setReplay(null);
    engine.current?.setData(fullRef.current, TF_SECONDS[tf]);
    if (r && r.trades.length && user) {
      const j = await send("/api/chart/replay", { symbol: inst.symbol, tf, startT: fullRef.current[r.start].t, trades: r.trades }, "POST").then((x) => x.json()).catch(() => null);
      if (j?.ok) flash(`نتیجه‌ی تمرین ذخیره شد: ${fmtPct(j.pnlPct, prefsRef.current)}`);
    }
  };
  const stepReplay = (k = 1) => { const r = replayRef.current; if (!r) return; const idx = Math.min(fullRef.current.length - 1, r.idx + k); replayTo({ ...r, idx, playing: r.playing && idx < fullRef.current.length - 1 }); };
  useEffect(() => {
    if (!replay?.playing) return;
    const id = setInterval(() => stepReplay(1), 1000 / replay.speed);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replay?.playing, replay?.speed]);
  const replayTrade = (side: "long" | "short" | "close") => {
    const r = replayRef.current; if (!r) return; const bar = fullRef.current[r.idx];
    if (r.pos && (side === "close" || r.pos.side !== side)) {
      const next: Replay = { ...r, pos: null, trades: [...r.trades, { ...r.pos, exitT: bar.t, exitPrice: bar.c }] };
      if (side !== "close") next.pos = { side, t: bar.t, price: bar.c };
      replayTo(next); return;
    }
    if (!r.pos && side !== "close") replayTo({ ...r, pos: { side, t: bar.t, price: bar.c } });
  };
  const replayPnl = (r: Replay) => {
    const closed = r.trades.reduce((acc, x) => acc * (1 + (x.side === "long" ? x.exitPrice / x.price - 1 : x.price / x.exitPrice - 1)), 1);
    const c = fullRef.current[r.idx]?.c ?? 0; const open = r.pos ? (r.pos.side === "long" ? c / r.pos.price - 1 : r.pos.price / c - 1) : 0;
    return { closed: (closed - 1) * 100, open: open * 100, wins: r.trades.filter((x) => (x.side === "long" ? x.exitPrice > x.price : x.exitPrice < x.price)).length };
  };

  // indicators
  // bars of other timeframes for indicators set to them; refreshed every minute
  const htfKey = [...new Set([...ovs, ...sts].map((x) => x.tf).filter((t): t is string => !!t && t !== tf))].sort().join(",");
  useEffect(() => {
    if (!htfKey || formula) return; let dead = false;
    const load = () => htfKey.split(",").forEach((t) => fetch(`/api/candles?symbol=${encodeURIComponent(inst.symbol)}&tf=${t}&limit=1000`).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!dead && j?.candles) engine.current?.setHtf(t, j.candles); }).catch(() => {}));
    load(); const id = setInterval(load, 60_000); return () => { dead = true; clearInterval(id); };
  }, [htfKey, inst.symbol, formula, tf]);
  const [srcFor, setSrcFor] = useState<string | null>(null);
  const extraRef = useRef<{ src?: string; tf?: string } | null>(null);
  const addIndicator = (id: string) => {
    const src = srcFor ?? undefined; setSrcFor(null);
    if (isExternal(id)) { if (sts.some((s) => s.kind === id)) flash("این پنل روی چارت هست"); else if (sts.length >= 6) flash("حداکثر ۶ پنل جدا"); else setStudies([...sts, { id: uid(), kind: id }]); setModal(null); return; }
    const ind = byId.get(id); if (!ind) return;
    if (ind.pane === "main") setOverlays([...ovs, { id: uid(), kind: id, params: defaults(ind), color: OVERLAY_COLORS[ovs.length % OVERLAY_COLORS.length], src }]);
    else { if (sts.length >= 6) return flash("حداکثر ۶ پنل جدا"); setStudies([...sts, { id: uid(), kind: id, params: defaults(ind), src }]); }
    flash(src ? `${ind.fa} روی ${indName([...ovs, ...sts].find((x) => x.id === src) ?? { id: "", kind: "" })} اضافه شد` : `${ind.fa} اضافه شد`);
  };
  const paramsOf = (x: Overlay | Study): Record<string, number> => { const ind = byId.get(x.kind); const base: Record<string, number> = ind ? defaults(ind) : {}; return { ...base, ...(x.params ?? {}), ...("period" in x && x.period != null ? { length: x.period } : {}) }; };
  // alerts are set up in the side panel, without leaving the chart
  const [alertDraft, setAlertDraft] = useState<AlertDraft | null>(null);
  const openAlert = (d: Omit<AlertDraft, "n"> = { kind: "cross_above" }) => { setAlertDraft({ ...d, n: Date.now() }); setSide("alerts"); setMobile("watch"); setMTools(false); };
  const indAlert = (x: Overlay | Study) => openAlert({ kind: "indicator", params: { ind: x.kind, tf: x.tf ?? tf, p: paramsOf(x) } });
  const indName = (x: Overlay | Study) => { const ir = EXTERNAL_INDICATORS.find((i) => i.id === x.kind); if (ir) return ir.fa; const ind = byId.get(x.kind); if (!ind) return x.kind; const p = paramsOf(x); return `${ind.en} ${ind.params.map((q) => p[q.key]).join(" ")}`; };
  const saveTemplate = async (name: string) => { const r = await send("/api/chart/templates", { name, data: { overlays: ovs, studies: sts.filter((s) => s.kind !== "script") } }, "POST"); if (r.ok) { setTemplates(await r.json()); flash("قالب ذخیره شد"); } else flash((await r.json()).error ?? "خطا"); };
  const applyTemplate = (t: Template) => { setOverlays(t.data.overlays as Overlay[]); setStudies(t.data.studies as Study[]); setModal(null); flash(`قالب «${t.name}» اعمال شد`); };
  const deleteTemplate = async (id: number) => { const r = await fetch(`/api/chart/templates?id=${id}`, { method: "DELETE" }); if (r.ok) setTemplates(await r.json()); };

  // share link and image
  const share = async () => {
    const r = await send("/api/chart/share", { symbol: inst.symbol, tf, type, overlays: ovs, studies: sts.filter((s) => byId.has(s.kind)), drawings }, "POST");
    const j = await r.json(); if (!r.ok) return flash(j.error ?? "خطا");
    const url = location.origin + j.url; try { await navigator.clipboard.writeText(url); flash("لینک چارت کپی شد"); } catch { await askText("لینک چارت", url, { copy: true }); }
  };
  const snapshot = () => { const u = engine.current?.snapshot(); if (!u) return; const a = document.createElement("a"); a.href = u; a.download = `${inst.symbol.replace(/[^A-Z0-9_]/gi, "_")}-${tf}.png`; a.click(); };
  const undo = () => { const prev = undoRef.current.pop(); if (prev) { redoRef.current.push(drawingsRef.current); setDrawings(prev); } };
  const redo = () => { const nx = redoRef.current.pop(); if (nx) { undoRef.current.push(drawingsRef.current); setDrawings(nx); } };
  // edits from the object tree go through the same history
  const curSettings = () => ({ tf: tfPref, type, overlays: ovs, studies: sts.filter((s) => s.kind !== "script"), logScale, scaleMode, volumeProfile: vp, box });
  const saveLayout = async () => {
    const name = await askText("نام این چیدمان:", layouts[0]?.name ?? ""); if (!name?.trim()) return;
    const r = await send("/api/chart/saved", { kind: "layout", name: name.trim().slice(0, 40), data: { symbol: inst.symbol, settings: curSettings() } });
    if (r.ok) { setLayouts(await r.json()); flash("چیدمان ذخیره شد"); } else flash((await r.json().catch(() => ({}))).error ?? "ذخیره نشد");
  };
  const loadLayout = async (l: (typeof layouts)[number]) => {
    const st = l.data.settings as ReturnType<typeof curSettings>; setMenu(null);
    // save as the account settings first, so the chart of the other symbol opens with them
    await send("/api/layout", { settings: st }).catch(() => null);
    setTf(st.tf); setType(st.type); setOverlays(st.overlays); setStudies(st.studies); setLog(st.logScale); if (st.scaleMode) setScaleMode(st.scaleMode); if (st.volumeProfile != null) setVp(st.volumeProfile); if (st.box != null) setBox(st.box);
    if (l.data.symbol !== inst.symbol) router.push(`/chart/${encodeURIComponent(l.data.symbol)}`); else flash(`چیدمان «${l.name}» باز شد`);
  };
  const deleteLayout = async (name: string) => { const r = await fetch(`/api/chart/saved?kind=layout&name=${encodeURIComponent(name)}`, { method: "DELETE" }); if (r.ok) setLayouts(await r.json()); };
  const saveStyle = async (def: boolean) => {
    if (!sel) return; const name = await askText("نام قالب:", `${ALL_TOOLS.find((t) => t.id === sel.tool)?.fa ?? sel.tool} ${styles.filter((x) => x.data.tool === sel.tool).length + 1}`); if (!name?.trim()) return;
    const r = await send("/api/chart/saved", { kind: "drawstyle", name: name.trim().slice(0, 40), data: { tool: sel.tool, color: sel.color, dash: sel.dash, width: sel.width, def: def || undefined } });
    if (r.ok) { setStyles(await r.json()); flash("قالب ذخیره شد"); } else flash((await r.json().catch(() => ({}))).error ?? "ذخیره نشد");
  };
  const deleteStyle = async (name: string) => { const r = await fetch(`/api/chart/saved?kind=drawstyle&name=${encodeURIComponent(name)}`, { method: "DELETE" }); if (r.ok) setStyles(await r.json()); };
  const applyStyle = (d: DS) => { const patch = { color: d.color, dash: d.dash, width: d.width }; engine.current?.updateSelected(patch); if (sel) setSel({ ...sel, ...patch }); setMenu(null); };
  useEffect(() => { if (engine.current) engine.current.toolStyle = Object.fromEntries(styles.filter((x) => x.data.def).map((x) => [x.data.tool, { color: x.data.color, dash: x.data.dash, width: x.data.width }])); }, [styles]);
  const editDrawings = (d: Drawing[]) => { redoRef.current = []; undoRef.current.push(drawingsRef.current); setDrawings(d); };
  const goToDate = async () => { const v = await askText("رفتن به تاریخ", "", { placeholder: "1404-01-15", note: "شمسی یا میلادی، مثلاً 2025-03-21", ltr: true, ok: "برو" }); if (!v) return; const t = anyDate(v); if (Number.isNaN(t)) return flash("تاریخ نامعتبر است"); engine.current?.goTo(t / 1000); };

  // keyboard: typing opens symbol search (TradingView habit); Alt+key picks a drawing tool
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName; if (modal || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) { e.preventDefault(); redo(); return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
      if (e.altKey && e.code === "KeyG") { e.preventDefault(); goToDate(); return; }
      if (e.altKey) { const t = ALL_TOOLS.find((x) => x.key && e.code === `Key${x.key}`); if (t) { e.preventDefault(); setTool(t.id); } return; }
      if (e.metaKey || e.ctrlKey) return;
      if (replayRef.current && e.key === "ArrowRight") { e.preventDefault(); stepReplay(1); return; }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { engine.current?.scrollBars(e.key === "ArrowLeft" ? 5 : -5); return; }
      if (e.key === "+" || e.key === "=") { engine.current?.zoom(1.2); return; }
      if (e.key === "-") { engine.current?.zoom(1 / 1.2); return; }
      if (e.key === "/") { e.preventDefault(); setModal("ind"); return; }
      if (/^[a-zA-Z]$/.test(e.key)) setModal("search");
      if (e.key === "Escape") { setMenu(null); setTool("cursor"); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modal]);

  const last = shown[shown.length - 1];
  const h = hover?.candle ?? last;
  const prevClose = h ? shown[Math.max(0, (hover?.index ?? shown.length - 1) - 1)]?.c : undefined;
  const chg = h && prevClose ? ((h.c - prevClose) / prevClose) * 100 : 0;
  const q = quotes[inst.symbol];
  const P = (n: number) => fmtNum(n, prefs, Math.abs(n) >= 1000 ? Math.min(dec, 2) : formula && Math.abs(n) < 10 ? 4 : undefined);
  // "آرشیو": no source answered and the bars come from our own archive, however recent they look
  const archived = !!series?.source.includes("آرشیو"); const stale = archived || (series ? Date.now() / 1000 - series.asOf > 120 : false);
  const editing = modal && typeof modal === "object" && "edit" in modal ? [...ovs, ...sts].find((x) => x.id === modal.edit) : undefined;
  const sizing = modal && typeof modal === "object" && "size" in modal ? modal.size : null;
  const rp = replay ? replayPnl(replay) : null;
  const toolFa = ALL_TOOLS.find((t) => t.id === tool)?.fa;

  return (
    <div className={`ws ${mobile === "watch" ? "m-watch" : ""} ${mTools ? "m-tools" : ""}`} onClick={() => setMenu(null)}>
      <header className="topbar" onClick={(e) => e.stopPropagation()}>
        <span className="brand">نماگر</span>
        <button className="tb-btn sym-btn" onClick={() => setModal("search")} title={inst.nameFa}>{inst.symbol.startsWith("=") ? <Icon n="search" /> : <SymbolIcon symbol={inst.symbol} name={inst.nameFa} market={inst.market} size={22} />}<span className="ltr">{ticker(inst.symbol, inst.nameFa)}</span><Icon n="chev" size={14} /></button>
        <button className="tb-btn hide-sm" title="مقایسه با نماد دیگر" onClick={() => setModal("compare")}><Icon n="compare" /></button>
        <span className="sep" />
        <div style={{ position: "relative" }}>
          <button className="tb-btn tf-btn" title={`تایم‌فریم: ${TF_NAME[tf]}`} aria-expanded={menu === "tf"} onClick={() => setMenu(menu === "tf" ? null : "tf")}><b className="ltr">{TF_FA[tf]}</b><Icon n="chev" size={14} /></button>
          {menu === "tf" && <div className="menu tf-menu" onClick={(e) => e.stopPropagation()}>
            {TIMEFRAMES.map((t) => { const off = !tfAvailable(inst, t); return (
              <div key={t} className={`tf-row ${t === tf ? "on" : ""} ${off ? "off" : ""}`} title={off ? "این نماد فقط دیتای پایان‌روز دارد" : undefined}>
                <button className="tf-pick" disabled={off} onClick={() => { setTf(t); setRange(null); setMenu(null); }}><b className="ltr">{t}</b><span>{TF_NAME[t]}</span></button>
              </div>); })}
          </div>}
        </div>
        <span className="sep" />
        <div style={{ position: "relative" }}>
          <button className="tb-btn" title="نوع نمودار" onClick={() => setMenu(menu === "type" ? null : "type")}><Icon n={TYPE_ICON[type] ?? "candles"} /></button>
          {menu === "type" && <div className="menu" style={{ maxHeight: "70vh", overflow: "auto" }}>
            {(Object.keys(TYPE_FA) as ChartType[]).map((t) => <button key={t} onClick={() => { setType(t); setMenu(null); }}><span><Icon n={TYPE_ICON[t] ?? "candles"} /> {TYPE_FA[t]}</span>{t === type && <Icon n="check" size={14} />}</button>)}
            {NON_TIME.includes(type) && <label className="param-row" style={{ padding: "6px 12px" }} onClick={(e) => e.stopPropagation()}><span>اندازه‌ی جعبه (۰ = خودکار)</span><input type="number" min={0} step="any" className="num" style={{ width: 90 }} value={box} onChange={(e) => setBox(Math.max(0, Number(e.target.value) || 0))} /></label>}
          </div>}
        </div>
        <button className="tb-btn" onClick={() => setModal("ind")} title="اندیکاتورها (/)"><Icon n="fx" /><span className="hide-sm">اندیکاتورها</span></button>
        <button className={`tb-btn ${showPatterns ? "on" : ""}`} title="تشخیص الگو، حمایت/مقاومت، خط روند و واگرایی" onClick={() => setShowPatterns(!showPatterns)}><Icon n="pattern" /><span className="hide-sm">الگوها</span></button>
        <button className={`tb-btn hide-sm ${showSmc ? "on" : ""}`} title="ساختار بازار: شکست ساختار (BOS) و تغییر جهت (CHoCH)، اردر بلاک (OB)، شکاف ارزش منصفانه (FVG) و جاروی نقدینگی" onClick={() => setShowSmc(!showSmc)}><Icon n="layers" /><span className="hide-sm">ساختار</span></button>
        <button className={`tb-btn hide-sm ${replay ? "on" : ""}`} title="بازپخش تاریخچه برای تمرین" onClick={() => (replay ? stopReplay() : startReplay())}><Icon n="replay" /><span className="hide-sm">بازپخش</span></button>
        <button className="tb-btn" title="هشدار برای این نماد" onClick={() => openAlert()}><Icon n="bell" /><span className="hide-sm">هشدار</span></button>
        <button className="tb-btn hide-sm" title="انتشار تحلیل با همین چارت و رسم‌ها" onClick={() => { localStorage.setItem("ng.idea.draft", JSON.stringify({ symbol: inst.symbol, tf, type, overlays: ovs, studies: sts.filter((x) => byId.has(x.kind)), drawings })); location.href = `/ideas/new?symbol=${inst.symbol}`; }}><Icon n="bulb" /><span className="hide-sm">انتشار تحلیل</span></button>
        <span style={{ flex: 1 }} />
        {user && <div style={{ position: "relative" }}>
          <button className="tb-btn" title="چیدمان‌های ذخیره‌شده" onClick={() => setMenu(menu === "layouts" ? null : "layouts")}><Icon n="savelayout" /><span className="hide-sm">چیدمان</span></button>
          {menu === "layouts" && <div className="menu lay-menu">
            <button onClick={() => { setMenu(null); saveLayout(); }}><span>ذخیره‌ی چیدمان فعلی…</span></button>
            <h4>چیدمان‌های من</h4>
            {layouts.length === 0 && <p className="muted" style={{ padding: "4px 12px", fontSize: 11 }}>نماد، تایم‌فریم، نوع چارت و اندیکاتورها را با یک نام ذخیره کنید و بعداً با یک کلیک برگردید.</p>}
            {layouts.map((l) => <div key={l.name} className="ds-row"><button onClick={() => loadLayout(l)}><span>{l.name}</span><span className="muted ltr">{l.data.symbol} · {String(l.data.settings.tf)}</span></button><button className="ds-x" title="حذف چیدمان" onClick={() => deleteLayout(l.name)}><Icon n="close" size={13} /></button></div>)}
          </div>}
        </div>}
        <a className="tb-btn hide-sm" href="/charts" title="چند چارت کنار هم"><Icon n="layout" /></a>
        <button className="tb-btn hide-sm" title="لینک اشتراک این چارت" onClick={share}><Icon n="share" /></button>
        <button className="tb-btn hide-sm" title="ذخیره‌ی تصویر چارت" onClick={snapshot}><Icon n="camera" /></button>
        <button className="tb-btn" title="تغییر پوسته" onClick={() => setPrefs({ ...prefs, theme: prefs.theme === "dark" ? "light" : "dark" })}><Icon n={prefs.theme === "dark" ? "sun" : "moon"} /></button>
        <div style={{ position: "relative" }}>
          <button className="tb-btn" title="تنظیمات چارت" onClick={() => { setSetPage(null); setMenu(menu === "settings" ? null : "settings"); }}><Icon n="gear" /></button>
          {menu === "settings" && (
            <div className="menu set-menu" style={{ left: 0 }} onClick={(e) => e.stopPropagation()}>
              {!setPage ? <div className="set-pg" key="root">
                {SET_PAGES.map((x) => <button key={x.k} className="set-go" onClick={() => setSetPage(x.k)}><Icon n={x.ic} size={17} /><span><b>{x.fa}</b><em>{x.k === "date" ? `${prefs.calendar === "jalali" ? "جلالی" : "میلادی"} · ارقام ${prefs.digits === "fa" ? "فارسی" : "لاتین"}` : x.sub}</em></span><Icon n="chev" size={13} /></button>)}
              </div> : <div className="set-pg in" key={setPage}>
                <div className="set-head"><button className="set-back" title="بازگشت" aria-label="بازگشت به تنظیمات" onClick={() => setSetPage(null)}><Icon n="right" size={17} /></button><b>{SET_PAGES.find((x) => x.k === setPage)!.fa}</b></div>
                {setPage === "date" && <>
              <h4>تقویم</h4>
              <button onClick={() => setPrefs({ ...prefs, calendar: "jalali" })}>جلالی {prefs.calendar === "jalali" && <Icon n="check" size={14} />}</button>
              <button onClick={() => setPrefs({ ...prefs, calendar: "gregorian" })}>میلادی {prefs.calendar === "gregorian" && <Icon n="check" size={14} />}</button>
              <h4>ارقام</h4>
              <button onClick={() => setPrefs({ ...prefs, digits: "fa" })}>فارسی ۱۲۳ {prefs.digits === "fa" && <Icon n="check" size={14} />}</button>
              <button onClick={() => setPrefs({ ...prefs, digits: "latn" })}>لاتین 123 {prefs.digits === "latn" && <Icon n="check" size={14} />}</button>
                </>}
                {setPage === "lines" && <>
              <button onClick={() => setVo({ ...vo, countdown: !vo.countdown })}>شمارش معکوس بسته شدن کندل {vo.countdown && <Icon n="check" size={14} />}</button>
              <button onClick={() => setVo({ ...vo, sessions: !vo.sessions })}>خط شروع هر روز {vo.sessions && <Icon n="check" size={14} />}</button>
              <button onClick={() => setVo({ ...vo, grid: !vo.grid })}>خطوط شبکه {vo.grid && <Icon n="check" size={14} />}</button>
              <button onClick={() => setVo({ ...vo, priceLine: !vo.priceLine })}>خط آخرین قیمت {vo.priceLine && <Icon n="check" size={14} />}</button>
                </>}
                {setPage === "look" && <>
              <div className="clr-row"><span>رنگ صعودی</span>{["#089981", "#26a69a", "#2962ff", "#22c55e", "#111111"].map((c) => <button key={c} className={`sw ${vo.up === c ? "on" : ""}`} style={{ background: c }} title={c} onClick={() => setVo({ ...vo, up: c })} />)}</div>
              <div className="clr-row"><span>رنگ نزولی</span>{["#f23645", "#ef5350", "#ff9800", "#e91e63", "#9e9e9e"].map((c) => <button key={c} className={`sw ${vo.down === c ? "on" : ""}`} style={{ background: c }} title={c} onClick={() => setVo({ ...vo, down: c })} />)}</div>
              <button onClick={() => setVo({ ...vo, watermark: !vo.watermark })}>نام نماد در پس‌زمینه {vo.watermark && <Icon n="check" size={14} />}</button>
              <div className="clr-row"><span>پس‌زمینه</span>{(prefs.theme === "dark" ? ["", "#0b0e14", "#131722", "#1b1b1f", "#0f1a17"] : ["", "#f7f8fa", "#f3f6fb", "#fbf8f1", "#f4f9f6"]).map((c) => {
                const cur = prefs.theme === "dark" ? vo.bgDark : vo.bgLight; const shown = c || (prefs.theme === "dark" ? DARK.bg : LIGHT.bg);
                return <button key={c || "def"} className={`sw ${(cur ?? "") === c ? "on" : ""}`} style={{ background: shown }} title={c ? c : "پیش‌فرض"} onClick={() => setVo(prefs.theme === "dark" ? { ...vo, bgDark: c } : { ...vo, bgLight: c })} />; })}</div>
              <div className="clr-row"><span>اندازه‌ی متن</span>{[10, 11, 12, 13].map((n) => <button key={n} className={`fs ${(vo.fontPx ?? 11) === n ? "on" : ""}`} onClick={() => setVo({ ...vo, fontPx: n })} title={`${n} پیکسل`}>{n.toLocaleString("fa-IR")}</button>)}</div>
                </>}
                {setPage === "show" && <>
              <button onClick={() => setVp(!vp)}>پروفایل حجم بازه‌ی دیده‌شده {vp && <Icon n="check" size={14} />}</button>
              <button onClick={() => setSp(sp === "vp" ? "" : "vp")} title="برای هر روز (کندل تا یک‌ساعته)، هر هفته (تا دوازده‌ساعته) یا هر ماه (کندل روزانه): پرمعامله‌ترین قیمت و ناحیه‌ی ارزش">پروفایل حجم هر جلسه {sp === "vp" && <Icon n="check" size={14} />}</button>
              <button onClick={() => setSp(sp === "tpo" ? "" : "tpo")} title="مارکت پروفایل: قیمت در هر جلسه چند دوره در هر سطح مانده است؛ حروف آبی محدوده‌ی آغازین جلسه‌اند">پروفایل زمانی هر جلسه (TPO) {sp === "tpo" && <Icon n="check" size={14} />}</button>
              <button onClick={() => setShowEvents(!showEvents)}>رویدادها (سود، افزایش سرمایه، کدال، معامله‌های من) {showEvents && <Icon n="check" size={14} />}</button>
              <button onClick={() => setMagnet(!magnet)}>آهنربا {magnet && <Icon n="check" size={14} />}</button>
                </>}
                {setPage === "keys" && <dl className="set-keys">{KEYS.map(([k, fa]) => <div key={k}><dt>{fa}</dt><dd dir="ltr">{k.split(" ").map((x, n) => <kbd key={n}>{x}</kbd>)}</dd></div>)}</dl>}
              </div>}
            </div>
          )}
        </div>
        <div style={{ position: "relative" }}>
          {user ? <button className="tb-btn" title="حساب کاربری" onClick={() => setMenu(menu === "account" ? null : "account")}><Icon n="user" /><span className="hide-sm">{user.displayName}</span></button>
            : <a className="tb-btn" href={`/login?next=/chart/${encodeURIComponent(inst.symbol)}`} style={{ background: "var(--accent)", color: "#fff" }}>ورود</a>}
          {menu === "account" && <div className="menu" style={{ left: 0 }}><a href="/account">حساب کاربری</a><button onClick={async () => { await fetch("/api/auth/logout", { method: "POST" }); router.refresh(); }}>خروج</button></div>}
        </div>
      </header>

      <div className="body" dir="ltr">
        <nav className="lefttools" onClick={(e) => e.stopPropagation()}>
          <button className={`tool ${tool === "cursor" ? "on" : ""}`} title="نشانگر" onClick={() => setTool("cursor")}><Icon n="cursor" /></button>
          {TOOL_GROUPS.map((g, gi) => {
            const cur = g.tools.find((t) => t.id === tool) ?? g.tools.find((t) => t.id === lastTool[gi]) ?? g.tools[0];
            return (
              <div key={gi} className="toolgrp" onClick={(e) => e.stopPropagation()}>
                <button className={`tool ${g.tools.some((t) => t.id === tool) ? "on" : ""}`} title={cur.fa + (cur.key ? ` (Alt+${cur.key})` : "")} onClick={() => { if (tool === cur.id) setMenu(menu === `tools${gi}` ? null : `tools${gi}`); else { setTool(cur.id); setMenu(null); } setMTools(false); }}><Icon n={cur.id} /></button>
                <button className="tool-more" title={g.fa} onClick={() => setMenu(menu === `tools${gi}` ? null : `tools${gi}`)} />
                {menu === `tools${gi}` && <div className="menu toolmenu" dir="rtl"><h4>{g.fa}</h4>{g.tools.map((t) => <div key={t.id} className="tm-row"><span role="button" tabIndex={0} className={`tm-star ${favTools.includes(t.id) ? "on" : ""}`} title={favTools.includes(t.id) ? "حذف از نوار علاقه‌مندی‌ها" : "افزودن به نوار علاقه‌مندی‌ها"} onClick={(e) => { e.stopPropagation(); setFavTools(favTools.includes(t.id) ? favTools.filter((x) => x !== t.id) : [...favTools, t.id].slice(0, 12)); }}><Icon n="star" size={14} /></span><button onClick={() => { setTool(t.id); setLastTool({ ...lastTool, [gi]: t.id }); setMenu(null); setMTools(false); }}><span><Icon n={t.id} /> {t.fa}</span><span className="muted ltr">{t.key ? `Alt+${t.key}` : ""}</span></button></div>)}</div>}
              </div>
            );
          })}
          <span style={{ height: 8 }} />
          <button className={`tool ${magnet ? "on" : ""}`} title="آهنربا" onClick={() => setMagnet(!magnet)}><Icon n="magnet" /></button>
          <button className="tool" title="برگرداندن (Ctrl+Z)" onClick={undo}><Icon n="undo" /></button>
          <button className="tool" title="دوباره (Ctrl+Shift+Z)" onClick={redo}><Icon n="redo" /></button>
          <button className={`tool ${allHidden ? "on" : ""}`} title={allHidden ? "نمایش رسم‌ها" : "پنهان کردن همه‌ی رسم‌ها"} onClick={() => setAllHidden(!allHidden)}><Icon n={allHidden ? "eyeoff" : "eye"} /></button>
          <button className={`tool ${drawings.length && drawings.every((d) => d.locked) ? "on" : ""}`} title="قفل همه‌ی رسم‌ها" onClick={() => { const all = drawings.length > 0 && drawings.every((d) => d.locked); editDrawings(drawings.map((d) => ({ ...d, locked: !all }))); }}><Icon n="lockall" /></button>
          <button className="tool" title="پاک‌کردن همه‌ی رسم‌ها" onClick={async () => { if (drawings.length && (await askYes("همه‌ی رسم‌های این نماد پاک شود؟"))) engine.current?.clearDrawings(); }}><Icon n="trash" /></button>
        </nav>

        <main className="chartwrap">
          <canvas ref={canvasRef} />
          {favTools.length > 0 && !sel && <div className="favbar" onClick={(e) => e.stopPropagation()}>
            {favTools.map((id) => <button key={id} className={tool === id ? "on" : ""} title={ALL_TOOLS.find((t) => t.id === id)?.fa} onClick={() => setTool(tool === id ? "cursor" : id)}><Icon n={id} size={16} /></button>)}
          </div>}
          <div className="legend">
            <div className="title"><span className="ltr">{ticker(inst.symbol, inst.nameFa)}</span><span className="muted">· <span className="ltr">{TF_FA[tf]}</span> · {TYPE_FA[type]}</span>{series?.backup && <span className="leg-tag" title="قیمت جهانی الان در دسترس نیست. این قیمت بازار داخل ایران است و ممکن است با قیمت جهانی فرق داشته باشد.">بازار داخلی</span>}
              {h && <span className={chg >= 0 ? "up" : "down"} style={{ fontSize: 12 }}>{fmtPct(chg, prefs)}</span>}</div>
            {h && <div className="ohlc" style={{ color: h.c >= h.o ? "var(--up)" : "var(--down)" }}>
              <span><b className="muted">O</b> {P(h.o)}</span><span><b className="muted">H</b> {P(h.h)}</span><span><b className="muted">L</b> {P(h.l)}</span><span><b className="muted">C</b> {P(h.c)}</span>{h.v > 0 && <span><b className="muted">Vol</b> {fmtCompact(h.v, prefs)}</span>}
            </div>}
            {ovs.map((o) => (
              <div key={o.id} className="leg-row" style={{ color: o.color, opacity: o.hidden ? 0.45 : 1 }}>
                <span>{indName(o)}{o.tf && <em className="leg-tag">{o.tf}</em>}{o.src && <em className="leg-tag">روی {indName([...ovs, ...sts].find((x) => x.id === o.src) ?? { id: "", kind: "?" })}</em>}</span>
                {!o.hidden && hover?.values.filter((v) => v.owner === o.id).slice(0, 3).map((v) => <span key={v.label} style={{ color: v.color }}>{Number.isNaN(v.value) ? "—" : P(v.value)}</span>)}
                <span className="leg-act">
                  <button title="نمایش/پنهان" onClick={() => setOverlays(ovs.map((x) => (x.id === o.id ? { ...x, hidden: !x.hidden } : x)))}><Icon n="eye" size={13} /></button>
                  <button title="اندیکاتور روی این" onClick={() => { setSrcFor(o.id); setModal("ind"); flash(`اندیکاتوری انتخاب کنید تا روی ${indName(o)} محاسبه شود`); }}><Icon n="plus" size={13} /></button>
                  {!o.src && <button title="هشدار روی این اندیکاتور" onClick={() => indAlert(o)}><Icon n="bell" size={13} /></button>}
                  <button title="تنظیمات" onClick={() => setModal({ edit: o.id })}><Icon n="gear" size={13} /></button>
                  <button title="حذف" onClick={() => setOverlays(ovs.filter((x) => x.id !== o.id && x.src !== o.id))}><Icon n="close" size={13} /></button>
                </span>
              </div>
            ))}
            {sts.filter((s) => s.kind !== "script").map((s) => (
              <div key={s.id} className="leg-row" style={{ opacity: s.hidden ? 0.45 : 1 }}>
                <span className="muted"><Icon n="pattern" size={12} /> {indName(s)}{s.tf && <em className="leg-tag">{s.tf}</em>}{s.src && <em className="leg-tag">روی {indName([...ovs, ...sts].find((x) => x.id === s.src) ?? { id: "", kind: "?" })}</em>}</span>
                <span className="leg-act">
                  <button title="نمایش/پنهان" onClick={() => setStudies(sts.map((x) => (x.id === s.id ? { ...x, hidden: !x.hidden } : x)))}><Icon n="eye" size={13} /></button>
                  {byId.has(s.kind) && !s.src && <button title="هشدار روی این اندیکاتور" onClick={() => indAlert(s)}><Icon n="bell" size={13} /></button>}
                  {byId.has(s.kind) && <button title="اندیکاتور روی این (مثلاً میانگین)" onClick={() => { setSrcFor(s.id); setModal("ind"); flash(`اندیکاتوری انتخاب کنید تا روی ${indName(s)} محاسبه شود`); }}><Icon n="plus" size={13} /></button>}
                  {byId.has(s.kind) && <button title="تنظیمات" onClick={() => setModal({ edit: s.id })}><Icon n="gear" size={13} /></button>}
                  <button title="حذف" onClick={() => { setStudies(sts.filter((x) => x.id !== s.id)); setOverlays(ovs.filter((x) => x.src !== s.id)); }}><Icon n="close" size={13} /></button>
                </span>
              </div>
            ))}
            {shownCompares.map((c) => { const st = cmpState[c.symbol]; const pct = st && st !== "error" ? engine.current?.comparePct(c.symbol, hover?.index) : null; const ci = instruments.find((x) => x.symbol === c.symbol);
              return <div key={c.symbol} className="leg-row" style={{ color: c.color }}><span>{ci?.market === "stock" ? ci.nameFa.split(" — ")[0] : <span className="ltr">{ticker(c.symbol, c.nameFa)}</span>}{st === "daily" && <em className="leg-tag" title="این نماد در این تایم‌فریم دیتا ندارد؛ قیمت پایانی روزانه‌اش کشیده شده است.">روزانه</em>}</span>
                {!st ? <span className="muted">در حال بارگذاری…</span> : st === "error" ? <span className="down" dir="rtl">دیتا دریافت نشد</span> : pct != null && <span className="ltr">{fmtPct(pct, prefs)}</span>}
                <span className="leg-act"><button title="حذف مقایسه" onClick={() => removeCompare(c.symbol)}><Icon n="close" size={13} /></button></span></div>; })}
            {err && series && <div className="down" dir="rtl">به‌روز نمی‌شود؛ آخرین دیتای دریافتی نمایش داده می‌شود. <span className="muted">{err}</span></div>}
          </div>
          {err && !series && <div className="ch-err" dir="rtl" role="alert"><span className="ch-err-i"><Icon n="line" size={26} /></span><b>دیتای {ticker(inst.symbol, inst.nameFa)} در دسترس نیست</b><p>{err}</p>
            <button className="btn primary-b" onClick={() => void reloadRef.current()}>تلاش دوباره</button><small>هر ۳۰ ثانیه هم خودکار امتحان می‌شود.</small></div>}

          {sel && (
            <div className="drawbar" dir="rtl" onClick={(e) => e.stopPropagation()}>
              {DRAW_COLORS.map((c) => <button key={c} className="sw" style={{ background: c }} title={c} onClick={() => { engine.current?.updateSelected({ color: c }); setSel({ ...sel, color: c }); }} />)}
              <button className={`tb-btn ${sel.dash ? "on" : ""}`} title="خط‌چین" onClick={() => { engine.current?.updateSelected({ dash: !sel.dash }); setSel({ ...sel, dash: !sel.dash }); }}>┄</button>
              <button className={`tb-btn ${sel.locked ? "on" : ""}`} title="قفل" onClick={() => { engine.current?.updateSelected({ locked: !sel.locked }); setSel({ ...sel, locked: !sel.locked }); }}><Icon n="lock" size={14} /></button>
              {(sel.tool === "text" || sel.tool === "label") && <button className="tb-btn" title="ویرایش متن" onClick={async () => { const t = await drawText(sel.text ?? "", sel.tool); if (t != null) { engine.current?.updateSelected({ text: t.slice(0, 200) }); setSel({ ...sel, text: t }); } }}>Aa</button>}
              {(sel.tool === "hline" || sel.tool === "hray") && user && <a className="tb-btn" title="سفارش محدود در قیمت این خط" href={`/trade?symbol=${encodeURIComponent(inst.symbol)}&price=${sel.a.p}`}>سفارش</a>}
              {(sel.tool === "long" || sel.tool === "short") && sel.more?.[0] && <button className="tb-btn" title="حجم معامله با همین ورود، هدف و حد ضرر" onClick={() => setModal({ size: { entry: sel.a.p, target: sel.b.p, stop: sel.more![0].p } })}>حجم</button>}
              {(sel.tool === "hline" || sel.tool === "hray") && <button className="tb-btn" title="هشدار روی این خط" onClick={() => openAlert({ kind: "cross_above", value: sel.a.p })}><Icon n="bell" size={14} /></button>}
              {(sel.tool === "trend" || sel.tool === "ray" || sel.tool === "extended") && <button className="tb-btn" title="هشدار برخورد قیمت با این خط" onClick={() => openAlert({ kind: "line", params: { a: sel.a, b: sel.b } })}><Icon n="bell" size={14} /></button>}
              <span className="sep" />
              {[1, 2, 3, 4].map((w) => <button key={w} className={`tb-btn lw ${(sel.width ?? 1.5) === w || (w === 1 && !sel.width) ? "on" : ""}`} title={`ضخامت ${w}`} onClick={() => { engine.current?.updateSelected({ width: w }); setSel({ ...sel, width: w }); }}><i style={{ height: w }} /></button>)}
              <span className="sep" />
              <button className="tb-btn" title="کپی رسم (Ctrl+D)" onClick={() => { const c = engine.current?.cloneSelected(); if (c) setSel(c); }}><Icon n="clone" size={14} /></button>
              {user && <span style={{ position: "relative" }}>
                <button className="tb-btn" title="قالب‌های سبک" onClick={() => setMenu(menu === "dstyle" ? null : "dstyle")}><Icon n="star" size={14} /></button>
                {menu === "dstyle" && <div className="menu dstyle-menu">
                  <h4>قالب‌های {ALL_TOOLS.find((t) => t.id === sel.tool)?.fa}</h4>
                  {styles.filter((x) => x.data.tool === sel.tool).map((x) => <div key={x.name} className="ds-row"><button onClick={() => applyStyle(x.data)}><i className="ds-sw" style={{ background: x.data.color ?? "var(--muted)", height: Math.max(2, x.data.width ?? 1.5), borderStyle: x.data.dash ? "dashed" : "solid" }} />{x.name}{x.data.def && <em className="leg-tag">پیش‌فرض</em>}</button><button className="ds-x" title="حذف قالب" onClick={() => deleteStyle(x.name)}><Icon n="close" size={13} /></button></div>)}
                  {!styles.some((x) => x.data.tool === sel.tool) && <p className="muted" style={{ padding: "4px 10px", fontSize: 11 }}>هنوز قالبی برای این ابزار ندارید.</p>}
                  <button onClick={() => saveStyle(false)}>ذخیره‌ی این سبک به‌عنوان قالب…</button>
                  <button onClick={() => saveStyle(true)}>ذخیره و پیش‌فرض برای رسم‌های بعدی…</button>
                </div>}
              </span>}
              <button className="tb-btn" title="حذف (Delete)" onClick={() => engine.current?.deleteSelected()}><Icon n="trash" size={14} /></button>
            </div>
          )}

          <div className="rangebar" onClick={(e) => e.stopPropagation()}>{RANGES.map((r) => <button key={r.k} className={range === r.k ? "on" : ""} onClick={() => pickRange(r.k)}>{r.fa}</button>)}</div>
          <div className="scalebar" onClick={(e) => e.stopPropagation()}>
            <button className={scaleMode === "percent" ? "on" : ""} title="مقیاس درصدی" onClick={() => setScaleMode(scaleMode === "percent" ? "price" : "percent")}>%</button>
            <button className={scaleMode === "indexed" ? "on" : ""} title="شاخص‌شده به ۱۰۰" onClick={() => setScaleMode(scaleMode === "indexed" ? "price" : "indexed")}>100</button>
            <button className={logScale ? "on" : ""} title="مقیاس لگاریتمی" onClick={() => setLog(!logScale)}>log</button>
            <button title="بازنشانی نما" onClick={() => engine.current?.fit()}>auto</button>
            <button title="رفتن به تاریخ (Alt+G)" onClick={goToDate}><Icon n="goto" size={12} /></button>
          </div>

          {replay && rp && (
            <div className="replaybar" dir="rtl" onClick={(e) => e.stopPropagation()}>
              <b>بازپخش</b>
              <input type="range" min={30} max={fullRef.current.length - 1} value={replay.idx} title="جابه‌جایی در تاریخچه" onChange={(e) => { const i = Number(e.target.value); const fresh = !replay.trades.length && !replay.pos; if (!fresh && i < replay.idx) return; replayTo({ ...replay, start: fresh ? i : replay.start, idx: i, playing: false }); }} />
              <button className="tb-btn" title="پخش/توقف" onClick={() => setReplay({ ...replay, playing: !replay.playing })}><Icon n={replay.playing ? "pause" : "play"} size={14} /></button>
              <button className="tb-btn" title="یک کندل جلو (→)" onClick={() => stepReplay(1)}><Icon n="step" size={14} /></button>
              <Select value={replay.speed} onChange={(e) => setReplay({ ...replay, speed: Number(e.target.value) })}>{[0.5, 1, 2, 5, 10].map((s) => <option key={s} value={s}>{s}×</option>)}</Select>
              <span className="sep" />
              <button className="btn sm buy" disabled={replay.pos?.side === "long"} onClick={() => replayTrade("long")}>خرید</button>
              <button className="btn sm sell" disabled={replay.pos?.side === "short"} onClick={() => replayTrade("short")}>فروش</button>
              <button className="btn sm" disabled={!replay.pos} onClick={() => replayTrade("close")}>بستن</button>
              <span className="muted">{replay.pos ? `${replay.pos.side === "long" ? "خرید" : "فروش"} از ${P(replay.pos.price)} · باز ${fmtPct(rp.open, prefs)}` : "بدون موقعیت"}</span>
              <span>بسته‌شده: <b className={rp.closed >= 0 ? "up" : "down"}>{fmtPct(rp.closed, prefs)}</b> · {replay.trades.length} معامله ({rp.wins} برد)</span>
              <span className="sep" />
              <button className="btn sm" onClick={stopReplay}>پایان</button>
            </div>
          )}

          {hits && hits.list.length > 0 && (
            <div className="patpanel" dir="rtl" onClick={(e) => e.stopPropagation()}>
              <div className="ind-head"><b>الگوهای اخیر</b><button className="x" onClick={() => setShowPatterns(false)}><Icon n="close" size={13} /></button></div>
              <div className="muted" style={{ fontSize: 11, padding: "0 10px 6px" }}>قواعد مکانیکی. «سابقه» یعنی چند بار در همین نماد، ۵ کندل بعد در جهت الگو بوده. توصیه نیست.</div>
              <div style={{ maxHeight: 170, overflow: "auto" }}>
                {hits.list.map((x, k) => { const r = hits.rates.get(x.kind); const c = shown[x.i]; return (
                  <div key={k} className="pat-row" onClick={() => c && engine.current?.goTo(c.t + TF_SECONDS[tf] * 20)}>
                    <span className={x.bull == null ? "muted" : x.bull ? "up" : "down"}>{x.fa}</span>
                    <span className="muted">{c ? fmtTime(c.t, prefs, TF_SECONDS[tf] < 86400) : ""}</span>
                    <span title="اطمینان قاعده">{Math.round(x.conf * 100)}٪</span>
                    <span className="muted" title="سابقه در همین نماد">{r && r.n >= 3 ? `${Math.round((r.ok / r.n) * 100)}٪ از ${r.n}` : "—"}</span>
                  </div>); })}
              </div>
            </div>
          )}
          {toast && <div className="toast">{toast}</div>}
        </main>

        <div className="gutter" />

        <div className="sidecol" dir="rtl">
          <nav className="side-tabs">{([["sym", "نماد", "candles"], ["data", "داده", "data"], ["tree", "اشیا", "layers"], ["alerts", "هشدار", "bell"], ["news", "خبر", "news"], ["scr", "فیلتر", "filter"], ["cal", "تقویم", "calendar"], ["fin", "مالی", "coins"]] as const).map(([k, fa, ic]) =>
            <button key={k} className={side === k ? "on" : ""} onClick={() => setSide(k)} aria-label={fa}><Icon n={ic} size={15} /><span>{fa}</span></button>)}</nav>
          <div className="side-body" key={side}>
          {side === "sym" && <>
          <SideCards inst={inst} prefs={prefs} price={(live && !replay ? last?.c : null) ?? q?.last ?? last?.c ?? null} changePct={q?.changePct ?? null} change={q ? q.last - q.last / (1 + q.changePct / 100) : null} asOf={series?.asOf ?? null} fmt={P} />
          {!formula && <Mtf symbol={inst.symbol} prefs={prefs} tf={tf} onTf={(x) => setTf(x as Timeframe)} />}
          <WatchPanel user={user} instruments={instruments} quotes={quotes} prefs={prefs} current={inst.symbol} local={watch} setLocal={setWatch}
            onPick={(s) => router.push(`/chart/${encodeURIComponent(s)}`)} onAdd={() => setModal("search")}>
            {events.filter((e) => e.kind === "codal").slice(-3).reverse().map((e, k) => <a key={k} className="ev-link" href={e.url} target="_blank" rel="noopener noreferrer nofollow">کدال · {e.label}</a>)}
            <p className="disclaimer">{disclaimer || "نماگر ابزار تحلیل است. هیچ عدد یا نمودار این صفحه توصیه‌ی خرید یا فروش نیست."}</p>
          </WatchPanel>
          </>}
          {side === "data" && <DataWindow hover={hover} last={last} prev={shown[shown.length - 2]} P={P} when={(t) => fmtDateTime(t, prefs)} symbol={inst.symbol} />}
          {side === "tree" && <ObjectTree drawings={drawings} setDrawings={editDrawings} toolFa={(id) => ALL_TOOLS.find((t) => t.id === id)?.fa ?? id} onSelect={(id) => engine.current?.select(id)} selId={sel?.id ?? null}
            overlays={ovs} setOverlays={setOverlays} studies={sts} setStudies={setStudies} compares={compares} removeCompare={removeCompare} indName={indName} onEdit={(id) => setModal({ edit: id })} allHidden={allHidden} setAllHidden={setAllHidden} />}
          {side === "alerts" && <AlertsPanel inst={inst} loggedIn={!!user} P={P} price={last?.c ?? null} draft={alertDraft} onDraftUsed={() => setAlertDraft(null)} />}
          {side === "news" && <NewsPanel symbol={inst.symbol} />}
          {side === "scr" && <ScreenerPanel current={inst.symbol} loggedIn={!!user} onPick={(s) => router.push(`/chart/${encodeURIComponent(s)}`)} />}
          {side === "cal" && <CalendarPanel />}
          {side === "fin" && <FinancialsPanel code={tse ? inst.sources.find((x) => x.provider === "tsetmc")?.ticker ?? null : null} onPick={(c) => router.push(`/chart/TSE_${c}`)} />}
          </div>
        </div>
      </div>

      <footer className="status">
        <span><span className="dot" style={{ background: err || stale ? "var(--down)" : live ? "var(--up)" : "#f7a600" }} />{replay ? "بازپخش" : err ? "قطع" : series?.freshness === "eod" && !archived ? "پایان‌روز" : stale ? "دیتای قدیمی" : live ? "زنده" : "تأخیری"}</span>
        <span>آخرین به‌روزرسانی: {series ? fmtDateTime(series.asOf, prefs) : "—"}</span>
        <span className="hide-sm">وقت تهران</span>
        <NewsTicker symbol={inst.symbol} />
        <span className="hide-sm">{tool !== "cursor" ? `${toolFa}: ${TOOL_POINTS[tool as TT] > 50 ? "کلیک کنید و با دوبار کلیک تمام کنید" : `${TOOL_POINTS[tool as TT]} نقطه را کلیک کنید`} · Esc لغو` : "چرخ ماوس بزرگ‌نمایی · کشیدن محور قیمت برای کشش · دوبار کلیک بازنشانی"}</span>
      </footer>

      <nav className="mnav">
        <button className={mobile === "chart" ? "on" : ""} onClick={() => setMobile("chart")}><Icon n="candles" />چارت</button>
        <button className={mTools ? "on" : ""} onClick={() => { setMobile("chart"); setMTools(!mTools); }}><Icon n="trend" />رسم</button>
        <button className={mobile === "watch" ? "on" : ""} onClick={() => { setMobile("watch"); setMTools(false); }}><Icon n="list" />واچ‌لیست</button>
        <button onClick={() => setModal("search")}><Icon n="search" />جست‌وجو</button>
      </nav>

      {modal === "search" && <SymbolSearch instruments={instruments} onClose={() => setModal(null)}
        onPick={(s, add) => { setModal(null); if (add) { if (!watch.includes(s)) setWatch([...watch, s]); flash(`${s} به واچ‌لیست اضافه شد`); } else router.push(`/chart/${encodeURIComponent(s)}`); }} />}
      {modal === "compare" && <SymbolSearch instruments={instruments.filter((i) => i.symbol !== inst.symbol)} compare onClose={() => setModal(null)}
        onPick={addCompare} />}
      {sizing && <div className="modal-bg" onClick={() => setModal(null)}><div className="modal ps-modal" role="dialog" aria-modal="true" aria-label="حجم معامله" onClick={(e) => e.stopPropagation()}>
        <h3>حجم معامله · {inst.nameFa}<button className="x" aria-label="بستن" onClick={() => setModal(null)}><Icon n="close" size={15} /></button></h3>
        <PositionSize compact init={{ ...sizing, market: tse ? "tse" : "crypto" }} /></div></div>}
      {modal === "ind" && <IndicatorPicker candles={fullRef.current} active={[...ovs, ...sts].reduce<Record<string, number>>((a, x) => ({ ...a, [x.kind]: (a[x.kind] ?? 0) + 1 }), {})} on={srcFor ? indName([...ovs, ...sts].find((x) => x.id === srcFor) ?? { id: "", kind: "?" }) : undefined} tse={tse} crypto={cryptoX} loggedIn={!!user} templates={templates} onAdd={addIndicator} onClose={() => { setModal(null); setSrcFor(null); }} onSaveTemplate={saveTemplate} onApplyTemplate={applyTemplate} onDeleteTemplate={deleteTemplate} />}
      {editing && <ParamsEditor kind={editing.kind} params={paramsOf(editing)} color={"color" in editing ? (editing as Overlay).color : undefined} onClose={() => setModal(null)}
        src={editing.src} tf={editing.tf} timeframes={TIMEFRAMES.filter((t) => t !== tf && tfAvailable(inst, t) && TF_SECONDS[t] > TF_SECONDS[tf])}
        sources={[...ovs, ...sts].filter((x) => x.id !== editing.id && x.src !== editing.id && byId.has(x.kind)).map((x) => ({ id: x.id, name: indName(x) }))}
        onExtra={(ex) => { extraRef.current = ex; }}
        onSave={(p, c) => { const ex = extraRef.current ?? {}; extraRef.current = null; if ("color" in editing) setOverlays(ovs.map((x) => (x.id === editing.id ? { ...x, params: p, period: undefined, color: c ?? x.color, ...ex } : x))); else setStudies(sts.map((x) => (x.id === editing.id ? { ...x, params: p, ...ex } : x))); setModal(null); }} />}
    </div>
  );
}

type Found = Pick<Instrument, "symbol" | "nameFa" | "market"> & { badge?: string };
function SymbolSearch({ instruments, onPick, onClose, compare = false }: { instruments: Instrument[]; onPick: (s: string, add: boolean, nameFa?: string) => void; onClose: () => void; compare?: boolean }) {
  const [q, setQ] = useState(""); const [act, setAct] = useState(0); const [mk, setMk] = useState<string>("all");
  const [remote, setRemote] = useState<{ key: string; list: Found[] } | null>(null);
  const isFormula = q.trim().startsWith("="); const key = `${mk}|${q.trim()}`; const askServer = !isFormula && (mk === "stock" || (mk === "all" && !!q.trim()));
  // the built-in list answers at once; every instrument of the exchange (stocks, funds, rights, bonds) comes from the server
  useEffect(() => {
    if (!askServer) return; const c = new AbortController();
    const t = setTimeout(() => fetch(`/api/search?tab=symbols&market=${mk}&q=${encodeURIComponent(q.trim())}`, { signal: c.signal }).then((r) => r.json())
      .then((j: { items?: { symbol?: string; title: string; sub: string; badge?: string; market?: Instrument["market"] }[] }) => setRemote({ key, list: (j.items ?? []).filter((x) => x.symbol?.startsWith("TSE_")).map((x) => ({ symbol: x.symbol!, nameFa: `${x.title} — ${x.sub}`, market: "stock", badge: x.badge })) })).catch(() => {}), q ? 160 : 0);
    return () => { clearTimeout(t); c.abort(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo<Found[]>(() => {
    if (isFormula) return [];
    const n = normalizeFa(q);
    const own: Found[] = instruments.filter((i) => (mk === "all" || i.market === mk) && (!n || i.symbol.toLowerCase().includes(n) || normalizeFa(i.nameFa).includes(n)));
    return askServer && remote ? [...own, ...remote.list.filter((x) => !own.some((o) => o.symbol === x.symbol))] : own;
  }, [q, mk, instruments, isFormula, askServer, remote]);
  const waiting = askServer && remote?.key !== key;
  const pickFormula = () => { const f = q.trim().toUpperCase().replace(/\s+/g, ""); if (f.length > 1) onPick(f, false); };
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal ss" onClick={(e) => e.stopPropagation()}>
        <input autoFocus placeholder={compare ? "نماد برای مقایسه…" : "جست‌وجوی نماد یا نام… (یا فرمول، مثل ‎=BTCUSDT/ETHUSDT)"} value={q} onChange={(e) => { setQ(e.target.value); setAct(0); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onClose();
            if (e.key === "ArrowDown") setAct((a) => Math.min(list.length - 1, a + 1));
            if (e.key === "ArrowUp") setAct((a) => Math.max(0, a - 1));
            if (e.key === "Enter") { if (isFormula) pickFormula(); else if (list[act]) onPick(list[act].symbol, false, list[act].nameFa); }
          }} />
        <div className="ss-tabs">
          {["all", "crypto", "gold", "fx", "stock", "commodity"].map((m) => <button key={m} className={mk === m ? "on" : ""} onClick={() => { setMk(m); setAct(0); }}>{m === "all" ? "همه" : MARKET_FA[m as Instrument["market"]]}</button>)}
        </div>
        <div className="ss-list" key={mk + "|" + (q.trim() ? "q" : "")}>
          {isFormula && <div className="row act" onClick={pickFormula}><span className="ltr" style={{ fontWeight: 700 }}>{q.trim().toUpperCase()}</span><span>نماد ترکیبی (اسپرد / نسبت)</span><span className="muted">Enter</span></div>}
          {list.slice(0, 80).map((i, k) => (
            <div key={i.symbol} className={`row ss-row ${k === act ? "act" : ""}`} style={{ animationDelay: `${Math.min(k, 14) * 22}ms` }} onMouseEnter={() => setAct(k)} onClick={() => onPick(i.symbol, false, i.nameFa)}>
              <span className="ss-id"><SymbolIcon symbol={i.symbol} name={i.nameFa} market={i.market} size={30} /><span><b className="ltr">{ticker(i.symbol, i.nameFa)}</b><em>{i.symbol.startsWith("TSE_") ? i.nameFa.split(" — ").slice(1).join(" — ") : i.nameFa}</em></span></span>
              <span />
              <span style={{ display: "flex", gap: 6, justifyContent: "end" }}><span className="chip">{i.badge ?? MARKET_FA[i.market]}</span>
                {!compare && <button title="افزودن به واچ‌لیست" onClick={(e) => { e.stopPropagation(); onPick(i.symbol, true); }}><Icon n="plus" /></button>}</span>
            </div>
          ))}
          {waiting && <div className="row muted" role="status">در حال جست‌وجو در نمادهای بورس…</div>}
          {!isFormula && !list.length && !waiting && <div className="row muted">نمادی پیدا نشد. برای نماد ترکیبی با = شروع کنید، مثل <span className="ltr">=XAUUSD*USDTIRT/31.1035</span></div>}
        </div>
      </div>
    </div>
  );
}

const RANGES: { k: string; fa: string; sec: number; tf: Timeframe }[] = [
  { k: "1D", fa: "۱ روز", sec: 86400, tf: "5m" }, { k: "5D", fa: "۵ روز", sec: 5 * 86400, tf: "15m" }, { k: "1M", fa: "۱ ماه", sec: 30 * 86400, tf: "1h" },
  { k: "3M", fa: "۳ ماه", sec: 91 * 86400, tf: "4h" }, { k: "6M", fa: "۶ ماه", sec: 182 * 86400, tf: "1D" }, { k: "YTD", fa: "امسال", sec: 0, tf: "1D" },
  { k: "1Y", fa: "۱ سال", sec: 365 * 86400, tf: "1D" }, { k: "5Y", fa: "۵ سال", sec: 5 * 365 * 86400, tf: "1W" }, { k: "ALL", fa: "همه", sec: 0, tf: "1W" },
];

/** Scrolling headlines in the status bar: this symbol's news first, then the market's. */
function NewsTicker({ symbol }: { symbol: string }) {
  const [items, setItems] = useState<{ id: number; title: string; link: string }[]>([]);
  useEffect(() => {
    const load = async () => {
      const get = (q: string) => fetch(`/api/news?limit=8${q}`).then((r) => (r.ok ? r.json() : { items: [] })).then((j) => j.items ?? []).catch(() => []);
      const own = symbol.startsWith("=") ? [] : await get(`&symbol=${encodeURIComponent(symbol)}`); const all = await get("");
      const seen = new Set<number>(); setItems([...own, ...all].filter((x: { id: number }) => !seen.has(x.id) && seen.add(x.id)).slice(0, 10));
    };
    load(); const id = setInterval(load, 300_000); return () => clearInterval(id);
  }, [symbol]);
  if (!items.length) return <span style={{ flex: 1 }} />;
  return <span className="ticker"><b>خبر</b><span className="ticker-track"><span className="ticker-move">{[...items, ...items].map((n, i) => <a key={i} href={n.link} target="_blank" rel="noopener nofollow">{n.title}</a>)}</span></span></span>;
}
