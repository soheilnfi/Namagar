"use client";
import Select from "@/components/ui/Select";
import { useEffect, useState } from "react";
import { act, ago, bytes, Err, fa, Section, useApi, when } from "./ui";

type Level = "up" | "degraded" | "down" | "unknown";
type D = {
  overall: Level;
  providers: { id: string; fa: string; level: Level; lastOk: string | null; lastError: string | null; lastErrorAt: string | null; successRate: number; avgMs: number | null; calls: number }[];
  workers: { id: string; fa: string; level: Level; lastRun: string; ago: number; detail: string | null }[];
  incidents: { id: number; title: string; body: string; severity: string; started_at: string; resolved_at: string | null }[];
  symbols: { symbol: string; nameFa: string; market: string; sources: string[]; stored: { tf: string; n: number; last: number; source: string }[]; stale: boolean | null; ageSec: number | null }[];
  db: { size: number; conns: number; tables: { name: string; rows: number; size: number }[] };
  process: { uptime: number; rssMb: number; heapMb: number; node: string }; backtestQueue: { status: string; n: number }[];
};
const FA: Record<Level, string> = { up: "سالم", degraded: "اختلال", down: "قطع", unknown: "نامشخص" };
const SEV: Record<string, string> = { minor: "اختلال جزئی", major: "اختلال جدی", maintenance: "به‌روزرسانی" };

export default function Health() {
  const { data: d, error, reload } = useApi<D>("/api/admin/health");
  useEffect(() => { const t = setInterval(reload, 30_000); return () => clearInterval(t); }, [reload]);
  const [inc, setInc] = useState({ title: "", body: "", severity: "minor" }); const [stale, setStale] = useState(false);
  if (!d) return <Err e={error} />;
  const syms = d.symbols.filter((s) => !stale || s.stale !== false);
  return <>
    <div className={`st-overall ${d.overall}`}>وضعیت کلی: {FA[d.overall]} <a href="/status" target="_blank" style={{ fontWeight: 400, fontSize: 13 }}>صفحه‌ی عمومی وضعیت ↗</a></div>
    <div className="adm-grid2">
      <Section title="منابع داده">
        <table className="tbl"><thead><tr><th>منبع</th><th>وضعیت</th><th>موفق</th><th>میانگین پاسخ</th><th>آخرین موفق</th></tr></thead><tbody>
          {d.providers.map((p) => <tr key={p.id} title={p.lastError ?? ""}><td>{p.fa}</td><td className={`st-dot ${p.level}`}>{FA[p.level]}</td><td>{fa(p.successRate * 100, 1)}٪ از {fa(p.calls)}</td><td>{p.avgMs ? `${fa(p.avgMs)} ms` : "—"}</td><td>{ago(p.lastOk)}</td></tr>)}
        </tbody></table>
        {d.providers.filter((p) => p.lastError).map((p) => <div key={p.id} className="muted" style={{ fontSize: 12 }}>{p.id}: {p.lastError} ({ago(p.lastErrorAt)})</div>)}
        {!d.providers.length && <p className="muted">هنوز درخواستی ثبت نشده.</p>}
      </Section>
      <Section title="سرویس‌های پس‌زمینه">
        <table className="tbl"><tbody>{d.workers.map((w) => <tr key={w.id} title={w.detail ?? ""}><td>{w.fa}</td><td className={`st-dot ${w.level}`}>{FA[w.level]}</td><td>{ago(w.lastRun)}</td></tr>)}</tbody></table>
        {!d.workers.length && <p className="muted">هیچ پردازه‌ای گزارش نداده (npm run alerts، tse-collect، backtest-worker، trade-service).</p>}
        <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>صف بک‌تست: {d.backtestQueue.map((q) => `${q.status} ${fa(q.n)}`).join(" · ") || "خالی"}</div>
      </Section>
    </div>
    <Section title="رخدادها (روی صفحه‌ی عمومی وضعیت نمایش داده می‌شوند)">
      <div className="row" style={{ marginBottom: 8 }}><input value={inc.title} onChange={(e) => setInc({ ...inc, title: e.target.value })} placeholder="عنوان رخداد" style={{ flex: 1 }} />
        <Select value={inc.severity} onChange={(e) => setInc({ ...inc, severity: e.target.value })}>{Object.entries(SEV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
        <input value={inc.body} onChange={(e) => setInc({ ...inc, body: e.target.value })} placeholder="توضیح" style={{ flex: 2 }} />
        <button className="btn sm primary" disabled={inc.title.length < 3} onClick={async () => { if (await act("/api/admin/incidents", { act: "open", ...inc }, "رخداد ثبت شد", reload)) setInc({ title: "", body: "", severity: "minor" }); }}>ثبت</button></div>
      <table className="tbl"><tbody>{d.incidents.map((i) => <tr key={i.id}><td>{i.title}</td><td>{SEV[i.severity]}</td><td>{when(i.started_at)}</td><td>{i.resolved_at ? `رفع شد ${when(i.resolved_at)}` : <button className="btn sm" onClick={() => act("/api/admin/incidents", { act: "resolve", id: i.id }, "رفع شد", reload)}>رفع شد</button>}</td></tr>)}</tbody></table>
    </Section>
    <Section title="تازگی داده‌ی نمادها" actions={<label className="row" style={{ gap: 4 }}><input type="checkbox" checked={stale} onChange={(e) => setStale(e.target.checked)} />فقط کهنه یا بی‌داده</label>}>
      <div className="scroll-x"><table className="tbl"><thead><tr><th>نماد</th><th>منابع</th><th>کندل‌های ذخیره‌شده</th><th>آخرین کندل روزانه</th></tr></thead><tbody>
        {syms.map((s) => <tr key={s.symbol}><td><span dir="ltr">{s.symbol}</span> <span className="muted">{s.nameFa}</span></td><td dir="ltr" style={{ fontSize: 12 }}>{s.sources.join(" → ")}</td>
          <td style={{ fontSize: 12 }}>{s.stored.map((x) => `${x.tf}: ${fa(x.n)}`).join(" · ") || "—"}</td>
          <td className={s.stale ? "neg" : s.stale === false ? "pos" : "muted"}>{s.ageSec == null ? "بدون داده" : ago(new Date(Date.now() - s.ageSec * 1000))}</td></tr>)}
      </tbody></table></div>
    </Section>
    <div className="adm-grid2">
      <Section title="پایگاه داده"><div className="kvs"><span>حجم</span><b>{bytes(d.db.size)}</b><span>اتصال‌ها</span><b>{fa(d.db.conns)}</b></div>
        <table className="tbl"><tbody>{d.db.tables.map((t) => <tr key={t.name}><td dir="ltr">{t.name}</td><td>{fa(t.rows)} ردیف</td><td>{bytes(t.size)}</td></tr>)}</tbody></table></Section>
      <Section title="پردازه‌ی وب"><div className="kvs"><span>زمان کار</span><b>{fa(d.process.uptime / 3600, 1)} ساعت</b><span>حافظه</span><b>{fa(d.process.rssMb)} مگ (heap {fa(d.process.heapMb)})</b><span>Node</span><b dir="ltr">{d.process.node}</b></div></Section>
    </div>
  </>;
}
