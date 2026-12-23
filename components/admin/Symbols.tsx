"use client";
import { askYes } from "@/components/ui/Dialog";
import Select from "@/components/ui/Select";
import { TIMEFRAMES } from "@/lib/market/types";
import { useState } from "react";
import { act, ago, Err, fa, Num, Section, Switch, toast, useApi, api } from "./ui";

type Src = { provider: string; ticker: string };
type Inst = { nameFa: string; market: string; quote: string; decimals: number; tradingHours: string; timeframes?: string[]; sources: Src[] };
type Row = { symbol: string; builtin: boolean; enabled: boolean; overridden: boolean; logo: boolean; inst: Inst; position: number | null; lastCandle: { tf: string; last: number }[] };
const MARKETS: Record<string, string> = { crypto: "رمزارز", gold: "طلا", fx: "ارز", metal: "فلزات", stock: "بورس" };
const TFS = TIMEFRAMES;

/** Any picture becomes a 128×128 PNG on white, whole logo inside the circle. */
async function toLogo(file: File) {
  const img = await createImageBitmap(file); const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!;
  x.fillStyle = "#fff"; x.fillRect(0, 0, 128, 128); const k = 92 / Math.max(img.width, img.height); const w = img.width * k, h = img.height * k; x.imageSmoothingQuality = "high"; x.drawImage(img, (128 - w) / 2, (128 - h) / 2, w, h);
  return c.toDataURL("image/png").split(",")[1];
}

