"use client";
import Select from "@/components/ui/Select";
import { useState } from "react";
import RichText from "./RichText";

export default function ArticleEditor() {
  const [f, setF] = useState({ slug: "", title: "", summary: "", body: "", tags: "", level: "beginner", status: "draft" });
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const save = async (status: string) => {
    const r = await fetch("/api/articles", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, status, tags: f.tags.split(/[,،]/).map((t) => t.trim()).filter(Boolean) }) });
    const j = await r.json(); setMsg(r.ok ? { ok: true, t: status === "published" ? "منتشر شد" : "پیش‌نویس ذخیره شد" } : { ok: false, t: j.error });
  };
  return (
    <>
      <h1 className="page-title">نوشتن مقاله</h1>
      <div className="studio">
        <div className="panel">
          <div className="fgrid">
            <label className="field"><span>نشانی (لاتین)</span><input className="ltr" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} placeholder="what-is-pe" /></label>
            <label className="field"><span>سطح</span><Select value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}><option value="beginner">مقدماتی</option><option value="intermediate">متوسط</option><option value="advanced">پیشرفته</option></Select></label>
          </div>
          <label className="field"><span>عنوان</span><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label className="field"><span>خلاصه</span><input value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></label>
          <label className="field"><span>برچسب‌ها (با کاما)</span><input value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} /></label>
          <label className="field"><span>متن (## تیتر، **پررنگ**، - فهرست، [متن](نشانی))</span><textarea rows={18} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
          <div style={{ display: "flex", gap: 8 }}><button className="btn" onClick={() => save("draft")}>ذخیره‌ی پیش‌نویس</button><button className="btn primary-b" onClick={() => save("published")}>انتشار</button></div>
          {msg && <div className={msg.ok ? "up" : "down"} style={{ marginTop: 8 }}>{msg.t}</div>}
        </div>
        <div className="panel"><h3>پیش‌نمایش</h3><h2>{f.title}</h2><RichText text={f.body} headings /></div>
      </div>
    </>
  );
}
