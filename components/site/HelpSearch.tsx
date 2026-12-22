"use client";
import { useState } from "react";
/** Answer text without link and bold markup, for the short preview. */
const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*/g, "");
export default function HelpSearch({ faqs }: { faqs: { category: string; q: string; a: string }[] }) {
  const [q, setQ] = useState(""); const t = q.trim();
  const hits = t.length > 1 ? faqs.filter((f) => f.q.includes(t) || f.a.includes(t)).slice(0, 8) : [];
  return <div style={{ marginTop: 30, maxWidth: 680 }}>
    <input className="st-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="جست‌وجو در پرسش‌ها، مثلاً «هشدار پیامکی»" />
    {t.length > 1 && <div className="st-hits">{hits.length ? hits.map((h) => <a key={h.q} href={`#${encodeURIComponent(h.q)}`}><b>{h.q}</b><span>{plain(h.a).slice(0, 140)}{plain(h.a).length > 140 ? "…" : ""}</span></a>) : <p className="st-muted" style={{ padding: 14 }}>نتیجه‌ای پیدا نشد؛ از پشتیبانی بپرسید.</p>}</div>}
  </div>;
}
