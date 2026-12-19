// Subscription tiers (spec §15). Prices are placeholders for the owner to set.
export type PlanId = "free" | "basic" | "pro" | "premium";
export type Limits = { alerts: number; portfolios: number; screenerConditions: number; screenerSaved: number; pushAlerts: boolean;
  // phase 3
  scripts: number; backtestBars: number; optimizeCombos: number; walkForward: boolean; backtestsPerDay: number;
  paperAccounts: number; bots: number; apiKeys: number; apiPerMin: number; aiPerDay: number };
export const PLANS: { id: PlanId; fa: string; monthlyToman: number; limits: Limits; perks: string[] }[] = [
  { id: "free", fa: "رایگان", monthlyToman: 0, limits: { alerts: 3, portfolios: 1, screenerConditions: 2, screenerSaved: 1, pushAlerts: false,
    scripts: 3, backtestBars: 1000, optimizeCombos: 0, walkForward: false, backtestsPerDay: 10, paperAccounts: 1, bots: 0, apiKeys: 1, apiPerMin: 20, aiPerDay: 5 },
    perks: ["چارت و اندیکاتورها", "ابزار حباب سکه و تتر", "۳ هشدار فعال (درون برنامه)", "یک پرتفوی", "بک‌تست تا ۱۰۰۰ کندل", "۵ پرسش در روز از دستیار"] },
  { id: "basic", fa: "پایه", monthlyToman: 149_000, limits: { alerts: 20, portfolios: 3, screenerConditions: 5, screenerSaved: 5, pushAlerts: true,
    scripts: 20, backtestBars: 2000, optimizeCombos: 50, walkForward: false, backtestsPerDay: 50, paperAccounts: 3, bots: 1, apiKeys: 2, apiPerMin: 60, aiPerDay: 30 },
    perks: ["۲۰ هشدار فعال", "اعلان مرورگر", "۳ پرتفوی", "فیلتر با ۵ شرط", "بهینه‌سازی تا ۵۰ ترکیب", "یک ربات معامله‌ی کاغذی"] },
  { id: "pro", fa: "حرفه‌ای", monthlyToman: 349_000, limits: { alerts: 100, portfolios: 10, screenerConditions: 15, screenerSaved: 30, pushAlerts: true,
    scripts: 100, backtestBars: 5000, optimizeCombos: 300, walkForward: true, backtestsPerDay: 200, paperAccounts: 10, bots: 5, apiKeys: 5, apiPerMin: 300, aiPerDay: 100 },
    perks: ["۱۰۰ هشدار فعال", "۱۰ پرتفوی", "فیلتر با ۱۵ شرط", "ذخیره‌ی ۳۰ فیلتر", "آزمون پیش‌رونده", "۵ ربات و ۵ کلید API"] },
  { id: "premium", fa: "ویژه", monthlyToman: 790_000, limits: { alerts: 500, portfolios: 50, screenerConditions: 40, screenerSaved: 100, pushAlerts: true,
    scripts: 500, backtestBars: 5000, optimizeCombos: 1000, walkForward: true, backtestsPerDay: 1000, paperAccounts: 20, bots: 20, apiKeys: 10, apiPerMin: 1000, aiPerDay: 300 },
    perks: ["۵۰۰ هشدار فعال", "۵۰ پرتفوی", "فیلتر بی‌محدودیت عملی", "پشتیبانی اولویت‌دار"] },
];
export const PERIODS = [
  { months: 1, fa: "ماهانه", discount: 0 },
  { months: 3, fa: "سه‌ماهه", discount: 0.1 },
  { months: 12, fa: "سالانه", discount: 0.2 },
] as const;
export const planById = (id: string) => PLANS.find((p) => p.id === id);
/** Price in toman, rounded to 1000. Computed on the server only; the client never sends an amount. */
export function priceToman(plan: PlanId, months: number) {
  const p = planById(plan); const per = PERIODS.find((x) => x.months === months);
  if (!p || !per || !p.monthlyToman) return null;
  return Math.round((p.monthlyToman * months * (1 - per.discount)) / 1000) * 1000;
}
