"use client";
// Market breadth of Tehran stocks, built from our own daily archive of the board. Every chart says how much history
// it needs and stays hidden until it has it: a line drawn from three days would look like a signal and mean nothing.
import { usePrefs, useJson } from "@/lib/client/usePrefs";
import { fmtNum, fmtCompact, fmtTime } from "@/lib/fmt";
import TimeChart, { type TSeries } from "@/components/TimeChart";

type Day = { d: string; t: number; n: number; up: number; down: number; flat: number; buyQ: number | null; sellQ: number | null; value: number; netInd: number;
  above20: number | null; hi60: number | null; lo60: number | null; ad: number; mcc: number | null; sum: number | null };
type Data = { days: Day[]; first: string | null; last: string | null; dropped: number };
/** Fewer points than this and a line is not drawn. */
const MIN = 5;

export default function Breadth() {
  const p = usePrefs();
  const { data, error } = useJson<Data>("/api/tools/breadth", 5 * 60_000);
  const N = (n: number | null, d = 0) => (n == null ? "—" : fmtNum(n, p, d));
  const when = (t: number) => fmtTime(t, p, false);
  const days = data?.days ?? []; const last = days[days.length - 1]; const count = days.length;
  const pts = (f: (x: Day) => number | null) => days.flatMap((x) => { const v = f(x); return v == null ? [] : [{ t: x.t, v }]; });
  const toman = (n: number) => `${fmtCompact(n, p)} تومان`;
  /** A chart, or a line saying how many more trading days it needs. `need` is the history before its first point. */
  const chart = (title: string, need: number, series: TSeries[], fmt: (n: number) => string, o: { baseline?: number; unit?: string; note?: string } = {}) => {
    const have = Math.max(0, ...series.map((s) => s.pts.length)); const wait = Math.max(0, need + MIN - count);
    return <div className="panel"><h2>{title}</h2>
      {have >= MIN ? <TimeChart series={series} fmt={fmt} when={when} baseline={o.baseline} unit={o.unit} />
        : <p className="muted" style={{ fontSize: 12.5, lineHeight: 1.9 }}>این نمودار پس از {N(need + MIN)} روز معاملاتیِ بایگانی‌شده رسم می‌شود{wait > 0 ? <>؛ {N(wait)} روز دیگر مانده است.</> : "."}</p>}
      {o.note && <p className="note">{o.note}</p>}</div>;
  };
  return (
    <>
      <h1 className="page-title">پهنای بازار</h1>
      <p className="page-sub">چند نماد بالا رفتند و چند نماد پایین آمدند، صف‌ها چقدر بود و پول حقیقی به کدام سو رفت. پهنای بازار نشان می‌دهد حرکت شاخص را چه سهمی از نمادها همراهی کرده‌اند؛ آمار گذشته است، نه پیش‌بینی.</p>
      {error && !data && <div className="panel down">پهنای بازار در دسترس نیست: {error}</div>}
      {!data && !error && <div className="panel muted">در حال دریافت…</div>}
      {data && !last && <div className="panel"><b>هنوز روزی بایگانی نشده است.</b><p className="note">بایگانی تابلو در پایان هر روز معاملاتی یک روز اضافه می‌کند{data.dropped > 0 ? <>؛ {N(data.dropped)} روزِ موجود نمادهای کافی ندارد و در آمار نیامده است</> : null}.</p></div>}
      {data && last && <>
        <div className="panel" style={{ marginBottom: 12, fontSize: 13, lineHeight: 2 }}>
          بایگانی تابلو <b>{N(count)} روز معاملاتی</b> دارد، از <bdi>{when(days[0].t)}</bdi> تا <bdi>{when(last.t)}</bdi>.
          {count < 39 + MIN && <> خط‌هایی که به تاریخچه نیاز دارند با پر شدن بایگانی یکی‌یکی ظاهر می‌شوند.</>}
          {data.dropped > 0 && <span className="muted"> {N(data.dropped)} روز دیگر در بایگانی هست که کمتر از نیمی از نمادهای بازار را دارد و در این آمار نیامده است.</span>}
        </div>
        <div className="grid g4" style={{ marginBottom: 12 }}>
          <div className="panel stat"><div className="k">مثبت / منفی / بدون تغییر</div><div className="v"><span className="up">{N(last.up)}</span> / <span className="down">{N(last.down)}</span> / <span className="muted">{N(last.flat)}</span></div></div>
          <div className="panel stat"><div className="k">صف خرید / صف فروش</div><div className="v">{last.buyQ == null ? "—" : <><span className="up">{N(last.buyQ)}</span> / <span className="down">{N(last.sellQ)}</span></>}</div></div>
          <div className="panel stat"><div className="k">خالص خرید حقیقی</div><div className={`v ${last.netInd > 0 ? "up" : last.netInd < 0 ? "down" : ""}`}>{last.netInd < 0 ? "−" : ""}{toman(Math.abs(last.netInd))}</div></div>
          <div className="panel stat"><div className="k">ارزش معاملات</div><div className="v">{toman(last.value)}</div></div>
        </div>
        <div className="grid g2">
          {chart("خط صعود و نزول (A/D)", 0, [{ key: "ad", fa: "جمع انباشته‌ی (مثبت − منفی)", color: "var(--accent)", pts: pts((x) => x.ad), bold: true }], (n) => fmtNum(n, p, 0),
            { note: "هر روز شمار نمادهای مثبت منهای منفی به جمع قبلی اضافه می‌شود. مقدار خط به روز شروع بایگانی بستگی دارد؛ جهت آن خوانده می‌شود، نه عددش." })}
          {chart("نمادهای مثبت و منفی", 0, [{ key: "up", fa: "مثبت", color: "var(--up)", pts: pts((x) => x.up), bars: true }, { key: "dn", fa: "منفی", color: "var(--down)", pts: pts((x) => -x.down), bars: true }], (n) => fmtNum(Math.abs(n), p, 0), { baseline: 0 })}
          {chart("نوسان‌نمای مک‌کللان", 38, [{ key: "mcc", fa: "میانگین نمایی ۱۹ روزه − ۳۹ روزه", color: "#9c27b0", pts: pts((x) => x.mcc), bold: true }], (n) => fmtNum(n, p, 1),
            { baseline: 0, note: "اختلاف دو میانگین نمایی از خالص نمادهای مثبت، به نسبت هزار نمادِ تغییرکرده. بالای صفر یعنی پهنای بازار در هفته‌های اخیر بهتر از دو ماه اخیر بوده است." })}
          {chart("شاخص جمع‌شونده‌ی مک‌کللان", 38, [{ key: "sum", fa: "جمع انباشته‌ی نوسان‌نما", color: "#ff9800", pts: pts((x) => x.sum), bold: true }], (n) => fmtNum(n, p, 0), { baseline: 0 })}
          {chart("درصد نمادهای بالای میانگین ۲۰ روزه", 19, [{ key: "a20", fa: "بالای میانگین ۲۰ روزه", color: "#26a69a", pts: pts((x) => x.above20), bold: true }], (n) => fmtNum(n, p, 1),
            { baseline: 50, unit: "٪", note: "قیمت پایانی تعدیل‌شده (سود نقدی و افزایش سرمایه افت به حساب نمی‌آید). فقط نمادهایی شمرده می‌شوند که ۲۰ روز معاملاتی در بایگانی دارند." })}
          {chart("سقف و کف ۶۰ روزه", 60, [{ key: "hi", fa: "سقف تازه", color: "var(--up)", pts: pts((x) => x.hi60), bars: true }, { key: "lo", fa: "کف تازه", color: "var(--down)", pts: pts((x) => (x.lo60 == null ? null : -x.lo60)), bars: true }], (n) => fmtNum(Math.abs(n), p, 0),
            { baseline: 0, note: "شمار نمادهایی که قیمت پایانی تعدیل‌شده‌شان از همه‌ی ۶۰ روز معاملاتی پیش بالاتر یا پایین‌تر بسته شده است." })}
          {chart("صف خرید و صف فروش", 0, [{ key: "bq", fa: "صف خرید", color: "var(--up)", pts: pts((x) => x.buyQ), bold: true }, { key: "sq", fa: "صف فروش", color: "var(--down)", pts: pts((x) => x.sellQ), bold: true }], (n) => fmtNum(n, p, 0),
            { note: "صف‌ها فقط از روزی که جمع‌آور تابلو را زنده ثبت کرده موجودند؛ روزهای پرشده از تاریخچه‌ی بورس صف ندارند." })}
          {chart("خالص خرید حقیقی (میلیارد تومان)", 0, [{ key: "ni", fa: "خرید حقیقی − فروش حقیقی", color: "var(--accent)", pts: pts((x) => x.netInd / 1e9), bars: true }], (n) => fmtNum(n, p, 0), { baseline: 0 })}
        </div>
        <div className="panel scroll-x" style={{ marginTop: 12 }}>
          <h2>روزهای اخیر</h2>
          <table className="t">
            <thead><tr><th>روز</th><th className="num">نمادها</th><th className="num">مثبت</th><th className="num">منفی</th><th className="num">سهم مثبت</th><th className="num">صف خرید</th><th className="num">صف فروش</th><th className="num">بالای میانگین ۲۰</th><th className="num">سقف ۶۰</th><th className="num">کف ۶۰</th><th className="num">خالص حقیقی</th><th className="num">ارزش معاملات</th></tr></thead>
            <tbody>{[...days].reverse().slice(0, 30).map((x) => (
              <tr key={x.d}><td><bdi>{when(x.t)}</bdi></td><td className="num">{N(x.n)}</td><td className="num up">{N(x.up)}</td><td className="num down">{N(x.down)}</td>
                <td className={`num ${x.up > x.down ? "up" : x.up < x.down ? "down" : ""}`}>{x.n ? `${fmtNum((x.up / x.n) * 100, p, 1)}٪` : "—"}</td>
                <td className="num">{N(x.buyQ)}</td><td className="num">{N(x.sellQ)}</td><td className="num">{x.above20 == null ? "—" : `${fmtNum(x.above20, p, 1)}٪`}</td><td className="num">{N(x.hi60)}</td><td className="num">{N(x.lo60)}</td>
                <td className={`num ${x.netInd > 0 ? "up" : x.netInd < 0 ? "down" : ""}`}>{x.netInd < 0 ? "−" : ""}{fmtCompact(Math.abs(x.netInd), p)}</td><td className="num">{fmtCompact(x.value, p)}</td></tr>))}</tbody>
          </table>
          <p className="note">مبالغ به تومان. نمادی شمرده می‌شود که در آن روز معامله شده یا در صف بوده است. مثبت و منفی نسبت به قیمت پایانی روز قبل (قیمت مرجع تعدیل‌شده‌ی بورس) سنجیده می‌شود.</p>
        </div>
      </>}
    </>
  );
}
