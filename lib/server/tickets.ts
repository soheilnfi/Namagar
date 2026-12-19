// Support tickets shared by the user API and the admin queue.
import { db } from "./db";
export const CATEGORIES: Record<string, string> = { general: "عمومی", billing: "پرداخت و اشتراک", data: "داده و قیمت", bug: "گزارش خطا", account: "حساب و امنیت", trade: "معامله و اتصال صرافی" };
export const STATUS_FA: Record<string, string> = { open: "در انتظار پشتیبانی", answered: "پاسخ داده شد", closed: "بسته" };
export async function thread(id: number, staff: boolean) {
  const t = (await db.query("SELECT t.*, u.email, u.display_name, a.display_name AS assignee FROM tickets t JOIN users u ON u.id=t.user_id LEFT JOIN users a ON a.id=t.assigned_to WHERE t.id=$1", [id])).rows[0];
  if (!t) return null;
  const msgs = (await db.query(`SELECT m.id, m.staff, m.internal, m.body, m.created_at, CASE WHEN m.staff THEN 'پشتیبانی نماگر' ELSE u.display_name END AS author ${staff ? ", u.display_name AS real_author" : ""}
    FROM ticket_messages m LEFT JOIN users u ON u.id=m.author_id WHERE m.ticket_id=$1 ${staff ? "" : "AND NOT m.internal"} ORDER BY m.id`, [id])).rows;
  return { ticket: { ...t, id: Number(t.id), user_id: Number(t.user_id) }, messages: msgs.map((m) => ({ ...m, id: Number(m.id) })) };
}
