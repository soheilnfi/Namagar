"use client";
import { askYes, tell } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { Icon } from "@/components/icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

type Market = { symbol: string; base: string; quote: "IRT" | "USDT" };
type Adapter = { id: string; name: string; kind: string; ready: boolean; note: string; fees: { buy: number; sell: number; note: string }; credFields: { key: string; label: string; secret: boolean }[]; markets: Market[] };
type ConnRow = { id: number; adapter: string; label: string; level: "read" | "trade"; hint: string; status: string; last_error: string | null; last_sync_at: string | null };
type Settings = { max_order: Record<string, number>; confirm_above: Record<string, number>; daily_loss: Record<string, number>; sell_only: boolean; automation_halted: boolean; locked_until: string | null; lock_reason: string | null };
type State = { configured: boolean; totp: boolean; session: { expiresAt: string } | null; adapters?: Adapter[]; connections?: ConnRow[]; settings?: Settings; halted?: boolean; error?: string; schedules?: Sched[] };
type Sched = { id: number; connection_id: number; symbol: string; side: "buy" | "sell"; total_qty: number; slices: number; every_sec: number; done_slices: number; sent_qty: number; next_at: string; status: string; last_error: string | null };
type Order = { id: string; connection_id: number; label: string; symbol: string; side: string; type: string; qty: number; price: number | null; status: string; filled_qty: number; avg_price: number | null; fee: number; origin: string; error: string | null; created_at: string };
type Cond = { id: number; connection_id: number; symbol: string; kind: string; side: string; qty: number; trigger_price: number | null; trail_pct: number | null; extreme: number | null; limit_price: number | null; oco_group: string | null; status: string; note: string | null; created_at: string };
type Ev = { id: number; kind: string; detail: Record<string, unknown>; origin: string; ip: string | null; created_at: string };

const STATUS_FA: Record<string, string> = { pending: "در حال ارسال", open: "باز", partial: "بخشی", filled: "انجام شد", canceled: "لغو", rejected: "رد شد", error: "خطا", active: "فعال", triggered: "فعال‌شده", failed: "ناموفق", paused: "متوقف", stopped: "پایان" };
const KIND_FA: Record<string, string> = { stop: "حد ضرر", take: "حد سود", trailing: "حد ضرر دنباله‌دار" };
const EV_FA: Record<string, string> = { connect: "اتصال جدید", disconnect: "حذف اتصال", "order-placed": "ثبت سفارش", "order-rejected": "سفارش رد شد", "order-canceled": "لغو سفارش", "conditional-added": "سفارش شرطی", "conditional-canceled": "لغو سفارش شرطی", "kill-switch": "توقف اضطراری", settings: "تغییر تنظیمات", "session-unlocked": "باز شدن جلسه‌ی معامله", locked: "قفل خودکار", "daily-loss-halt": "توقف به‌خاطر زیان روزانه", "totp-enabled": "فعال‌سازی ورود دومرحله‌ای", "totp-disabled": "غیرفعال‌سازی ورود دومرحله‌ای", "algo-created": "ساخت الگوریتم", "algo-status": "تغییر وضعیت الگوریتم", "copy-follow": "شروع کپی", "copy-unfollow": "پایان کپی", "copy-leader": "تنظیم کپی‌شدن", "global-halt": "توقف سراسری", "global-resume": "ادامه‌ی سراسری" };
const fmt = (n: number | null | undefined, d = 8) => n == null ? "—" : n.toLocaleString("fa-IR", { maximumFractionDigits: d });
const when = (s: string) => new Date(s).toLocaleString("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" });
const curFa = (q: string) => (q === "IRT" ? "تومان" : "تتر");

async function call<T = Record<string, unknown>>(op: string, args: Record<string, unknown> = {}): Promise<T> {
  const r = await fetch("/api/trade", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op, args }) });
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "خطا"); return j as T;
}

