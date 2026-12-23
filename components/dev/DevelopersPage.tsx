"use client";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { useState } from "react";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtDateTime, fmtNum } from "@/lib/fmt";

type Key = { id: number; name: string; prefix: string; scopes: string[]; ips: string[]; created_at: string; last_used_at: string | null; used30: number; today: number };
const on = { background: "var(--accent)", color: "#fff" };
const SCOPE_FA: Record<string, string> = { "data:read": "خواندن دیتای بازار", "account:read": "خواندن واچ‌لیست و هشدارهای من" };
const ENDPOINTS: { path: string; scope: string; fa: string; example: string }[] = [
  { path: "GET /api/v1/instruments", scope: "data:read", fa: "فهرست نمادها، بازار و تایم‌فریم‌ها", example: "/api/v1/instruments" },
  { path: "GET /api/v1/candles?symbol=&tf=&limit=", scope: "data:read", fa: "کندل‌های تاریخی (حداکثر ۱۰۰۰)، با منبع و تازگی دیتا", example: "/api/v1/candles?symbol=BTCUSDT&tf=1h&limit=5" },
  { path: "GET /api/v1/quote?symbols=A,B", scope: "data:read", fa: "آخرین قیمت تا ۲۰ نماد", example: "/api/v1/quote?symbols=BTCUSDT,SEKKEH" },
  { path: "GET /api/v1/tse/watch", scope: "data:read", fa: "دیده‌بان بورس (فقط با مجوز بازنشر فعال می‌شود)", example: "/api/v1/tse/watch" },
  { path: "GET /api/v1/watchlist", scope: "account:read", fa: "واچ‌لیست شما", example: "/api/v1/watchlist" },
  { path: "GET /api/v1/alerts", scope: "account:read", fa: "هشدارها و ۵۰ رخداد آخر", example: "/api/v1/alerts" },
  { path: "GET /api/v1/usage", scope: "data:read", fa: "مصرف همین کلید در ۳۰ روز اخیر", example: "/api/v1/usage" },
];

