"use client";
import { Icon } from "@/components/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Verified } from "./IdeaParts";

type U = { id: number; handle: string; name: string; verified: boolean };
type T = { id: number; at: string; last: string; unread: number; other: U };
type Msg = { id: number; mine: boolean; body: string; at: string; read: boolean };
export default function Messages({ initialThread, to }: { initialThread: number | null; to: string }) {
  const [threads, setThreads] = useState<T[]>([]); const [cur, setCur] = useState<number | null>(initialThread);
  const [conv, setConv] = useState<{ other: U; blocked: boolean; messages: Msg[] } | null>(null);
  const [text, setText] = useState(""); const [newTo, setNewTo] = useState(to); const [err, setErr] = useState(""); const box = useRef<HTMLDivElement>(null);
  const loadList = useCallback(() => fetch("/api/dm").then((r) => r.json()).then((j) => setThreads(j.threads ?? [])), []);
  const loadConv = useCallback(async (id: number) => {
    const j = await fetch(`/api/dm?thread=${id}`).then((r) => r.json()); if (j.error) { setErr(j.error); return; }
    setConv(j); requestAnimationFrame(() => box.current?.scrollTo({ top: 1e9 }));
  }, []);
  useEffect(() => { loadList(); }, [loadList]);
  useEffect(() => { if (!cur) return; loadConv(cur); const t = setInterval(() => { if (!document.hidden) loadConv(cur); }, 8000); return () => clearInterval(t); }, [cur, loadConv]);
  const send = async (body: object) => {
    setErr(""); const r = await fetch("/api/dm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json();
    if (!r.ok) { setErr(j.error); return; } setText(""); setCur(j.thread); loadConv(j.thread); loadList();
  };
  return <div className="dm">
    <aside className="dm-list">
      <h2 style={{ margin: "0 0 8px", fontSize: 16 }}>پیام‌ها</h2>
      {threads.map((t) => <button key={t.id} className={`dm-item ${t.id === cur ? "on" : ""}`} onClick={() => { setCur(t.id); setNewTo(""); }}>
        <b>{t.other.name}{t.other.verified && <Verified />}</b>{t.unread > 0 && <span className="dm-badge">{t.unread.toLocaleString("fa-IR")}</span>}<span className="muted">{t.last}</span></button>)}
      {!threads.length && <p className="muted" style={{ fontSize: 13 }}>هنوز گفت‌وگویی ندارید. از صفحه‌ی پروفایل هر کاربر «پیام» را بزنید.</p>}
    </aside>
    <section className="dm-conv">
      {cur && conv ? <>
        <div className="dm-head"><Link href={`/u/${conv.other.handle}`}><b>{conv.other.name}</b></Link><span className="muted">@{conv.other.handle}</span></div>
        <div className="dm-msgs" ref={box}>{conv.messages.map((m) => <div key={m.id} className={`dm-msg ${m.mine ? "mine" : ""}`}><div>{m.body}</div>
          <span className="muted">{new Date(m.at).toLocaleString("fa-IR", { hour: "2-digit", minute: "2-digit", month: "short", day: "numeric" })}{m.mine && <span className={m.read ? "tick read" : "tick"} title={m.read ? "خوانده شد" : "ارسال شد"}><Icon n="check" size={11} />{m.read && <Icon n="check" size={11} />}</span>}</span></div>)}</div>
        {conv.blocked ? <p className="muted">امکان پیام دادن در این گفت‌وگو نیست.</p> : <div className="room-in"><textarea className="inp" rows={2} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="پیام…" />
          <button className="btn primary-b" disabled={!text.trim()} onClick={() => send({ thread: cur, body: text })}>ارسال</button></div>}
      </> : newTo ? <>
        <div className="dm-head"><b>پیام تازه به @{newTo}</b></div>
        <p className="muted" style={{ fontSize: 12 }}>اگر این کاربر شما را دنبال نمی‌کند، تا پاسخ ندهد فقط چند پیام می‌توانید بفرستید. پیوند بیرونی پذیرفته نمی‌شود.</p>
        <div className="room-in"><textarea className="inp" rows={3} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
          <button className="btn primary-b" disabled={!text.trim()} onClick={() => send({ to: newTo, body: text })}>ارسال</button></div>
      </> : <p className="muted" style={{ margin: "auto" }}>یک گفت‌وگو را انتخاب کنید.</p>}
      {err && <p className="down">{err}</p>}
    </section>
  </div>;
}
