"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ReportBtn, Verified } from "./IdeaParts";

type M = { id: number; body: string; at: string; mine: boolean; author: { id: number; handle: string; name: string; verified: boolean } };
export default function Room({ room, title, loggedIn }: { room: string; title: string; loggedIn: boolean }) {
  const [msgs, setMsgs] = useState<M[]>([]); const [online, setOnline] = useState(0); const [text, setText] = useState(""); const [err, setErr] = useState("");
  const last = useRef(0); const box = useRef<HTMLDivElement>(null);
  const load = useCallback(async () => {
    const j = await fetch(`/api/rooms?room=${encodeURIComponent(room)}&after=${last.current}`).then((r) => r.json()).catch(() => null); if (!j?.messages) return;
    setOnline(j.online);
    if (j.messages.length) { last.current = j.messages[j.messages.length - 1].id; setMsgs((m) => [...m, ...j.messages].slice(-300)); requestAnimationFrame(() => box.current?.scrollTo({ top: 1e9 })); }
  }, [room]);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 5000); return () => clearInterval(t); }, [load]);
  const send = async () => {
    setErr(""); const r = await fetch("/api/rooms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room, body: text }) }); const j = await r.json();
    if (!r.ok) { setErr(j.error); return; } setText(""); load();
  };
  return <div className="room">
    <div className="room-head"><h1 className="page-title" style={{ margin: 0 }}>گفت‌وگوی {title}</h1><span className="muted">{online.toLocaleString("fa-IR")} نفر فعال در ۱۵ دقیقه‌ی اخیر</span><span style={{ flex: 1 }} />
      {!room.startsWith("s:") && <Link className="btn sm" href={`/chart/${room}`}>چارت</Link>}</div>
    <p className="muted" style={{ fontSize: 12, margin: "4px 0 8px" }}>توصیه‌ی خرید و فروش، سیگنال‌فروشی و دعوت به کانال بیرونی ممنوع است (<Link href="/rules">قواعد</Link>).</p>
    <div className="room-list" ref={box}>{msgs.length ? msgs.map((m) => <div key={m.id} className={`room-msg ${m.mine ? "mine" : ""}`}>
      <div className="room-meta"><Link href={`/u/${m.author.handle}`}><b>{m.author.name}</b></Link>{m.author.verified && <Verified />}<span className="muted">{new Date(m.at).toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" })}</span>
        {loggedIn && !m.mine && <span className="cmt-acts"><ReportBtn kind="room" refId={String(m.id)} /></span>}</div>
      <div className="room-body">{m.body}</div></div>) : <p className="muted" style={{ textAlign: "center", marginTop: 40 }}>هنوز پیامی نیست؛ اولین نفر باشید.</p>}</div>
    {loggedIn ? <div className="room-in"><input className="inp" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && text.trim()) send(); }} placeholder="پیام…" />
      <button className="btn primary-b" disabled={!text.trim()} onClick={send}>ارسال</button></div> : <p className="muted"><Link href={`/login?next=/room/${encodeURIComponent(room)}`}>وارد شوید</Link> تا بنویسید.</p>}
    {err && <p className="down">{err}</p>}
  </div>;
}