export default function DevelopersPage({ loggedIn, origin }: { loggedIn: boolean; origin: string }) {
  const p = usePrefs();
  const keys = useJson<{ keys: Key[]; limit: number; perMin: number }>(loggedIn ? "/api/keys" : null);
  const wh = useJson<{ url: string; last_status: string | null } | null>(loggedIn ? "/api/webhook" : null);
  const [name, setName] = useState("کلید من"); const [scopes, setScopes] = useState<string[]>(["data:read"]); const [ips, setIps] = useState("");
  const [fresh, setFresh] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const [url, setUrl] = useState(""); const [secret, setSecret] = useState<string | null>(null); const [whMsg, setWhMsg] = useState<string | null>(null);
  const [tryKey, setTryKey] = useState(""); const [tryPath, setTryPath] = useState(ENDPOINTS[1].example); const [out, setOut] = useState<string | null>(null);
  const create = async () => {
    setErr(null); setFresh(null);
    const r = await fetch("/api/keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, scopes, ips: ips.split(/[\s,]+/).filter(Boolean) }) });
    const j = await r.json(); if (!r.ok) { setErr(j.error); return; } setFresh(j.key); setTryKey(j.key); keys.reload();
  };
  const tryIt = async () => {
    setOut("…");
    const r = await fetch(tryPath, { headers: { Authorization: `Bearer ${tryKey.trim()}` } });
    setOut(`${r.status}\n${JSON.stringify(await r.json().catch(() => null), null, 2).slice(0, 4000)}`);
  };
  return (
    <>
      <h1 className="page-title">API برای توسعه‌دهندگان</h1>
      <p className="page-sub">دیتای نماگر را در برنامه‌ی خودتان بخوانید. هر درخواست با کلید API در سرآیند Authorization فرستاده می‌شود؛ پاسخ‌ها JSON و زمان‌ها ثانیه‌ی یونیکس‌اند.</p>
      {!loggedIn ? <div className="panel">برای ساخت کلید <a href="/login?next=/developers">وارد شوید</a>.</div> : (
        <div className="grid g2" style={{ alignItems: "start" }}>
          <div className="panel">
            <h3 style={{ marginTop: 0 }}>کلیدهای API</h3>
            <p className="note" style={{ marginTop: 0 }}>سقف اشتراک شما: {fmtNum(keys.data?.limit ?? 0, p, 0)} کلید، {fmtNum(keys.data?.perMin ?? 0, p, 0)} درخواست در دقیقه برای هر کلید.</p>
            {keys.data?.keys.map((k) => (
              <div key={k.id} className="row-line">
                <span><b>{k.name}</b> <code className="ltr">{k.prefix}…</code><br /><span className="muted" style={{ fontSize: 12 }}>{k.scopes.map((s) => SCOPE_FA[s]).join("، ")}{k.ips.length ? ` · فقط از ${k.ips.join("، ")}` : ""}</span></span>
                <span className="muted" style={{ fontSize: 12 }}>امروز {fmtNum(k.today, p, 0)} · ۳۰ روز {fmtNum(k.used30, p, 0)}<br />{k.last_used_at ? `آخرین استفاده ${fmtDateTime(Date.parse(k.last_used_at) / 1000, p)}` : "استفاده نشده"}</span>
                <button className="linkish down" onClick={async () => { if (await askYes("این کلید باطل شود؟ برنامه‌هایی که از آن استفاده می‌کنند دیگر کار نمی‌کنند.")) fetch(`/api/keys?id=${k.id}`, { method: "DELETE" }).then(keys.reload); }}>ابطال</button>
              </div>
            ))}
            <div className="fgrid" style={{ marginTop: 12 }}>
              <label className="field"><span>نام</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></label>
              <label className="field"><span>محدود به IP (اختیاری)</span><input className="ltr" value={ips} onChange={(e) => setIps(e.target.value)} placeholder="203.0.113.0/24" /></label>
            </div>
            <div style={{ display: "flex", gap: 14, margin: "10px 0", flexWrap: "wrap" }}>
              {Object.entries(SCOPE_FA).map(([s, fa]) => <label key={s} style={{ display: "flex", gap: 6, fontSize: 13 }}><input type="checkbox" checked={scopes.includes(s)} onChange={(e) => setScopes(e.target.checked ? [...scopes, s] : scopes.filter((x) => x !== s))} />{fa}</label>)}
            </div>
            <button className="btn" style={on} disabled={!scopes.length} onClick={create}>ساخت کلید</button>
            {err && <div className="down" style={{ marginTop: 8 }}>{err}</div>}
            {fresh && <div className="warn-box" style={{ marginTop: 10 }}>
              <div>این کلید فقط همین یک بار نمایش داده می‌شود. آن را جای امنی نگه دارید؛ ما فقط اثر درهم‌شده‌ی آن را نگه می‌داریم.</div>
              <code className="ltr" style={{ wordBreak: "break-all" }}>{fresh}</code>
              <button className="btn" onClick={() => navigator.clipboard?.writeText(fresh)}>کپی</button>
            </div>}
          </div>
          <div className="panel">
            <h3 style={{ marginTop: 0 }}>وب‌هوک</h3>
            <p className="note" style={{ marginTop: 0 }}>وقتی هشداری با گزینه‌ی «وب‌هوک» فعال شود، یک درخواست POST به این نشانی می‌فرستیم. فقط نشانی‌های عمومی https پذیرفته می‌شوند.</p>
            {wh.data && <div className="row-line"><code className="ltr">{wh.data.url}</code><span className="muted" style={{ fontSize: 12 }}>{wh.data.last_status ?? "هنوز ارسالی نبوده"}</span></div>}
            <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
              <input className="inp ltr" style={{ flex: "1 1 220px" }} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/hooks/namagar" />
              <button className="btn" style={on} onClick={async () => { setWhMsg(null); const r = await fetch("/api/webhook", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) }); const j = await r.json(); if (!r.ok) setWhMsg(j.error); else { setSecret(j.secret); wh.reload(); } }}>ذخیره</button>
              {wh.data && <button className="btn" onClick={async () => { const r = await fetch("/api/webhook", { method: "POST" }); const j = await r.json(); setWhMsg(j.status ?? j.error); wh.reload(); }}>ارسال آزمایشی</button>}
              {wh.data && <button className="btn" onClick={() => fetch("/api/webhook", { method: "DELETE" }).then(wh.reload)}>حذف</button>}
            </div>
            {whMsg && <div className="muted" style={{ marginTop: 6 }}>{whMsg}</div>}
            {secret && <div className="warn-box" style={{ marginTop: 10 }}><div>رمز امضا (فقط یک بار نمایش داده می‌شود):</div><code className="ltr" style={{ wordBreak: "break-all" }}>{secret}</code></div>}
            <p className="note">بررسی امضا: <code className="ltr">HMAC_SHA256(secret, timestamp + "." + body)</code> را با سرآیند <code className="ltr">X-Namagar-Signature</code> مقایسه کنید و درخواست‌هایی را که <code className="ltr">X-Namagar-Timestamp</code> آن‌ها بیش از ۵ دقیقه کهنه است رد کنید.</p>
          </div>
        </div>
      )}

      <div className="panel" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>نقاط دسترسی</h3>
        <table className="t"><thead><tr><th>درخواست</th><th>دسترسی لازم</th><th>توضیح</th></tr></thead>
          <tbody>{ENDPOINTS.map((e) => <tr key={e.path}><td><code className="ltr">{e.path}</code></td><td><code className="ltr">{e.scope}</code></td><td>{e.fa}</td></tr>)}</tbody></table>
        <pre className="ltr code-block">{`curl -H "Authorization: Bearer nk_…" "${origin}/api/v1/candles?symbol=BTCUSDT&tf=1h&limit=100"

# Python
import requests
r = requests.get("${origin}/api/v1/quote", params={"symbols": "BTCUSDT,SEKKEH"},
                 headers={"Authorization": "Bearer nk_…"})
print(r.json())`}</pre>
        <p className="note">خطاها: ۴۰۱ کلید نامعتبر، ۴۰۳ نبود دسترسی یا IP غیرمجاز، ۴۲۹ عبور از سقف (سرآیند Retry-After)، ۵۰۲ در دسترس نبودن منبع دیتا. دیتای بورس تهران تا گرفتن مجوز بازنشر از طریق API ارائه نمی‌شود. API فقط از سرور شما صدا زده شود؛ کلید را در کد مرورگر یا برنامه‌ی موبایل نگذارید.</p>
        <h4>امتحان کنید</h4>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <input className="inp ltr" style={{ flex: "1 1 260px" }} value={tryKey} onChange={(e) => setTryKey(e.target.value)} placeholder="nk_…" aria-label="کلید" />
          <Select className="inp ltr" value={tryPath} onChange={(e) => setTryPath(e.target.value)}>{ENDPOINTS.map((e) => <option key={e.example} value={e.example}>{e.example}</option>)}</Select>
          <button className="btn" style={on} disabled={!tryKey} onClick={tryIt}>ارسال</button>
        </div>
        {out && <pre className="ltr code-block">{out}</pre>}
      </div>
      <WidgetBuilder origin={origin} />
    </>
  );
}

