// Subscription tiers (spec §15). Prices are placeholders for the owner to set.
export type PlanId = "free" | "basic" | "pro" | "premium";
export type Limits = { alerts: number; portfolios: number; screenerConditions: number; screenerSaved: number; pushAlerts: boolean };
export const PLANS: { id: PlanId; fa: string; monthlyToman: number; limits: Limits; perks: string[] }[] = [
  { id: "free", fa: "رایگان", monthlyToman: 0, limits: { alerts: 3, portfolios: 1, screenerConditions: 2, screenerSaved: 1, pushAlerts: false },
    perks: ["چارت و اندیکاتورها", "ابزار حباب سکه و تتر", "۳ هشدار فعال (درون برنامه)", "یک پرتفوی"] },
  { id: "basic", fa: "پایه", monthlyToman: 149_000, limits: { alerts: 20, portfolios: 3, screenerConditions: 5, screenerSaved: 5, pushAlerts: true },
    perks: ["۲۰ هشدار فعال", "اعلان مرورگر", "۳ پرتفوی", "فیلتر با ۵ شرط"] },
  { id: "pro", fa: "حرفه‌ای", monthlyToman: 349_000, limits: { alerts: 100, portfolios: 10, screenerConditions: 15, screenerSaved: 30, pushAlerts: true },
    perks: ["۱۰۰ هشدار فعال", "۱۰ پرتفوی", "فیلتر با ۱۵ شرط", "ذخیره‌ی ۳۰ فیلتر"] },
  { id: "premium", fa: "ویژه", monthlyToman: 790_000, limits: { alerts: 500, portfolios: 50, screenerConditions: 40, screenerSaved: 100, pushAlerts: true },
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