export default function Symbols() {
  const { data, error, reload } = useApi<{ rows: Row[]; providers: string[] }>("/api/admin/symbols");
  const [edit, setEdit] = useState<{ symbol: string; inst: Inst; enabled: boolean; position: number; isNew: boolean } | null>(null);
  const [q, setQ] = useState(""); const [market, setMarket] = useState("");
  if (!data) return <Err e={error} />;
  const rows = data.rows.filter((r) => (!market || r.inst.market === market) && (!q || r.symbol.includes(q.toUpperCase()) || r.inst.nameFa?.includes(q)));
  return <>
    <Section title={`نمادها (${fa(data.rows.length)})`} actions={<button className="btn sm primary" onClick={() => setEdit({ symbol: "", isNew: true, enabled: true, position: 1000, inst: { nameFa: "", market: "crypto", quote: "USDT", decimals: 2, tradingHours: "24x7", sources: [{ provider: "binance", ticker: "" }] } })}>+ نماد تازه</button>}>
      <p className="muted" style={{ fontSize: 13 }}>نمادهای پیش‌فرض را می‌توان تغییر نام داد، ترتیب منابع را عوض کرد یا پنهان کرد؛ «بازگردانی» تغییرات را پاک می‌کند. نماد تازه روی هر منبع پشتیبانی‌شده اضافه می‌شود. هر سهم بورس بدون افزودن هم با TSE_کد در دسترس است.</p>
      <div className="row" style={{ marginBottom: 8 }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو" style={{ flex: 1 }} />
        <Select value={market} onChange={(e) => setMarket(e.target.value)}><option value="">همه‌ی بازارها</option>{Object.entries(MARKETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></div>
      <div className="scroll-x"><table className="tbl"><thead><tr><th>نماد</th><th>نام</th><th>بازار</th><th>منابع</th><th>آخرین کندل ذخیره‌شده</th><th>وضعیت</th><th /></tr></thead><tbody>
        {rows.map((r) => { const last = Math.max(0, ...r.lastCandle.map((c) => c.last)); return <tr key={r.symbol} className={r.enabled ? "" : "muted"}>
          <td dir="ltr">{r.symbol}</td><td>{r.inst.nameFa}{r.overridden && <span className="chip">تغییریافته</span>}{!r.builtin && <span className="chip">افزوده</span>}</td><td>{MARKETS[r.inst.market]}</td>
          <td dir="ltr" style={{ fontSize: 12 }}>{r.inst.sources?.map((s) => `${s.provider}:${s.ticker}`).join(" → ")}</td><td>{last ? ago(new Date(last * 1000)) : "—"}</td>
          <td><Switch on={r.enabled} onChange={(v) => act("/api/admin/symbols", { act: "toggle", symbol: r.symbol, enabled: v }, v ? "نمایش داده می‌شود" : "پنهان شد", reload)} /></td>
          <td><button className="btn sm" onClick={() => setEdit({ symbol: r.symbol, inst: { ...r.inst, sources: r.inst.sources.map((s) => ({ ...s })) }, enabled: r.enabled, position: r.position ?? data.rows.indexOf(r), isNew: false })}>ویرایش</button>
            <button className="btn sm" onClick={async () => { try { const j = await api<{ ok: boolean; source?: string; error?: string; last?: { c: number } }>("/api/admin/symbols", { act: "test", symbol: r.symbol }); toast(j.ok, j.ok ? `سالم — ${j.source}، آخرین قیمت ${fa(j.last?.c, 4)}` : `خطا: ${j.error}`); } catch (e) { toast(false, (e as Error).message); } }}>آزمایش</button>
            {r.overridden && <button className="btn sm" onClick={async () => (await askYes(r.builtin ? "تغییرات پاک و نماد به حالت پیش‌فرض برگردد؟" : "این نماد حذف شود؟")) && act("/api/admin/symbols", { act: "reset", symbol: r.symbol }, "انجام شد", reload)}>{r.builtin ? "بازگردانی" : "حذف"}</button>}</td></tr>; })}
      </tbody></table></div>
    </Section>
    {edit && <Section title={edit.isNew ? "نماد تازه" : `ویرایش ${edit.symbol}`} actions={<><button className="btn sm primary" onClick={async () => { if (await act("/api/admin/symbols", { act: "save", symbol: edit.symbol, data: edit.inst, enabled: edit.enabled, position: edit.position }, "ذخیره شد", reload)) setEdit(null); }}>ذخیره</button><button className="btn sm" onClick={() => setEdit(null)}>انصراف</button></>}>
      <div className="adm-form">
        <label>نماد<input value={edit.symbol} disabled={!edit.isNew} onChange={(e) => setEdit({ ...edit, symbol: e.target.value.toUpperCase() })} dir="ltr" placeholder="DOGEUSDT" /></label>
        <label>نام فارسی<input value={edit.inst.nameFa} onChange={(e) => setEdit({ ...edit, inst: { ...edit.inst, nameFa: e.target.value } })} /></label>
        <label>بازار<Select value={edit.inst.market} onChange={(e) => setEdit({ ...edit, inst: { ...edit.inst, market: e.target.value } })}>{Object.entries(MARKETS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></label>
        <label>واحد قیمت<Select value={edit.inst.quote} onChange={(e) => setEdit({ ...edit, inst: { ...edit.inst, quote: e.target.value } })}><option>USDT</option><option>IRT</option><option>USD</option></Select></label>
        <label>رقم اعشار<Num value={edit.inst.decimals} max={8} onChange={(v) => setEdit({ ...edit, inst: { ...edit.inst, decimals: v } })} width={70} /></label>
        <label>ساعت معامله<Select value={edit.inst.tradingHours} onChange={(e) => setEdit({ ...edit, inst: { ...edit.inst, tradingHours: e.target.value } })}><option value="24x7">شبانه‌روزی</option><option value="tse">ساعت بورس تهران</option></Select></label>
        <label>ترتیب<Num value={edit.position} onChange={(v) => setEdit({ ...edit, position: v })} width={80} /></label>
        <label>بازه‌های زمانی (خالی = همه)<span className="row">{TFS.map((t) => <label key={t} className="row" style={{ gap: 3 }}><input type="checkbox" checked={!edit.inst.timeframes || edit.inst.timeframes.includes(t)} onChange={(e) => { const cur = edit.inst.timeframes ?? TFS; const n = e.target.checked ? [...cur, t] : cur.filter((x) => x !== t); setEdit({ ...edit, inst: { ...edit.inst, timeframes: n.length === TFS.length ? undefined : TFS.filter((x) => n.includes(x)) } }); }} />{t}</label>)}</span></label>
      </div>
      {!edit.isNew && <><h4>لوگو</h4><div className="row" style={{ marginBottom: 10 }}>
        {data.rows.find((r) => r.symbol === edit.symbol)?.logo && <img src={`/api/logos/${edit.symbol}?v=${Date.now()}`} alt="" width={40} height={40} style={{ borderRadius: "50%" }} />}
        <label className="btn sm">انتخاب تصویر<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const image = await toLogo(f).catch(() => null); if (!image) return toast(false, "این فایل تصویر نیست"); act("/api/admin/symbols", { act: "logo", symbol: edit.symbol, image }, "لوگو ذخیره شد", reload); }} /></label>
        {data.rows.find((r) => r.symbol === edit.symbol)?.logo && <button className="btn sm" onClick={() => act("/api/admin/symbols", { act: "logo", symbol: edit.symbol, image: null }, "لوگو پاک شد", reload)}>حذف لوگو</button>}
        <span className="muted" style={{ fontSize: 12 }}>PNG، JPEG یا WebP؛ خودکار کوچک و گرد می‌شود. تا ۵ دقیقه بعد همه‌جا دیده می‌شود.</span></div></>}
      <h4>منابع (به ترتیب؛ اگر اولی جواب نداد، بعدی)</h4>
      {edit.inst.sources.map((s, i) => <div key={i} className="row" style={{ marginBottom: 6 }}>
        <Select value={s.provider} onChange={(e) => { const n = [...edit.inst.sources]; n[i] = { ...s, provider: e.target.value }; setEdit({ ...edit, inst: { ...edit.inst, sources: n } }); }}>{data.providers.map((p) => <option key={p}>{p}</option>)}</Select>
        <input value={s.ticker} onChange={(e) => { const n = [...edit.inst.sources]; n[i] = { ...s, ticker: e.target.value }; setEdit({ ...edit, inst: { ...edit.inst, sources: n } }); }} dir="ltr" placeholder="کد نماد در منبع" />
        <button className="btn sm" disabled={!i} onClick={() => { const n = [...edit.inst.sources]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; setEdit({ ...edit, inst: { ...edit.inst, sources: n } }); }}>↑</button>
        <button className="btn sm" disabled={edit.inst.sources.length < 2} onClick={() => setEdit({ ...edit, inst: { ...edit.inst, sources: edit.inst.sources.filter((_, j) => j !== i) } })}>حذف</button></div>)}
      {edit.inst.sources.length < 4 && <button className="btn sm" onClick={() => setEdit({ ...edit, inst: { ...edit.inst, sources: [...edit.inst.sources, { provider: data.providers[0], ticker: "" }] } })}>+ منبع</button>}
    </Section>}
  </>;
}
