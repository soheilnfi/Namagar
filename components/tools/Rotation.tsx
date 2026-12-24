"use client";
// Relative rotation graph: each member's strength against a benchmark (across) and whether that strength is growing
// (up), with a tail of its last readings. Formula: lib/market/rrg.ts, repeated in words at the foot of the page.
import { useState } from "react";
import Link from "next/link";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtCompact, fmtTime } from "@/lib/fmt";
import Select from "@/components/ui/Select";
import { QUADRANT_FA, type Quadrant, type RrgPoint } from "@/lib/market/rrg";

type Item = { key: string; fa: string; link: string | null; have: number; n?: number; value?: number; tail: RrgPoint[]; quadrant: Quadrant | null };
type Data = { universe: "sectors" | "assets"; preset: string; params: { fast: number; slow: number; mom: number }; need: number; tail: number; have: number; from: string | null; dropped?: number; asOf: number | null;
  unit?: "irt" | "own"; failed?: string[]; bench: { key: string; fa: string }; benches?: { key: string; fa: string }[]; items: Item[] };
const Q_COLOR: Record<Quadrant, string> = { leading: "#089981", weakening: "#f59e0b", lagging: "#f23645", improving: "#2962ff" };
const PRESETS: [string, string][] = [["short", "کوتاه"], ["mid", "میانه"], ["long", "بلند"]];
const W = 720, H = 460, PAD = { l: 44, r: 14, t: 14, b: 30 };