export default function TradePage() {
  const [st, setSt] = useState<State | null>(null); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [orders, setOrders] = useState<Order[]>([]); const [conds, setConds] = useState<Cond[]>([]); const [events, setEvents] = useState<Ev[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const flash = (ok: boolean, text: string) => { setMsg({ ok, text }); setTimeout(() => setMsg(null), 6000); };
  const load = useCallback(async () => {
    const s: State = await fetch("/api/trade").then((r) => r.json()); setSt(s);
    if (s.configured && !s.error) {
      const [o, c, e] = await Promise.all([call<Order[]>("orders"), call<Cond[]>("conditionals"), call<Ev[]>("events", { limit: 50 })]).catch(() => [[], [], []] as [Order[], Cond[], Ev[]]);
      setOrders(o); setConds(c); setEvents(e);
      const want = new URLSearchParams(location.search).get("symbol")?.toUpperCase(); // from the chart: pick a connection that trades it
      const fit = want ? s.connections?.find((c) => c.level === "trade" && s.adapters?.find((a) => a.id === c.adapter)?.markets.some((m) => m.symbol === want)) : undefined;
      setSel((x) => x ?? fit?.id ?? s.connections?.[0]?.id ?? null);
    }
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  const act = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) flash(true, ok); await load(); } catch (e) { flash(false, (e as Error).message); } };

  if (!st) return <div className="trade"><p className="muted">در حال بارگذاری…</p></div>;
  const conn = st.connections?.find((c) => c.id === sel) ?? null;
  const adapter = conn ? st.adapters?.find((a) => a.id === conn.adapter) ?? null : null;

  return (
    <div className="trade">
      <div className="page-head">
        <div><h1 className="page-title">معامله</h1><p className="page-sub">اتصال به صرافی و کارگزار، سفارش با کنترل ریسک، سفارش‌های شرطی و معاملات خودکار. نماگر هرگز برداشت انجام نمی‌دهد و هیچ خروجی آن توصیه‌ی خرید و فروش نیست.</p></div>
        {st.configured && !st.error && <button className="btn danger" onClick={async () => (await askYes("همه‌ی سفارش‌های باز و شرطی لغو و معاملات خودکار متوقف شود؟")) && act(() => call("kill"), "توقف اضطراری انجام شد")}>■ توقف اضطراری</button>}
      </div>
      {msg && <div className={msg.ok ? "note ok" : "note err"} role="status">{msg.text}</div>}
      {!st.configured && <div className="panel"><h3>سرویس معاملات فعال نیست</h3><p className="muted">معامله از یک سرویس جداگانه انجام می‌شود که کلیدهای صرافی را فقط خودش نگه می‌دارد. برای راه‌اندازی، TRADE_SERVICE_TOKEN و TRADE_MASTER_KEY را تنظیم و <code>npm run trade-service</code> را اجرا کنید.</p></div>}
      {st.error && <div className="note err">{st.error}</div>}
      {st.halted && <div className="note err">معاملات به‌طور سراسری توسط مدیر سامانه متوقف شده است.</div>}
      {st.settings?.locked_until && new Date(st.settings.locked_until) > new Date() && <div className="note err">معامله تا {when(st.settings.locked_until)} قفل است: {st.settings.lock_reason}</div>}
      {st.settings?.automation_halted && <div className="note warn">معاملات خودکار (شرطی، الگوریتم، کپی) متوقف است. <button className="link" onClick={() => act(() => call("saveSettings", { automation_halted: false }), "معاملات خودکار دوباره فعال شد")}>فعال‌سازی دوباره</button></div>}

      <Security st={st} onChange={load} flash={flash} />

      {st.configured && !st.error && st.totp && <>
        <section className="panel">
          <div className="panel-head"><h3>اتصال‌ها</h3></div>
          {st.connections?.length ? <div className="conn-list">{st.connections.map((c) => (
            <button key={c.id} className={`conn ${c.id === sel ? "on" : ""}`} onClick={() => setSel(c.id)}>
              <b>{c.label}</b><span className="muted">{st.adapters?.find((a) => a.id === c.adapter)?.name} · {c.level === "trade" ? "معامله" : "فقط خواندن"}{c.hint && c.hint !== "sandbox" ? ` · …${c.hint}` : ""}</span>
              {c.status === "error" && <span className="neg" title={c.last_error ?? ""}>خطا</span>}
            </button>))}</div> : <p className="muted">هنوز اتصالی ندارید. برای تمرین با قیمت واقعی و پول مجازی، «حساب آزمایشی نماگر» را وصل کنید.</p>}
          <AddConnection adapters={st.adapters ?? []} session={!!st.session} onDone={(id) => { setSel(id); load(); }} flash={flash} />
        </section>

        {conn && adapter && <ConnectionView key={conn.id} conn={conn} adapter={adapter} settings={st.settings!} session={!!st.session} act={act} flash={flash} reload={load} />}

        <section className="panel">
          <div className="panel-head"><h3>سفارش‌ها</h3></div>
          <table className="tbl"><thead><tr><th>زمان</th><th>اتصال</th><th>نماد</th><th>سمت</th><th>نوع</th><th>مقدار</th><th>قیمت</th><th>انجام‌شده</th><th>وضعیت</th><th>منشأ</th><th /></tr></thead>
            <tbody>{orders.length ? orders.map((o) => <tr key={o.id}>
              <td>{when(o.created_at)}</td><td>{o.label}</td><td dir="ltr">{o.symbol}</td><td className={o.side === "buy" ? "pos" : "neg"}>{o.side === "buy" ? "خرید" : "فروش"}</td><td>{o.type === "market" ? "بازار" : "محدود"}</td>
              <td>{fmt(o.qty)}</td><td>{fmt(o.avg_price ?? o.price)}</td><td>{fmt(o.filled_qty)}</td><td title={o.error ?? ""}>{STATUS_FA[o.status] ?? o.status}{o.error ? " ⓘ" : ""}</td><td className="muted">{originFa(o.origin)}</td>
              <td>{["open", "partial", "pending"].includes(o.status) && st.session && <button className="btn sm" onClick={() => act(() => call("cancel", { id: o.id }), "لغو شد")}>لغو</button>}</td>
            </tr>) : <tr><td colSpan={11} className="muted">سفارشی نیست</td></tr>}</tbody></table>
        </section>

        <section className="panel">
          <div className="panel-head"><h3>سفارش‌های شرطی</h3><span className="muted">نزد نماگر نگه داشته می‌شوند و با رسیدن قیمت، سفارش به کارگزار فرستاده می‌شود</span></div>
          <table className="tbl"><thead><tr><th>نماد</th><th>نوع</th><th>سمت</th><th>مقدار</th><th>فعال‌سازی</th><th>گروه OCO</th><th>وضعیت</th><th /></tr></thead>
            <tbody>{conds.length ? conds.map((c) => <tr key={c.id}>
              <td dir="ltr">{c.symbol}</td><td>{KIND_FA[c.kind]}</td><td className={c.side === "buy" ? "pos" : "neg"}>{c.side === "buy" ? "خرید" : "فروش"}</td><td>{fmt(c.qty)}</td>
              <td>{c.kind === "trailing" ? `${fmt(c.trail_pct, 2)}٪ از ${fmt(c.extreme)}` : fmt(c.trigger_price)}{c.limit_price ? ` → محدود ${fmt(c.limit_price)}` : ""}</td><td className="muted">{c.oco_group ?? "—"}</td>
              <td title={c.note ?? ""}>{STATUS_FA[c.status] ?? c.status}</td>
              <td>{c.status === "active" && st.session && <button className="btn sm" onClick={() => act(() => call("cancelConditional", { id: c.id }), "لغو شد")}>لغو</button>}</td>
            </tr>) : <tr><td colSpan={8} className="muted">سفارش شرطی‌ای نیست</td></tr>}</tbody></table>
        </section>

        {(st.schedules ?? []).length > 0 && <Schedules rows={st.schedules!} session={!!st.session} act={act} reload={load} />}
        <Algos connections={st.connections ?? []} adapters={st.adapters ?? []} session={!!st.session} act={act} />
        <RiskSettings s={st.settings!} session={!!st.session} act={act} />

        <section className="panel">
          <div className="panel-head"><h3>گزارش رویدادها</h3><span className="muted">تغییرناپذیر؛ هر اقدام با منشأ و نشانی IP</span></div>
          <table className="tbl"><thead><tr><th>زمان</th><th>رویداد</th><th>جزئیات</th><th>منشأ</th><th>IP</th></tr></thead>
            <tbody>{events.map((e) => <tr key={e.id}><td>{when(e.created_at)}</td><td>{EV_FA[e.kind] ?? e.kind}</td><td className="muted ev-detail" dir="ltr">{summary(e.detail)}</td><td>{originFa(e.origin)}</td><td dir="ltr" className="muted">{e.ip ?? ""}</td></tr>)}</tbody></table>
        </section>
      </>}
    </div>
  );
}
function originFa(o: string) { return o === "user" ? "شما" : o.startsWith("conditional:") ? "شرطی" : o.startsWith("algo:") ? "الگوریتم" : o.startsWith("copy:") ? "کپی" : o === "kill-switch" ? "توقف اضطراری" : o === "system" ? "سامانه" : o === "expiry" ? "انقضا" : o; }
function summary(d: Record<string, unknown>) { return Object.entries(d).filter(([, v]) => v != null && v !== "").slice(0, 6).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · "); }

function Security({ st, onChange, flash }: { st: State; onChange: () => void; flash: (ok: boolean, t: string) => void }) {
  const [enroll, setEnroll] = useState<{ secret: string; uri: string } | null>(null); const [code, setCode] = useState("");
  const [left, setLeft] = useState(0);
  useEffect(() => { if (!st.session) return setLeft(0); const f = () => setLeft(Math.max(0, Math.round((Date.parse(st.session!.expiresAt) - Date.now()) / 1000))); f(); const t = setInterval(f, 1000); return () => clearInterval(t); }, [st.session]);
  const post = async (url: string, body: object, method = "POST") => { const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "خطا"); return j; };
  return (
    <section className="panel sec">
      <div className="panel-head"><h3>امنیت معامله</h3></div>
      {!st.totp ? (enroll ? <div className="stack">
        <p>در برنامه‌ی Authenticator (Google Authenticator، Microsoft Authenticator، Aegis، …) گزینه‌ی «وارد کردن کلید» را بزنید و این کلید را وارد کنید:</p>
        <code className="secret" dir="ltr">{enroll.secret.match(/.{1,4}/g)?.join(" ")}</code>
        <details><summary className="muted">پیوند otpauth</summary><code dir="ltr" style={{ wordBreak: "break-all" }}>{enroll.uri}</code></details>
        <form className="row" onSubmit={async (e) => { e.preventDefault(); try { const j = await post("/api/auth/totp", { act: "confirm", code }); setEnroll(null); setCode(""); flash(true, "ورود دومرحله‌ای فعال شد"); if (j.backupCodes) await tell("کدهای پشتیبان (هر کدام یک بار) — اگر گوشی در دسترس نبود با این‌ها وارد می‌شوید. جایی امن نگه دارید:\n\n" + j.backupCodes.join("\n")); onChange(); } catch (er) { flash(false, (er as Error).message); } }}>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="کد ۶ رقمی" inputMode="numeric" dir="ltr" maxLength={6} required /><button className="btn primary">تأیید و فعال‌سازی</button>
        </form>
      </div> : <div className="row"><p className="muted" style={{ flex: 1 }}>برای معامله، ورود دومرحله‌ای لازم است. با فعال شدن آن، ورود به حساب هم کد می‌خواهد.</p><button className="btn primary" onClick={async () => { try { setEnroll(await post("/api/auth/totp", { act: "start" })); } catch (e) { flash(false, (e as Error).message); } }}>فعال‌سازی ورود دومرحله‌ای</button></div>)
      : st.session ? <div className="row"><span className="pos">● جلسه‌ی معامله باز است</span><span className="muted">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")} مانده</span><span style={{ flex: 1 }} /><button className="btn" onClick={async () => { await post("/api/trade/unlock", {}, "DELETE"); onChange(); }}>قفل کردن</button></div>
      : st.configured ? <form className="row" onSubmit={async (e) => { e.preventDefault(); try { const j = await post("/api/trade/unlock", { code }); setCode(""); flash(true, j.newIp ? "جلسه باز شد (نشانی تازه ثبت شد)" : "جلسه‌ی معامله برای ۱۵ دقیقه باز شد"); onChange(); } catch (er) { flash(false, (er as Error).message); } }}>
        <span className="muted" style={{ flex: 1 }}>برای سفارش، اتصال و تغییر تنظیمات، جلسه‌ی معامله را با کد دومرحله‌ای باز کنید (۱۵ دقیقه).</span>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="کد ۶ رقمی" inputMode="numeric" dir="ltr" maxLength={6} required style={{ width: 120 }} /><button className="btn primary">باز کردن</button>
      </form> : <p className="muted">ورود دومرحله‌ای فعال است.</p>}
    </section>
  );
}

