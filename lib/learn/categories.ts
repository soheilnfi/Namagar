// Article categories (one per content cluster). The key is stored in articles.category; the Persian slug is the public URL.
export type Category = { key: string; fa: string; slug: string; desc: string; link: string; linkFa: string };

export const CATEGORIES: Category[] = [
  { key: "bourse", fa: "بورس تهران", slug: "بورس-تهران", link: "/market", linkFa: "دیده‌بان بورس",
    desc: "قواعد معامله در بورس و فرابورس: از کد بورسی و ساعت معاملات تا دامنه‌ی نوسان، افزایش سرمایه و سود نقدی." },
  { key: "tablo", fa: "تابلوخوانی", slug: "تابلوخوانی", link: "/market", linkFa: "دیده‌بان بورس",
    desc: "خواندن تابلوی معاملات: حقیقی و حقوقی، قدرت خریدار، صف‌ها، حجم و جریان پول، با تعریف دقیق هر عدد." },
  { key: "technical", fa: "تحلیل تکنیکال", slug: "تحلیل-تکنیکال", link: "/chart/BTCUSDT", linkFa: "چارت نماگر",
    desc: "خواندن نمودار قیمت: کندل‌ها، روند، حمایت و مقاومت، الگوها و ابزارهای رسم." },
  { key: "indicators", fa: "اندیکاتورها", slug: "اندیکاتورها", link: "/chart/BTCUSDT", linkFa: "چارت نماگر",
    desc: "اندیکاتورها و اسیلاتورها: فرمول، تنظیم‌ها، کاربرد و خطاهای رایج هرکدام." },
  { key: "fundamental", fa: "تحلیل بنیادی و کدال", slug: "تحلیل-بنیادی", link: "/codal", linkFa: "کدال در نماگر",
    desc: "صورت‌های مالی، نسبت‌ها، گزارش‌های کدال و روش‌های ارزش‌گذاری سهام." },
  { key: "gold", fa: "طلا و سکه", slug: "طلا-و-سکه", link: "/tools/gold", linkFa: "ابزار طلا و سکه",
    desc: "قیمت‌گذاری طلا و سکه، حباب، دلار ضمنی و راه‌های مختلف نگهداری طلا." },
  { key: "currency", fa: "دلار و تتر", slug: "دلار-و-تتر", link: "/symbols/USDIRT", linkFa: "صفحه‌ی دلار",
    desc: "نرخ‌های مختلف ارز در ایران، تتر و رابطه‌ی آن‌ها با بازارهای دیگر." },
  { key: "crypto", fa: "رمزارز", slug: "رمزارز", link: "/tools/crypto", linkFa: "ابزار رمزارز و تتر",
    desc: "مفاهیم بازار رمزارز: بیت‌کوین و اتریوم، صرافی‌ها، کیف پول، معاملات اهرمی و ریسک‌های آن." },
  { key: "funds", fa: "صندوق‌ها و اوراق", slug: "صندوق-و-اوراق", link: "/funds", linkFa: "صندوق و اوراق",
    desc: "انواع صندوق سرمایه‌گذاری، NAV و حباب صندوق، اوراق بدهی و بازده تا سررسید." },
  { key: "options", fa: "اختیار معامله", slug: "اختیار-معامله", link: "/options", linkFa: "آپشن در نماگر",
    desc: "قراردادهای اختیار معامله در بورس تهران: مفاهیم، قیمت‌گذاری، وجه تضمین و استراتژی‌ها." },
  { key: "filter", fa: "فیلترنویسی", slug: "فیلترنویسی", link: "/screener", linkFa: "فیلتر نماگر",
    desc: "ساختن فیلتر برای غربال بازار: فیلتر بصری، فیلتر با کد و شرط‌های پرکاربرد." },
  { key: "risk", fa: "مدیریت سرمایه و پرتفوی", slug: "مدیریت-سرمایه", link: "/portfolio", linkFa: "پرتفوی نماگر",
    desc: "مدیریت ریسک و سرمایه، ساختن سبد، اندازه‌گیری بازده و روان‌شناسی معامله." },
  { key: "algo", fa: "بک‌تست و معامله‌ی الگوریتمی", slug: "بک-تست-و-الگوریتمی", link: "/script", linkFa: "اسکریپت و بک‌تست",
    desc: "آزمودن قاعده‌ی معاملاتی روی گذشته، خطاهای بک‌تست و مبانی معامله‌ی الگوریتمی." },
];
const BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c])); const BY_SLUG = new Map(CATEGORIES.map((c) => [c.slug, c]));
export const categoryOf = (key: string) => BY_KEY.get(key);
export const categoryBySlug = (slug: string) => BY_SLUG.get(slug);

/** Button text for a product page an article sends its reader to. */
const PAGE_FA: Record<string, string> = { "/market": "دیده‌بان بورس", "/market/report": "گزارش بازار", "/screener": "فیلتر نماگر", "/script": "اسکریپت و بک‌تست", "/paper": "معامله‌ی کاغذی", "/portfolio": "پرتفوی نماگر",
  "/alerts": "هشدارها", "/funds": "صندوق و اوراق", "/options": "آپشن در نماگر", "/codal": "کدال در نماگر", "/tools/gold": "ابزار طلا و سکه", "/tools/crypto": "ابزار رمزارز و تتر", "/tools/derivatives": "بازار آتی رمزارز", "/tools/orderflow": "جریان سفارش", "/tools/crypto-map": "نقشه‌ی بازار رمزارز", "/tools/position": "ماشین‌حساب حجم معامله", "/tools/breadth": "پهنای بازار", "/tools/rotation": "چرخش نسبی", "/tools/intermarket": "تحلیل بین‌بازاری", "/charts": "چارت‌ها", "/calendar": "تقویم بازار", "/news": "اخبار" };
export function productLabel(href: string, fallback: string): string {
  const path = href.split(/[?#]/)[0];
  return PAGE_FA[path] ?? (path.startsWith("/chart/") ? "باز کردن چارت" : path.startsWith("/symbols/") ? "صفحه‌ی نماد" : fallback);
}
