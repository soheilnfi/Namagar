"use client";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { Icon } from "@/components/icons";
import { useEffect, useState } from "react";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtDateTime } from "@/lib/fmt";
import type { Timeframe } from "@/lib/market/types";

type Inst = { symbol: string; nameFa: string; quote: string; timeframes?: Timeframe[] };
type Pos = { symbol: string; qty: number; avg: number; price: number; value: number; pnl: number; pnlPct: number; stale: boolean };
type Acc = { id: number; name: string; currency: "IRT" | "USDT"; contest: string | null; equity: number; cash: number; reserved: number; initial: number; returnPct: number };
type Order = { id: number; symbol: string; side: "buy" | "sell"; type: string; qty: number; limit: number | null; status: string; price: number | null; fee: number | null; source: string; note: string | null; created_at: string };
type Bot = { id: number; script_id: string; symbol: string; tf: string; size: number; active: boolean; last_bar: string | null; last_error: string | null };
type Detail = { account: { id: number; name: string; currency: "IRT" | "USDT"; contest: string | null; contestEnds: string | null }; cash: number; reserved: number; initial: number; equity: number; returnPct: number; positions: Pos[]; orders: Order[]; bots: Bot[] };
type Contest = { id: number; title: string; currency: string; initial: number; starts_at: string; ends_at: string; players: number; joined: boolean };
const on = { background: "var(--accent)", color: "#fff" };
const STATUS_FA: Record<string, string> = { open: "باز", filled: "انجام شد", canceled: "لغو شد", rejected: "رد شد" };
const post = (url: string, body: unknown, method = "POST") => fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; });

export default function PaperPage({ instruments, loggedIn }: { instruments: Inst[]; loggedIn: boolean }) {
  const p = usePrefs();
  const [tab, setTab] = useState<"accounts" | "contests">("accounts");
  const list = useJson<{ accounts: Acc[]; limit: number }>(loggedIn ? "/api/paper" : null, 30_000);
  const [sel, setSel] = useState<number | null>(null);
  const accounts = list.data?.accounts ?? [];
  useEffect(() => { if (!sel && accounts.length) setSel(accounts[0].id); }, [accounts, sel]);
  const [name, setName] = useState("حساب آزمایشی"); const [cur, setCur] = useState<"IRT" | "USDT">("IRT"); const [err, setErr] = useState<string | null>(null);
  if (!loggedIn) return <><h1 className="page-title">معامله‌ی کاغذی</h1><div className="panel">برای ساخت حساب مجازی <a href="/login?next=/paper">وارد شوید</a>.</div></>;
  return (
    <>
      <h1 className="page-title">معامله‌ی کاغذی</h1>
      <p className="page-sub">حساب مجازی با قیمت‌های زنده، همان کارمزدها و قواعد بک‌تست. بدون پول واقعی؛ برای تمرین، آزمودن استراتژی و مسابقه.</p>
      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <button className="btn" style={tab === "accounts" ? on : undefined} onClick={() => setTab("accounts")}>حساب‌های من</button>
        <button className="btn" style={tab === "contests" ? on : undefined} onClick={() => setTab("contests")}>مسابقه‌ها</button>
      </div>
      {tab === "contests" ? <Contests onJoin={(id) => { list.reload(); setSel(id); setTab("accounts"); }} /> : <>
        <div className="acc-strip">
          {accounts.map((a) => (
            <button key={a.id} className="acc-card" style={sel === a.id ? { borderColor: "var(--accent)" } : undefined} onClick={() => setSel(a.id)}>
              <span>{a.name}{a.contest && <> <Icon n="plan" size={14} /></>}</span>
              <b>{fmtNum(a.equity, p, a.currency === "IRT" ? 0 : 2)} <small className="muted">{a.currency === "IRT" ? "تومان" : "تتر"}</small></b>
              <span className={a.returnPct >= 0 ? "up" : "down"}>{fmtPct(a.returnPct, p)}</span>
            </button>
          ))}
          <div className="acc-card new">
            <input className="inp" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="نام حساب" />
            <Select className="inp" value={cur} onChange={(e) => setCur(e.target.value as "IRT" | "USDT")}><option value="IRT">تومانی (۱۰۰ میلیون)</option><option value="USDT">تتری (۱۰٬۰۰۰)</option></Select>
            <button className="btn" style={on} onClick={() => post("/api/paper", { name, currency: cur }).then((j) => { setSel(j.id); list.reload(); setErr(null); }).catch((e) => setErr(e.message))}>ساخت حساب</button>
            {err && <span className="down" style={{ fontSize: 12 }}>{err}</span>}
          </div>
        </div>
        {sel && <Account id={sel} instruments={instruments} onChange={list.reload} onDeleted={() => { setSel(null); list.reload(); }} />}
      </>}
    </>
  );
}