function AddConnection({ adapters, session, onDone, flash }: { adapters: Adapter[]; session: boolean; onDone: (id: number) => void; flash: (ok: boolean, t: string) => void }) {
  const [open, setOpen] = useState(false); const [ad, setAd] = useState("sandbox"); const [level, setLevel] = useState<"read" | "trade">("trade"); const [busy, setBusy] = useState(false);
  const a = adapters.find((x) => x.id === ad);
  if (!open) return <button className="btn" disabled={!session} title={session ? "" : "اول جلسه‌ی معامله را باز کنید"} onClick={() => setOpen(true)}>+ اتصال جدید</button>;
  return (
    <form className="add-conn" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); const f = new FormData(e.currentTarget);
      try { const r = await call<{ id: number }>("connect", { adapter: ad, level, label: f.get("label"), cred: Object.fromEntries((a?.credFields ?? []).map((c) => [c.key, f.get(c.key)])) }); setOpen(false); flash(true, "اتصال برقرار شد"); onDone(r.id); }
      catch (er) { flash(false, (er as Error).message); } finally { setBusy(false); }
    }}>
      <div className="adapters">{adapters.map((x) => <label key={x.id} className={`adapter ${ad === x.id ? "on" : ""} ${x.ready ? "" : "off"}`}>
        <input type="radio" name="ad" checked={ad === x.id} disabled={!x.ready} onChange={() => setAd(x.id)} /><b>{x.name}</b><span className="muted">{x.note}</span>{!x.ready && <span className="badge-soft">به‌زودی</span>}
      </label>)}</div>
      <label className="field">نام اتصال<input name="label" defaultValue={a?.name} maxLength={60} /></label>
      <div className="tseg"><button type="button" className={level === "trade" ? "on" : ""} onClick={() => setLevel("trade")}>معامله</button><button type="button" className={level === "read" ? "on" : ""} onClick={() => setLevel("read")}>فقط خواندن (دارایی و سابقه)</button></div>
      {a?.credFields.map((c) => <label key={c.key} className="field">{c.label}<input name={c.key} type={c.secret ? "password" : "text"} autoComplete="off" dir="ltr" required /></label>)}
      {!!a?.credFields.length && <p className="muted small">کلید فقط در سرویس معاملات و با رمزنگاری دولایه نگه‌داری می‌شود و دیگر نمایش داده نمی‌شود. کلیدی بسازید که اجازه‌ی برداشت ندارد.</p>}
      <div className="row"><button className="btn primary" disabled={busy || !a?.ready}>{busy ? "…" : "اتصال"}</button><button type="button" className="btn" onClick={() => setOpen(false)}>انصراف</button></div>
    </form>
  );
}

