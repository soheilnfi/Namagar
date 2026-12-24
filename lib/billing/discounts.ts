import type { PoolClient } from "pg";

/** A checkout holds its use of a discount code this long while the buyer is at the gateway. */
export const HOLD_MINUTES = 30;
/**
 * Why `userId` cannot take one more use of `code`, or null. Paid uses and checkouts still open both count, so a limited
 * code cannot be collected by opening several payments before paying any. Locks the code row: call inside a transaction.
 */
export async function discountTaken(c: PoolClient, code: string, userId: number, except?: string): Promise<string | null> {
  const d = (await c.query("SELECT max_uses, per_user, used FROM discount_codes WHERE code=$1 FOR UPDATE", [code])).rows[0];
  if (!d) return "کد تخفیف نامعتبر است";
  const n = (await c.query(`SELECT count(*) FILTER (WHERE status='pending')::int AS open, count(*) FILTER (WHERE user_id=$2)::int AS mine, count(*) FILTER (WHERE user_id=$2 AND status='pending')::int AS mine_open
    FROM payments WHERE discount_code=$1 AND id IS DISTINCT FROM $3::uuid AND (status='paid' OR (status='pending' AND created_at > now() - make_interval(mins => $4)))`, [code, userId, except ?? null, HOLD_MINUTES])).rows[0];
  if (n.mine >= d.per_user) return n.mine_open ? `پرداخت قبلی شما با این کد هنوز باز است؛ آن را تمام کنید یا ${HOLD_MINUTES} دقیقه‌ی دیگر دوباره بزنید` : "این کد را قبلاً استفاده کرده‌اید";
  if (d.max_uses != null && d.used + n.open >= d.max_uses) return "ظرفیت این کد پر شده";
  return null;
}