function Account({ id, instruments, onChange, onDeleted }: { id: number; instruments: Inst[]; onChange: () => void; onDeleted: () => void }) {
  const p = usePrefs();
  const d = useJson<Detail>(`/api/paper/${id}`, 15_000);
  const reload = () => { d.reload(); onChange(); };
  if (d.error) return <div className="panel down">{d.error}</div>;
  if (!d.data) return <div className="panel muted">در حال دریافت…</div>;
  const x = d.data; const dec = x.account.currency === "IRT" ? 0 : 2;
  const eligible = instruments.filter((i) => (i.quote === "IRT") === (x.account.currency === "IRT"));
  return (
    <div className="grid g2" style={{ alignItems: "start" }}>
      <div className="panel">
        <div className="stats-grid">
          <div className="stat"><span className="muted">ارزش حساب</span><b>{fmtNum(x.equity, p, dec)}</b></div>
          <div className="stat"><span className="muted">بازده</span><b className={x.returnPct >= 0 ? "up" : "down"}>{fmtPct(x.returnPct, p)}</b></div>
          <div className="stat"><span className="muted">نقد آزاد</span><b>{fmtNum(x.cash, p, dec)}</b></div>
          <div className="stat"><span className="muted">مسدود برای سفارش</span><b>{fmtNum(x.reserved, p, dec)}</b></div>
        </div>
        <Ticket id={id} instruments={eligible} positions={x.positions} onDone={reload} />
        {x.account.contest && x.account.contestEnds && <p className="note">مسابقه‌ی «{x.account.contest}» تا {fmtDateTime(Date.parse(x.account.contestEnds) / 1000, p)}</p>}
        {!x.account.contest && <button className="linkish down" style={{ marginTop: 10 }} onClick={async () => { if (await askYes("این حساب مجازی و همه‌ی سفارش‌هایش پاک شود؟")) fetch(`/api/paper/${id}`, { method: "DELETE" }).then(onDeleted); }}>حذف حساب</button>}
      </div>
      <div className="panel">
        <h3 style={{ marginTop: 0 }}>دارایی‌ها</h3>
        {!x.positions.length ? <div className="muted">دارایی ندارید.</div> : (
          <div className="scroll-x"><table className="t"><thead><tr><th>نماد</th><th className="num">مقدار</th><th className="num">میانگین خرید</th><th className="num">قیمت</th><th className="num">سود</th></tr></thead>
            <tbody>{x.positions.map((q) => <tr key={q.symbol}><td>{instruments.find((i) => i.symbol === q.symbol)?.nameFa ?? q.symbol}</td><td className="num">{fmtNum(q.qty, p)}</td><td className="num">{fmtNum(q.avg, p)}</td><td className="num">{fmtNum(q.price, p)}{q.stale ? " *" : ""}</td><td className={`num ${q.pnl >= 0 ? "up" : "down"}`}>{fmtNum(q.pnl, p, dec)} ({fmtPct(q.pnlPct, p)})</td></tr>)}</tbody></table></div>
        )}
        <Bots id={id} bots={x.bots} instruments={eligible} onDone={reload} />
      </div>
      <div className="panel" style={{ gridColumn: "1 / -1" }}>
        <h3 style={{ marginTop: 0 }}>سفارش‌ها</h3>
        <div className="scroll-x"><table className="t"><thead><tr><th>زمان</th><th>نماد</th><th>جهت</th><th>نوع</th><th className="num">مقدار</th><th className="num">قیمت</th><th className="num">کارمزد</th><th>وضعیت</th><th>منبع</th><th></th></tr></thead>
          <tbody>{x.orders.map((o) => <tr key={o.id}><td>{fmtDateTime(Date.parse(o.created_at) / 1000, p)}</td><td>{o.symbol}</td><td className={o.side === "buy" ? "up" : "down"}>{o.side === "buy" ? "خرید" : "فروش"}</td><td>{o.type === "market" ? "بازار" : `محدود ${fmtNum(o.limit!, p)}`}</td>
            <td className="num">{fmtNum(o.qty, p)}</td><td className="num">{o.price ? fmtNum(o.price, p) : "—"}</td><td className="num">{o.fee ? fmtNum(o.fee, p, dec) : "—"}</td><td>{STATUS_FA[o.status]}{o.note ? ` · ${o.note}` : ""}</td><td>{o.source.startsWith("bot:") ? "ربات" : "دستی"}</td>
            <td>{o.status === "open" && <button className="linkish down" onClick={() => fetch(`/api/paper/${id}/orders?order=${o.id}`, { method: "DELETE" }).then(reload)}>لغو</button>}</td></tr>)}</tbody></table></div>
      </div>
    </div>
  );
}

