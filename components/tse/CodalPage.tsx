"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useJson } from "@/lib/client/usePrefs";
import type { CodalLetter } from "@/lib/tse/parse";

const CATS: { fa: string; re: RegExp }[] = [
  { fa: "صورت مالی", re: /صورت(‌|\s)?(ها)?ی? مالی|صورتهای مالی/ }, { fa: "فعالیت ماهانه", re: /فعالیت ماهانه/ }, { fa: "مجمع", re: /مجمع/ },
  { fa: "افزایش سرمایه", re: /افزایش سرمایه/ }, { fa: "اطلاعات بااهمیت", re: /بااهمیت|با اهمیت/ }, { fa: "تفسیری", re: /تفسیری/ },
];
export const category = (t: string) => CATS.find((c) => c.re.test(t))?.fa ?? "سایر";

export default function CodalPage() {
  const sp = useSearchParams(); const router = useRouter();
  const sym = sp.get("symbol") ?? ""; const [q, setQ] = useState(sym); const [page, setPage] = useState(1); const [cat, setCat] = useState("");
  const { data, error } = useJson<{ letters: CodalLetter[] }>(`/api/codal?${new URLSearchParams({ ...(sym ? { symbol: sym } : {}), page: String(page) })}`);
  const letters = (data?.letters ?? []).filter((l) => !cat || category(l.title) === cat);
  return (
    <>
      <h1 className="page-title">اطلاعیه‌های کدال</h1>
      <p className="page-sub">آخرین اطلاعیه‌های ناشران بورسی از سامانه‌ی کدال. هر سطر به متن رسمی اطلاعیه در codal.ir پیوند دارد.</p>
      <form className="panel" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); setPage(1); router.replace(q.trim() ? `/codal?symbol=${encodeURIComponent(q.trim())}` : "/codal"); }}>
        <input className="inp" placeholder="نماد، مثلاً فولاد" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: "1 1 180px" }} />
        <button className="btn primary-b">جست‌وجو</button>
        <span style={{ flex: "1 0 100%", display: "flex", gap: 6, flexWrap: "wrap" }}>
          {["", ...CATS.map((c) => c.fa), "سایر"].map((c) => <button type="button" key={c || "all"} className="pill" style={cat === c ? { background: "var(--accent)", color: "#fff" } : undefined} onClick={() => setCat(c)}>{c || "همه"}</button>)}
        </span>
      </form>
      {error && <div className="panel down">{error}</div>}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
      {data && <div className="panel">
        {letters.length === 0 ? <div className="muted">اطلاعیه‌ای پیدا نشد.</div> : <ul className="letters">{letters.map((l) => (
          <li key={l.tracingNo}>
            <span className="pill" style={{ marginInlineEnd: 6 }}>{category(l.title)}</span><b>{l.symbol}</b> · <a href={l.url} target="_blank" rel="noopener noreferrer nofollow">{l.title}</a>
            <div className="muted num" style={{ textAlign: "start", fontSize: 11, marginTop: 4 }}>{l.published} · {l.company} · {l.code}{l.pdfUrl && <> · <a href={l.pdfUrl} target="_blank" rel="noopener noreferrer nofollow">PDF</a></>}</div>
          </li>))}</ul>}
        <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
          <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>قبلی</button>
          <button className="btn" disabled={(data.letters.length ?? 0) < 20} onClick={() => setPage(page + 1)}>بعدی</button>
        </div>
      </div>}
    </>
  );
}
