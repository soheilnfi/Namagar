"use client";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChartEngine, CARD_DARK, LIGHT, type CustomLine, type Marker } from "@/lib/chart/engine";
import { compile, run, check, BUILTIN_NAMES, ScriptError, type RunResult, type InputDef } from "@/lib/script/lang";
import { fromPine } from "@/lib/script/pine";
import { EXAMPLES, DOCS } from "@/lib/script/library";
import { tfAvailable, TF_SECONDS, type Candle, type Timeframe } from "@/lib/market/types";
import { usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtTime, fmtDateTime } from "@/lib/fmt";
import BacktestPanel from "./BacktestPanel";

type Inst = { symbol: string; nameFa: string; quote: string; market: string; timeframes?: Timeframe[] };
type Saved = { id: string; name: string; version: number; updated: string; lines: number };
const on = { background: "var(--accent)", color: "#fff" };
const KW = new Set(["if", "else", "for", "to", "by", "var", "and", "or", "not", "true", "false", "na", "break", "continue", "اگر", "وگرنه", "و", "یا", "نه", "برای", "تا"]);

/** Colour tokens for the editor overlay (display only; the real parser is lib/script/lang). */
function highlight(src: string) {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return src.split("\n").map((line) => {
    const ci = line.indexOf("//"); const code = ci >= 0 ? line.slice(0, ci) : line; const com = ci >= 0 ? line.slice(ci) : "";
    const parts = code.split(/("[^"]*"?|'[^']*'?|[\p{L}_][\p{L}\p{N}_.‌]*|\d[\d.]*)/u);
    const html = parts.map((p) => {
      if (/^["']/.test(p)) return `<span class="hl-s">${esc(p)}</span>`;
      if (/^\d/.test(p)) return `<span class="hl-n">${esc(p)}</span>`;
      if (KW.has(p)) return `<span class="hl-k">${esc(p)}</span>`;
      if (BUILTIN_NAMES.includes(p.replace(/^(ta|math)\./, ""))) return `<span class="hl-f">${esc(p)}</span>`;
      return esc(p);
    }).join("");
    return html + (com ? `<span class="hl-c">${esc(com)}</span>` : "");
  }).join("\n") + "\n";
}

export default function ScriptStudio({ instruments, loggedIn }: { instruments: Inst[]; loggedIn: boolean }) {
  const p = usePrefs();
  const [code, setCode] = useState(EXAMPLES[0].code);
  const [name, setName] = useState(EXAMPLES[0].name);
  const [sid, setSid] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [symbol, setSymbol] = useState("BTCUSDT");
  const inst = instruments.find((i) => i.symbol === symbol) ?? instruments[0];
  const [tfPref, setTf] = useState<Timeframe>("1D");
  const tf: Timeframe = !tfAvailable(inst, tfPref) ? inst.timeframes![0] : tfPref;
  const [candles, setCandles] = useState<Candle[] | null>(null);
  const [others, setOthers] = useState<Record<string, Candle[]>>({});
  const [overrides, setOverrides] = useState<Record<string, number | boolean>>({});
  const [side, setSide] = useState<"inputs" | "docs" | "mine">("inputs");
  const [pine, setPine] = useState<string | null>(null);
  const [pineWarn, setPineWarn] = useState<string[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [versions, setVersions] = useState<{ version: number; created: string }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [debounced, setDebounced] = useState(code);
  useEffect(() => { // code handed over from the assistant ("open in editor")
    if (!location.search.includes("draft=1")) return; const d = localStorage.getItem("ng.script.draft");
    if (d) { setCode(d); setName("اسکریپت دستیار"); localStorage.removeItem("ng.script.draft"); }
  }, []);
  useEffect(() => { const t = setTimeout(() => setDebounced(code), 350); return () => clearTimeout(t); }, [code]);

  const errors = useMemo(() => check(debounced), [debounced]);
  const prog = useMemo(() => { try { return compile(debounced); } catch { return null; } }, [debounced]);
  const secKey = prog?.securities.join(",") ?? "";

  useEffect(() => {
    setCandles(null);
    fetch(`/api/candles?symbol=${encodeURIComponent(inst.symbol)}&tf=${tf}&limit=1000`).then((r) => r.json()).then((j) => setCandles(j.candles ?? [])).catch(() => setCandles([]));
  }, [inst.symbol, tf]);
  useEffect(() => {
    const syms = secKey ? secKey.split(",") : []; if (!syms.length) return;
    Promise.all(syms.map((s) => fetch(`/api/candles?symbol=${encodeURIComponent(s)}&tf=1D&limit=1000`).then((r) => r.json()).then((j) => [s, j.candles ?? []] as const).catch(() => [s, []] as const)))
      .then((xs) => setOthers(Object.fromEntries(xs)));
  }, [secKey]);

  const result = useMemo((): { r: RunResult | null; err: string | null; ms: number } => {
    if (!prog || !candles?.length) return { r: null, err: null, ms: 0 };
    const t0 = performance.now();
    try { return { r: run(prog, candles, { inputs: overrides, maxSteps: 5_000_000, others }), err: null, ms: performance.now() - t0 }; }
    catch (e) { return { r: null, err: e instanceof ScriptError ? `${e.where}: ${e.message}` : (e as Error).message, ms: 0 }; }
  }, [prog, candles, overrides, others]);

  const loadSaved = () => fetch("/api/scripts").then((r) => r.json()).then((j) => setSaved(j.scripts ?? [])).catch(() => 0);
  useEffect(() => { if (loggedIn) loadSaved(); }, [loggedIn]);
  const save = async () => {
    setMsg(null);
    const r = await fetch("/api/scripts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: sid ?? undefined, name, code }) });
    const j = await r.json(); if (!r.ok) { setMsg(j.error); return; }
    setSid(j.id); setVersion(j.version); setMsg(`نسخه‌ی ${j.version.toLocaleString("fa-IR")} ذخیره شد`); loadSaved(); loadVersions(j.id);
  };
  const loadVersions = (id: string) => fetch(`/api/scripts/${id}`).then((r) => r.json()).then((j) => setVersions(j.versions ?? [])).catch(() => 0);
  const open = async (id: string, v?: number) => {
    const r = await fetch(`/api/scripts/${id}${v ? `?version=${v}` : ""}`); const j = await r.json(); if (!r.ok) { setMsg(j.error); return; }
    setSid(id); setName(j.name); setCode(j.code); setVersion(j.version); setVersions(j.versions); setOverrides({}); setMsg(v ? `نسخه‌ی ${v.toLocaleString("fa-IR")} باز شد؛ با ذخیره، نسخه‌ی تازه ساخته می‌شود` : null);
  };
  const remove = async (id: string) => {
    if (!(await askYes("این اسکریپت و همه‌ی نسخه‌هایش پاک شود؟"))) return;
    await fetch(`/api/scripts/${id}`, { method: "DELETE" }); if (id === sid) { setSid(null); setVersions([]); } loadSaved();
  };

  return (
    <>
      <h1 className="page-title">اسکریپت و بک‌تست</h1>
      <p className="page-sub">اندیکاتور، استراتژی و هشدار خودتان را با نماگراسکریپت بنویسید، روی چارت ببینید و با قواعد واقعی بازار بک‌تست بگیرید. کد شما در یک مفسر محدود اجرا می‌شود که به هیچ چیز جز دیتای کندل دسترسی ندارد.</p>
      <div className="studio-bar">
        <input className="inp" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} style={{ flex: "1 1 180px" }} aria-label="نام اسکریپت" />
        <Select className="inp" value="" onChange={(e) => { const x = EXAMPLES.find((y) => y.id === e.target.value); if (x) { setCode(x.code); setName(x.name); setSid(null); setVersions([]); setOverrides({}); } }}>
          <option value="">نمونه‌ها…</option>{EXAMPLES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </Select>
        <button className="btn" onClick={() => { setPine(""); setPineWarn([]); }}>تبدیل از Pine</button>
        <button className="btn" onClick={() => { setCode(""); setName("اسکریپت تازه"); setSid(null); setVersions([]); }}>تازه</button>
        {loggedIn && sid && <a className="btn" href={`/market-scripts/new?script=${sid}`}>انتشار در بازارچه</a>}
        {loggedIn ? <button className="btn" style={on} onClick={save} disabled={!name.trim()}>ذخیره{sid ? ` (نسخه ${(version + 1).toLocaleString("fa-IR")})` : ""}</button> : <a className="btn" href="/login?next=/script">برای ذخیره وارد شوید</a>}
        {msg && <span className="muted" style={{ fontSize: 12 }}>{msg}</span>}
      </div>

      <div className="studio">
        <div className="studio-left">
          <Editor code={code} setCode={setCode} errors={errors} />
          <div className="studio-errs">
            {errors.length ? errors.map((e, i) => <div key={i} className="down">خط {e.line.toLocaleString("fa-IR")}: {e.message}</div>)
              : result.err ? <div className="down">{result.err}</div>
              : result.r ? <div className="muted">بدون خطا · {result.r.plots.length.toLocaleString("fa-IR")} نمودار · {result.r.signals.length.toLocaleString("fa-IR")} سیگنال · {result.r.alerts.length.toLocaleString("fa-IR")} هشدار · {Math.round(result.ms).toLocaleString("fa-IR")} میلی‌ثانیه</div>
              : <div className="muted">در حال آماده‌سازی…</div>}
          </div>
        </div>
        <div className="studio-right">
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
            <Select className="inp" value={inst.symbol} onChange={(e) => setSymbol(e.target.value)}>{instruments.map((i) => <option key={i.symbol} value={i.symbol}>{i.nameFa}</option>)}</Select>
            {(["15m", "1h", "4h", "1D", "1W"] as Timeframe[]).filter((t) => tfAvailable(inst, t)).map((t) => <button key={t} className="pill ltr" style={t === tf ? on : undefined} onClick={() => setTf(t)}>{t}</button>)}
          </div>
          <Preview candles={candles} result={result.r} tf={tf} />
          <div style={{ display: "flex", gap: 6, margin: "10px 0 6px" }}>
            <button className="pill" style={side === "inputs" ? on : undefined} onClick={() => setSide("inputs")}>ورودی‌ها و هشدارها</button>
            <button className="pill" style={side === "docs" ? on : undefined} onClick={() => setSide("docs")}>راهنمای زبان</button>
            {loggedIn && <button className="pill" style={side === "mine" ? on : undefined} onClick={() => setSide("mine")}>اسکریپت‌های من ({saved.length.toLocaleString("fa-IR")})</button>}
          </div>
          {side === "inputs" && <Inputs defs={result.r?.inputs ?? []} values={overrides} set={setOverrides} alerts={(result.r?.alerts ?? []).slice(-8).reverse().map((a) => ({ ...a, t: candles?.[a.bar]?.t ?? 0 }))} p={p} />}
          {side === "docs" && <Docs />}
          {side === "mine" && (
            <div className="panel" style={{ padding: 10 }}>
              {!saved.length && <div className="muted">هنوز اسکریپتی ذخیره نکرده‌اید.</div>}
              {saved.map((s) => (
                <div key={s.id} className="row-line">
                  <button className="linkish" onClick={() => open(s.id)}>{s.name}</button>
                  <span className="muted">نسخه {s.version.toLocaleString("fa-IR")} · {fmtDateTime(Date.parse(s.updated) / 1000, p)}</span>
                  <button className="linkish down" onClick={() => remove(s.id)}>حذف</button>
                </div>
              ))}
              {sid && versions.length > 1 && <>
                <h4 style={{ margin: "12px 0 6px" }}>نسخه‌های «{name}»</h4>
                {versions.map((v) => <div key={v.version} className="row-line"><button className="linkish" onClick={() => open(sid, v.version)}>نسخه {v.version.toLocaleString("fa-IR")}</button><span className="muted">{fmtDateTime(Date.parse(v.created) / 1000, p)}</span></div>)}
              </>}
            </div>
          )}
        </div>
      </div>

      <BacktestPanel code={code} symbol={inst.symbol} market={inst.market === "stock" ? "tse" : inst.quote === "IRT" ? "irt" : "crypto"} tf={tf} inputs={result.r?.inputs ?? []} overrides={overrides}
        isStrategy={!!prog?.isStrategy} loggedIn={loggedIn} instruments={instruments} />

      {pine !== null && (
        <div className="modal-bg" onClick={() => setPine(null)}>
          <div className="modal" style={{ padding: 16 }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>تبدیل از Pine Script</h3>
            <p className="note">فقط اسکریپت‌های ساده: اندیکاتورها، ورودی‌ها، plot، strategy.entry و close، alertcondition. هر چیزی که تبدیل نشود فهرست می‌شود.</p>
            <textarea className="inp ltr" style={{ width: "100%", height: 220, fontFamily: "monospace", fontSize: 12 }} value={pine} onChange={(e) => setPine(e.target.value)} placeholder="//@version=5 …" />
            {pineWarn.length > 0 && <ul className="note">{pineWarn.map((w, i) => <li key={i}>{w}</li>)}</ul>}
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button className="btn" style={on} onClick={() => { const r = fromPine(pine); setPineWarn(r.warnings); setCode(r.code); setSid(null); setVersions([]); if (!r.warnings.length) setPine(null); }}>تبدیل</button>
              <button className="btn" onClick={() => setPine(null)}>بستن</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function Editor({ code, setCode, errors }: { code: string; setCode: (s: string) => void; errors: { line: number }[] }) {
  const ta = useRef<HTMLTextAreaElement>(null); const pre = useRef<HTMLPreElement>(null); const gut = useRef<HTMLDivElement>(null);
  const [word, setWord] = useState("");
  const lines = code.split("\n").length; const bad = new Set(errors.map((e) => e.line));
  const declared = useMemo(() => [...new Set([...code.matchAll(/^\s*(?:var\s+)?([\p{L}_][\p{L}\p{N}_‌]*)\s*(?::?=)/gmu)].map((m) => m[1]))], [code]);
  const sugg = word.length >= 2 ? [...BUILTIN_NAMES, ...declared, "close", "open", "high", "low", "volume"].filter((n, i, a) => n.startsWith(word) && n !== word && a.indexOf(n) === i).slice(0, 8) : [];
  const sync = () => { if (pre.current && ta.current) { pre.current.scrollTop = ta.current.scrollTop; pre.current.scrollLeft = ta.current.scrollLeft; } if (gut.current && ta.current) gut.current.scrollTop = ta.current.scrollTop; };
  const caretWord = () => { const t = ta.current!; const before = t.value.slice(0, t.selectionStart); const m = /[\p{L}_][\p{L}\p{N}_.‌]*$/u.exec(before); setWord(m ? m[0] : ""); };
  const insert = (s: string) => {
    const t = ta.current!; const pos = t.selectionStart; const v = t.value.slice(0, pos - word.length) + s + t.value.slice(pos);
    setCode(v); setWord(""); requestAnimationFrame(() => { t.focus(); t.selectionStart = t.selectionEnd = pos - word.length + s.length; });
  };
  return (
    <div>
      <div className="editor">
        <div className="editor-gutter" ref={gut}>{Array.from({ length: lines }, (_, i) => <div key={i} className={bad.has(i + 1) ? "down" : undefined}>{i + 1}</div>)}</div>
        <div className="editor-body">
          <pre ref={pre} aria-hidden dangerouslySetInnerHTML={{ __html: highlight(code) }} />
          <textarea ref={ta} value={code} spellCheck={false} dir="ltr" aria-label="کد اسکریپت"
            onChange={(e) => { setCode(e.target.value); requestAnimationFrame(caretWord); }} onScroll={sync} onClick={caretWord} onKeyUp={(e) => { if (e.key.startsWith("Arrow")) caretWord(); }}
            onKeyDown={(e) => {
              const t = e.currentTarget;
              if (e.key === "Tab") { e.preventDefault(); if (sugg.length) return insert(sugg[0]); const p = t.selectionStart; const v = t.value.slice(0, p) + "    " + t.value.slice(t.selectionEnd); setCode(v); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = p + 4; }); }
              if (e.key === "Enter") { // keep indentation, add a level after if/for/else
                e.preventDefault(); const p = t.selectionStart; const lineStart = t.value.lastIndexOf("\n", p - 1) + 1; const line = t.value.slice(lineStart, p);
                let ind = /^\s*/.exec(line)![0]; if (/^\s*(if|else|for|اگر|وگرنه|برای)\b/.test(line)) ind += "    ";
                const v = t.value.slice(0, p) + "\n" + ind + t.value.slice(t.selectionEnd); setCode(v); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = p + 1 + ind.length; });
              }
            }} />
        </div>
      </div>
      {sugg.length > 0 && <div className="editor-sugg">{sugg.map((s) => <button key={s} className="chip ltr" onMouseDown={(e) => { e.preventDefault(); insert(s); }}>{s}</button>)}<span className="muted">Tab</span></div>}
    </div>
  );
}

export function Preview({ candles, result, tf }: { candles: Candle[] | null; result: RunResult | null; tf: Timeframe }) {
  const ref = useRef<HTMLCanvasElement>(null); const eng = useRef<ChartEngine | null>(null); const p = usePrefs();
  useEffect(() => {
    const e = new ChartEngine(ref.current!, { theme: p.theme === "light" ? LIGHT : CARD_DARK, formatPrice: (x) => fmtNum(x, p, Math.abs(x) < 100 ? 2 : 0), formatTime: (t, w) => fmtTime(t, p, w) });
    eng.current = e; return () => e.destroy();
  }, [p]);
  useEffect(() => {
    const e = eng.current; if (!e || !candles) return;
    const med = (a: number[]) => { const s = a.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
    const pc = med(candles.map((c) => c.c));
    // a plot far from the price scale (RSI, MACD…) goes to its own pane
    const lines: CustomLine[] = (result?.plots ?? []).map((pl) => { const m = med(pl.values); const r = Math.abs(m / pc); return { label: pl.title, color: pl.color, values: pl.values, pane: r > 0.5 && r < 2 ? 0 : 1 }; });
    for (const h of result?.hlines ?? []) { const r = Math.abs(h.value / pc); lines.push({ label: h.title, color: h.color, values: candles.map(() => h.value), pane: r > 0.5 && r < 2 ? 0 : 1 }); }
    const markers: Marker[] = (result?.signals ?? []).filter((s) => s.bar + 1 < candles.length).map((s) => ({ t: candles[s.bar + 1].t, kind: s.kind, label: s.label }));
    e.custom = lines; e.markers = markers; e.overlays = []; e.studies = lines.some((l) => l.pane === 1) ? [{ id: "script", kind: "script" }] : [];
    e.setData(candles, TF_SECONDS[tf], true);
  }, [candles, result, tf]);
  return <div className="studio-chart">{!candles && <div className="muted" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>در حال دریافت دیتا…</div>}<canvas ref={ref} /></div>;
}

function Inputs({ defs, values, set, alerts, p }: { defs: InputDef[]; values: Record<string, number | boolean>; set: (v: Record<string, number | boolean>) => void; alerts: { t: number; msg: string }[]; p: ReturnType<typeof usePrefs> }) {
  return (
    <div className="panel" style={{ padding: 10 }}>
      {!defs.length && <div className="muted">این اسکریپت ورودی ندارد. با input(…) پارامتر بسازید.</div>}
      <div className="fgrid">
        {defs.map((d) => (
          <label key={d.title} className="field">
            <span>{d.title}</span>
            {typeof d.def === "boolean"
              ? <input type="checkbox" checked={(values[d.title] ?? d.def) as boolean} onChange={(e) => set({ ...values, [d.title]: e.target.checked })} />
              : <input className="ltr" type="number" value={String(values[d.title] ?? d.def)} min={d.min} max={d.max} onChange={(e) => set({ ...values, [d.title]: Number(e.target.value) })} />}
          </label>
        ))}
      </div>
      {alerts.length > 0 && <>
        <h4 style={{ margin: "12px 0 6px" }}>آخرین هشدارهای اسکریپت</h4>
        {alerts.map((a, i) => <div key={i} className="row-line"><span>{a.msg || "شرط برقرار شد"}</span><span className="muted">{fmtTime(a.t, p, false)}</span></div>)}
      </>}
    </div>
  );
}

function Docs() {
  return (
    <div className="panel" style={{ padding: 10, maxHeight: 360, overflow: "auto" }}>
      {DOCS.map((g) => (
        <div key={g.group} style={{ marginBottom: 10 }}>
          <h4 style={{ margin: "4px 0" }}>{g.group}</h4>
          {g.items.map((it) => <div key={it.sig} className="doc-row"><code className="ltr">{it.sig}</code><span className="muted">{it.fa}</span></div>)}
        </div>
      ))}
    </div>
  );
}
