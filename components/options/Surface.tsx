"use client";
// Implied-volatility surface as a heat table: strikes down, expiries across. One hue, darker = higher volatility.
import type { Surface as S } from "@/lib/options/surface";

export default function Surface({ s, spot, exp, onPick, num, pct, date }: {
  s: S; spot: number; /** the expiry shown in the chain, highlighted */ exp: string; onPick: (exp: string) => void;
  num: (n: number) => string; /** 0.42 → "۴۲٫۰٪" */ pct: (n: number) => string; date: (jalali: string) => string;
}) {
  if (s.n < 2) return <div className="muted" style={{ padding: 30, textAlign: "center" }}>برای این دارایی پایه قرارداد قابل‌قیمت‌گذاری کافی نیست.</div>;
  const span = s.max - s.min || 1;
  // 12%–78% of the accent colour: the lowest cell stays visibly tinted and text stays readable on the highest
  const bg = (iv: number) => `color-mix(in srgb, var(--accent) ${Math.round(12 + 66 * ((iv - s.min) / span))}%, transparent)`;
  const atmRow = s.strikes.reduce((b, k, i) => (Math.abs(k - spot) < Math.abs(s.strikes[b] - spot) ? i : b), 0);
  const th = { position: "sticky" as const, insetInlineStart: 0, background: "var(--panel)", zIndex: 1 };
  return (
    <div className="scroll-x">
      <table className="t" style={{ borderCollapse: "separate", borderSpacing: 2 }}>
        <thead><tr>
          <th style={th}>قیمت اعمال</th><th className="num">فاصله از پایه</th>
          {s.expiries.map((e) => <th key={e.exp} className="num" style={{ cursor: "pointer", color: e.exp === exp ? "var(--accent)" : undefined }} onClick={() => onPick(e.exp)} title="نمایش این سررسید در زنجیره">
            <bdi>{date(e.exp)}</bdi><div className="muted" style={{ fontSize: 10, fontWeight: 400 }}>{num(e.days)} روز</div></th>)}
        </tr></thead>
        <tbody>
          {s.strikes.map((k, i) => (
            <tr key={k}>
              <td className="num" style={{ ...th, fontWeight: i === atmRow ? 800 : 400 }}>{num(k)}{i === atmRow && <span className="chip" title="نزدیک‌ترین قیمت اعمال به قیمت پایه">سر به سر</span>}</td>
              <td className={`num ${k > spot ? "up" : k < spot ? "down" : ""}`}>{pct(k / spot - 1)}</td>
              {s.cells[i].map((c, j) => c
                ? <td key={j} className="num" onClick={() => onPick(s.expiries[j].exp)} title={`${c.kind === "call" ? "کال" : "پوت"} · قیمت ${num(c.price)}${c.quoted ? " (میانه‌ی سفارش‌ها؛ امروز معامله نشده)" : ""}`}
                    style={{ background: bg(c.iv), color: "var(--strong)", borderRadius: 4, cursor: "pointer", fontStyle: c.quoted ? "italic" : undefined, opacity: c.quoted ? 0.8 : 1, minWidth: 64 }}>{pct(c.iv)}{c.quoted && <span aria-hidden> *</span>}</td>
                : <td key={j} className="num muted" style={{ minWidth: 64 }}>—</td>)}
            </tr>))}
        </tbody>
        <tfoot>
          <tr><th style={th}>نوسان سر به سر</th><td />{s.expiries.map((e) => <td key={e.exp} className="num" style={{ fontWeight: 700 }}>{e.atm == null ? "—" : pct(e.atm)}</td>)}</tr>
          <tr><th style={th}>شیب (۹۰٪ منهای ۱۱۰٪)</th><td />{s.expiries.map((e) => <td key={e.exp} className={`num ${e.skew == null ? "muted" : ""}`}>{e.skew == null ? "—" : `${e.skew > 0 ? "+" : e.skew < 0 ? "−" : ""}${pct(Math.abs(e.skew))}`}</td>)}</tr>
        </tfoot>
      </table>
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, marginTop: 10 }} className="muted">
        <span>{pct(s.min)}</span>
        <span aria-hidden style={{ flex: "0 0 160px", height: 8, borderRadius: 4, background: "linear-gradient(to left, color-mix(in srgb, var(--accent) 12%, transparent), color-mix(in srgb, var(--accent) 78%, transparent))" }} />
        <span>{pct(s.max)}</span>
        <span>· ستاره: قیمت از میانه‌ی سفارش‌ها، چون قرارداد امروز معامله نشده است</span>
      </div>
    </div>
  );
}