export default function Rotation() {
  const p = usePrefs();
  const [universe, setUniverse] = useState<"sectors" | "assets">("assets"); const [preset, setPreset] = useState("mid"); const [bench, setBench] = useState("USDIRT"); const [unit, setUnit] = useState<"irt" | "own">("irt");
  const [hot, setHot] = useState<string | null>(null); const [all, setAll] = useState(false);
  const url = `/api/tools/rotation?universe=${universe}&preset=${preset}${universe === "assets" ? `&bench=${bench}&unit=${unit}` : ""}`;
  const { data: raw, error } = useJson<Data>(url, 5 * 60_000);
  const data = raw?.universe === universe && raw.preset === preset ? raw : null; // the previous answer is not shown under the new switches
  const N = (n: number, d = 2) => fmtNum(n, p, d);
  const drawn = (data?.items ?? []).filter((i) => i.tail.length);
  // thirty sectors on one plane are unreadable: the most traded dozen first, the rest on request
  const shown = universe === "sectors" && !all ? drawn.slice(0, 12) : drawn;
  const ptsAll = shown.flatMap((i) => i.tail);
  const dx = Math.max(0.5, ...ptsAll.map((q) => Math.abs(q.ratio - 100))) * 1.15, dy = Math.max(0.5, ...ptsAll.map((q) => Math.abs(q.momentum - 100))) * 1.15;
  const X = (v: number) => PAD.l + ((v - (100 - dx)) / (2 * dx)) * (W - PAD.l - PAD.r), Y = (v: number) => PAD.t + (1 - (v - (100 - dy)) / (2 * dy)) * (H - PAD.t - PAD.b);
  const cx = X(100), cy = Y(100); const ticks = (d: number) => [-0.8, -0.4, 0.4, 0.8].map((k) => 100 + k * d);
  const quads: [Quadrant, number, number, number, number, "start" | "end", number][] = [["improving", PAD.l, PAD.t, cx - PAD.l, cy - PAD.t, "start", PAD.t + 16], ["leading", cx, PAD.t, W - PAD.r - cx, cy - PAD.t, "end", PAD.t + 16],
    ["lagging", PAD.l, cy, cx - PAD.l, H - PAD.b - cy, "start", H - PAD.b - 8], ["weakening", cx, cy, W - PAD.r - cx, H - PAD.b - cy, "end", H - PAD.b - 8]];
  const seg = (on: boolean, fa: string, f: () => void, k: string) => <button key={k} className={on ? "on" : ""} onClick={f}>{fa}</button>;
  return (
    <>
      <h1 className="page-title">چرخش نسبی</h1>
      <p className="page-sub">هر نقطه نشان می‌دهد یک صنعت یا دارایی در برابر مبنا قوی‌تر شده یا ضعیف‌تر، و این برتری رو به افزایش است یا کاهش. دنباله‌ی هر نقطه مسیر چند روز اخیر آن است. توصیف گذشته است؛ از آن نمی‌شود ادامه‌ی مسیر را نتیجه گرفت.</p>
      <div className="tabs-row" style={{ gap: 10, paddingBottom: 10 }}>
        <span className="segbar">{seg(universe === "assets", "دارایی‌ها", () => setUniverse("assets"), "a")}{seg(universe === "sectors", "صنایع بورس", () => setUniverse("sectors"), "s")}</span>
        <span className="segbar" title="طول میانگین‌ها">{PRESETS.map(([k, fa]) => seg(preset === k, fa, () => setPreset(k), k))}</span>
        {universe === "assets" && <>
          <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 13 }}><span className="muted">مبنا</span>
            <Select className="inp" value={bench} onChange={(e) => setBench(e.target.value)}>{(raw?.benches ?? [{ key: "USDIRT", fa: "دلار آزاد" }]).map((b) => <option key={b.key} value={b.key}>{b.fa}</option>)}</Select></label>
          <span className="segbar" title="دارایی‌های دلاری به تومان تبدیل شوند یا نه">{seg(unit === "irt", "همه به تومان", () => setUnit("irt"), "i")}{seg(unit === "own", "ارز خودِ دارایی", () => setUnit("own"), "o")}</span>
        </>}
      </div>
      {error && !data && <div className="panel down">داده در دسترس نیست: {error}</div>}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
      {data && !drawn.length && <div className="panel" style={{ lineHeight: 2 }}>
        <b>تاریخچه برای این نمودار کافی نیست.</b>
        <p style={{ margin: "6px 0 0", fontSize: 13 }}>این بازه به <b>{N(data.need, 0)} روز معاملاتی</b> تاریخچه‌ی مشترک با مبنا نیاز دارد و اکنون <b>{N(data.have, 0)} روز</b> موجود است{data.from ? <> (از <bdi>{fmtTime(Date.parse(`${data.from}T00:00:00Z`) / 1000, p, false)}</bdi>)</> : null}.
          {data.universe === "sectors" && <> شاخص صنایع از بایگانی روزانه‌ی تابلو ساخته می‌شود و هر روز معاملاتی یک روز به آن اضافه می‌کند{data.need > data.have ? <>؛ {N(data.need - data.have, 0)} روز دیگر مانده است</> : null}.{data.dropped ? <> {N(data.dropped, 0)} روزِ دیگرِ بایگانی نمادهای کافی ندارد و کنار گذاشته شده است.</> : null}</>}</p>
      </div>}
      {data && drawn.length > 0 && <>
        {data.universe === "assets" && data.unit !== unit && <p className="note" style={{ marginTop: 0 }}>نرخ دلار آزاد در دسترس نبود؛ هر دارایی با ارز خودش سنجیده شده است.</p>}
        {!!data.failed?.length && <p className="note" style={{ marginTop: 0 }}>قیمت این دارایی‌ها دریافت نشد: {data.failed.join("، ")}.</p>}
        <div className="panel" style={{ padding: 10 }}>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", direction: "ltr", display: "block", fontFamily: "inherit" }} role="img" aria-label={`چرخش نسبی در برابر ${data.bench.fa}`} onMouseLeave={() => setHot(null)}>
            {quads.map(([q, x, y, w, h, anchor, ty]) => <g key={q}><rect x={x} y={y} width={w} height={h} fill={Q_COLOR[q]} opacity={0.06} />
              <text x={anchor === "start" ? x + 8 : x + w - 8} y={ty} fontSize="12.5" fontWeight="700" fill={Q_COLOR[q]} textAnchor={anchor} opacity={0.9}>{QUADRANT_FA[q]}</text></g>)}
            <line x1={cx} x2={cx} y1={PAD.t} y2={H - PAD.b} stroke="var(--muted)" strokeWidth={0.8} opacity={0.6} /><line x1={PAD.l} x2={W - PAD.r} y1={cy} y2={cy} stroke="var(--muted)" strokeWidth={0.8} opacity={0.6} />
            {[100, ...ticks(dx)].map((v) => <text key={`x${v}`} x={X(v)} y={H - PAD.b + 15} fontSize="10.5" fill="var(--muted)" textAnchor="middle">{N(v, dx < 3 ? 1 : 0)}</text>)}
            {[100, ...ticks(dy)].map((v) => <text key={`y${v}`} x={PAD.l - 6} y={Y(v) + 3.5} fontSize="10.5" fill="var(--muted)" textAnchor="end">{N(v, dy < 3 ? 1 : 0)}</text>)}
            <text x={W - PAD.r} y={H - 3} fontSize="11" fill="var(--muted)" textAnchor="end">قدرت نسبی →</text><text x={PAD.l + 4} y={PAD.t + 34} fontSize="11" fill="var(--muted)" textAnchor="start">↑ شتاب</text>
            {shown.map((i) => { const c = Q_COLOR[i.quadrant!]; const head = i.tail[i.tail.length - 1]; const dim = hot && hot !== i.key; const hx = X(head.ratio), hy = Y(head.momentum); const left = hx > W - 110;
              return <g key={i.key} opacity={dim ? 0.18 : 1} onMouseEnter={() => setHot(i.key)} style={{ cursor: "default", transition: "opacity .15s" }}>
                <polyline fill="none" stroke={c} strokeWidth={hot === i.key ? 2.2 : 1.4} strokeLinejoin="round" strokeLinecap="round" opacity={0.75} points={i.tail.map((q) => `${X(q.ratio).toFixed(1)},${Y(q.momentum).toFixed(1)}`).join(" ")} />
                {i.tail.slice(0, -1).map((q, k) => <circle key={k} cx={X(q.ratio)} cy={Y(q.momentum)} r={1.8} fill={c} opacity={0.35 + (0.5 * k) / i.tail.length} />)}
                <circle cx={hx} cy={hy} r={hot === i.key ? 6 : 4.5} fill={c} stroke="var(--panel)" strokeWidth={1.5} />
                <text x={hx + (left ? -9 : 9)} y={hy + 4} fontSize="11.5" fontWeight={hot === i.key ? 800 : 500} fill="var(--text)" textAnchor={left ? "end" : "start"} style={{ paintOrder: "stroke", stroke: "var(--panel)", strokeWidth: 3 }}>{i.fa}</text>
              </g>; })}
          </svg>
          <p className="note" style={{ margin: "6px 6px 2px" }}>مبنا: <b>{data.bench.fa}</b> · هر دنباله {N(Math.min(data.tail, Math.max(...shown.map((i) => i.tail.length))), 0)} روز معاملاتی اخیر{data.asOf ? <> تا <bdi>{fmtTime(data.asOf, p, false)}</bdi></> : null}
            {universe === "sectors" && drawn.length > 12 && <> · <button className="linkish" onClick={() => setAll(!all)}>{all ? "فقط دوازده صنعت پرمعامله" : `نمایش هر ${N(drawn.length, 0)} صنعت`}</button></>}</p>
        </div>
        <div className="panel scroll-x" style={{ marginTop: 12 }}>
          <table className="t">
            <thead><tr><th>{universe === "sectors" ? "صنعت" : "دارایی"}</th><th>وضعیت</th><th className="num">قدرت نسبی</th><th className="num">شتاب</th><th className="num">تغییر قدرت در دنباله</th>{universe === "sectors" && <><th className="num">نمادها</th><th className="num">ارزش معاملات</th></>}</tr></thead>
            <tbody>{(data.items).map((i) => { const head = i.tail[i.tail.length - 1]; const d = head ? head.ratio - i.tail[0].ratio : null;
              return <tr key={i.key} style={{ background: hot === i.key ? "var(--hover)" : undefined }} onMouseEnter={() => setHot(i.tail.length ? i.key : null)} onMouseLeave={() => setHot(null)}>
                <td>{i.link ? <Link href={i.link}>{i.fa}</Link> : i.fa}</td>
                <td>{i.quadrant ? <span style={{ color: Q_COLOR[i.quadrant], fontWeight: 700 }}>{QUADRANT_FA[i.quadrant]}</span> : <span className="muted" title={`${N(i.have, 0)} روز از ${N(data.need, 0)} روز لازم`}>تاریخچه کافی نیست</span>}</td>
                <td className="num">{head ? N(head.ratio) : "—"}</td><td className="num">{head ? N(head.momentum) : "—"}</td>
                <td className={`num ${d == null ? "" : d > 0 ? "up" : d < 0 ? "down" : ""}`}>{d == null ? "—" : `${d > 0 ? "+" : d < 0 ? "−" : ""}${N(Math.abs(d))}`}</td>
                {universe === "sectors" && <><td className="num">{N(i.n ?? 0, 0)}</td><td className="num">{fmtCompact(i.value ?? 0, p)}</td></>}
              </tr>; })}</tbody>
          </table>
        </div>
      </>}
      <div className="panel" style={{ marginTop: 12, fontSize: 12.5, lineHeight: 2.1 }}>
        <h2>این اعداد چطور حساب می‌شوند</h2>
        <p style={{ margin: 0 }}>قیمت نسبی = قیمت عضو ÷ قیمت مبنا، فقط در روزهایی که هر دو قیمت دارند. <b>قدرت نسبی</b> = ۱۰۰ × (میانگین {N(data?.params.fast ?? 10, 0)} روز اخیرِ قیمت نسبی ÷ میانگین {N(data?.params.slow ?? 30, 0)} روز اخیر).
          <b> شتاب</b> = ۱۰۰ × (قدرت نسبی امروز ÷ قدرت نسبی {N(data?.params.mom ?? 10, 0)} روز پیش). عدد ۱۰۰ یعنی هم‌پای مبنا.</p>
        <p style={{ margin: "6px 0 0" }}><b style={{ color: Q_COLOR.leading }}>پیشرو</b>: قوی‌تر از مبنا و برتری رو به افزایش. <b style={{ color: Q_COLOR.weakening }}>رو به ضعف</b>: هنوز قوی‌تر، ولی برتری کم می‌شود. <b style={{ color: Q_COLOR.lagging }}>عقب‌مانده</b>: ضعیف‌تر از مبنا و فاصله بیشتر می‌شود. <b style={{ color: Q_COLOR.improving }}>رو به بهبود</b>: هنوز ضعیف‌تر، ولی فاصله کم می‌شود.</p>
        <p className="note">این فرمولِ خود نماگر است و با «RRG» نرم‌افزارهای دیگر یکی نیست، پس اعدادش با آن‌ها برابر نمی‌شود. شاخص هر صنعت از تغییر روزانه‌ی نمادهایش به وزن ارزش بازار ساخته می‌شود و مبنای آن کل نمادهای بایگانی‌شده است، نه شاخص کل رسمی. {universe === "assets" && "در حالت «همه به تومان» دارایی‌های دلاری با دلار آزاد همان روز تبدیل می‌شوند."}</p>
      </div>
    </>
  );
}
