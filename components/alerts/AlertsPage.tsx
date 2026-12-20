"use client";
import SymbolIcon from "@/components/SymbolIcon";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtDateTime } from "@/lib/fmt";
import { TSE_KINDS, PORTFOLIO_KINDS, type AlertKind } from "@/lib/alerts/eval";
import { GOLD_ITEMS } from "@/lib/market/gold";
import { LIBRARY } from "@/lib/chart/library";
import { enablePush } from "@/components/pwa/RegisterSW";

type Alert = { id: number; symbol: string; name?: string; kind: AlertKind; value: number; note: string; repeat: boolean; active: boolean; paused: boolean; group_name: string | null;
  channels: string[]; params: Record<string, unknown>; last_fired_at: string | null; expires_at: string | null };
type Ch = { ready: Record<string, boolean>; configured: Record<string, boolean>; fa: Record<string, string>; links: string[]; emailVerified: boolean; phone: boolean };
type List = { alerts: Alert[]; limit: number; plan: string; push: boolean; groups: { fa: string; kinds: AlertKind[] }[]; kindFa: Record<AlertKind, string>; channels: Ch; prefs: { quietFrom?: string; quietTo?: string; detailed?: boolean } };
type Ev = { id: number; message: string; created_at: string };
const PATTERNS: [string, string][] = [["hammer", "چکش"], ["invhammer", "چکش معکوس"], ["bull_engulf", "پوشای صعودی"], ["bear_engulf", "پوشای نزولی"], ["morning", "ستاره‌ی صبحگاهی"], ["evening", "ستاره‌ی شامگاهی"],
  ["piercing", "نفوذی"], ["darkcloud", "ابر سیاه"], ["soldiers", "سه سرباز سفید"], ["crows", "سه کلاغ سیاه"], ["doji", "دوجی"], ["shooting", "ستاره‌ی دنباله‌دار"], ["hanging", "مرد آویزان"]];
const OPS: Record<string, string> = { cross_above: "قطع رو به بالا", cross_below: "قطع رو به پایین", above: "بالاتر از", below: "پایین‌تر از" };
const TFS = ["5m", "15m", "1h", "4h", "1D", "1W"];
const NO_VALUE: AlertKind[] = ["queue_buy", "queue_sell", "limit_up", "limit_down", "line", "pattern", "script", "codal", "screener"];
const num = (s: string) => Number(String(s).replace(/[٬,]/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))));

