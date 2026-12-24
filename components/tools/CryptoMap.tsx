"use client";
// Crypto market map: the most traded coins of the global spot market. Area = dollar value traded in 24 hours, colour = 24-hour change.
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct, fmtCompact, fmtDateTime } from "@/lib/fmt";
import Treemap, { type Cell } from "@/components/tse/Treemap";

type Coin = { base: string; ticker: string; last: number; pct: number; quoteVol: number; high: number; low: number; symbol: string | null; nameFa: string | null };
type Data = { coins: Coin[]; stats: { n: number; up: number; down: number; medianPct: number; weightedPct: number; quoteVol: number }; asOf: number };
const COUNTS = [20, 40, 80]; const SORTS = { vol: "ارزش معاملات", up: "بیشترین رشد", down: "بیشترین افت", range: "دامنه‌ی نوسان" } as const;
const range = (c: Coin) => (c.low > 0 ? ((c.high - c.low) / c.low) * 100 : 0);

export default function CryptoMap() {
  const p = usePrefs(); const router = useRouter();
  const { data, error } = useJson<Data>("/api/tools/crypto-map", 30_000);
  const [n, setN] = useState(40); const [pick, setPick] = useState<string | null>(null); const [sort, setSort] = useState<keyof typeof SORTS>("vol");
  // square-root sizing keeps the small coins readable beside Bitcoin; the order of sizes stays the same
  const [even, setEven] = useState(false);
  const usd = (v: number) => (p.digits === "fa" ? fmtCompact(v, p).replace("\u2069", " دلار\u2069") : `$${fmtCompact(v, p)}`);
  const shown = useMemo(() => (data?.coins ?? []).slice(0, n), [data, n]);
  const cells: Cell[] = shown.map((c) => ({ id: c.ticker, label: c.nameFa ?? c.base, v: even ? Math.sqrt(c.quoteVol) : c.quoteVol, pct: c.pct,
    title: `${c.nameFa ? `${c.nameFa} (${c.base})` : c.base} · ${c.last} USDT · ${c.pct >= 0 ? "+" : ""}${c.pct.toFixed(2)}% · ${Math.round(c.quoteVol / 1e6).toLocaleString("en-US")}M USDT` }));
  const rows = useMemo(() => [...shown].sort((a, b) => (sort === "vol" ? b.quoteVol - a.quoteVol : sort === "up" ? b.pct - a.pct : sort === "down" ? a.pct - b.pct : range(b) - range(a))), [shown, sort]);
  // statistics of the coins on the map, so the cards always describe what is drawn
  const s = useMemo(() => {
    const vol = shown.reduce((a, c) => a + c.quoteVol, 0); const sorted = shown.map((c) => c.pct).sort((a, b) => a - b); const m = sorted.length;
    return { n: m, up: shown.filter((c) => c.pct > 0).length, down: shown.filter((c) => c.pct < 0).length, quoteVol: vol,
      medianPct: m ? (m % 2 ? sorted[(m - 1) / 2] : (sorted[m / 2 - 1] + sorted[m / 2]) / 2) : 0, weightedPct: vol ? shown.reduce((a, c) => a + c.pct * c.quoteVol, 0) / vol : 0 };
  }, [shown]);
  const sel = shown.find((c) => c.ticker === pick);
  const pill = (on: boolean) => (on ? { background: "var(--accent)", color: "#fff" } : undefined);
  const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "");
  return (
    <>
      <h1 className="page-title">نقشه‌ی بازار رمزارز</h1>
      <p className="page-sub">پرمعامله‌ترین رمزارزهای بازار جهانی در یک نگاه. اندازه‌ی هر خانه ارزش دلاری معاملات ۲۴ ساعت گذشته است، نه ارزش بازار؛ صرافی مبدأ ارزش بازار منتشر نمی‌کند. رنگ، تغییر قیمت در ۲۴ ساعت است.</p>
      {error && !data && <div className="panel down">آمار بازار جهانی در دسترس نیست: {error}</div>}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
      {data && <>
        <div className="grid g4" style={{ marginBottom: 12 }}>
          <div className="panel stat"><div className="k">رمزارزهای مثبت / منفی</div><div className="v ltr"><span className="up">{fmtNum(s.up, p, 0)}</span> / <span className="down">{fmtNum(s.down, p, 0)}</span></div></div>
          <div className="panel stat"><div className="k">میانه‌ی تغییر ۲۴ ساعت</div><div className={`v ltr ${tone(s.medianPct)}`}>{fmtPct(s.medianPct, p)}</div></div>
          <div className="panel stat"><div className="k">تغییر با وزن ارزش معاملات</div><div className={`v ltr ${tone(s.weightedPct)}`}>{fmtPct(s.weightedPct, p)}</div></div>
          <div className="panel stat"><div className="k">ارزش معاملات {fmtNum(s.n, p, 0)} رمزارز</div><div className="v ltr">{usd(s.quoteVol)}</div></div>
        </div>
        <div className="panel" style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, flex: 1, minWidth: 180 }}>نقشه <span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>اندازه: ارزش معاملات · رنگ: تغییر ۲۴ ساعت</span></h2>
            <button className="pill" style={pill(even)} aria-pressed={even} onClick={() => setEven(!even)} title="اندازه‌ها با ریشه‌ی دوم ارزش معاملات؛ خانه‌های کوچک خواناتر می‌شوند و ترتیب اندازه‌ها عوض نمی‌شود">خانه‌های هم‌اندازه‌تر</button>
            {[...COUNTS.filter((k) => k < (data?.coins.length ?? 80)), data?.coins.length ?? 80].map((k) => <button key={k} className="pill" style={pill(n === k)} aria-pressed={n === k} onClick={() => setN(k)}>{fmtNum(k, p, 0)} رمزارز</button>)}
          </div>
          <Treemap cells={cells} height={520} onPick={(c) => { const coin = shown.find((x) => x.ticker === c.id); if (coin?.symbol) router.push(`/chart/${coin.symbol}`); else setPick(c.id); }} />
          <p className="note">{sel ? <><b className="ltr">{sel.base}</b>: قیمت <bdi>{fmtNum(sel.last, p)}</bdi> تتر، تغییر <bdi className={tone(sel.pct)}>{fmtPct(sel.pct, p)}</bdi>، بیشترین <bdi>{fmtNum(sel.high, p)}</bdi> و کمترین <bdi>{fmtNum(sel.low, p)}</bdi>، ارزش معاملات {usd(sel.quoteVol)}. </> : "روی هر خانه بزنید: رمزارزهایی که در نماگر چارت دارند به چارتشان می‌روند و جزئیات بقیه همین‌جا می‌آید. "}
            توکن‌های هم‌قیمت دلار و یورو، ارزهای رسمی، توکن‌های اهرمی، توکن‌های سهام و نسخه‌های بسته‌بندی‌شده‌ی یک رمزارز در نقشه نیستند. آخرین به‌روزرسانی: {fmtDateTime(data.asOf, p)}.</p>
        </div>
        <div className="panel scroll-x">
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, flex: 1 }}>فهرست</h2>
            {(Object.keys(SORTS) as (keyof typeof SORTS)[]).map((k) => <button key={k} className="pill" style={pill(sort === k)} aria-pressed={sort === k} onClick={() => setSort(k)}>{SORTS[k]}</button>)}
          </div>
          <table className="t">
            <thead><tr><th>رمزارز</th><th className="num">قیمت (تتر)</th><th className="num">تغییر ۲۴ ساعت</th><th className="num">بیشترین</th><th className="num">کمترین</th><th className="num">دامنه‌ی نوسان</th><th className="num">ارزش معاملات</th><th className="num">سهم از نقشه</th><th /></tr></thead>
            <tbody>{rows.map((c) => (
              <tr key={c.ticker}>
                <td><b>{c.nameFa ?? <bdi>{c.base}</bdi>}</b>{c.nameFa && <span className="muted ltr" style={{ marginInlineStart: 6, fontSize: 11 }}>{c.base}</span>}</td>
                <td className="num">{fmtNum(c.last, p)}</td><td className={`num ${tone(c.pct)}`}>{fmtPct(c.pct, p)}</td>
                <td className="num">{fmtNum(c.high, p)}</td><td className="num">{fmtNum(c.low, p)}</td><td className="num">{fmtNum(range(c), p, 2)}٪</td>
                <td className="num">{usd(c.quoteVol)}</td><td className="num">{fmtNum(s.quoteVol ? (c.quoteVol / s.quoteVol) * 100 : 0, p, 2)}٪</td>
                <td>{c.symbol && <Link href={`/chart/${c.symbol}`}>چارت</Link>}</td>
              </tr>))}</tbody>
          </table>
          <p className="note">دامنه‌ی نوسان فاصله‌ی بیشترین و کمترین قیمت ۲۴ ساعت نسبت به کمترین قیمت است. سهم از نقشه نسبت به مجموع ارزش معاملات رمزارزهای روی نقشه حساب شده است.</p>
        </div>
      </>}
    </>
  );
}