function Ticket({ id, instruments, positions, onDone }: { id: number; instruments: Inst[]; positions: Pos[]; onDone: () => void }) {
  const [symbol, setSymbol] = useState(instruments[0]?.symbol ?? ""); const [side, setSide] = useState<"buy" | "sell">("buy");
  const [type, setType] = useState<"market" | "limit">("market"); const [qty, setQty] = useState(""); const [limit, setLimit] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!instruments.some((i) => i.symbol === symbol)) setSymbol(instruments[0]?.symbol ?? ""); }, [instruments, symbol]);
  const held = positions.find((x) => x.symbol === symbol)?.qty ?? 0;
  const submit = async () => {
    setBusy(true); setMsg(null);
    try { const r = await post(`/api/paper/${id}/orders`, { symbol, side, type, qty: Number(qty), limit: type === "limit" ? Number(limit) : undefined }); setMsg({ ok: true, t: r.status === "filled" ? "انجام شد" : "سفارش محدود ثبت شد" }); setQty(""); onDone(); }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); } finally { setBusy(false); }
  };
  return (
    <div style={{ marginTop: 12 }}>
      <h3 style={{ margin: "0 0 8px" }}>سفارش</h3>
      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
        <button className="btn" style={side === "buy" ? { background: "var(--up)", color: "#fff" } : undefined} onClick={() => setSide("buy")}>خرید</button>
        <button className="btn" style={side === "sell" ? { background: "var(--down)", color: "#fff" } : undefined} onClick={() => setSide("sell")}>فروش</button>
        <button className="pill" style={type === "market" ? on : undefined} onClick={() => setType("market")}>بازار</button>
        <button className="pill" style={type === "limit" ? on : undefined} onClick={() => setType("limit")}>محدود</button>
      </div>
      <div className="fgrid">
        <label className="field"><span>نماد</span><Select className="inp" value={symbol} onChange={(e) => setSymbol(e.target.value)}>{instruments.map((i) => <option key={i.symbol} value={i.symbol}>{i.nameFa}</option>)}</Select></label>
        <label className="field"><span>مقدار{held ? ` (دارایی: ${held.toLocaleString("fa-IR")})` : ""}</span><input className="ltr" type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} /></label>
        {type === "limit" && <label className="field"><span>قیمت</span><input className="ltr" type="number" min={0} value={limit} onChange={(e) => setLimit(e.target.value)} /></label>}
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8 }}>
        <button className="btn" style={on} disabled={busy || !(Number(qty) > 0)} onClick={submit}>ثبت سفارش</button>
        {msg && <span className={msg.ok ? "up" : "down"} style={{ fontSize: 13 }}>{msg.t}</span>}
      </div>
    </div>
  );
}