export default function AlertsPage({ instruments, initialSymbol, initialPrice, initialLine, initialScreener, initialIndicator }: { initialIndicator?: { ind: string; tf: string; p: Record<string, number> }; instruments: { symbol: string; nameFa: string; tse?: boolean }[]; initialSymbol?: string; initialPrice?: number; initialLine?: number[]; initialScreener?: string }) {
  const p = usePrefs();
  const list = useJson<List>("/api/alerts");
  const events = useJson<Ev[]>("/api/alerts/events?limit=50", 20_000);
  const scripts = useJson<{ scripts: { id: string; name: string }[] }>("/api/scripts");
  const portfolios = useJson<{ portfolios: { id: string; name: string }[] }>("/api/portfolios");
  const screeners = useJson<{ id: string; name: string }[]>("/api/screener/saved");
  const start = initialSymbol && instruments.some((i) => i.symbol === initialSymbol) ? initialSymbol : "BTCUSDT";
  const [f, setF] = useState({ symbol: start, formula: "", kind: (initialLine ? "line" : initialScreener ? "screener" : initialIndicator ? "indicator" : "cross_above") as AlertKind, value: initialPrice ? String(initialPrice) : "", hi: "", note: "", repeat: false, cooldownMin: 60, expiresDays: "", group: "",
    channels: ["inapp"] as string[], ind: initialIndicator?.ind ?? "rsi", op: "cross_above", target: "value", tf: initialIndicator?.tf ?? "1D", patterns: [] as string[], keyword: "", scriptId: "", screenerId: initialScreener ?? "", portfolioId: "", spreadA: "", spreadB: "" });
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [filter, setFilter] = useState("");
  const useFormula = f.symbol === "=";
  const isGold = GOLD_ITEMS.some((g) => g.symbol === f.symbol);
  const isTse = !!instruments.find((i) => i.symbol === f.symbol)?.tse;
  const ok = (k: AlertKind) => {
    if (useFormula) return ["cross_above", "cross_below", "in_range", "pct_up", "pct_down"].includes(k);
    if (k.startsWith("bubble")) return isGold;
    if (TSE_KINDS.includes(k) || ["limit_up", "limit_down", "codal", "option_expiry"].includes(k)) return isTse;
    if (k === "funding") return f.symbol.endsWith("USDT");
    return true;
  };
  const kfa = list.data?.kindFa;
  const portfolio = PORTFOLIO_KINDS.includes(f.kind); const isScreener = f.kind === "screener";
  const noValue = NO_VALUE.includes(f.kind);
  const unit = f.kind.startsWith("pct") || f.kind.startsWith("bubble") || portfolio || f.kind === "spread" || f.kind === "funding" ? "درصد" : f.kind.endsWith("flow_above") ? "میلیارد تومان"
    : f.kind === "volume_spike" ? "چند برابر میانگین" : f.kind === "option_expiry" ? "روز مانده" : f.kind === "in_range" ? "کف بازه" : f.kind === "indicator" ? "مقدار" : "قیمت";
  const ind = LIBRARY.find((x) => x.id === f.ind);
  const active = list.data?.alerts.filter((a) => a.active).length ?? 0;
  useEffect(() => { if (list.data && !ok(f.kind)) setF((x) => ({ ...x, kind: "cross_above" })); }, [f.symbol]); // eslint-disable-line react-hooks/exhaustive-deps

  async function create(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const value = num(f.value);
    if (!noValue && !(f.kind === "indicator" && f.target === "price") && (!Number.isFinite(value) || f.value === "")) return setMsg({ ok: false, t: "مقدار را وارد کنید" });
    if (f.channels.includes("push")) { const err = await enablePush(); if (err) return setMsg({ ok: false, t: err }); }
    const params: Record<string, unknown> = {};
    if (f.kind === "in_range") params.hi = num(f.hi);
    if (f.kind === "indicator") Object.assign(params, { ind: f.ind, op: f.op, target: f.target, tf: f.tf, p: initialIndicator && initialIndicator.ind === f.ind && Object.keys(initialIndicator.p).length ? initialIndicator.p : undefined });
    if (f.kind === "pattern") Object.assign(params, { tf: f.tf, kinds: f.patterns.length ? f.patterns : undefined });
    if (f.kind === "script") Object.assign(params, { scriptId: f.scriptId, tf: f.tf });
    if (isScreener) params.screenerId = f.screenerId;
    if (f.kind === "codal" && f.keyword) params.keyword = f.keyword;
    if (f.kind === "line" && initialLine) Object.assign(params, { a: { t: initialLine[0], p: initialLine[1] }, b: { t: initialLine[2], p: initialLine[3] } });
    if (f.kind === "spread" && f.spreadA && f.spreadB) Object.assign(params, { a: f.spreadA, b: f.spreadB });
    const r = await fetch("/api/alerts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
      symbol: useFormula ? `=${f.formula}` : f.symbol, kind: f.kind, value: noValue ? 0 : value || 0, params, note: f.note, repeat: f.repeat || f.kind === "codal" || isScreener, cooldownMin: f.cooldownMin,
      expiresDays: f.expiresDays ? Number(f.expiresDays) : undefined, channels: f.channels, group: f.group || undefined, portfolioId: portfolio ? f.portfolioId : undefined }) });
    const j = await r.json();
    if (!r.ok) return setMsg({ ok: false, t: j.error });
    setMsg({ ok: true, t: "هشدار ساخته شد" }); setF({ ...f, value: "", note: "" }); list.reload();
  }
  const act = async (a: Alert, body: object | null) => {
    const r = await fetch(`/api/alerts/${a.id}`, body ? { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : { method: "DELETE" });
    if (!r.ok) setMsg({ ok: false, t: (await r.json()).error }); list.reload();
  };
  const groups = useMemo(() => [...new Set(list.data?.alerts.map((a) => a.group_name ?? "") ?? [])], [list.data]);
  const shown = list.data?.alerts.filter((a) => !filter || (a.group_name ?? "") === filter || (filter === "_on" && a.active && !a.paused)) ?? [];
  const ch = list.data?.channels;
  const valueText = (a: Alert) => NO_VALUE.includes(a.kind) ? (a.kind === "pattern" ? ((a.params.kinds as string[] | undefined)?.map((k) => PATTERNS.find((x) => x[0] === k)?.[1] ?? k).join("، ") || "همه") : a.kind === "codal" ? String(a.params.keyword ?? "همه") : a.kind === "screener" ? (screeners.data?.find((x) => x.id === a.params.screenerId)?.name ?? "—") : "—")
    : a.kind === "in_range" ? `${fmtNum(a.value, p)} تا ${fmtNum(Number(a.params.hi), p)}` : a.kind === "indicator" ? `${String(a.params.ind).toUpperCase()} ${OPS[String(a.params.op)]} ${a.params.target === "price" ? "قیمت" : fmtNum(a.value, p, 2)} (${a.params.tf})` : fmtNum(a.value, p, Math.abs(a.value) < 100 ? 2 : 0);

  return (
    <>
      <h1 className="page-title">هشدارها</h1>
      <p className="page-sub">وقتی شرط برقرار شد، از کانال‌هایی که انتخاب کرده‌اید خبرتان می‌کنیم. هشدار تحویل تضمین‌شده ندارد و جای حد ضرر نیست.</p>
      <div className="grid g2">
        <form className="panel" onSubmit={create}>
          <h2>هشدار جدید</h2>
          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {isScreener && <label className="field">فیلتر ذخیره‌شده<select className="inp" value={f.screenerId} onChange={(e) => setF({ ...f, screenerId: e.target.value })}><option value="">انتخاب کنید</option>{screeners.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
            {!portfolio && !isScreener && <label className="field">نماد<select className="inp" value={f.symbol} onChange={(e) => setF({ ...f, symbol: e.target.value })}>
              {instruments.map((i) => <option key={i.symbol} value={i.symbol}>{i.nameFa}</option>)}<option value="=">فرمول یا نسبت دو دارایی…</option></select></label>}
            {portfolio && <label className="field">پرتفوی<select className="inp" value={f.portfolioId} onChange={(e) => setF({ ...f, portfolioId: e.target.value })}><option value="">انتخاب کنید</option>{portfolios.data?.portfolios.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
            <label className="field">شرط<select className="inp" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as AlertKind })}>
              {list.data?.groups.map((g) => <optgroup key={g.fa} label={g.fa}>{g.kinds.filter((k) => ok(k) && (k !== "line" || initialLine)).map((k) => <option key={k} value={k}>{kfa?.[k]}</option>)}</optgroup>)}</select></label>
            {useFormula && !portfolio && <label className="field" style={{ gridColumn: "1/-1" }}>فرمول (مثلاً SEKKEH/GERAM18 یا USDTIRT/USDIRT)<input className="inp" dir="ltr" value={f.formula} onChange={(e) => setF({ ...f, formula: e.target.value })} placeholder="USDTIRT/USDIRT" /></label>}
            {f.kind === "indicator" && <>
              <label className="field">اندیکاتور<select className="inp" value={f.ind} onChange={(e) => setF({ ...f, ind: e.target.value })}>{LIBRARY.map((x) => <option key={x.id} value={x.id}>{x.fa}</option>)}</select></label>
              <label className="field">مقایسه با<select className="inp" value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })}><option value="value">یک عدد</option>{ind?.pane === "main" && <option value="price">قیمت (قیمت خط را قطع کند)</option>}</select></label>
              <label className="field">شرط<select className="inp" value={f.op} onChange={(e) => setF({ ...f, op: e.target.value })}>{Object.entries(OPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            </>}
            {["indicator", "pattern", "script"].includes(f.kind) && <label className="field">بازه‌ی زمانی<select className="inp" value={f.tf} onChange={(e) => setF({ ...f, tf: e.target.value })}>{TFS.map((t) => <option key={t}>{t}</option>)}</select></label>}
            {f.kind === "script" && <label className="field">اسکریپت (دستور alert)<select className="inp" value={f.scriptId} onChange={(e) => setF({ ...f, scriptId: e.target.value })}><option value="">انتخاب کنید</option>{scripts.data?.scripts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
            {f.kind === "codal" && <label className="field">فقط عنوان‌های شامل (اختیاری)<input className="inp" value={f.keyword} onChange={(e) => setF({ ...f, keyword: e.target.value })} placeholder="مثلاً: مجمع، صورت‌های مالی، افزایش سرمایه" /></label>}
            {f.kind === "line" && initialLine && <p className="muted" style={{ gridColumn: "1/-1", fontSize: 12 }}>خط از چارت: از {fmtNum(initialLine[1], p)} تا {fmtNum(initialLine[3], p)}؛ وقتی قیمت از یک طرف خط به طرف دیگر برود خبر می‌دهیم.</p>}
            {!(noValue || (f.kind === "indicator" && f.target === "price")) && <label className="field">{unit}<input className="inp" inputMode="decimal" dir="ltr" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></label>}
            {f.kind === "in_range" && <label className="field">سقف بازه<input className="inp" inputMode="decimal" dir="ltr" value={f.hi} onChange={(e) => setF({ ...f, hi: e.target.value })} /></label>}
            <label className="field">گروه (اختیاری)<input className="inp" maxLength={40} value={f.group} list="alert-groups" onChange={(e) => setF({ ...f, group: e.target.value })} /><datalist id="alert-groups">{groups.filter(Boolean).map((g) => <option key={g} value={g} />)}</datalist></label>
            <label className="field">پیام سفارشی (اختیاری)<input className="inp" maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="{name} به {price} رسید" title="متغیرها: {name} {symbol} {price} {value} {change} {time} {detail}" /></label>
            <label className="field">فاصله‌ی دو ارسال (دقیقه)<input className="inp" type="number" min={1} dir="ltr" value={f.cooldownMin} onChange={(e) => setF({ ...f, cooldownMin: Number(e.target.value) || 60 })} /></label>
            <label className="field">انقضا (روز، اختیاری)<input className="inp" type="number" min={1} max={365} dir="ltr" value={f.expiresDays} onChange={(e) => setF({ ...f, expiresDays: e.target.value })} /></label>
          </div>
          {f.kind === "pattern" && <div className="chips" style={{ margin: "4px 0 10px" }}>{PATTERNS.map(([k, v]) => <label key={k} className="pill"><input type="checkbox" checked={f.patterns.includes(k)} onChange={(e) => setF({ ...f, patterns: e.target.checked ? [...f.patterns, k] : f.patterns.filter((x) => x !== k) })} /> {v}</label>)}<span className="muted" style={{ fontSize: 12 }}>هیچ‌کدام = همه</span></div>}
          {f.kind !== "codal" && !isScreener && <label style={{ display: "flex", gap: 8, fontSize: 13, marginBottom: 8 }}><input type="checkbox" checked={f.repeat} onChange={(e) => setF({ ...f, repeat: e.target.checked })} /> تکرارشونده (بعد از ارسال فعال بماند)</label>}
          <div style={{ fontSize: 13, marginBottom: 6 }}>کانال‌ها:</div>
          <div className="chips" style={{ marginBottom: 12 }}>{ch && Object.keys(ch.fa).map((c) => { const ready = c === "push" ? !!list.data?.push : ch.ready[c]; const can = c === "inapp" || ready || c === "push";
            return <label key={c} className="pill" style={{ opacity: can ? 1 : 0.45 }} title={can ? "" : "اول از بخش «کانال‌ها» وصل کنید"}><input type="checkbox" disabled={c === "inapp" || !can} checked={f.channels.includes(c)} onChange={(e) => setF({ ...f, channels: e.target.checked ? [...f.channels, c] : f.channels.filter((x) => x !== c) })} /> {ch.fa[c]}</label>; })}</div>
          {msg && <div className={msg.ok ? "up" : "err"} style={{ marginBottom: 10, fontSize: 13 }}>{msg.t}</div>}
          <button className="btn primary-b">ساخت هشدار</button>
          {list.data && <p className="note">هشدار فعال: {fmtNum(active, p, 0)} از {fmtNum(list.data.limit, p, 0)} · <Link href="/pricing">افزایش سقف</Link></p>}
        </form>
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          {ch && list.data && <Channels ch={ch} prefs={list.data.prefs} reload={list.reload} />}
          <div className="panel">
            <h2>تاریخچه‌ی ارسال</h2>
            <div style={{ maxHeight: 360, overflow: "auto" }}>{events.data?.length ? events.data.map((e) => <div key={e.id} style={{ padding: "8px 0", borderBottom: "1px solid var(--border)", fontSize: 13 }}>{e.message}<div className="muted" style={{ fontSize: 11 }}>{fmtDateTime(new Date(e.created_at).getTime() / 1000, p)}</div></div>) : <p className="muted">هنوز هشداری ارسال نشده.</p>}</div>
          </div>
        </div>
      </div>
      <div className="panel scroll-x" style={{ marginTop: 16 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><h2 style={{ margin: 0 }}>هشدارهای من</h2><span style={{ flex: 1 }} />
          <select className="inp" style={{ width: 180 }} value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">همه</option><option value="_on">فقط فعال</option>{groups.filter(Boolean).map((g) => <option key={g} value={g}>گروه: {g}</option>)}</select></div>
        <table className="t">
          <thead><tr><th>نماد</th><th>شرط</th><th className="num">مقدار</th><th>گروه</th><th>کانال</th><th>آخرین ارسال</th><th>وضعیت</th><th /></tr></thead>
          <tbody>
            {shown.map((a) => (
              <tr key={a.id}>
                <td>{a.symbol.startsWith("=") || a.symbol === "PORTFOLIO" || a.symbol === "SCREENER" ? <span dir="ltr">{a.name}</span> : <Link href={`/chart/${a.symbol}`} className="sym-cell"><SymbolIcon symbol={a.symbol} name={a.name ?? undefined} size={20} />{a.name ?? a.symbol}</Link>}</td><td>{kfa?.[a.kind] ?? a.kind}</td>
                <td className="num">{valueText(a)}</td><td>{a.group_name ?? ""}</td>
                <td style={{ fontSize: 12 }}>{a.channels.map((c) => ch?.fa[c] ?? c).join("، ")}</td>
                <td>{a.last_fired_at ? fmtDateTime(new Date(a.last_fired_at).getTime() / 1000, p) : "—"}</td>
                <td><button className="pill" onClick={() => act(a, a.active ? { paused: !a.paused } : { active: true })} style={{ color: a.active && !a.paused ? "var(--up)" : "var(--muted)" }}>{!a.active ? "تمام‌شده (فعال‌سازی)" : a.paused ? "متوقف (ادامه)" : "فعال"}</button></td>
                <td style={{ whiteSpace: "nowrap" }}><button className="muted" onClick={() => act(a, { duplicate: true })}>کپی</button> · <button className="muted" onClick={() => { const g = prompt("نام گروه (خالی = بدون گروه):", a.group_name ?? ""); if (g != null) act(a, { group: g }); }}>گروه</button> · <button className="muted" onClick={() => confirm("این هشدار حذف شود؟") && act(a, null)}>حذف</button></td>
              </tr>))}
            {list.data && !shown.length && <tr><td colSpan={8} className="muted">هشداری نیست.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Channels({ ch, prefs, reload }: { ch: Ch; prefs: { quietFrom?: string; quietTo?: string; detailed?: boolean }; reload: () => void }) {
  const [m, setM] = useState<{ ok: boolean; t: string } | null>(null); const [code, setCode] = useState<{ ch: "eitaa" | "email"; v: string } | null>(null);
  const [eitaa, setEitaa] = useState({ token: "", chatId: "" }); const [q, setQ] = useState({ quietFrom: prefs.quietFrom ?? "", quietTo: prefs.quietTo ?? "", detailed: !!prefs.detailed });
  const post = async (body: object, okText?: string) => { setM(null); const r = await fetch("/api/alerts/channels", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) { setM({ ok: false, t: j.error ?? "خطا" }); return null; } if (okText) setM({ ok: true, t: okText }); reload(); return j; };
  const row = (c: string, body: React.ReactNode) => <div key={c} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--border)", fontSize: 13, flexWrap: "wrap" }}><b style={{ minWidth: 70 }}>{ch.fa[c]}</b><span className={ch.ready[c] ? "up" : "muted"}>{ch.ready[c] ? "وصل" : "وصل نیست"}</span><span style={{ flex: 1 }} />{body}</div>;
  const test = (c: string) => ch.ready[c] && <button type="button" className="pill" onClick={() => post({ act: "test", channel: c }, "پیام آزمایشی فرستاده شد")}>آزمایش</button>;
  return (
    <div className="panel alert-ch">
      <h2>کانال‌ها</h2>
      {row("email", <>{!ch.emailVerified && ch.configured.email && <button type="button" className="pill" onClick={async () => { if (await post({ act: "emailStart" }, "کد به ایمیل شما فرستاده شد")) setCode({ ch: "email", v: "" }); }}>تأیید ایمیل</button>}{test("email")}</>)}
      {(["telegram", "bale"] as const).map((c) => row(c, !ch.configured[c] ? <span className="muted">به‌زودی</span> : ch.ready[c] ? <>{test(c)}<button type="button" className="pill" onClick={() => post({ act: "unlink", channel: c }, "قطع شد")}>قطع</button></>
        : <button type="button" className="pill" onClick={async () => { const j = await post({ act: "link", channel: c }); if (j?.url) { window.open(j.url, "_blank", "noopener"); setM({ ok: true, t: "در پیام‌رسان «شروع» را بزنید؛ اتصال تا چند ثانیه‌ی دیگر برقرار می‌شود. کد ۱۰ دقیقه اعتبار دارد." }); } }}>اتصال</button>))}
      {row("eitaa", ch.ready.eitaa ? <>{test("eitaa")}<button type="button" className="pill" onClick={() => post({ act: "unlink", channel: "eitaa" }, "قطع شد")}>قطع</button></> : null)}
      {!ch.ready.eitaa && <form style={{ display: "flex", gap: 6, padding: "6px 0", flexWrap: "wrap" }} onSubmit={async (e) => { e.preventDefault(); if (await post({ act: "eitaaStart", ...eitaa }, "کد تأیید به کانال ایتا فرستاده شد")) setCode({ ch: "eitaa", v: "" }); }}>
        <input className="inp" dir="ltr" placeholder="توکن ایتایار" value={eitaa.token} onChange={(e) => setEitaa({ ...eitaa, token: e.target.value })} style={{ flex: 2, minWidth: 140 }} required />
        <input className="inp" dir="ltr" placeholder="شناسه‌ی کانال" value={eitaa.chatId} onChange={(e) => setEitaa({ ...eitaa, chatId: e.target.value })} style={{ flex: 1, minWidth: 100 }} required /><button className="pill">ارسال کد</button></form>}
      {code && <form style={{ display: "flex", gap: 6, padding: "6px 0" }} onSubmit={async (e) => { e.preventDefault(); if (await post({ act: "confirm", channel: code.ch, code: code.v }, "تأیید شد")) setCode(null); }}>
        <input className="inp" dir="ltr" inputMode="numeric" maxLength={6} placeholder="کد ۶ رقمی" value={code.v} onChange={(e) => setCode({ ...code, v: e.target.value })} autoFocus /><button className="pill">تأیید</button></form>}
      {row("sms", ch.phone ? test("sms") : <Link href="/account">ثبت موبایل</Link>)}
      {row("call", ch.phone ? test("call") : <Link href="/account">ثبت موبایل</Link>)}
      {row("webhook", <Link href="/developers">تنظیم</Link>)}
      <form style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 10, fontSize: 13 }} onSubmit={(e) => { e.preventDefault(); post({ act: "prefs", ...q }, "ذخیره شد"); }}>
        ساعت سکوت از <input className="inp" type="time" value={q.quietFrom} onChange={(e) => setQ({ ...q, quietFrom: e.target.value })} style={{ width: 110 }} /> تا <input className="inp" type="time" value={q.quietTo} onChange={(e) => setQ({ ...q, quietTo: e.target.value })} style={{ width: 110 }} />
        <label style={{ display: "flex", gap: 4 }}><input type="checkbox" checked={q.detailed} onChange={(e) => setQ({ ...q, detailed: e.target.checked })} />مبلغ پرتفوی در پیامک و پیام‌رسان هم بیاید</label>
        <button className="pill">ذخیره</button>
      </form>
      <p className="muted" style={{ fontSize: 11, marginTop: 6 }}>در ساعت سکوت فقط اعلان درون برنامه ثبت می‌شود. پیامک و تماس سقف روزانه دارند.</p>
      {m && <div className={m.ok ? "up" : "err"} style={{ fontSize: 13, marginTop: 6 }}>{m.t}</div>}
    </div>
  );
}
