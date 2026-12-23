"use client";
import Select from "@/components/ui/Select";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useJson, usePrefs } from "@/lib/client/usePrefs";
import { fmtNum } from "@/lib/fmt";
import type { IdeaRow } from "@/lib/server/ideas";
import { IdeaCard, Comments, FollowBtn, Verified } from "./IdeaParts";

const FEEDS = [["popular", "پربازدید"], ["latest", "تازه‌ترین"], ["following", "دنبال‌شده‌ها"], ["saved", "ذخیره‌شده"]] as const;
const MARKETS = [["", "همه‌ی بازارها"], ["stock", "بورس"], ["crypto", "رمزارز"], ["gold", "طلا و سکه"]] as const;
type Leader = { id: number; handle: string; name: string; verified: boolean; hits: number; stops: number; hitRate: number; avgReturn: number | null };

export default function IdeasFeed({ loggedIn, symbol, symbolName, initialFeed }: { loggedIn: boolean; symbol?: string; symbolName?: string; initialFeed?: string }) {
  const p = usePrefs();
  const [feed, setFeed] = useState<string>(initialFeed ?? (symbol ? "latest" : "popular")); const [market, setMarket] = useState(""); const [status, setStatus] = useState("");
  const [items, setItems] = useState<IdeaRow[]>([]); const [more, setMore] = useState(false); const [loading, setLoading] = useState(true);
  const leaders = useJson<Leader[]>(symbol ? null : "/api/ideas/leaders");
  const me = useJson<{ follows: { kind: string; target: string }[] } | null>(loggedIn ? "/api/social" : null);
  const url = (before?: number) => `/api/ideas?feed=${feed}&market=${market}&status=${status}${symbol ? `&symbol=${symbol}` : ""}${before ? `&before=${before}` : ""}`;
  useEffect(() => { setLoading(true); fetch(url()).then((r) => r.json()).then((x) => { setItems(x); setMore(x.length === 20 && feed !== "popular"); setLoading(false); }); }, [feed, market, status, symbol]); // eslint-disable-line react-hooks/exhaustive-deps
  const followsSymbol = !!me.data?.follows.some((f) => f.kind === "symbol" && f.target === symbol);
  return (
    <>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 16, flexWrap: "wrap", marginBottom: 20 }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <h1 className="page-title">{symbol ? `تحلیل‌های ${symbolName ?? symbol}` : "تحلیل‌ها"}</h1>
          <p className="page-sub" style={{ marginBottom: 0 }}>تحلیل‌هایی که کاربران با چارت، هدف و حد ضرر منتشر کرده‌اند. نتیجه‌ی هر تحلیل خودکار با قیمت‌های بعدی سنجیده می‌شود. هیچ‌کدام توصیه‌ی خرید و فروش نیست.</p>
        </div>
        {symbol && <><FollowBtn kind="symbol" target={symbol} initial={followsSymbol} loggedIn={loggedIn} /><Link className="btn" href={`/chart/${symbol}`}>چارت</Link></>}
        <Link className="btn primary-b" href={symbol ? `/ideas/new?symbol=${symbol}` : "/ideas/new"}>انتشار تحلیل</Link>
      </div>
      <div className="tabs-row">
        {FEEDS.filter(([k]) => loggedIn || (k !== "following" && k !== "saved")).map(([k, fa]) => <button key={k} className={`tab ${feed === k ? "on" : ""}`} onClick={() => setFeed(k)}>{fa}</button>)}
        <span className="grow" />
        {!symbol && <Select className="inp" value={market} onChange={(e) => setMarket(e.target.value)} aria-label="بازار">{MARKETS.map(([k, fa]) => <option key={k} value={k}>{fa}</option>)}</Select>}
        <Select className="inp" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="وضعیت"><option value="">همه</option><option value="open">باز</option><option value="resolved">نتیجه‌دار</option></Select>
      </div>
      <div className="ideas-layout">
        <div>
          {loading ? <p className="muted">در حال بارگذاری…</p> : items.length ? <div className="ideas-grid">{items.map((i) => <IdeaCard key={i.id} i={i} />)}</div>
            : <div className="panel muted">{feed === "following" ? "هنوز کسی یا نمادی را دنبال نکرده‌اید، یا آن‌ها تحلیلی نگذاشته‌اند." : feed === "saved" ? "تحلیلی ذخیره نکرده‌اید." : "هنوز تحلیلی منتشر نشده است. اولین نفر باشید."}</div>}
          {more && <button className="btn" style={{ marginTop: 16 }} onClick={() => fetch(url(items[items.length - 1].id)).then((r) => r.json()).then((x) => { setItems([...items, ...x]); setMore(x.length === 20); })}>بیشتر</button>}
          {symbol && <div style={{ marginTop: 24 }}><Comments kind="symbol" refId={symbol} loggedIn={loggedIn} title={`گفت‌وگوی ${symbolName ?? symbol}`} /></div>}
        </div>
        {!symbol && (
          <aside className="panel" style={{ alignSelf: "start" }}>
            <h3>دقیق‌ترین تحلیلگرها</h3>
            <p className="note" style={{ marginTop: -6 }}>رتبه بر اساس درصد رسیدن به هدف در یک سال اخیر، با دست‌کم ۵ تحلیل نتیجه‌دار؛ نه بر اساس دنبال‌کننده.</p>
            {leaders.data?.length ? leaders.data.slice(0, 10).map((l, k) => (
              <Link key={l.id} href={`/u/${l.handle}`} className="leader-row"><span className="muted">{fmtNum(k + 1, p, 0)}</span><b>{l.name}{l.verified && <Verified />}</b><span className="grow" /><span className="up">{fmtNum(l.hitRate * 100, p, 0)}٪</span><span className="muted">{fmtNum(l.hits + l.stops, p, 0)} تحلیل</span></Link>
            )) : <p className="muted" style={{ fontSize: 13 }}>هنوز تحلیلگری به حد نصاب نرسیده است.</p>}
            <p className="note"><Link href="/rules">قواعد انتشار</Link> · <Link href="/learn">آموزش</Link></p>
          </aside>
        )}
      </div>
    </>
  );
}
