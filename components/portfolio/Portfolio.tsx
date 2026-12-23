"use client";
import { askText, askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { Icon } from "@/components/icons";
import SymbolIcon from "@/components/SymbolIcon";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtDateTime } from "@/lib/fmt";
import { rebalance, whatIf } from "@/lib/portfolio/calc";
import Lines, { PALETTE } from "./Lines";

type Inst = { symbol: string; nameFa: string; quote: string };
type Side = "buy" | "sell" | "dividend" | "bonus" | "mark";
type Row = { symbol: string; nameFa: string; quote: string; market: string; sector: string | null; manual: boolean; qty: number; avgCost: number; last: number; value: number; unrealized: number; realizedToman: number; incomeToman: number; costToman: number; dayChangePct: number | null };
type Tx = { id: string; symbol: string; nameFa: string; side: Side; qty: number; price: number; fee: number; tax?: number; at: number; note?: string; tags?: string[]; strategy?: string; reason?: string; chart?: string; paid?: boolean };
type Alloc = { key: string; value: number; pct: number }[];
type Detail = { name: string; method: "avg" | "fifo"; meta: { targets: Record<string, number>; shareToken: string | null; shareProfile: boolean; currency: "toman" | "usd" | "gold" }; rows: Row[]; txs: Tx[];
  allocation: { market: Alloc; sector: Alloc }; pending: { id: string; symbol: string; nameFa: string; at: number; amount: number }[]; usdIrt: number | null; gold18: number | null;
  total: { toman: number; usd: number | null; gold18Grams: number | null; cost: number; unrealized: number; realized: number; income: number }; asOf: number };
type Group = { key: string; n: number; win: number; pnl: number; avgPct: number };
type Analytics = { curve: { t: number; value: number; twr: number }[]; benchmarks: { key: string; fa: string; curve: { t: number; r: number }[] }[]; twr: number; mwr: number | null; days: number; monthly: { month: string; pct: number }[];
  risk: { maxDrawdown: number; volatility: number | null; var95: number | null; beta: number | null; betaVs: string | null; hhi: number; top: number; corr: { symbol: string; row: (number | null)[] }[] };
  coach?: { tone: "good" | "warn" | "info"; text: string }[];
  behaviour: { n: number; winRate: number | null; avgWinPct: number | null; avgLossPct: number | null; profitFactor: number | null; avgDaysWin: number | null; avgDaysLoss: number | null; byStrategy: Group[]; byTag: Group[]; byWeekday: Group[]; byHour: Group[]; byHolding: Group[] } } | null;