function ConnectionView({ conn, adapter, settings, session, act, flash, reload }: { conn: ConnRow; adapter: Adapter; settings: Settings; session: boolean; act: (fn: () => Promise<unknown>, ok?: string) => Promise<void>; flash: (ok: boolean, t: string) => void; reload: () => void }) {
  const [bal, setBal] = useState<{ asset: string; free: number; locked: number }[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const loadBal = useCallback(() => call<{ asset: string; free: number; locked: number }[]>("balances", { id: conn.id }).then((b) => { setBal(b); setErr(null); }, (e) => setErr(e.message)), [conn.id]);
  useEffect(() => { loadBal(); const t = setInterval(loadBal, 10_000); return () => clearInterval(t); }, [loadBal]);
  return (
    <section className="panel">
      <div className="panel-head"><h3>{conn.label}</h3><span className="muted">{adapter.name}</span><span style={{ flex: 1 }} />
        {session && <button className="btn sm" onClick={async () => (await askYes("اتصال حذف و کلید آن نابود شود؟ سفارش‌های باز این اتصال لغو می‌شود.")) && act(() => call("disconnect", { id: conn.id }), "اتصال حذف شد").then(reload)}>حذف اتصال</button>}
      </div>
      <div className="trade-grid">
        <div>
          <h4>دارایی</h4>
          {err ? <p className="neg">{err}</p> : !bal ? <p className="muted">…</p> : <table className="tbl"><thead><tr><th>دارایی</th><th>آزاد</th><th>در سفارش</th></tr></thead>
            <tbody>{bal.length ? bal.map((b) => <tr key={b.asset}><td dir="ltr">{b.asset}</td><td>{fmt(b.free)}</td><td>{fmt(b.locked)}</td></tr>) : <tr><td colSpan={3} className="muted">موجودی صفر</td></tr>}</tbody></table>}
        </div>
        {conn.level === "trade" ? <><Ticket conn={conn} adapter={adapter} settings={settings} session={session} flash={flash} done={() => { loadBal(); reload(); }} />
          <CondForm conn={conn} adapter={adapter} session={session} act={act} />
          <TwapForm conn={conn} adapter={adapter} session={session} act={act} reload={reload} />
          <BasketForm conn={conn} adapter={adapter} session={session} flash={flash} done={() => { loadBal(); reload(); }} /></> : <p className="muted">این اتصال فقط خواندنی است.</p>}
      </div>
    </section>
  );
}

function usePrice(symbol: string) {
  const [p, setP] = useState<number | null>(null);
  useEffect(() => { let on = true; const f = () => fetch(`/api/quotes?symbols=${symbol}`).then((r) => r.json()).then((j) => on && setP(j[0]?.last ?? null)).catch(() => 0); f(); const t = setInterval(f, 5000); return () => { on = false; clearInterval(t); }; }, [symbol]);
  return p;
}

function Ticket({ conn, adapter, settings, session, flash, done }: { conn: ConnRow; adapter: Adapter; settings: Settings; session: boolean; flash: (ok: boolean, t: string) => void; done: () => void }) {
  const [symbol, setSymbol] = useState(adapter.markets[0]?.symbol ?? ""); const [side, setSide] = useState<"buy" | "sell">("buy"); const [type, setType] = useState<"market" | "limit">("market");
  const [qty, setQty] = useState(""); const [price, setPrice] = useState(""); const [busy, setBusy] = useState(false); const [confirmFor, setConfirmFor] = useState<{ value: number; clientId: string } | null>(null); const [code, setCode] = useState("");
  const m = adapter.markets.find((x) => x.symbol === symbol); const last = usePrice(symbol);
  useEffect(() => { // opened from the chart: /trade?symbol=BTCUSDT&price=…
    const q = new URLSearchParams(location.search); const sy = q.get("symbol")?.toUpperCase(); const p = Number(q.get("price"));
    if (sy && adapter.markets.some((x) => x.symbol === sy)) { setSymbol(sy); if (p > 0) { setType("limit"); setPrice(String(+p.toPrecision(8))); } }
  }, [adapter]);
  const value = (Number(qty) || 0) * (type === "limit" ? Number(price) || 0 : last ?? 0);
  const send = async (clientId: string, confirmCode?: string) => {
    setBusy(true);
    try {
      const r = await call<{ needsConfirm?: boolean; value?: number; status?: string; error?: string }>("place", { connectionId: conn.id, symbol, side, type, qty: Number(qty), price: type === "limit" ? Number(price) : undefined, tif: "gtc", clientId, ...(confirmCode ? { confirmCode } : {}) });
      if (r.needsConfirm) { setConfirmFor({ value: r.value!, clientId }); return; }
      setConfirmFor(null); setCode("");
      if (r.status === "rejected") flash(false, `سفارش رد شد: ${r.error ?? ""}`); else { flash(true, `سفارش ${STATUS_FA[r.status ?? ""] ?? r.status}`); setQty(""); }
      done();
    } catch (e) { flash(false, (e as Error).message); } finally { setBusy(false); }
  };
  return (
    <form className="ticket" onSubmit={(e) => { e.preventDefault(); send(crypto.randomUUID()); }}>
      <h4>سفارش</h4>
      <div className="tseg side"><button type="button" className={side === "buy" ? "on buy" : ""} onClick={() => setSide("buy")}>خرید</button><button type="button" className={side === "sell" ? "on sell" : ""} onClick={() => setSide("sell")}>فروش</button></div>
      <label className="field">نماد<Select value={symbol} onChange={(e) => setSymbol(e.target.value)}>{adapter.markets.map((x) => <option key={x.symbol} value={x.symbol}>{x.base}/{x.quote === "IRT" ? "تومان" : x.quote}</option>)}</Select></label>
      <div className="muted small">قیمت لحظه‌ای: <b dir="ltr">{fmt(last)}</b></div>
      <div className="tseg"><button type="button" className={type === "market" ? "on" : ""} onClick={() => setType("market")}>بازار</button><button type="button" className={type === "limit" ? "on" : ""} onClick={() => { setType("limit"); if (!price && last) setPrice(String(last)); }}>محدود</button></div>
      {type === "limit" && <label className="field">قیمت<input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" dir="ltr" required /></label>}
      <label className="field">مقدار ({m?.base})<input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" dir="ltr" required /></label>
      <div className="muted small">ارزش تقریبی: {fmt(value, 2)} {m && curFa(m.quote)} · سقف هر سفارش: {fmt(settings.max_order[m?.quote ?? "USDT"], 0)}</div>
      {value > 0 && (() => { const rate = side === "buy" ? adapter.fees.buy : adapter.fees.sell; const fee = value * rate; return <div className="fee-prev small">
        <span>کارمزد ({fmt(rate * 100, 3)}٪)</span><b dir="ltr">{fmt(fee, 2)}</b><span>{side === "buy" ? "مبلغ پرداختی" : "مبلغ دریافتی"}</span><b dir="ltr">{fmt(side === "buy" ? value + fee : value - fee, 2)}</b>
        <em className="muted">{adapter.fees.note}</em></div>; })()}
      {settings.sell_only && side === "buy" && <div className="note warn small">حالت فقط‌فروش فعال است</div>}
      {confirmFor ? <div className="confirm-box">
        <p>ارزش این سفارش ({fmt(confirmFor.value, 2)} {m && curFa(m.quote)}) از آستانه‌ی تأیید بیشتر است. یک کد تازه وارد کنید:</p>
        <div className="row"><input value={code} onChange={(e) => setCode(e.target.value)} placeholder="کد ۶ رقمی" inputMode="numeric" dir="ltr" maxLength={6} autoFocus /><button type="button" className="btn primary" disabled={busy} onClick={() => send(confirmFor.clientId, code)}>تأیید سفارش</button><button type="button" className="btn" onClick={() => setConfirmFor(null)}>انصراف</button></div>
      </div> : <button className={`btn ${side === "buy" ? "buy" : "sell"}`} disabled={!session || busy} title={session ? "" : "اول جلسه‌ی معامله را باز کنید"}>{busy ? "…" : side === "buy" ? "ثبت خرید" : "ثبت فروش"}</button>}
    </form>
  );
}

function CondForm({ conn, adapter, session, act }: { conn: ConnRow; adapter: Adapter; session: boolean; act: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const [symbol, setSymbol] = useState(adapter.markets[0]?.symbol ?? ""); const [mode, setMode] = useState<"stop" | "take" | "trailing" | "oco">("oco");
  const last = usePrice(symbol); const m = adapter.markets.find((x) => x.symbol === symbol);
  return (
    <form className="ticket" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); const qty = Number(f.get("qty")); const side = String(f.get("side")) as "buy" | "sell";
      const base = { connectionId: conn.id, symbol, side, qty };
      act(async () => {
        if (mode === "oco") { const g = `oco-${Date.now().toString(36)}`; await call("addConditional", { ...base, kind: "stop", trigger: Number(f.get("stop")), oco: g }); await call("addConditional", { ...base, kind: "take", trigger: Number(f.get("take")), oco: g }); }
        else if (mode === "trailing") await call("addConditional", { ...base, kind: "trailing", trailPct: Number(f.get("pct")) });
        else await call("addConditional", { ...base, kind: mode, trigger: Number(f.get("trigger")) });
        (e.target as HTMLFormElement).reset();
      }, "سفارش شرطی ثبت شد");
    }}>
      <h4>سفارش شرطی</h4>
      <div className="tseg">{(["oco", "stop", "take", "trailing"] as const).map((k) => <button type="button" key={k} className={mode === k ? "on" : ""} onClick={() => setMode(k)}>{k === "oco" ? "حد سود + ضرر" : KIND_FA[k]}</button>)}</div>
      <label className="field">نماد<Select value={symbol} onChange={(e) => setSymbol(e.target.value)}>{adapter.markets.map((x) => <option key={x.symbol} value={x.symbol}>{x.base}/{x.quote === "IRT" ? "تومان" : x.quote}</option>)}</Select></label>
      <div className="muted small">قیمت لحظه‌ای: <b dir="ltr">{fmt(last)}</b></div>
      <label className="field">سمت<Select name="side" defaultValue="sell"><option value="sell">فروش (بستن خرید)</option><option value="buy">خرید</option></Select></label>
      <label className="field">مقدار ({m?.base})<input name="qty" inputMode="decimal" dir="ltr" required /></label>
      {mode === "oco" && <div className="row2"><label className="field">حد ضرر<input name="stop" inputMode="decimal" dir="ltr" required /></label><label className="field">حد سود<input name="take" inputMode="decimal" dir="ltr" required /></label></div>}
      {(mode === "stop" || mode === "take") && <label className="field">قیمت فعال‌سازی<input name="trigger" inputMode="decimal" dir="ltr" required /></label>}
      {mode === "trailing" && <label className="field">فاصله از بهترین قیمت (٪)<input name="pct" inputMode="decimal" dir="ltr" defaultValue="3" required /></label>}
      <p className="muted small">با فعال شدن، سفارش بازار ارسال می‌شود. در حرکت‌های تند، قیمت اجرا می‌تواند با قیمت فعال‌سازی فرق داشته باشد.</p>
      <button className="btn" disabled={!session}>ثبت سفارش شرطی</button>
    </form>
  );
}

