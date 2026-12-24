// Symbol page for every instrument (crypto, gold, coins, currencies, Tehran stocks): overview, ideas, news,
// technicals, seasonals and the live room, each tab at its own address (/symbols/BTCUSDT/technicals).
import { Icon } from "@/components/icons";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSeries } from "@/lib/market/registry";
import { TF_FA, tfAvailable, type Timeframe } from "@/lib/market/types";
import { findInstrument, MARKET_FA, tseCode } from "@/lib/market/instruments";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { watch } from "@/lib/tse/server";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { listIdeas } from "@/lib/server/ideas";
import { anomalies } from "@/lib/ai/insights";
import { similarSymbols } from "@/lib/server/insights";
import { oscillators, movingAverages, summarize, keyStats, seasonals, type Reading } from "@/lib/symbols/analysis";
import SymbolIcon from "@/components/SymbolIcon";
import { metaFor } from "@/lib/server/pageMeta";
import { WatchBtn, Gauge } from "@/components/symbols/SymbolParts";
import { HeroChart, PeerCards, VolumeCard, SnapshotCard } from "@/components/symbols/Dash";
import { IdeaCard, FollowBtn } from "@/components/social/IdeaParts";
import Room from "@/components/social/Room";

export const dynamic = "force-dynamic";
const TECH_TFS: Timeframe[] = ["1m", "5m", "15m", "30m", "1h", "2h", "4h", "1D", "1W", "1M"];
const TABS = [["", "نمای کلی"], ["ideas", "تحلیل‌ها"], ["news", "اخبار"], ["technicals", "تکنیکال"], ["seasonals", "فصلی"], ["chat", "گفت‌وگو"]] as const;
const MONTHS = ["ژانویه", "فوریه", "مارس", "آوریل", "مه", "ژوئن", "ژوئیه", "اوت", "سپتامبر", "اکتبر", "نوامبر", "دسامبر"];
const nf = (n: number | null | undefined, d = 2) => (n == null || !Number.isFinite(n) ? "—" : n.toLocaleString("fa-IR", { maximumFractionDigits: d }));
const big = (n: number | null) => n == null ? "—" : n >= 1e9 ? `${nf(n / 1e9, 2)} میلیارد` : n >= 1e6 ? `${nf(n / 1e6, 2)} میلیون` : n >= 1e3 ? `${nf(n / 1e3, 1)} هزار` : nf(n, 0);
const Pct = ({ v }: { v: number | null }) => v == null ? <span className="muted">—</span> : <span className={v >= 0 ? "up" : "down"} dir="ltr">{v >= 0 ? "+" : ""}{nf(v)}٪</span>;
const ABOUT: Record<string, string> = {
  crypto: "رمزارز با معاملات شبانه‌روزی. قیمت در صرافی‌های مختلف ممکن است کمی تفاوت داشته باشد.",
  gold: "قیمت بازار آزاد طلا و سکه در ایران (یا انس جهانی). معاملات بازار آزاد ساعت رسمی ندارد و قیمت روزانه ثبت می‌شود.",
  metal: "قیمت فلز گران‌بها در بازار داخلی یا جهانی.", fx: "نرخ بازار آزاد ارز به تومان؛ با نرخ رسمی و نیمایی تفاوت دارد.",
  stock: "سهم پذیرفته‌شده در بورس یا فرابورس تهران. دیتا پایان روز است؛ تابلو، صف، حقیقی و حقوقی و صورت‌های مالی در صفحه‌ی تابلو.",
};

/** What each tab shows, for its own search description. */
const TAB_DESC: Record<string, string> = { "": "قیمت، تغییرات، نمودار، آمار کلیدی و نمادهای مشابه", ideas: "تحلیل‌هایی که کاربران منتشر کرده‌اند", news: "تازه‌ترین خبرهای مرتبط",
  technicals: "خلاصه‌ی نوسان‌گرها و میانگین‌های متحرک در تایم‌فریم‌های مختلف", seasonals: "بازده ماه‌به‌ماه در سال‌های گذشته", chat: "گفت‌وگوی کاربران درباره‌ی این نماد" };