const SIDE_FA: Record<Side, string> = { buy: "خرید", sell: "فروش", dividend: "سود نقدی", bonus: "سهام جایزه / افزایش سرمایه", mark: "ارزش‌گذاری دستی" };
const TABS = [["assets", "دارایی‌ها"], ["tx", "معاملات و ژورنال"], ["perf", "عملکرد"], ["risk", "ریسک"], ["plan", "برنامه‌ریزی"], ["behave", "آمار رفتاری"], ["import", "ورود فایل"], ["settings", "تنظیمات"]] as const;
const toNum = (s: string) => Number(s.replace(/[٬,\s]/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace("٫", "."));
const post = (url: string, body: unknown, method = "POST") => fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export default function Portfolio({ instruments }: { instruments: Inst[] }) {
  const p = usePrefs();
  const list = useJson<{ portfolios: { id: string; name: string }[]; limit: number }>("/api/portfolios");
  const [pid, setPid] = useState<string | null>(null); const [tab, setTab] = useState<(typeof TABS)[number][0]>("assets");
  useEffect(() => { if (!pid && list.data?.portfolios[0]) setPid(list.data.portfolios[0].id); }, [list.data, pid]);
  const d = useJson<Detail>(pid ? `/api/portfolios/${pid}` : null, 60_000);
  const needA = ["perf", "risk", "behave", "plan"].includes(tab);
  const a = useJson<Analytics>(pid && needA ? `/api/portfolios/${pid}/analytics` : null);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const N = (n: number | null | undefined, dd?: number) => (n == null || !Number.isFinite(n) ? "—" : fmtNum(n, p, dd));
  const cur = d.data?.meta.currency ?? "toman";
  const money = (toman: number) => cur === "usd" && d.data?.usdIrt ? `${N(toman / d.data.usdIrt, 0)} $` : cur === "gold" && d.data?.gold18 ? `${N(toman / d.data.gold18, 1)} گرم` : N(toman, 0);
  const reload = () => { d.reload(); a.reload(); };

  const create = async () => {
    const name = await askText("نام پرتفوی:", "پرتفوی من"); if (!name) return;
    const r = await post("/api/portfolios", { name }); const j = await r.json(); if (!r.ok) return setMsg({ ok: false, t: j.error }); setPid(j.id); list.reload();
  };
  const remove = async () => {
    if (!pid) return; const password = await askText("برای حذف این پرتفوی و همه‌ی معاملاتش، رمز حساب را وارد کنید", "", { secret: true, ok: "حذف پرتفوی", danger: true }); if (!password) return;
    const r = await post("/api/portfolios", { id: pid, password }, "DELETE"); if (!r.ok) return setMsg({ ok: false, t: (await r.json()).error }); setPid(null); list.reload();
  };
  const exportCsv = async () => {
    const password = await askText("برای خروجی کامل معاملات، رمز حساب را وارد کنید", "", { secret: true }); if (!password || !pid) return;
    const r = await post(`/api/portfolios/${pid}/export`, { password }); if (!r.ok) return setMsg({ ok: false, t: (await r.json()).error });
    const blob = await r.blob(); const u = URL.createObjectURL(blob); const el = document.createElement("a"); el.href = u; el.download = "portfolio.csv"; el.click(); URL.revokeObjectURL(u);
  };

  if (list.data && !list.data.portfolios.length) return (
    <div className="panel" style={{ textAlign: "center", padding: 40 }}>
      <h1 className="page-title">پرتفوی</h1>
      <p className="page-sub">دارایی‌هایتان را ثبت کنید تا ارزش کل، بازده، ریسک و ترکیب آن را ببینید. داده‌ی پرتفوی رمزگذاری‌شده ذخیره می‌شود و فقط شما به آن دسترسی دارید.</p>
      <button className="btn primary-b" onClick={create}>ساخت اولین پرتفوی</button>{msg && <div className="err">{msg.t}</div>}
    </div>);
  const t = d.data?.total; const pnlPct = t && t.cost ? (t.unrealized / t.cost) * 100 : 0;
  return (
    <>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 16 }}>
        <h1 className="page-title" style={{ margin: 0 }}>پرتفوی</h1>
        <Select className="inp" value={pid ?? ""} onChange={(e) => setPid(e.target.value)}>{list.data?.portfolios.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
        <button className="btn" onClick={create}>+ پرتفوی</button>
        <span style={{ flex: 1 }} />
        {pid && <button className="btn" onClick={exportCsv}>خروجی CSV</button>}
        {pid && <button className="btn" style={{ color: "var(--down)" }} onClick={remove}>حذف پرتفوی</button>}
      </div>
      {msg && <div className={`panel ${msg.ok ? "up" : "err"}`} style={{ marginBottom: 12 }}>{msg.t} {msg.t.includes("اشتراک") && <Link href="/pricing">ارتقا</Link>}</div>}
      {t && (
        <div className="grid g4" style={{ marginBottom: 16 }}>
          <div className="panel stat"><div className="k">ارزش کل</div><div className="v">{money(t.toman)}</div><div className="note">≈ {N(t.toman, 0)} تومان · {N(t.usd, 0)} دلار · {N(t.gold18Grams, 1)} گرم طلای ۱۸</div></div>
          <div className="panel stat"><div className="k">سود و زیان باز</div><div className={`v ${t.unrealized >= 0 ? "up" : "down"}`}>{money(t.unrealized)}</div><div className="note">{fmtPct(pnlPct, p)} روی بهای تمام‌شده</div></div>
          <div className="panel stat"><div className="k">سود محقق‌شده + سود نقدی</div><div className={`v ${t.realized + t.income >= 0 ? "up" : "down"}`}>{money(t.realized + t.income)}</div><div className="note">سود نقدی: {money(t.income)}</div></div>
          <div className="panel stat"><div className="k">بهای تمام‌شده</div><div className="v">{money(t.cost)}</div><div className="note">روش {d.data!.method === "fifo" ? "اولین‌ورودی" : "میانگین"} · {fmtDateTime(d.data!.asOf, p)}</div></div>
        </div>)}
      <div className="segbar" style={{ marginBottom: 12, flexWrap: "wrap" }}>{TABS.map(([k, v]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{v}</button>)}</div>
      {d.data && pid && <>
        {tab === "assets" && <Assets d={d.data} N={N} money={money} p={p} pid={pid} reload={reload} />}
        {tab === "tx" && <Txs d={d.data} N={N} p={p} pid={pid} instruments={instruments} reload={reload} setMsg={setMsg} />}
        {tab === "perf" && <Perf a={a.data} N={N} />}
        {tab === "risk" && <Risk a={a.data} N={N} d={d.data} />}
        {tab === "plan" && <Plan d={d.data} N={N} money={money} pid={pid} reload={reload} setMsg={setMsg} />}
        {tab === "behave" && <Behave a={a.data} N={N} money={money} />}
        {tab === "import" && <Import pid={pid} N={N} reload={reload} />}
        {tab === "settings" && <Settings d={d.data} pid={pid} reload={() => { reload(); list.reload(); }} setMsg={setMsg} />}
      </>}
      {(a.error && needA) && <div className="err">{a.error}</div>}
    </>
  );
}
type NF = (n: number | null | undefined, dd?: number) => string;
const Pct = ({ v, N }: { v: number | null | undefined; N: NF }) => <span className={v == null ? "" : v >= 0 ? "up" : "down"}>{v == null ? "—" : `${N(v, 2)}٪`}</span>;

function Bars({ items, N }: { items: Alloc; N: NF }) {
  return <div>{items.map((x, i) => <div key={x.key} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, marginBottom: 4 }}>
    <span style={{ width: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.key}</span>
    <span style={{ flex: 1, background: "var(--panel2)", height: 8, borderRadius: 4 }}><span style={{ display: "block", width: `${Math.min(100, x.pct)}%`, height: 8, borderRadius: 4, background: PALETTE[i % PALETTE.length] }} /></span>
    <span className="num" style={{ width: 54, textAlign: "end" }}>{N(x.pct, 1)}٪</span></div>)}</div>;
}
function Assets({ d, N, money, p, pid, reload }: { d: Detail; N: NF; money: (n: number) => string; p: ReturnType<typeof usePrefs>; pid: string; reload: () => void }) {
  const total = d.total.toman;
  return <>
    <div className="panel scroll-x" style={{ marginBottom: 16 }}>
      <table className="t">
        <thead><tr><th>دارایی</th><th className="num">مقدار</th><th className="num">میانگین خرید</th><th className="num">قیمت روز</th><th className="num">تغییر روز</th><th className="num">ارزش</th><th className="num">وزن</th><th className="num">سود و زیان باز</th><th className="num">سود نقدی</th></tr></thead>
        <tbody>{d.rows.filter((r) => r.qty > 0).map((r) => (
          <tr key={r.symbol}><td><span className="sym-cell"><SymbolIcon symbol={r.manual ? r.symbol.slice(2) : r.symbol} name={r.nameFa} market={r.market} size={22} />{r.manual ? r.nameFa : <Link href={`/symbols/${r.symbol}`}>{r.nameFa}</Link>}</span>{r.manual && <span className="muted" style={{ fontSize: 11 }}> (دستی)</span>}</td><td className="num">{N(r.qty)}</td><td className="num">{N(r.avgCost)}</td><td className="num">{N(r.last)}</td>
            <td className="num"><Pct v={r.dayChangePct} N={N} /></td><td className="num">{money(r.value)}</td><td className="num">{total ? `${N((r.value / total) * 100, 1)}٪` : "—"}</td>
            <td className={`num ${r.unrealized >= 0 ? "up" : "down"}`}>{money(r.unrealized)}</td><td className="num">{r.incomeToman ? money(r.incomeToman) : "—"}</td></tr>))}
          {!d.rows.some((r) => r.qty > 0) && <tr><td colSpan={9} className="muted">هنوز دارایی‌ای ثبت نشده. از زبانه‌ی «معاملات» یا «ورود فایل» شروع کنید.</td></tr>}
        </tbody>
      </table>
      <p className="note">دارایی‌های دلاری و تتری با نرخ دلار آزاد به تومان تبدیل می‌شوند. ارزش دارایی‌های دستی تقریبی است. این صفحه گزارش مالیاتی رسمی نیست.</p>
    </div>
    <div className="grid g2">
      <div className="panel"><h2>ترکیب بازار</h2><Bars items={d.allocation.market} N={N} /></div>
      <div className="panel"><h2>ترکیب صنعت</h2><Bars items={d.allocation.sector} N={N} /></div>
    </div>
    <div className="panel" style={{ marginTop: 16 }}>
      <h2>سودهای نقدی دریافت‌نشده</h2>
      {d.pending.length ? <table className="t"><tbody>{d.pending.map((x) => <tr key={x.id}><td>{x.nameFa}</td><td>{fmtDateTime(x.at, p).split("،")[0]}</td><td className="num">{money(x.amount)}</td>
        <td><button className="pill" onClick={async () => { await post(`/api/portfolios/${pid}`, { tx: x.id, paid: true }, "PATCH"); reload(); }}>دریافت شد</button></td></tr>)}</tbody></table>
        : <p className="muted">موردی نیست. سود نقدی مصوب مجمع را با نوع «سود نقدی» و گزینه‌ی «هنوز دریافت نشده» ثبت کنید تا این‌جا پیگیری شود.</p>}
    </div>
  </>;
}
function Txs({ d, N, p, pid, instruments, reload, setMsg }: { d: Detail; N: NF; p: ReturnType<typeof usePrefs>; pid: string; instruments: Inst[]; reload: () => void; setMsg: (m: { ok: boolean; t: string } | null) => void }) {
  const [f, setF] = useState({ symbol: "BTCUSDT", manual: "", side: "buy" as Side, qty: "", price: "", fee: "0", tax: "", date: new Date().toISOString().slice(0, 10), note: "", strategy: "", tags: "", reason: "", chart: "", paid: true });
  const [edit, setEdit] = useState<Tx | null>(null); const [q, setQ] = useState("");
  const isM = f.symbol === "M:"; const owned = [...new Set(d.txs.map((x) => x.symbol))];
  const quote = isM ? "IRT" : instruments.find((i) => i.symbol === f.symbol)?.quote ?? "IRT";
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setMsg(null);
    const body = { symbol: isM ? `M:${f.manual}` : f.symbol, side: f.side, qty: toNum(f.qty), price: f.side === "bonus" ? 0 : toNum(f.price), fee: toNum(f.fee || "0"), tax: f.tax ? toNum(f.tax) : undefined,
      at: Math.floor(new Date(f.date + "T08:30:00Z").getTime() / 1000), note: f.note || undefined, strategy: f.strategy || undefined, reason: f.reason || undefined, chart: f.chart || undefined,
      tags: f.tags ? f.tags.split(/[,،]/).map((x) => x.trim()).filter(Boolean) : undefined, paid: f.side === "dividend" ? f.paid : undefined };
    if (!(body.qty > 0) || (f.side !== "bonus" && !(body.price > 0))) return setMsg({ ok: false, t: "مقدار و قیمت را درست وارد کنید" });
    const r = await post(`/api/portfolios/${pid}`, body); if (!r.ok) return setMsg({ ok: false, t: (await r.json()).error });
    setF({ ...f, qty: "", price: "", note: "", reason: "", tax: "" }); reload();
  };
  const saveEdit = async () => { if (!edit) return; const r = await post(`/api/portfolios/${pid}`, { tx: edit.id, note: edit.note, strategy: edit.strategy, reason: edit.reason, tags: edit.tags, chart: edit.chart || undefined }, "PATCH");
    if (!r.ok) return setMsg({ ok: false, t: (await r.json()).error }); setEdit(null); reload(); };
  const del = async (id: string) => { if (!(await askYes("این معامله حذف شود؟"))) return; await fetch(`/api/portfolios/${pid}?tx=${id}`, { method: "DELETE" }); reload(); };
  const unitLabel = f.side === "dividend" ? "سود هر سهم" : f.side === "mark" ? "ارزش فعلی هر واحد" : "قیمت هر واحد";
  const shown = d.txs.filter((x) => !q || x.nameFa.includes(q) || x.symbol.includes(q.toUpperCase()) || (x.tags ?? []).some((t) => t.includes(q)) || (x.strategy ?? "").includes(q));
  return <div className="grid g2">
    <form className="panel" onSubmit={add}>
      <h2>ثبت معامله</h2>
      <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <label className="field">دارایی<Select className="inp" value={f.symbol} onChange={(e) => setF({ ...f, symbol: e.target.value, side: e.target.value === "M:" ? "buy" : f.side })}>
          {owned.filter((s) => s.startsWith("TSE_") || s.startsWith("M:")).map((s) => <option key={s} value={s}>{d.txs.find((x) => x.symbol === s)?.nameFa}</option>)}
          {instruments.map((i) => <option key={i.symbol} value={i.symbol}>{i.nameFa}</option>)}<option value="M:">دارایی دستی (سپرده، ملک، سکه‌ی فیزیکی…)</option></Select></label>
        {isM && <label className="field">نام دارایی دستی<input className="inp" maxLength={40} value={f.manual} onChange={(e) => setF({ ...f, manual: e.target.value })} list="manual-assets" />
          <datalist id="manual-assets">{owned.filter((s) => s.startsWith("M:")).map((s) => <option key={s} value={s.slice(2)} />)}</datalist></label>}
        <label className="field">نوع<Select className="inp" value={f.side} onChange={(e) => setF({ ...f, side: e.target.value as Side })}>{(Object.keys(SIDE_FA) as Side[]).filter((s) => (isM ? ["buy", "sell", "mark"] : ["buy", "sell", "dividend", "bonus"]).includes(s)).map((s) => <option key={s} value={s}>{SIDE_FA[s]}</option>)}</Select></label>
        <label className="field">{f.side === "dividend" ? "تعداد سهم" : "مقدار"}<input className="inp" dir="ltr" inputMode="decimal" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} /></label>
        {f.side !== "bonus" && <label className="field">{unitLabel} ({quote === "IRT" ? "تومان" : quote})<input className="inp" dir="ltr" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>}
        <label className="field">کارمزد<input className="inp" dir="ltr" inputMode="decimal" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></label>
        <label className="field">مالیات (اختیاری)<input className="inp" dir="ltr" inputMode="decimal" value={f.tax} onChange={(e) => setF({ ...f, tax: e.target.value })} /></label>
        <label className="field">تاریخ<input className="inp" type="date" dir="ltr" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        {f.side === "dividend" && <label className="field" style={{ flexDirection: "row", gap: 6, alignItems: "center" }}><input type="checkbox" checked={!f.paid} onChange={(e) => setF({ ...f, paid: !e.target.checked })} /> هنوز دریافت نشده</label>}
      </div>
      <details style={{ margin: "6px 0 10px" }}><summary style={{ cursor: "pointer", fontSize: 13 }}>ژورنال (اختیاری)</summary>
        <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 8 }}>
          <label className="field">استراتژی<input className="inp" maxLength={40} value={f.strategy} onChange={(e) => setF({ ...f, strategy: e.target.value })} placeholder="مثلاً: شکست مقاومت" /></label>
          <label className="field">برچسب‌ها (با کاما)<input className="inp" value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></label>
          <label className="field" style={{ gridColumn: "1/-1" }}>دلیل ورود یا خروج<textarea className="inp" rows={2} maxLength={1000} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></label>
          <label className="field">یادداشت<input className="inp" maxLength={500} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
          <label className="field">لینک چارت ذخیره‌شده<input className="inp" dir="ltr" value={f.chart} onChange={(e) => setF({ ...f, chart: e.target.value })} placeholder="/chart/BTCUSDT" /></label>
        </div></details>
      <button className="btn primary-b">ثبت</button>
    </form>
    <div className="panel scroll-x">
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}><h2 style={{ margin: 0 }}>معاملات</h2><span style={{ flex: 1 }} /><input className="inp" placeholder="جستجو: نماد، برچسب، استراتژی" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} /></div>
      <table className="t"><tbody>{shown.map((x) => (
        <tr key={x.id}><td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(x.at, p).split("،")[0]}</td><td className={x.side === "buy" ? "up" : x.side === "sell" ? "down" : ""} style={{ fontSize: 12 }}>{SIDE_FA[x.side]}{x.side === "dividend" && x.paid === false ? " (در انتظار)" : ""}</td><td>{x.nameFa}</td>
          <td className="num">{N(x.qty)}{x.side !== "bonus" ? ` × ${N(x.price)}` : ""}</td>
          <td style={{ maxWidth: 200, fontSize: 12 }}>{x.strategy && <span className="pill">{x.strategy}</span>}{(x.tags ?? []).map((t) => <span key={t} className="pill muted">#{t}</span>)} <span className="muted">{x.reason || x.note}</span>{x.chart && <> <Link href={x.chart}>چارت</Link></>}</td>
          <td style={{ whiteSpace: "nowrap" }}><button className="muted" onClick={() => setEdit(x)}>ژورنال</button> · <button className="muted" onClick={() => del(x.id)}><Icon n="close" size={13} /></button></td></tr>))}
        {!shown.length && <tr><td className="muted">معامله‌ای نیست.</td></tr>}</tbody></table>
      {edit && <div style={{ borderTop: "1px solid var(--border)", marginTop: 10, paddingTop: 10 }}>
        <h3 style={{ margin: "0 0 8px" }}>ژورنال: {edit.nameFa} · {SIDE_FA[edit.side]}</h3>
        <div className="grid" style={{ gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <label className="field">استراتژی<input className="inp" maxLength={40} value={edit.strategy ?? ""} onChange={(e) => setEdit({ ...edit, strategy: e.target.value })} /></label>
          <label className="field">برچسب‌ها<input className="inp" value={(edit.tags ?? []).join("، ")} onChange={(e) => setEdit({ ...edit, tags: e.target.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean) })} /></label>
          <label className="field" style={{ gridColumn: "1/-1" }}>دلیل<textarea className="inp" rows={2} maxLength={1000} value={edit.reason ?? ""} onChange={(e) => setEdit({ ...edit, reason: e.target.value })} /></label>
          <label className="field">یادداشت<input className="inp" maxLength={500} value={edit.note ?? ""} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></label>
          <label className="field">لینک چارت<input className="inp" dir="ltr" value={edit.chart ?? ""} onChange={(e) => setEdit({ ...edit, chart: e.target.value })} /></label>
        </div>
        <button className="btn primary-b" onClick={saveEdit}>ذخیره</button> <button className="btn" onClick={() => setEdit(null)}>انصراف</button>
      </div>}
    </div>
  </div>;
}
function Perf({ a, N }: { a: Analytics | undefined | null; N: NF }) {
  if (a === undefined || a === null) return <div className="panel muted">{a === null ? "هنوز معامله‌ای نیست." : "در حال محاسبه…"}</div>;
  const series = [{ key: "me", fa: "پرتفوی (وزنی زمانی)", pts: a.curve.map((p) => ({ t: p.t, v: p.twr })), color: PALETTE[0], bold: true },
    ...a.benchmarks.map((b, i) => ({ key: b.key, fa: b.fa, pts: b.curve.map((p) => ({ t: p.t, v: p.r })), color: PALETTE[(i + 1) % PALETTE.length] }))];
  const years = new Map<string, typeof a.monthly>(); for (const m of a.monthly) years.set(m.month.slice(0, 4), [...(years.get(m.month.slice(0, 4)) ?? []), m]);
  return <>
    <div className="grid g4" style={{ marginBottom: 16 }}>
      <div className="panel stat"><div className="k">بازده وزنی زمانی</div><div className="v"><Pct v={a.twr} N={N} /></div><div className="note">اثر واریز و برداشت حذف شده؛ برای مقایسه با بازار</div></div>
      <div className="panel stat"><div className="k">بازده وزنی پولی (سالانه)</div><div className="v"><Pct v={a.mwr} N={N} /></div><div className="note">بازده واقعی پول شما با زمان‌بندی خرید و فروش</div></div>
      <div className="panel stat"><div className="k">دوره</div><div className="v">{N(a.days, 0)} روز</div></div>
      <div className="panel stat"><div className="k">بیشترین افت</div><div className="v down">{N(a.risk.maxDrawdown, 1)}٪</div></div>
    </div>
    <div className="panel" style={{ marginBottom: 16 }}><h2>بازده در مقایسه با معیارها</h2><Lines series={series} fmt={(n) => N(n, 1)} />
      <p className="note">تورم و صندوق درآمد ثابت با نرخ سالانه‌ی تخمینی (تنظیم‌شده در پنل مدیریت) محاسبه می‌شوند. شاخص کل وقتی نمایش داده می‌شود که تاریخچه‌اش در دسترس باشد.</p></div>
    <div className="panel scroll-x"><h2>بازده ماهانه</h2>
      <table className="t"><thead><tr><th>سال</th>{Array.from({ length: 12 }, (_, i) => <th key={i} className="num">{N(i + 1, 0)}</th>)}<th className="num">سال</th></tr></thead>
        <tbody>{[...years.entries()].map(([y, ms]) => { const yr = (ms.reduce((acc, m) => acc * (1 + m.pct / 100), 1) - 1) * 100; return <tr key={y}><td>{N(Number(y), 0).replace(/٬/g, "")}</td>
          {Array.from({ length: 12 }, (_, i) => { const m = ms.find((x) => Number(x.month.slice(5)) === i + 1); return <td key={i} className="num"><Pct v={m?.pct} N={N} /></td>; })}<td className="num"><b><Pct v={yr} N={N} /></b></td></tr>; })}</tbody></table>
      <p className="note">ماه‌های میلادی. گزارش سالانه را با «خروجی CSV» و همین جدول می‌توانید نگه دارید.</p></div>
  </>;
}
function Risk({ a, N, d }: { a: Analytics | undefined | null; N: NF; d: Detail }) {
  if (!a) return <div className="panel muted">{a === null ? "هنوز معامله‌ای نیست." : "در حال محاسبه…"}</div>;
  const r = a.risk; const nm = (s: string) => d.rows.find((x) => x.symbol === s)?.nameFa ?? s;
  const color = (v: number | null) => (v == null ? "transparent" : v > 0 ? `rgba(239,68,68,${Math.min(0.8, v * 0.8)})` : `rgba(16,185,129,${Math.min(0.8, -v * 0.8)})`);
  return <>
    <div className="grid g4" style={{ marginBottom: 16 }}>
      <div className="panel stat"><div className="k">بیشترین افت سرمایه</div><div className="v down">{N(r.maxDrawdown, 1)}٪</div></div>
      <div className="panel stat"><div className="k">نوسان سالانه</div><div className="v">{r.volatility == null ? "—" : `${N(r.volatility, 1)}٪`}</div></div>
      <div className="panel stat"><div className="k">ارزش در معرض خطر (۹۵٪، یک‌روزه)</div><div className="v">{r.var95 == null ? "—" : `${N(r.var95, 2)}٪`}</div><div className="note">در ۵٪ روزها افت بیش از این بوده</div></div>
      <div className="panel stat"><div className="k">بتا</div><div className="v">{N(r.beta, 2)}</div><div className="note">{r.betaVs ? `نسبت به ${r.betaVs}` : ""}</div></div>
    </div>
    <div className="grid g2">
      <div className="panel"><h2>تمرکز</h2><p>بزرگ‌ترین دارایی: <b>{N(r.top, 1)}٪</b> از پرتفوی</p><p>شاخص هرفیندال: <b>{N(r.hhi, 0)}</b> <span className="muted">(زیر ۱۵۰۰ متنوع، بالای ۲۵۰۰ متمرکز)</span></p></div>
      <div className="panel scroll-x"><h2>همبستگی دارایی‌ها (۱۲۰ روز)</h2>
        {r.corr.length > 1 ? <table className="t" style={{ fontSize: 11 }}><thead><tr><th />{r.corr.map((c) => <th key={c.symbol}>{nm(c.symbol).split(/[ /—]/)[0]}</th>)}</tr></thead>
          <tbody>{r.corr.map((c) => <tr key={c.symbol}><td>{nm(c.symbol).split(/[ /—]/)[0]}</td>{c.row.map((v, i) => <td key={i} className="num" style={{ background: color(v) }}>{v == null ? "—" : N(v, 2)}</td>)}</tr>)}</tbody></table>
          : <p className="muted">برای همبستگی دست‌کم دو دارایی با تاریخچه‌ی قیمت لازم است.</p>}</div>
    </div>
  </>;
}
function Plan({ d, N, money, pid, reload, setMsg }: { d: Detail; N: NF; money: (n: number) => string; pid: string; reload: () => void; setMsg: (m: { ok: boolean; t: string } | null) => void }) {
  const held = d.rows.filter((r) => r.qty > 0);
  const [targets, setTargets] = useState<Record<string, string>>(() => Object.fromEntries(held.map((r) => [r.symbol, String(d.meta.targets[r.symbol] ?? "")])));
  const [cash, setCash] = useState(""); const [wi, setWi] = useState({ symbol: held[0]?.symbol ?? "", amount: "" });
  const tg = Object.fromEntries(Object.entries(targets).filter(([, v]) => v !== "").map(([k, v]) => [k, toNum(v)]));
  const sum = Object.values(tg).reduce((a, b) => a + b, 0);
  const rows = held.map((r) => ({ symbol: r.symbol, value: r.value, price: r.value / r.qty }));
  const trades = useMemo(() => (sum ? rebalance(rows, tg, cash ? toNum(cash) : 0) : []), [JSON.stringify(tg), cash, d]); // eslint-disable-line react-hooks/exhaustive-deps
  const sim = wi.symbol && wi.amount ? whatIf(rows, wi.symbol, toNum(wi.amount)) : null;
  const nm = (s: string) => d.rows.find((x) => x.symbol === s)?.nameFa ?? s;
  const save = async () => { const r = await post(`/api/portfolios/${pid}`, { settings: { targets: tg } }, "PATCH"); setMsg(r.ok ? { ok: true, t: "وزن‌های هدف ذخیره شد" } : { ok: false, t: (await r.json()).error }); reload(); };
  return <div className="grid g2">
    <div className="panel scroll-x"><h2>وزن هدف و بازتنظیم</h2>
      <table className="t"><thead><tr><th>دارایی</th><th className="num">وزن فعلی</th><th className="num">هدف (٪)</th></tr></thead>
        <tbody>{held.map((r) => <tr key={r.symbol}><td>{r.nameFa}</td><td className="num">{N(d.total.toman ? (r.value / d.total.toman) * 100 : 0, 1)}٪</td>
          <td className="num"><input className="inp" dir="ltr" style={{ width: 70 }} value={targets[r.symbol] ?? ""} onChange={(e) => setTargets({ ...targets, [r.symbol]: e.target.value })} /></td></tr>)}</tbody></table>
      <p className={sum > 100.001 ? "err" : "muted"} style={{ fontSize: 12 }}>جمع هدف‌ها: {N(sum, 1)}٪ {sum < 100 && sum > 0 ? `(باقی‌مانده ${N(100 - sum, 1)}٪ نقد فرض می‌شود)` : ""}</p>
      <label className="field">پول تازه برای افزودن (تومان، اختیاری)<input className="inp" dir="ltr" value={cash} onChange={(e) => setCash(e.target.value)} /></label>
      <button className="btn primary-b" disabled={sum > 100.001} onClick={save}>ذخیره‌ی هدف‌ها</button>
      {!!trades.length && <><h3>پیشنهاد معامله</h3><table className="t"><tbody>{trades.map((x) => <tr key={x.symbol}><td>{nm(x.symbol)}</td><td className={x.amount >= 0 ? "up" : "down"}>{x.amount >= 0 ? "خرید" : "فروش"}</td>
        <td className="num">{money(Math.abs(x.amount))}</td><td className="num muted">{x.qty == null ? "" : `≈ ${N(Math.abs(x.qty))} واحد`}</td></tr>)}</tbody></table>
        <p className="note">پیشنهاد فقط محاسبه است، نه توصیه‌ی سرمایه‌گذاری. کارمزد و مالیات در آن لحاظ نشده.</p></>}
    </div>
    <div className="panel"><h2>شبیه‌سازی «اگر بخرم یا بفروشم»</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Select className="inp" value={wi.symbol} onChange={(e) => setWi({ ...wi, symbol: e.target.value })}>{held.map((r) => <option key={r.symbol} value={r.symbol}>{r.nameFa}</option>)}</Select>
        <input className="inp" dir="ltr" style={{ width: 160 }} placeholder="مبلغ؛ منفی = فروش" value={wi.amount} onChange={(e) => setWi({ ...wi, amount: e.target.value })} />
      </div>
      {sim && <table className="t" style={{ marginTop: 10 }}><thead><tr><th>دارایی</th><th className="num">وزن فعلی</th><th className="num">وزن بعد</th></tr></thead>
        <tbody>{sim.map((x) => { const before = d.total.toman ? ((held.find((r) => r.symbol === x.symbol)?.value ?? 0) / d.total.toman) * 100 : 0; return <tr key={x.symbol}><td>{nm(x.symbol)}</td><td className="num">{N(before, 1)}٪</td><td className="num"><b>{N(x.pct, 1)}٪</b></td></tr>; })}</tbody></table>}
    </div>
  </div>;
}
function Behave({ a, N, money }: { a: Analytics | undefined | null; N: NF; money: (n: number) => string }) {
  if (!a) return <div className="panel muted">{a === null ? "هنوز معامله‌ای نیست." : "در حال محاسبه…"}</div>;
  const b = a.behaviour;
  if (!b.n) return <div className="panel muted">آمار رفتاری از معاملات بسته‌شده (خرید و بعد فروش) ساخته می‌شود؛ هنوز معامله‌ی بسته‌شده‌ای نیست.</div>;
  const G = ({ title, g }: { title: string; g: Group[] }) => !g.length ? null : <div className="panel scroll-x"><h3>{title}</h3><table className="t"><thead><tr><th /><th className="num">تعداد</th><th className="num">نرخ برد</th><th className="num">میانگین بازده</th><th className="num">سود و زیان</th></tr></thead>
    <tbody>{g.map((x) => <tr key={x.key}><td>{x.key}</td><td className="num">{N(x.n, 0)}</td><td className="num">{N(x.win, 0)}٪</td><td className="num"><Pct v={x.avgPct} N={N} /></td><td className={`num ${x.pnl >= 0 ? "up" : "down"}`}>{money(x.pnl)}</td></tr>)}</tbody></table></div>;
  return <>
    <div className="grid g4" style={{ marginBottom: 16 }}>
      <div className="panel stat"><div className="k">معامله‌ی بسته‌شده</div><div className="v">{N(b.n, 0)}</div></div>
      <div className="panel stat"><div className="k">نرخ برد</div><div className="v">{N(b.winRate, 0)}٪</div><div className="note">ضریب سود: {N(b.profitFactor, 2)}</div></div>
      <div className="panel stat"><div className="k">میانگین سود / زیان</div><div className="v"><Pct v={b.avgWinPct} N={N} /> / <Pct v={b.avgLossPct} N={N} /></div></div>
      <div className="panel stat"><div className="k">مدت نگهداری برد / باخت</div><div className="v">{N(b.avgDaysWin, 0)} / {N(b.avgDaysLoss, 0)} روز</div><div className="note">نگه‌داشتن طولانی‌تر بازنده‌ها نشانه‌ی رایج خطاست</div></div>
    </div>
    {a.coach && a.coach.length > 0 && <div className="panel" style={{ marginBottom: 16 }}><h3 style={{ marginTop: 0 }}>مربی ژورنال</h3>
      {a.coach.map((n, i) => <p key={i} className={`coach ${n.tone}`}>{n.text}</p>)}
      <p className="muted" style={{ fontSize: 11, margin: 0 }}>از روی معاملات بسته‌شده‌ی خودتان؛ مشاهده‌ی آماری است، نه توصیه.</p></div>}
    <div className="grid g2"><G title="به تفکیک استراتژی" g={b.byStrategy} /><G title="به تفکیک برچسب" g={b.byTag} /><G title="روز هفته‌ی ورود" g={b.byWeekday} /><G title="ساعت ورود" g={b.byHour} /><G title="مدت نگهداری" g={b.byHolding} /></div>
  </>;
}
function Import({ pid, N, reload }: { pid: string; N: NF; reload: () => void }) {
  const [text, setText] = useState(""); const [name, setName] = useState(""); const [res, setRes] = useState<{ ok: number; duplicates: number; committed: number; errors: { line: number; error: string; raw: string }[]; unknown: string[]; preview: { nameFa: string; side: string; qty: number; price: number; at: number }[] } | null>(null);
  const [err, setErr] = useState<string | null>(null); const [map, setMap] = useState<Record<string, string>>({});
  const send = async (commit: boolean) => { setErr(null); const r = await post(`/api/portfolios/${pid}/import`, { text, commit, map }); const j = await r.json(); if (!r.ok) { setErr(j.error); setRes(null); return; } setRes(j); if (commit) reload(); };
  const file = async (f: File | undefined) => { if (!f) return; if (f.size > 1_000_000) return setErr("فایل بزرگ‌تر از ۱ مگابایت است"); if (!/\.(csv|txt)$/i.test(f.name)) return setErr("فقط فایل CSV (در اکسل: Save As → CSV UTF-8)"); setName(f.name); setText(await f.text()); setRes(null); };
  return <div className="panel">
    <h2>ورود معاملات از فایل کارگزاری یا صرافی</h2>
    <p className="muted" style={{ fontSize: 13 }}>فایل CSV با ستون‌های تاریخ (شمسی یا میلادی)، نماد، نوع (خرید/فروش)، تعداد، قیمت یا مبلغ، و کارمزد. نام ستون‌ها فارسی یا انگلیسی شناخته می‌شود؛ قیمت‌های ریالی جفت‌ارزهای صرافی (مثل BTCRLS) به تومان تبدیل می‌شوند. فایل فقط به‌صورت متن خوانده می‌شود و هیچ فرمولی اجرا نمی‌شود.</p>
    <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => file(e.target.files?.[0])} /> {name && <span className="muted">{name}</span>}
    <div style={{ display: "flex", gap: 8, marginTop: 10 }}><button className="btn" disabled={!text} onClick={() => send(false)}>پیش‌نمایش</button>{res && res.ok > 0 && !res.committed && <button className="btn primary-b" onClick={() => send(true)}>ثبت {N(res.ok, 0)} معامله</button>}</div>
    {err && <div className="err" style={{ marginTop: 10 }}>{err}</div>}
    {res && <div style={{ marginTop: 12, fontSize: 13 }}>
      {res.committed ? <div className="up">{N(res.committed, 0)} معامله ثبت شد.</div> : <div>آماده‌ی ثبت: <b>{N(res.ok, 0)}</b> · تکراری (رد شد): {N(res.duplicates, 0)} · خطا: {N(res.errors.length, 0)}</div>}
      {!!res.unknown.length && <div style={{ marginTop: 8 }}><b>نمادهای ناشناخته</b> — نماد معادل در نماگر را بنویسید (مثل BTCUSDT یا TSE_کد) و دوباره پیش‌نمایش بگیرید:
        {res.unknown.map((u) => <div key={u} style={{ display: "flex", gap: 6, marginTop: 4 }}><span style={{ width: 140 }}>{u}</span><input className="inp" dir="ltr" value={map[u] ?? ""} onChange={(e) => setMap({ ...map, [u]: e.target.value })} /></div>)}</div>}
      {!!res.preview.length && !res.committed && <table className="t" style={{ marginTop: 8 }}><tbody>{res.preview.map((x, i) => <tr key={i}><td>{new Date(x.at * 1000).toLocaleDateString("fa-IR")}</td><td>{x.side === "buy" ? "خرید" : "فروش"}</td><td>{x.nameFa}</td><td className="num">{N(x.qty)} × {N(x.price)}</td></tr>)}</tbody></table>}
      {!!res.errors.length && <details style={{ marginTop: 8 }}><summary>سطرهای خطادار</summary>{res.errors.map((e) => <div key={e.line} className="muted">سطر {N(e.line, 0)}: {e.error} — <span dir="ltr">{e.raw}</span></div>)}</details>}
    </div>}
  </div>;
}
function Settings({ d, pid, reload, setMsg }: { d: Detail; pid: string; reload: () => void; setMsg: (m: { ok: boolean; t: string } | null) => void }) {
  const [name, setName] = useState(d.name);
  const save = async (settings: object, ok = "ذخیره شد") => { const r = await post(`/api/portfolios/${pid}`, { settings }, "PATCH"); const j = await r.json(); setMsg(r.ok ? { ok: true, t: ok } : { ok: false, t: j.error }); reload(); return j; };
  const share = d.meta.shareToken ? (d.meta.shareProfile ? "profile" : "link") : "off";
  const url = d.meta.shareToken ? `${typeof location !== "undefined" ? location.origin : ""}/portfolio/s/${d.meta.shareToken}` : null;
  return <div className="grid g2">
    <div className="panel"><h2>پرتفوی</h2>
      <label className="field">نام<div style={{ display: "flex", gap: 6 }}><input className="inp" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /><button className="btn" onClick={() => save({ name })}>ذخیره</button></div></label>
      <label className="field">روش قیمت تمام‌شده<Select className="inp" value={d.method} onChange={(e) => save({ method: e.target.value })}><option value="avg">میانگین موزون</option><option value="fifo">اولین‌ورودی، اولین‌خروجی (FIFO)</option></Select></label>
      <label className="field">واحد نمایش مبالغ<Select className="inp" value={d.meta.currency} onChange={(e) => save({ currency: e.target.value })}><option value="toman">تومان</option><option value="usd">دلار (نرخ آزاد)</option><option value="gold">گرم طلای ۱۸</option></Select></label>
    </div>
    <div className="panel"><h2>نمایش عمومی (فقط درصد)</h2>
      <p className="muted" style={{ fontSize: 13 }}>دیگران فقط وزن هر دارایی و بازده درصدی را می‌بینند؛ مقدار، قیمت خرید و هیچ مبلغی نمایش داده نمی‌شود. پیش‌فرض خاموش است و هر وقت بخواهید لغو می‌شود.</p>
      <Select className="inp" value={share} onChange={async (e) => save({ share: e.target.value }, e.target.value === "off" ? "اشتراک خاموش شد" : "اشتراک روشن شد")}>
        <option value="off">خاموش</option><option value="link">فقط با لینک</option><option value="profile">با لینک و در پروفایل عمومی</option></Select>
      {url && <div style={{ marginTop: 8, fontSize: 13, wordBreak: "break-all" }}><a href={url} target="_blank" rel="noopener">{url}</a> <button className="pill" onClick={() => navigator.clipboard?.writeText(url)}>کپی</button></div>}
    </div>
  </div>;
}
