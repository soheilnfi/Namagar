"use client";
// Position-size calculator: units that fit between entry and stop for a chosen loss. Used on its own page and from a long/short drawing on the chart.
import { useMemo, useState } from "react";
import { usePrefs } from "@/lib/client/usePrefs";
import { fmtNum, fmtPct } from "@/lib/fmt";
import { breakevenWinRate, positionSize } from "@/lib/risk/position";

const FEES = { tse: { fa: "سهام بورس تهران", in: 0.3712, out: 0.88 }, crypto: { fa: "رمزارز", in: 0.1, out: 0.1 }, none: { fa: "بدون کارمزد", in: 0, out: 0 } } as const;
type Init = { entry?: number; stop?: number; target?: number; market?: "tse" | "crypto"; unit?: string };
const num = (s: string) => Number(s.replace(/[٬,]/g, "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace("٫", "."));

/** A price read off the chart carries float noise: six significant digits are plenty for an input. */
const px = (n?: number) => (n && n > 0 ? String(+n.toPrecision(6)) : "");
export default function PositionSize({ init, compact }: { init?: Init; compact?: boolean }) {
  const p = usePrefs(); const mk = init?.market ?? "crypto";
  const [f, setF] = useState({ balance: "100000000", risk: "1", entry: px(init?.entry), stop: px(init?.stop), target: px(init?.target), feeIn: String(FEES[mk].in), feeOut: String(FEES[mk].out), lev: "1", lot: mk === "tse" ? "1" : "" });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const r = useMemo(() => positionSize({ balance: num(f.balance), riskPct: num(f.risk), entry: num(f.entry), stop: num(f.stop), target: num(f.target) || undefined, feeInPct: num(f.feeIn) || 0, feeOutPct: num(f.feeOut) || 0, leverage: num(f.lev) || 1, lot: num(f.lot) || 0 }), [f]);
  const N = (n: number, d?: number) => fmtNum(n, p, d); const unit = init?.unit ?? "";
  const field = (k: keyof typeof f, label: string, hint?: string) => <label className="field"><span>{label}</span><input inputMode="decimal" dir="ltr" value={f[k]} onChange={set(k)} placeholder={hint} /></label>;
  return (
    <div className={compact ? "" : "grid g2"}>
      <div className={compact ? "" : "panel"}>
        {!compact && <h2>ورودی‌ها</h2>}
        <div className="ps-grid">
          {field("balance", `موجودی حساب${unit ? ` (${unit})` : ""}`)}{field("risk", "ریسک هر معامله (٪ از موجودی)")}
          {field("entry", "قیمت ورود")}{field("stop", "حد ضرر")}{field("target", "هدف (اختیاری)")}{field("lev", "اهرم (۱ = بدون اهرم)")}
          {field("feeIn", "کارمزد ورود (٪)")}{field("feeOut", "کارمزد خروج (٪)")}{field("lot", "کوچک‌ترین واحد قابل معامله", "هر مقدار")}
        </div>
        <div className="segbar" style={{ marginTop: 4 }}>{(Object.keys(FEES) as (keyof typeof FEES)[]).map((k) => <button key={k} className={num(f.feeIn) === FEES[k].in && num(f.feeOut) === FEES[k].out ? "on" : ""} onClick={() => setF({ ...f, feeIn: String(FEES[k].in), feeOut: String(FEES[k].out) })}>{FEES[k].fa}</button>)}</div>
        <p className="note">کارمزدها پیش‌فرض‌های رایج‌اند؛ عدد کارگزاری یا صرافی خودتان را بگذارید.</p>
      </div>
      <div className={compact ? "" : "panel"} style={compact ? { marginTop: 14 } : undefined}>
        {!compact && <h2>نتیجه</h2>}
        {"error" in r ? <p className="muted">{r.error}</p> : <>
          <div className="stats-grid">
            <div className="stat"><span>حجم معامله</span><b className="ltr">{N(r.qty, r.qty >= 100 ? 0 : 4)}</b></div>
            <div className="stat"><span>ارزش موقعیت</span><b className="ltr">{N(r.value, 0)}</b></div>
            <div className="stat"><span>زیان در حد ضرر</span><b className="ltr down">{N(r.loss, 0)} ({N(r.lossPct, 2)}٪)</b></div>
            {r.profit != null && <div className="stat"><span>سود در هدف</span><b className="ltr up">{N(r.profit, 0)}</b></div>}
            {r.rr != null && <div className="stat"><span>نسبت سود به زیان</span><b className="ltr">{N(r.rr, 2)}</b></div>}
            <div className="stat"><span>سهم از موجودی</span><b className="ltr">{N(r.exposure * 100, 1)}٪</b></div>
            {num(f.lev) > 1 && <div className="stat"><span>وثیقه‌ی لازم</span><b className="ltr">{N(r.margin, 0)}</b></div>}
            <div className="stat"><span>قیمت سربه‌سر</span><b className="ltr">{N(r.breakeven)}</b></div>
          </div>
          <p className="note">موقعیت {r.side === "long" ? "خرید" : "فروش"} · فاصله‌ی حد ضرر {fmtPct(r.stopPct, p)}{r.targetPct != null ? ` · فاصله‌ی هدف ${fmtPct(r.targetPct, p)}` : ""} · زیان هر واحد با کارمزد: {N(r.perUnit)}.
            {r.rr != null && r.rr > 0 && <> با این نسبت، برای سربه‌سر شدن باید دست‌کم {N(breakevenWinRate(r.rr), 0)}٪ معامله‌ها به هدف برسند.</>}
            {r.capped && <b className="down"> موجودی{num(f.lev) > 1 ? " با این اهرم" : ""} برای حجم کامل کافی نیست؛ حجم به سقف موجودی محدود شد و زیان واقعی کمتر از ریسک انتخابی است.</b>}</p>
        </>}
        <p className="note">این ماشین‌حساب فقط حساب می‌کند؛ حد ضرر، هدف و درصد ریسک را خودتان انتخاب می‌کنید. اگر قیمت از روی حد ضرر بپرد (شکاف قیمتی یا صف فروش) زیان بیشتر می‌شود.</p>
      </div>
    </div>
  );
}
