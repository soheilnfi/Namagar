// Ready-made scripts and the built-in reference shown next to the editor.
export const EXAMPLES: { id: string; name: string; code: string }[] = [
  { id: "ma-cross", name: "تقاطع دو میانگین (استراتژی)", code: `// ورود وقتی میانگین کوتاه از بلند بالاتر می‌رود، خروج در تقاطع رو به پایین
سریع = input(10, "میانگین کوتاه", 2, 100)
کند = input(30, "میانگین بلند", 5, 300)
م۱ = sma(close, سریع)
م۲ = sma(close, کند)
plot(م۱, "کوتاه", "#2962ff")
plot(م۲, "بلند", "#ff9800")
if crossover(م۱, م۲)
    buy("ورود")
if crossunder(م۱, م۲)
    exit("خروج")
` },
  { id: "rsi-revert", name: "بازگشت RSI (استراتژی)", code: `n = input(14, "دوره RSI", 2, 50)
پایین = input(30, "اشباع فروش", 5, 50)
بالا = input(70, "اشباع خرید", 50, 95)
r = rsi(close, n)
plot(r, "RSI", "#7e57c2")
hline(پایین, "۳۰")
hline(بالا, "۷۰")
if crossover(r, پایین)
    buy("RSI")
if crossunder(r, بالا)
    exit()
` },
  { id: "breakout", name: "شکست سقف ۲۰ روزه با حد ضرر ATR", code: `n = input(20, "دوره سقف", 5, 200)
k = input(2, "ضریب ATR", 0.5, 6)
سقف = highest(high, n)[1]
نوسان = atr(14)   // توابع سری زمانی را بیرون از if حساب کنید تا هر کندل به‌روز شوند
var حد = na
if close > سقف and na(حد)
    buy("شکست")
    حد := close - k * نوسان
if close < nz(حد, 0)
    exit("حد ضرر")
    حد := na
plot(سقف, "سقف " + str(n, 0), "#089981")
plot(حد, "حد ضرر", "#f23645")
` },
  { id: "bb", name: "باند بولینگر (اندیکاتور)", code: `n = input(20, "دوره", 5, 200)
m = input(2, "ضریب", 0.5, 4)
plot(sma(close, n), "میانه", "#2962ff")
plot(bb_upper(close, n, m), "بالا", "#787b86")
plot(bb_lower(close, n, m), "پایین", "#787b86")
alert(close > bb_upper(close, n, m), "قیمت بالای باند بولینگر بسته شد")
` },
  { id: "macd", name: "مکدی (اندیکاتور)", code: `plot(macd(close, 12, 26), "MACD", "#2962ff")
plot(macd_signal(close, 12, 26, 9), "سیگنال", "#ff6d00")
plot(macd_hist(close, 12, 26, 9), "هیستوگرام", "#787b86")
hline(0)
` },
  { id: "dollar", name: "قیمت به دلار (نماد دیگر)", code: `// قیمت نماد تومانی تقسیم بر دلار آزاد همان روز
دلار = security("USDIRT")
plot(close / دلار, "قیمت دلاری", "#ff9800")
` },
];

export const DOCS: { group: string; items: { sig: string; fa: string }[] }[] = [
  { group: "سری‌ها", items: [
    { sig: "open high low close volume", fa: "قیمت‌ها و حجم کندل جاری. نام فارسی: قیمت_باز، قیمت_سقف، قیمت_کف، قیمت_پایانی، حجم_معامله" },
    { sig: "hl2 hlc3 ohlc4 time bar_index", fa: "میانگین‌های قیمت، زمان کندل (ثانیه) و شماره‌ی کندل" },
    { sig: "x[n]", fa: "مقدار x در n کندل قبل" },
  ] },
  { group: "متغیر و کنترل", items: [
    { sig: "x = …", fa: "تعریف؛ هر کندل از نو حساب می‌شود" },
    { sig: "var x = …", fa: "مقدار بین کندل‌ها می‌ماند؛ با := عوض کنید" },
    { sig: "x := …  x += …", fa: "تغییر مقدار" },
    { sig: "if … / else / else if", fa: "شرط؛ بلوک با تورفتگی. فارسی: اگر / وگرنه" },
    { sig: "for i = 0 to 10 [by 2]", fa: "حلقه، حداکثر ۱۰٬۰۰۰ دور" },
    { sig: "and or not  ? :", fa: "منطق و شرط سه‌تایی. فارسی: و، یا، نه" },
  ] },
  { group: "اندیکاتور", items: [
    { sig: "sma ema rma wma vwma (src, n)", fa: "میانگین‌های متحرک" },
    { sig: "rsi(src, n)  stoch(n)  cci(n)", fa: "نوسان‌نماها" },
    { sig: "macd macd_signal macd_hist (src, f, s, sig)", fa: "مکدی" },
    { sig: "bb_upper bb_lower (src, n, mult)", fa: "باند بولینگر" },
    { sig: "atr(n)  tr()  stdev(src, n)", fa: "نوسان" },
    { sig: "highest lowest (src, n)", fa: "بیشترین و کمترین n کندل" },
    { sig: "change mom roc sum (src, n)", fa: "تغییر و مجموع" },
    { sig: "crossover crossunder cross (a, b)", fa: "تقاطع" },
    { sig: "barssince(cond)  valuewhen(cond, src)", fa: "فاصله از آخرین رخداد و مقدار در آن" },
    { sig: "obv()", fa: "حجم تعادلی" },
  ] },
  { group: "ریاضی", items: [
    { sig: "abs max min round floor ceil sqrt pow log exp sign", fa: "توابع ریاضی" },
    { sig: "nz(x, y)  na(x)  na", fa: "جایگزین مقدار خالی، بررسی خالی بودن، مقدار خالی" },
    { sig: "str(x, d)", fa: "تبدیل عدد به متن" },
  ] },
  { group: "خروجی", items: [
    { sig: 'input(پیش‌فرض, "عنوان", کمینه, بیشینه)', fa: "پارامتر قابل تنظیم و بهینه‌سازی" },
    { sig: 'plot(x, "عنوان", "#رنگ")  hline(v)', fa: "رسم روی چارت (حداکثر ۱۲)" },
    { sig: 'buy("برچسب")  sell()  exit()', fa: "سیگنال؛ در کندل بعد با قیمت باز شدن اجرا می‌شود" },
    { sig: 'alert(شرط, "پیام")', fa: "هشدار هنگام برقرار بودن شرط" },
    { sig: 'security("USDIRT", "close")', fa: "دیتای نماد دیگر (حداکثر ۳ نماد)" },
  ] },
];
