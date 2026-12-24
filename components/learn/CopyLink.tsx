"use client";
// Copies the readable (decoded) address of the page. Without script the address is still there to select by hand.
import { useState } from "react";
export default function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000); } catch { /* the field below stays selectable */ } };
  return <span className="art-copy"><button type="button" className="btn sm" onClick={copy} aria-live="polite">{done ? "کپی شد" : "کپی پیوند"}</button>
    <input readOnly value={url} dir="ltr" aria-label="نشانی این مقاله" onFocus={(e) => e.currentTarget.select()} /></span>;
}