export async function generateMetadata({ params }: { params: Promise<{ symbol: string; tab?: string[] }> }) {
  const pr = await params; await syncInstruments(); const i = findInstrument(decodeURIComponent(pr.symbol)); if (!i) return { title: "نماد | نماگر" };
  const tab = pr.tab?.[0] ?? ""; const tabFa = TABS.find(([k]) => k === tab)?.[1];
  const name = `${i.nameFa} (${i.symbol.replace(/^TSE_/, "")})`;
  return metaFor(`/symbols/${encodeURIComponent(i.symbol)}${tab ? `/${tab}` : ""}`, `${name}${tab && tabFa ? ` — ${tabFa}` : ""} | نماگر`,
    `${name}: ${TAB_DESC[tab] ?? TAB_DESC[""]} در نماگر.`, `/og/symbol-${encodeURIComponent(i.symbol)}.png`);
}

export default async function Page({ params, searchParams }: { params: Promise<{ symbol: string; tab?: string[] }>; searchParams: Promise<{ tf?: string }> }) {
  const pr = await params; await syncInstruments();
  const raw = decodeURIComponent(pr.symbol).toUpperCase();
  if (raw.startsWith("TSE_")) await watch().catch(() => null); // fills the names of uncurated stocks
  const inst = findInstrument(raw); if (!inst) notFound();
  const tab = pr.tab?.[0] ?? ""; if (!TABS.some(([k]) => k === tab) || (pr.tab?.length ?? 0) > 1) notFound();
  const sym = inst.symbol; const u = await currentUser();
  const s = await getSeries(sym, "1D", 1500).catch(() => null); const c = s?.candles ?? []; const daily = c;
  const lastC = c[c.length - 1], prevC = c[c.length - 2]; const ch = lastC && prevC ? lastC.c - prevC.c : 0; const chp = prevC ? (ch / prevC.c) * 100 : 0;
  const eod = !!inst.timeframes && !inst.timeframes.includes("1h"); const code = tseCode(sym);
  const [ticker, title] = inst.market === "stock" ? [inst.nameFa.split(" — ")[0], inst.nameFa.split(" — ")[1] ?? inst.nameFa] : [sym, inst.nameFa];
  const following = u ? !!(await db.query("SELECT 1 FROM follows WHERE follower_id=$1 AND kind='symbol' AND target=$2", [u.id, sym])).rowCount : false;
  const base = `/symbols/${sym}`;
  const news = async (n: number) => (await db.query("SELECT id,source,title,link,summary,published_at FROM news_items WHERE NOT hidden AND symbols @> ARRAY[$1]::text[] ORDER BY published_at DESC LIMIT $2", [sym, n]).catch(() => ({ rows: [] }))).rows;
  const osc = c.length > 40 ? oscillators(c) : [], mas = c.length > 10 ? movingAverages(c) : [];
  const all = summarize([...osc, ...mas]);

  let body: React.ReactNode = null;
  if (tab === "") {
    const st = keyStats(c); const ideas = await listIdeas({ feed: "latest", symbol: sym, limit: 3, viewer: u?.id }); const nw = await news(5); const flags = anomalies(c); const sim = c.length > 60 ? await similarSymbols(sym, c).catch(() => []) : [];
    const peers = sim.slice(0, 3).map((x) => ({ symbol: x.symbol, r: x.r, name: findInstrument(x.symbol)?.nameFa.split(" — ")[0] ?? x.symbol }));
    const hasVol = c.slice(-40).some((k) => k.v > 0);
    body = <>
    <HeroChart symbol={sym} eod={eod} decimals={inst.decimals} />
    <div className="dk-row">
      {peers.length > 0 && <PeerCards peers={peers} />}
      {hasVol && <VolumeCard candles={c.slice(-400)} />}
      <SnapshotCard st={st} price={lastC?.c ?? null} decimals={inst.decimals} />
      <div className="dk dk-gauge"><h3><span className="dk-ic"><Icon n="pie" size={14} /></span>تکنیکال روزانه</h3><Gauge score={all.score} label={all.label} size={230} /><Link href={`${base}/technicals`} className="muted" style={{ fontSize: 12 }}>جزئیات تکنیکال <Icon n="left" size={12} /></Link></div>
    </div>
    <div className="sp-grid">
      <div>
        <h2 className="sp-h">عملکرد</h2>
        <div className="sp-perf">{Object.entries(st.perf).map(([k, v]) => <div key={k} className={v == null ? "" : v >= 0 ? "pos" : "neg"}><Pct v={v} /><span>{k}</span></div>)}</div>
        <h2 className="sp-h">آمار کلیدی</h2>
        <div className="sp-stats">
          {[["قیمت باز شدن", nf(st.open, inst.decimals)], ["پایانی دیروز", nf(st.prevClose, inst.decimals)], ["بازه‌ی روز", `${nf(st.dayLow, inst.decimals)} – ${nf(st.dayHigh, inst.decimals)}`],
            ["بازه‌ی ۵۲ هفته", `${nf(st.low52, inst.decimals)} – ${nf(st.high52, inst.decimals)}`], ["حجم آخرین روز", big(st.lastVol)], ["میانگین حجم ۳۰ روز", big(st.avgVol30)],
            ["نوسان سالانه‌شده (۳۰ روز)", `${nf(st.vol30, 1)}٪`], ["بازار", MARKET_FA[inst.market]]].map(([k, v]) => <div key={k}><span className="muted">{k}</span><b>{v}</b></div>)}
        </div>
        <h2 className="sp-h">درباره</h2><p className="sp-about">{ABOUT[inst.market] ?? ""}</p>
        <h2 className="sp-h"><Link href={`${base}/ideas`}>تحلیل‌ها <Icon n="left" size={15} /></Link></h2>
        {ideas.length ? <div className="idea-grid">{ideas.map((i) => <IdeaCard key={i.id} i={i} />)}</div> : <p className="muted">هنوز تحلیلی برای این نماد منتشر نشده. <Link href={`/ideas/new?symbol=${sym}`}>اولین تحلیل را بنویسید</Link></p>}
      </div>
      <aside className="sp-side">
        <div className="sp-card"><h3>آخرین خبرها</h3>{nw.length ? nw.map((n) => <a key={n.id} href={n.link} target="_blank" rel="noopener nofollow" className="sp-news"><b>{n.title}</b><span className="muted">{n.source} · {new Date(n.published_at).toLocaleDateString("fa-IR")}</span></a>) : <p className="muted" style={{ fontSize: 13 }}>خبری با برچسب این نماد نیست.</p>}</div>
        {flags.length > 0 && <div className="sp-card"><h3>رفتار غیرعادی امروز</h3>{flags.map((f) => <p key={f.kind} className="sp-flag">{f.text}</p>)}<p className="muted" style={{ fontSize: 11, margin: 0 }}>مقایسه با ۶۰ روز گذشته؛ فقط یک مشاهده‌ی آماری است.</p></div>}
        {sim.length > 0 && <div className="sp-card"><h3>نمادهای هم‌جهت</h3>{sim.map((x) => { const i = findInstrument(x.symbol); return <Link key={x.symbol} href={`/symbols/${x.symbol}`} className="sp-sim"><SymbolIcon symbol={x.symbol} size={22} /><span>{i?.nameFa.split(" — ")[0] ?? x.symbol}</span><b className={x.r >= 0 ? "up" : "down"} dir="ltr">{x.r >= 0 ? "+" : ""}{x.r.toFixed(2)}</b></Link>; })}
          <p className="muted" style={{ fontSize: 11, margin: "6px 0 0" }}>هم‌بستگی بازده روزانه در یک سال اخیر؛ عدد منفی یعنی معمولاً خلاف هم حرکت کرده‌اند.</p></div>}
        {code && <div className="sp-card"><h3>بورس تهران</h3><Link className="btn" href={`/symbol/${code}`}>تابلو، حقیقی‌حقوقی و صورت‌های مالی</Link></div>}
      </aside>
    </div></>;
  } else if (tab === "ideas") {
    const ideas = await listIdeas({ feed: "latest", symbol: sym, limit: 30, viewer: u?.id });
    body = <>{u && <Link className="btn primary-b" href={`/ideas/new?symbol=${sym}`} style={{ marginBottom: 12 }}>+ انتشار تحلیل</Link>}
      {ideas.length ? <div className="idea-grid">{ideas.map((i) => <IdeaCard key={i.id} i={i} />)}</div> : <p className="muted">هنوز تحلیلی برای این نماد منتشر نشده.</p>}</>;
  } else if (tab === "news") {
    const nw = await news(50);
    body = nw.length ? <div className="sp-newslist">{nw.map((n) => <a key={n.id} href={n.link} target="_blank" rel="noopener nofollow" className="sp-news big"><b>{n.title}</b>{n.summary && <p>{n.summary}</p>}<span className="muted">{n.source} · {new Date(n.published_at).toLocaleString("fa-IR", { dateStyle: "medium", timeStyle: "short" })}</span></a>)}</div>
      : <p className="muted">خبری با برچسب این نماد پیدا نشد. خبرها از منابعی که در پنل مدیریت تعریف شده‌اند خوانده و خودکار برچسب می‌خورند.</p>;
  } else if (tab === "technicals") {
    // any timeframe the symbol's source serves; daily (already loaded) is the default
    const tfs = TECH_TFS.filter((t) => tfAvailable(inst, t)); const want = (await searchParams).tf as Timeframe | undefined; const tf: Timeframe = want && tfs.includes(want) ? want : "1D";
    const c = tf === "1D" ? daily : (await getSeries(sym, tf, 300).catch(() => null))?.candles ?? [];
    const osc = c.length > 40 ? oscillators(c) : [], mas = c.length > 10 ? movingAverages(c) : []; const all = summarize([...osc, ...mas]);
    const so = summarize(osc), sm = summarize(mas);
    const pick = tfs.length > 1 && <div className="sp-tfs">{tfs.map((t) => <Link key={t} href={`/symbols/${encodeURIComponent(sym)}/technicals${t === "1D" ? "" : `?tf=${t}`}`} className={t === tf ? "on" : ""} scroll={false}>{TF_FA[t]}</Link>)}</div>;
    const Table = ({ rows, title: t }: { rows: Reading[]; title: string }) => <div className="sp-card"><h3>{t}</h3><table className="t"><thead><tr><th>نام</th><th className="num">مقدار</th><th>خوانش</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.name}><td dir="ltr" style={{ textAlign: "start" }}>{r.name}</td><td className="num">{nf(r.value, 2)}</td><td className={r.vote > 0 ? "up" : r.vote < 0 ? "down" : "muted"}>{r.value == null ? "—" : r.vote > 0 ? "صعودی" : r.vote < 0 ? "نزولی" : "خنثی"}</td></tr>)}</tbody></table></div>;
    body = c.length < 40 ? <>{pick}<p className="muted">برای محاسبه‌ی اندیکاتورها در بازه‌ی {TF_FA[tf]} دیتای کافی نیست.</p></> : <>
      {pick}
      <div className="sp-gauges"><Gauge score={so.score} label={so.label} title="نوسان‌گرها" size={230} /><Gauge score={all.score} label={all.label} title="جمع‌بندی" size={300} /><Gauge score={sm.score} label={sm.label} title="میانگین‌های متحرک" size={230} /></div>
      <p className="muted" style={{ textAlign: "center", fontSize: 12 }}>بر پایه‌ی کندل {TF_FA[tf]} · صعودی {nf(all.buy, 0)} · خنثی {nf(all.neutral, 0)} · نزولی {nf(all.sell, 0)} · این خلاصه، خوانش اندیکاتورهاست و توصیه‌ی خرید یا فروش نیست.</p>
      <div className="sp-two"><Table rows={osc} title="نوسان‌گرها" /><Table rows={mas} title="میانگین‌های متحرک" /></div></>;
  } else if (tab === "seasonals") {
    const se = seasonals(c); const cell = (v: number | null, k: number) => <td key={k} className="num" style={{ background: v == null ? undefined : v >= 0 ? `rgba(8,153,129,${Math.min(0.55, Math.abs(v) / 30 + 0.08)})` : `rgba(242,54,69,${Math.min(0.55, Math.abs(v) / 30 + 0.08)})` }}>{v == null ? "" : nf(v, 1)}</td>;
    body = se.years.length < 2 ? <p className="muted">برای فصلی بودن دست‌کم دو سال دیتا لازم است.</p> : <>
      <div className="sp-card"><h3>میانگین بازده هر ماه</h3><div className="sp-bars">{se.avg.map((a, m) => { const h = a.avg == null ? 0 : Math.min(100, Math.abs(a.avg) * 4);
        return <div key={m} title={`${MONTHS[m]}: ${nf(a.avg, 1)}٪ · مثبت در ${nf(a.up, 0)}٪ سال‌ها`}><div className="sp-bar-col"><span className={a.avg != null && a.avg >= 0 ? "pos" : "neg"} style={{ height: `${h}%` }} /></div><b className={a.avg != null && a.avg >= 0 ? "up" : "down"}>{nf(a.avg, 1)}</b><span>{MONTHS[m].slice(0, 3)}</span></div>; })}</div></div>
      <div className="sp-card" style={{ overflowX: "auto" }}><h3>بازده ماهانه به تفکیک سال (٪)</h3><table className="t sp-season"><thead><tr><th>سال</th>{MONTHS.map((m) => <th key={m}>{m.slice(0, 3)}</th>)}</tr></thead>
        <tbody>{se.years.map((y) => <tr key={y.year}><td>{nf(y.year, 0).replace(/٬/g, "")}</td>{y.months.map((v, i) => cell(v, i))}</tr>)}</tbody></table></div>
      <p className="muted" style={{ fontSize: 12 }}>ماه‌های میلادی؛ رفتار گذشته تضمینی برای آینده نیست.</p></>;
  } else if (tab === "chat") {
    body = <Room room={sym} title={title} loggedIn={!!u} />;
  }

  return <div className="sp">
    <div className="sp-head">
      <SymbolIcon symbol={sym} name={inst.nameFa} market={inst.market} size={72} />
      <div className="sp-id">
        <h1>{title}</h1>
        <div className="sp-tags"><span className="sp-tk" dir="ltr">{ticker}</span><span className="muted">{MARKET_FA[inst.market]}</span></div>
        {lastC && <div className="sp-px"><b>{nf(lastC.c, inst.decimals)}</b><span className="muted sp-cur">{inst.quote === "IRT" ? "تومان" : inst.quote === "USD" ? "دلار" : inst.quote}</span>
          <span className={ch >= 0 ? "up" : "down"} dir="ltr">{ch >= 0 ? "+" : ""}{nf(ch, inst.decimals)} ({ch >= 0 ? "+" : ""}{nf(chp)}٪)</span></div>}
        {s && <div className="muted" style={{ fontSize: 12 }}>{s.freshness === "live" ? "● لحظه‌ای" : s.freshness === "eod" ? "پایان روز" : "با تأخیر"} · به‌روزرسانی {new Date(s.asOf * 1000).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tehran" })}</div>}
      </div>
      <span style={{ flex: 1 }} />
      <div className="sp-acts"><Link className="btn primary-b" href={`/chart/${sym}`}>چارت کامل</Link><WatchBtn symbol={sym} /><FollowBtn kind="symbol" target={sym} initial={following} loggedIn={!!u} /><Link className="btn" href={`/alerts?symbol=${sym}`}><Icon n="bell" size={15} /> هشدار</Link></div>
    </div>
    <nav className="sp-tabs">{TABS.map(([k, fa]) => <Link key={k} href={k ? `${base}/${k}` : base} className={tab === k ? "on" : ""}>{fa}</Link>)}
      {code && <Link href={`/symbol/${code}`}>تابلو و بنیادی</Link>}</nav>
    {body}
  </div>;
}
