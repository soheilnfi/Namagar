"use client";
import { askYes } from "@/components/ui/Dialog";
import Link from "next/link";
import { useState } from "react";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtDateTime } from "@/lib/fmt";

type Item = { kind: string; ref: string; priority: number; n: number; reasons: string[]; notes: string | null; first: string;
  item: { t: string; b: string; hidden: boolean; uid: string; handle: string | null; display_name: string; ck?: string; cr?: string } | null };
type Log = { id: number; actor: string | null; action: string; kind: string; ref: string; note: string; created_at: string };
const REASON_FA: Record<string, string> = { advice: "توصیه/سیگنال", spam: "هرزنامه", channel: "تبلیغ کانال", abuse: "توهین", impersonation: "جعل هویت", manipulation: "دست‌کاری بازار", other: "دیگر" };
const KIND_FA: Record<string, string> = { idea: "تحلیل", comment: "نظر", user: "کاربر", listing: "اسکریپت", article: "مقاله", room: "پیام اتاق نماد", news: "خبر" };
const link = (x: Item) => x.kind === "idea" ? `/ideas/${x.ref}` : x.kind === "listing" ? `/market-scripts/${x.ref}` : x.kind === "article" ? `/learn/${x.ref}` : x.kind === "user" && x.item?.handle ? `/u/${x.item.handle}`
  : x.item?.ck === "idea" ? `/ideas/${x.item.cr}` : x.item?.ck === "symbol" ? `/ideas?symbol=${x.item.cr}` : x.item?.ck === "article" ? `/learn/${x.item.cr}` : x.item?.ck === "listing" ? `/market-scripts/${x.item.cr}` : "#";

export default function ModPage() {
  const p = usePrefs(); const d = useJson<{ items: Item[]; log: Log[]; admin: boolean }>("/api/mod"); const [note, setNote] = useState(""); const [err, setErr] = useState<string | null>(null);
  if (d.error) return <div className="panel">این صفحه فقط برای ناظران است.</div>;
  if (!d.data) return <p className="muted">در حال بارگذاری…</p>;
  const act = async (x: { kind: string; ref: string }, action: string, extra: Record<string, unknown> = {}) => {
    setErr(null);
    const r = await fetch("/api/mod", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, kind: x.kind, ref: x.ref, note, ...extra }) });
    if (!r.ok) setErr((await r.json()).error); else d.reload();
  };
  const user = (x: Item) => ({ kind: "user", ref: x.item?.uid ?? "0" });
  return (
    <>
      <h1 className="page-title">صف نظارت</h1>
      <p className="page-sub">گزارش‌ها به ترتیب اولویت (دست‌کاری بازار و توصیه‌ی خرید و فروش بالاتر). هر تصمیم در گزارش تغییرناپذیر ثبت می‌شود. موارد مرزی و شکایت‌ها تصمیم انسانی می‌خواهند.</p>
      <input className="inp" style={{ width: "100%", marginBottom: 12 }} placeholder="یادداشت تصمیم (برای کاربر و گزارش ثبت می‌شود)" value={note} onChange={(e) => setNote(e.target.value)} />
      {err && <div className="down" style={{ marginBottom: 10 }}>{err}</div>}
      {d.data.items.length === 0 && <div className="panel muted">گزارش بازی نیست.</div>}
      <div style={{ display: "grid", gap: 12 }}>
        {d.data.items.map((x) => (
          <div key={`${x.kind}${x.ref}`} className="panel">
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
              <span className="chip">{KIND_FA[x.kind]}</span><b>اولویت {x.priority.toLocaleString("fa-IR")}</b>
              <span>{x.reasons.map((r) => REASON_FA[r] ?? r).join("، ")}</span><span className="muted">{x.n.toLocaleString("fa-IR")} گزارش · {fmtDateTime(Date.parse(x.first) / 1000, p)}</span>
              {x.item?.hidden && <span className="down">پنهان</span>}<span className="grow" /><Link href={link(x)} target="_blank">باز کردن</Link>
            </div>
            {x.item ? <div style={{ margin: "10px 0", fontSize: 14 }}>
              <div className="muted" style={{ fontSize: 12 }}>{x.item.display_name} {x.item.handle && <span className="ltr">@{x.item.handle}</span>}</div>
              {x.item.t && <b>{x.item.t}</b>}<div style={{ whiteSpace: "pre-wrap", maxHeight: 160, overflow: "auto" }}>{x.item.b}</div>
            </div> : <div className="muted">محتوا دیگر وجود ندارد.</div>}
            {x.notes && <div className="note">{x.notes}</div>}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
              {x.kind !== "user" && (x.item?.hidden ? <button className="btn" onClick={() => act(x, "unhide")}>نمایش دوباره</button> : <button className="btn" style={{ background: "var(--down)", color: "#fff" }} onClick={() => act(x, "hide")}>پنهان کردن</button>)}
              <button className="btn" onClick={() => act(user(x), "mute", { days: 3 })}>بستن انتشار ۳ روز</button>
              <button className="btn" onClick={() => act(user(x), "mute", { days: 30 })}>۳۰ روز</button>
              <button className="btn" onClick={async () => (await askYes("کاربر برای همیشه از انتشار منع شود؟")) && act(user(x), "ban")}>منع دائم</button>
              {d.data!.admin && x.kind === "user" && <button className="btn" onClick={() => act(x, "verify")}>تأیید هویت</button>}
              <button className="btn" onClick={() => act(x, "dismiss")}>رد گزارش</button>
            </div>
          </div>
        ))}
      </div>
      <h3 style={{ marginTop: 28 }}>آخرین تصمیم‌ها</h3>
      <div className="panel"><table className="t"><thead><tr><th>زمان</th><th>ناظر</th><th>اقدام</th><th>مورد</th><th>یادداشت</th></tr></thead>
        <tbody>{d.data.log.map((l) => <tr key={l.id}><td>{fmtDateTime(Date.parse(l.created_at) / 1000, p)}</td><td>{l.actor ?? "خودکار"}</td><td>{l.action}</td><td>{KIND_FA[l.kind] ?? l.kind} {l.ref}</td><td style={{ whiteSpace: "normal" }}>{l.note}</td></tr>)}</tbody></table></div>
    </>
  );
}