const KINDS = [{ id: "chart", fa: "چارت" }, { id: "quote", fa: "کارت قیمت" }, { id: "ticker", fa: "نوار قیمت" }] as const;
function WidgetBuilder({ origin }: { origin: string }) {
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("chart"); const [symbol, setSymbol] = useState("BTCUSDT");
  const [symbols, setSymbols] = useState("USDTIRT,USDIRT,GERAM18,SEKKEH,BTCUSDT"); const [tf, setTf] = useState("1D"); const [type, setType] = useState("candle"); const [theme, setTheme] = useState("dark");
  const sym = encodeURIComponent(symbol.trim().toUpperCase());
  const src = kind === "chart" ? `${origin}/embed/chart/${sym}?tf=${tf}&type=${type}&theme=${theme}` : kind === "quote" ? `${origin}/embed/quote/${sym}?theme=${theme}` : `${origin}/embed/ticker?symbols=${encodeURIComponent(symbols.replace(/\s/g, ""))}&theme=${theme}`;
  const [w, h] = kind === "chart" ? ["100%", 360] : kind === "quote" ? [300, 170] : ["100%", 48];
  const code = `<iframe src="${src}" width="${w}" height="${h}" style="border:0" loading="lazy" title="widget"></iframe>`;
  return <div className="panel" style={{ marginTop: 16 }}>
    <h3 style={{ marginTop: 0 }}>ویجت برای سایت شما</h3>
    <p className="muted" style={{ fontSize: 13 }}>کد زیر را در صفحه‌ی سایت خود بگذارید. ویجت در قاب جدا اجرا می‌شود و به حساب بازدیدکننده دسترسی ندارد؛ قیمت‌ها خودکار تازه می‌شوند.</p>
    <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
      {KINDS.map((k) => <button key={k.id} className={`pill ${kind === k.id ? "on" : ""}`} onClick={() => setKind(k.id)}>{k.fa}</button>)}
      {kind === "ticker" ? <input className="inp ltr" style={{ minWidth: 260 }} value={symbols} onChange={(e) => setSymbols(e.target.value)} />
        : <input className="inp ltr" style={{ width: 130 }} value={symbol} onChange={(e) => setSymbol(e.target.value)} />}
      {kind === "chart" && <><Select className="inp" value={tf} onChange={(e) => setTf(e.target.value)}>{["15m", "1h", "4h", "1D", "1W"].map((x) => <option key={x}>{x}</option>)}</Select>
        <Select className="inp" value={type} onChange={(e) => setType(e.target.value)}><option value="candle">کندل</option><option value="line">خطی</option><option value="area">ناحیه‌ای</option></Select></>}
      <Select className="inp" value={theme} onChange={(e) => setTheme(e.target.value)}><option value="dark">تیره</option><option value="light">روشن</option></Select>
    </div>
    <pre className="ltr code-block" style={{ whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{code}</pre>
    <button className="btn sm" onClick={() => navigator.clipboard?.writeText(code)}>کپی کد</button>
    <div style={{ marginTop: 12, border: "1px dashed var(--border)", borderRadius: 8, overflow: "hidden" }}><iframe src={src} width="100%" height={typeof h === "number" ? h : 360} style={{ border: 0, display: "block", maxWidth: w === 300 ? 300 : undefined }} title="پیش‌نمایش ویجت" /></div>
  </div>;
}