function Bots({ id, bots, instruments, onDone }: { id: number; bots: Bot[]; instruments: Inst[]; onDone: () => void }) {
  const p = usePrefs();
  const scripts = useJson<{ scripts: { id: string; name: string }[] }>("/api/scripts");
  const installed = useJson<{ id: number; name: string; is_strategy: boolean; mode: string }[]>("/api/listings?installed=1");
  const [f, setF] = useState({ scriptId: "", symbol: instruments[0]?.symbol ?? "", tf: "1D", size: 50 }); const [err, setErr] = useState<string | null>(null);
  const inst = instruments.find((i) => i.symbol === f.symbol);
  const tfs = (inst?.timeframes ?? ["15m", "1h", "4h", "1D"]) as string[];
  const name = (sid: string) => scripts.data?.scripts.find((s) => s.id === sid)?.name ?? "اسکریپت";
  return (
    <div style={{ marginTop: 16 }}>
      <h3 style={{ margin: "0 0 6px" }}>ربات‌ها</h3>
      <p className="note" style={{ marginTop: 0 }}>ربات بعد از بسته شدن هر کندل اسکریپت را اجرا می‌کند و با سیگنال buy می‌خرد و با sell یا exit کل دارایی آن نماد را می‌فروشد.</p>
      {bots.map((b) => (
        <div key={b.id} className="row-line">
          <span>{name(b.script_id)} · {b.symbol} · <span className="ltr">{b.tf}</span> · {fmtPct(b.size * 100, p)}</span>
          <span className={b.last_error ? "down" : "muted"} style={{ fontSize: 12 }}>{b.last_error ?? (b.last_bar ? `آخرین کندل ${fmtDateTime(Number(b.last_bar), p)}` : "منتظر کندل بعد")}</span>
          <span style={{ display: "flex", gap: 8 }}>
            <button className="linkish" onClick={() => post(`/api/paper/${id}/bots`, { bot: b.id, active: !b.active }, "PATCH").then(onDone).catch((e) => setErr(e.message))}>{b.active ? "توقف" : "روشن"}</button>
            <button className="linkish down" onClick={() => fetch(`/api/paper/${id}/bots?bot=${b.id}`, { method: "DELETE" }).then(onDone)}>حذف</button>
          </span>
        </div>
      ))}
      {!scripts.data?.scripts.length ? <p className="note">اول در صفحه‌ی <a href="/script">اسکریپت</a> یک استراتژی ذخیره کنید.</p> : (
        <div className="fgrid" style={{ marginTop: 8 }}>
          <label className="field"><span>اسکریپت</span><Select className="inp" value={f.scriptId} onChange={(e) => setF({ ...f, scriptId: e.target.value })}><option value="">انتخاب…</option>{scripts.data.scripts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}{installed.data?.filter((l) => l.is_strategy && l.mode === "protected").map((l) => <option key={`l${l.id}`} value={`listing:${l.id}`}>{l.name} (بازارچه)</option>)}</Select></label>
          <label className="field"><span>نماد</span><Select className="inp" value={f.symbol} onChange={(e) => setF({ ...f, symbol: e.target.value })}>{instruments.map((i) => <option key={i.symbol} value={i.symbol}>{i.nameFa}</option>)}</Select></label>
          <label className="field"><span>تایم‌فریم</span><Select className="inp ltr" value={tfs.includes(f.tf) ? f.tf : tfs[0]} onChange={(e) => setF({ ...f, tf: e.target.value })}>{tfs.map((t) => <option key={t}>{t}</option>)}</Select></label>
          <label className="field"><span>سهم از نقد هر ورود (٪)</span><input className="ltr" type="number" min={1} max={100} value={f.size} onChange={(e) => setF({ ...f, size: Number(e.target.value) })} /></label>
          <button className="btn" style={on} disabled={!f.scriptId} onClick={() => post(`/api/paper/${id}/bots`, { ...f, ...(f.scriptId.startsWith("listing:") ? { scriptId: undefined, listingId: Number(f.scriptId.slice(8)) } : {}), tf: tfs.includes(f.tf) ? f.tf : tfs[0], size: f.size / 100 }).then(() => { setErr(null); onDone(); }).catch((e) => setErr(e.message))}>افزودن ربات</button>
        </div>
      )}
      {err && <div className="down" style={{ fontSize: 12, marginTop: 6 }}>{err}</div>}
    </div>
  );
}

