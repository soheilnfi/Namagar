// Published questions as visitors read them. While everything is free, the answers about buying a plan would be wrong,
// so they are left out and one current answer takes their place; the rows stay in the panel for when sales reopen.
import { db } from "./db";
import { freeForAll } from "../billing/server";

export type Faq = { id: number; category: string; q: string; a: string };
export const FREE_FAQ: Faq = { id: 0, category: "شروع کار", q: "نماگر رایگان است؟",
  a: "بله. فعلاً همه‌ی امکانات نماگر برای همه رایگان است و چیزی برای خرید وجود ندارد: هشدار با همه‌ی کانال‌ها، فیلتر، بک‌تست و بهینه‌سازی، ربات کاغذی، پرتفوی، دستیار و API. فقط سقف‌های فنی باقی است تا سرویس برای همه پایدار بماند. برای ذخیره‌ی کارهایتان یک حساب رایگان بسازید." };
export const aboutBuying = (f: Pick<Faq, "category" | "q">) => f.category.startsWith("اشتراک") || f.q === FREE_FAQ.q;
export const whileFree = (rows: Faq[]) => [FREE_FAQ, ...rows.filter((f) => !aboutBuying(f))];

export async function publicFaqs(order: "position" | "category" = "category"): Promise<Faq[]> {
  const r = await db.query(`SELECT id, category, q, a FROM faqs WHERE published ORDER BY ${order === "position" ? "position, id" : "category, position, id"}`);
  const rows = r.rows.map((x) => ({ ...x, id: Number(x.id) })) as Faq[];
  return (await freeForAll()) ? whileFree(rows) : rows;
}
