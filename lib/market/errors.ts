// Why a price could not be loaded, in words a visitor understands. The technical cause goes to the log and the admin
// status page, never to the page: it is in English and names our providers.
type E = { name?: string; message?: string } | null | undefined;
export type Why = "down" | "refused" | "empty" | "timeframe" | "unknown" | "other";
export function whyOf(e: unknown): Why {
  const x = e as E; const m = x?.message ?? "";
  if (/\b(403|418|429|451)\b/.test(m)) return "refused";
  if (x?.name === "TimeoutError" || x?.name === "AbortError" || x?.name === "TypeError" || /timeout|aborted|fetch failed|ECONN|ENOTFOUND|\b5\d\d\b/i.test(m)) return "down";
  if (/^empty$|no candles|no price/i.test(m)) return "empty";
  return "other";
}
const local = () => process.env.NODE_ENV === "development";
/** `exchange`: the data comes from the Tehran exchange, whose servers answer only inside Iran. */
export function whyFa(w: Why, exchange = false): string {
  switch (w) {
    case "down": return exchange
      ? `سایت بورس تهران به سرور نماگر جواب نداد.${local() ? " این سایت فقط به اتصال داخل ایران جواب می‌دهد؛ اگر روی این سیستم VPN روشن است، خاموشش کنید." : " معمولاً این قطعی کوتاه است."}`
      : "ارتباط سرور نماگر با مرجع قیمت این نماد قطع شده است. معمولاً کوتاه است.";
    case "refused": return "مرجع قیمت این نماد فعلاً درخواست‌های ما را نمی‌پذیرد. چند دقیقه‌ی دیگر دوباره امتحان می‌شود.";
    case "empty": return "برای این نماد در این تایم‌فریم هنوز معامله‌ای ثبت نشده است.";
    case "timeframe": return "این نماد در این تایم‌فریم دیتا ندارد. تایم‌فریم روزانه را انتخاب کنید.";
    case "unknown": return "این نماد پیدا نشد. شاید حذف شده یا اسمش عوض شده باشد.";
    default: return "دیتای این نماد ناقص یا نامعتبر رسید و نمایش داده نشد.";
  }
}
/** A failure with a readable message; what really happened is in `cause`. */
export class DataError extends Error {
  constructor(readonly why: Why, exchange = false, cause?: string) { super(whyFa(why, exchange), { cause }); this.name = "DataError"; }
}
/** Persian reason for anything thrown while loading exchange data. */
export const exchangeWhy = (e: unknown) => (e instanceof DataError ? e.message : (console.error("exchange data:", (e as Error)?.message), whyFa(whyOf(e), true)));