function Contests({ onJoin }: { onJoin: (accountId: number) => void }) {
  const p = usePrefs(); const [id, setId] = useState<number | null>(null); const [err, setErr] = useState<string | null>(null);
  const d = useJson<{ contests: Contest[]; leaderboard: { rank: number; name: string; returnPct: number; me: boolean }[] | null }>(`/api/paper/contests${id ? `?id=${id}` : ""}`, 60_000);
  const now = Date.now();
  return (
    <div className="grid g2" style={{ alignItems: "start" }}>
      <div className="panel">
        {!d.data?.contests.length && <div className="muted">الان مسابقه‌ای برگزار نمی‌شود.</div>}
        {d.data?.contests.map((c) => { const live = now >= Date.parse(c.starts_at) && now < Date.parse(c.ends_at); const ended = now >= Date.parse(c.ends_at); return (
          <div key={c.id} className="row-line">
            <button className="linkish" onClick={() => setId(c.id)}>{c.title}</button>
            <span className="muted" style={{ fontSize: 12 }}>{ended ? "تمام شده" : live ? `تا ${fmtDateTime(Date.parse(c.ends_at) / 1000, p)}` : `شروع ${fmtDateTime(Date.parse(c.starts_at) / 1000, p)}`} · {c.players.toLocaleString("fa-IR")} نفر · سرمایه {fmtNum(c.initial, p, 0)} {c.currency === "IRT" ? "تومان" : "تتر"}</span>
            {!ended && (c.joined ? <span className="chip">عضو هستید</span> : <button className="btn" style={on} onClick={() => post("/api/paper/contests", { contestId: c.id }).then((j) => onJoin(j.id)).catch((e) => setErr(e.message))}>شرکت</button>)}
          </div>); })}
        {err && <div className="down">{err}</div>}
        <p className="note">در جدول رتبه فقط نام نمایشی شما دیده می‌شود. نتیجه‌ی معامله‌ی مجازی نشانه‌ی سود واقعی نیست.</p>
      </div>
      {id && <div className="panel"><h3 style={{ marginTop: 0 }}>جدول رتبه</h3>
        {!d.data?.leaderboard?.length ? <div className="muted">هنوز شرکت‌کننده‌ای نیست.</div> :
          <table className="t"><thead><tr><th className="num">رتبه</th><th>نام</th><th className="num">بازده</th></tr></thead><tbody>
            {d.data.leaderboard.map((r) => <tr key={r.rank} style={r.me ? { background: "var(--hover)" } : undefined}><td className="num">{r.rank.toLocaleString("fa-IR")}</td><td>{r.name}{r.me ? " (شما)" : ""}</td><td className={`num ${r.returnPct >= 0 ? "up" : "down"}`}>{fmtPct(r.returnPct, p)}</td></tr>)}
          </tbody></table>}
      </div>}
    </div>
  );
}