type Algo = { id: number; label: string; adapter: string; name: string; source: string; symbol: string; tf: string; qty: number; status: string; last_signal: string | null; last_error: string | null; position: number; created_at: string };
type Copy = { id: number; leader: { handle: string; name: string } | null; ratio: number; status: string };
function Algos({ connections, adapters, session, act }: { connections: ConnRow[]; adapters: Adapter[]; session: boolean; act: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const [data, setData] = useState<{ algos: Algo[]; copies: Copy[]; leader: boolean; followers: number; liveAlgo: boolean; liveCopy: boolean } | null>(null);
  const [scripts, setScripts] = useState<{ id: string; name: string }[]>([]); const [listings, setListings] = useState<{ id: number; name: string; is_strategy: boolean }[]>([]);
  const [connId, setConnId] = useState<number>(connections.find((c) => c.level === "trade")?.id ?? 0);
  const load = useCallback(() => call<NonNullable<typeof data>>("algo", { act: "list" }).then(setData).catch(() => 0), []);
  useEffect(() => { load(); fetch("/api/scripts").then((r) => r.json()).then((j) => setScripts(j.scripts ?? [])); fetch("/api/listings?installed=1").then((r) => r.json()).then((j) => setListings(Array.isArray(j) ? j.filter((x: { is_strategy: boolean }) => x.is_strategy) : [])); }, [load]);
  const tradeConns = connections.filter((c) => c.level === "trade");
  const markets = useMemo(() => adapters.find((a) => a.id === connections.find((c) => c.id === connId)?.adapter)?.markets ?? [], [adapters, connections, connId]);
  const run = (fn: () => Promise<unknown>, ok: string) => act(fn, ok).then(load);
  if (!data) return null;
  return (
    <section className="panel">
      <div className="panel-head"><h3>معاملات خودکار</h3><span className="muted">الگوریتم‌ها روی کندل بسته اجرا می‌شوند و از همان کنترل‌های ریسک و سقف زیان روزانه عبور می‌کنند</span></div>
      {!data.liveAlgo && <p className="note warn small">اجرای الگوریتم روی حساب واقعی هنوز فعال نیست؛ روی حساب آزمایشی آزاد است.</p>}
      <table className="tbl"><thead><tr><th>نام</th><th>اتصال</th><th>نماد</th><th>بازه</th><th>مقدار</th><th>موقعیت</th><th>آخرین سیگنال</th><th>وضعیت</th><th /></tr></thead>
        <tbody>{data.algos.length ? data.algos.map((a) => <tr key={a.id}>
          <td>{a.name}</td><td>{a.label}</td><td dir="ltr">{a.symbol}</td><td>{a.tf}</td><td>{fmt(a.qty)}</td><td>{fmt(a.position)}</td><td>{a.last_signal ?? "—"}</td>
          <td title={a.last_error ?? ""} className={a.last_error ? "neg" : ""}>{STATUS_FA[a.status]}{a.last_error ? " ⓘ" : ""}</td>
          <td className="row">{session && <>{a.status === "active" ? <button className="btn sm" onClick={() => run(() => call("algo", { act: "status", id: a.id, status: "paused" }), "متوقف شد")}>توقف</button> : <button className="btn sm" onClick={() => run(() => call("algo", { act: "status", id: a.id, status: "active" }), "فعال شد")}>ادامه</button>}
            <button className="btn sm" onClick={async () => (await askYes("الگوریتم پایان یابد؟ (موقعیت باز بسته نمی‌شود)")) && run(() => call("algo", { act: "status", id: a.id, status: "stopped" }), "پایان یافت")}>پایان</button></>}</td>
        </tr>) : <tr><td colSpan={9} className="muted">الگوریتمی ندارید</td></tr>}</tbody></table>
      {session && tradeConns.length > 0 && <form className="algo-form" onSubmit={(e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget);
        run(() => call("algo", { act: "create", connectionId: connId, source: f.get("source"), name: String(f.get("source")).startsWith("script:") ? scripts.find((s) => `script:${s.id}` === f.get("source"))?.name : listings.find((l) => `listing:${l.id}` === f.get("source"))?.name, symbol: f.get("symbol"), tf: f.get("tf"), qty: Number(f.get("qty")) }), "الگوریتم ساخته شد؛ از کندل بعدی شروع می‌کند");
      }}>
        <label className="field">استراتژی<Select name="source" required>{scripts.map((s) => <option key={s.id} value={`script:${s.id}`}>{s.name}</option>)}{listings.map((l) => <option key={l.id} value={`listing:${l.id}`}>{l.name} (بازارچه)</option>)}</Select></label>
        <label className="field">اتصال<Select value={connId} onChange={(e) => setConnId(Number(e.target.value))}>{tradeConns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></label>
        <label className="field">نماد<Select name="symbol">{markets.map((m) => <option key={m.symbol} value={m.symbol}>{m.symbol}</option>)}</Select></label>
        <label className="field">بازه<Select name="tf" defaultValue="1h">{["15m", "1h", "4h", "1D"].map((t) => <option key={t}>{t}</option>)}</Select></label>
        <label className="field">مقدار هر ورود<input name="qty" inputMode="decimal" dir="ltr" required /></label>
        <button className="btn primary">اجرای الگوریتم</button>
      </form>}
      <h4 style={{ marginTop: 18 }}>کپی‌تریدینگ</h4>
      {!data.liveCopy && <p className="note warn small">کپی‌تریدینگ روی حساب واقعی نیازمند مجوز است و فعلاً فقط بین حساب‌های آزمایشی کار می‌کند.</p>}
      <div className="row"><label className="check"><input type="checkbox" checked={data.leader} disabled={!session} onChange={(e) => run(() => call("algo", { act: "leader", value: e.target.checked }), e.target.checked ? "دیگران می‌توانند معاملات شما را کپی کنند" : "کپی‌شدن خاموش شد")} /> اجازه‌ی کپی‌شدن معاملاتم</label><span className="muted">{fmt(data.followers, 0)} دنبال‌کننده</span></div>
      <table className="tbl"><thead><tr><th>کپی از</th><th>نسبت</th><th>وضعیت</th><th /></tr></thead>
        <tbody>{data.copies.length ? data.copies.map((c) => <tr key={c.id}><td>{c.leader ? <Link href={`/u/${c.leader.handle}`}>{c.leader.name} @{c.leader.handle}</Link> : "—"}</td><td>×{fmt(c.ratio, 4)}</td><td>{STATUS_FA[c.status]}</td><td>{session && <button className="btn sm" onClick={() => run(() => call("algo", { act: "unfollow", id: c.id }), "کپی متوقف شد")}>توقف</button>}</td></tr>) : <tr><td colSpan={4} className="muted">از کسی کپی نمی‌کنید</td></tr>}</tbody></table>
      {session && tradeConns.length > 0 && <form className="algo-form" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run(() => call("algo", { act: "follow", handle: String(f.get("handle")).replace(/^@/, ""), connectionId: Number(f.get("conn")), ratio: Number(f.get("ratio")) }), "کپی شروع شد"); }}>
        <label className="field">شناسه‌ی معامله‌گر<input name="handle" dir="ltr" placeholder="@handle" required /></label>
        <label className="field">اتصال شما<Select name="conn">{tradeConns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></label>
        <label className="field">نسبت مقدار<input name="ratio" inputMode="decimal" dir="ltr" defaultValue="0.1" required /></label>
        <button className="btn">شروع کپی</button>
      </form>}
    </section>
  );
}

