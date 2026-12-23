"use client";
import { Icon } from "@/components/icons";
import { useEffect, useState } from "react";
type B = { id: string; text: string; link?: string; kind: "info" | "warn" | "promo"; dismissible: boolean };
/** Site banners from the admin panel; dismissed ones are remembered in this browser. */
export default function Banners({ items }: { items: B[] }) {
  const [gone, setGone] = useState<string[] | null>(null); const [off, setOff] = useState(false);
  useEffect(() => { try { setGone(JSON.parse(localStorage.getItem("ng_banners") || "[]")); } catch { setGone([]); } setOff(new URLSearchParams(location.search).get("off") === "1"); }, []);
  if (gone === null) return null;
  const list: B[] = [...(off ? [{ id: "off", text: "این بخش موقتاً غیرفعال است.", kind: "warn" as const, dismissible: true }] : []), ...items.filter((b) => !gone.includes(b.id))];
  if (!list.length) return null;
  return <div className="banners">{list.map((b) => (
    <div key={b.id} className={`banner ${b.kind}`}>
      {b.link ? <a href={b.link}>{b.text}</a> : <span>{b.text}</span>}
      {b.dismissible && <button aria-label="بستن" onClick={() => { const n = [...gone, b.id].slice(-50); setGone(n); if (b.id === "off") setOff(false); localStorage.setItem("ng_banners", JSON.stringify(n)); }}><Icon n="close" size={13} /></button>}
    </div>))}</div>;
}