function RiskSettings({ s, session, act }: { s: Settings; session: boolean; act: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const rows: [keyof Pick<Settings, "max_order" | "confirm_above" | "daily_loss">, string][] = [["max_order", "سقف ارزش هر سفارش"], ["confirm_above", "تأیید دوباره بالای"], ["daily_loss", "سقف زیان روزانه‌ی معاملات خودکار"]];
  return (
    <section className="panel">
      <div className="panel-head"><h3>کنترل ریسک</h3></div>
      <form onSubmit={(e) => {
        e.preventDefault(); const f = new FormData(e.currentTarget); const out: Record<string, unknown> = { sell_only: f.get("sell_only") === "on" };
        for (const [k] of rows) out[k] = { IRT: Number(f.get(`${k}.IRT`)), USDT: Number(f.get(`${k}.USDT`)) };
        act(() => call("saveSettings", out), "تنظیمات ذخیره شد");
      }}>
        <table className="tbl"><thead><tr><th /><th>تومان</th><th>تتر</th></tr></thead>
          <tbody>{rows.map(([k, l]) => <tr key={k}><td>{l}</td><td><input name={`${k}.IRT`} defaultValue={s[k].IRT} inputMode="numeric" dir="ltr" /></td><td><input name={`${k}.USDT`} defaultValue={s[k].USDT} inputMode="decimal" dir="ltr" /></td></tr>)}</tbody></table>
        <div className="row" style={{ marginTop: 10 }}><label className="check"><input type="checkbox" name="sell_only" defaultChecked={s.sell_only} /> حالت فقط‌فروش (هیچ خریدی ثبت نشود)</label><span style={{ flex: 1 }} /><button className="btn primary" disabled={!session}>ذخیره</button></div>
        <p className="muted small">سفارش محدود با فاصله‌ی بیش از ۱۰٪ از قیمت لحظه‌ای رد می‌شود. ۱۵ سفارش ردشده در ۱۰ دقیقه، معامله را ۳۰ دقیقه قفل می‌کند.</p>
      </form>
    </section>
  );
}

function TwapForm({ conn, adapter, session, act, reload }: { conn: ConnRow; adapter: Adapter; session: boolean; act: (fn: () => Promise<unknown>, ok?: string) => Promise<void>; reload: () => void }) {
  const [symbol, setSymbol] = useState(adapter.markets[0]?.symbol ?? ""); const m = adapter.markets.find((x) => x.symbol === symbol);
  const [qty, setQty] = useState(""); const [slices, setSlices] = useState("6"); const [minutes, setMinutes] = useState("60"); const [side, setSide] = useState<"buy" | "sell">("buy");
  const n = Number(slices), q = Number(qty), mins = Number(minutes);
  return <form className="ticket" onSubmit={(e) => { e.preventDefault(); act(() => call("schedule", { act: "create", connectionId: conn.id, symbol, side, qty: q, slices: n, minutes: mins }), "سفارش زمان‌بندی‌شده ثبت شد").then(reload); }}>
    <h4>سفارش تقسیم‌شده در زمان (TWAP)</h4>
    <div className="tseg side"><button type="button" className={side === "buy" ? "on buy" : ""} onClick={() => setSide("buy")}>خرید</button><button type="button" className={side === "sell" ? "on sell" : ""} onClick={() => setSide("sell")}>فروش</button></div>
    <label className="field">نماد<Select value={symbol} onChange={(e) => setSymbol(e.target.value)}>{adapter.markets.map((x) => <option key={x.symbol} value={x.symbol}>{x.base}/{x.quote === "IRT" ? "تومان" : x.quote}</option>)}</Select></label>
    <label className="field">مقدار کل ({m?.base})<input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" dir="ltr" required /></label>
    <div className="row2"><label className="field">تعداد بخش<input value={slices} onChange={(e) => setSlices(e.target.value)} inputMode="numeric" dir="ltr" required /></label>
      <label className="field">در مدت (دقیقه)<input value={minutes} onChange={(e) => setMinutes(e.target.value)} inputMode="numeric" dir="ltr" required /></label></div>
    {q > 0 && n >= 2 && mins > 0 && <p className="muted small">هر {fmt(Math.max(0.5, mins / (n - 1)), 1)} دقیقه حدود {fmt(q / n)} {m?.base} به قیمت بازار؛ اولین بخش همین حالا.</p>}
    <p className="muted small">هر بخش مثل یک سفارش خودکار از سقف‌ها و حد زیان روزانه می‌گذرد و با کلید توقف لغو می‌شود.</p>
    <button className="btn" disabled={!session}>شروع</button>
  </form>;
}
function BasketForm({ conn, adapter, session, flash, done }: { conn: ConnRow; adapter: Adapter; session: boolean; flash: (ok: boolean, t: string) => void; done: () => void }) {
  const blank = () => ({ symbol: adapter.markets[0]?.symbol ?? "", side: "buy" as "buy" | "sell", qty: "" });
  const [legs, setLegs] = useState([blank(), blank()]); const [busy, setBusy] = useState(false); const [code, setCode] = useState(""); const [res, setRes] = useState<{ symbol: string; side: string; status: string; error?: string }[] | null>(null);
  const set = (i: number, k: string, v: string) => setLegs(legs.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const send = async () => {
    setBusy(true); setRes(null);
    try { const r = await call<{ results: { symbol: string; side: string; status: string; error?: string }[] }>("basket", { connectionId: conn.id, legs: legs.map((l) => ({ symbol: l.symbol, side: l.side, qty: Number(l.qty) })), ...(code ? { confirmCode: code } : {}) });
      setRes(r.results); const ok = r.results.filter((x) => x.status !== "rejected" && x.status !== "needs-confirm").length; flash(ok === r.results.length, `${ok} از ${r.results.length} سفارش ثبت شد`); setCode(""); done();
    } catch (e) { flash(false, (e as Error).message); } finally { setBusy(false); }
  };
  return <form className="ticket" onSubmit={(e) => { e.preventDefault(); send(); }}>
    <h4>سبد سفارش</h4>
    {legs.map((l, i) => <div key={i} className="basket-row">
      <Select value={l.side} onChange={(e) => set(i, "side", e.target.value)} className={l.side}><option value="buy">خرید</option><option value="sell">فروش</option></Select>
      <Select value={l.symbol} onChange={(e) => set(i, "symbol", e.target.value)}>{adapter.markets.map((x) => <option key={x.symbol} value={x.symbol}>{x.base}/{x.quote === "IRT" ? "تومان" : x.quote}</option>)}</Select>
      <input value={l.qty} onChange={(e) => set(i, "qty", e.target.value)} placeholder="مقدار" inputMode="decimal" dir="ltr" required />
      {legs.length > 2 && <button type="button" className="btn sm" onClick={() => setLegs(legs.filter((_, j) => j !== i))} aria-label="حذف ردیف"><Icon n="close" size={13} /></button>}
    </div>)}
    {legs.length < 10 && <button type="button" className="btn sm" onClick={() => setLegs([...legs, blank()])}>+ ردیف</button>}
    <label className="field">کد دومرحله‌ای (برای ردیف‌های بزرگ‌تر از آستانه‌ی تأیید)<input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" dir="ltr" maxLength={6} placeholder="اختیاری" /></label>
    <p className="muted small">همه‌ی ردیف‌ها به قیمت بازار و پشت سر هم ارسال می‌شوند؛ رد شدن یکی جلوی بقیه را نمی‌گیرد.</p>
    {res && <ul className="small basket-res">{res.map((x, i) => <li key={i} className={x.status === "rejected" || x.status === "needs-confirm" ? "neg" : ""}>{x.side === "buy" ? "خرید" : "فروش"} {x.symbol}: {STATUS_FA[x.status] ?? (x.status === "needs-confirm" ? "نیاز به کد" : x.status)}{x.error ? ` — ${x.error}` : ""}</li>)}</ul>}
    <button className="btn" disabled={!session || busy}>{busy ? "…" : "ارسال سبد"}</button>
  </form>;
}
function Schedules({ rows, session, act, reload }: { rows: Sched[]; session: boolean; act: (fn: () => Promise<unknown>, ok?: string) => Promise<void>; reload: () => void }) {
  const ST: Record<string, string> = { active: "در حال اجرا", done: "تمام شد", canceled: "لغو شد", error: "متوقف (خطا)" };
  return <section className="panel"><h3>سفارش‌های تقسیم‌شده</h3><div className="scroll-x"><table className="tbl"><thead><tr><th>نماد</th><th>سمت</th><th>پیشرفت</th><th>بخش بعدی</th><th>وضعیت</th><th /></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.id}><td dir="ltr">{r.symbol}</td><td className={r.side === "buy" ? "pos" : "neg"}>{r.side === "buy" ? "خرید" : "فروش"}</td>
      <td>{fmt(r.done_slices, 0)}/{fmt(r.slices, 0)} · {fmt(r.sent_qty)} از {fmt(r.total_qty)}</td><td>{r.status === "active" ? new Date(r.next_at).toLocaleTimeString("fa-IR") : "—"}</td>
      <td>{ST[r.status] ?? r.status}{r.last_error && <div className="muted small">{r.last_error}</div>}</td>
      <td>{r.status === "active" && <button className="btn sm" disabled={!session} onClick={() => act(() => call("schedule", { act: "cancel", id: r.id }), "لغو شد").then(reload)}>لغو</button>}</td></tr>)}</tbody></table></div></section>;
}
