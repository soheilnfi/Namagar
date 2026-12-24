import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/server/db";
import { hashPassword, createSession } from "@/lib/server/auth";
import { bad, ip, limited, sameOrigin } from "@/lib/server/http";
import { getSetting } from "@/lib/server/settings";
import { nameError } from "@/lib/social/moderation";

const Body = z.object({ email: z.string().email().max(200), password: z.string().min(8).max(200), displayName: z.string().trim().min(2).max(60) });
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  if (!(await getSetting("signup")).open) return bad("ثبت‌نام فعلاً بسته است", 403);
  if (limited(`reg:${ip(req)}`, 5, 3600_000)) return bad("تعداد تلاش زیاد است؛ بعداً امتحان کنید", 429);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad("ایمیل معتبر، نام و رمز حداقل ۸ نویسه لازم است");
  const { email, password, displayName } = p.data;
  const ne = nameError(displayName); if (ne) return bad(ne, 422);
  const r = await db.query("INSERT INTO users(email,display_name,password_hash) VALUES(lower($1),$2,$3) ON CONFLICT (email) DO NOTHING RETURNING id", [email, displayName, await hashPassword(password)]);
  if (!r.rows[0]) return bad("این ایمیل قبلاً ثبت شده است", 409);
  const ref = req.cookies.get("ng_ref")?.value; // referral link (/r/<code>), kept 30 days
  if (ref && /^[a-z0-9]{4,10}$/.test(ref)) await db.query("UPDATE users SET referred_by=(SELECT id FROM users WHERE ref_code=$2 AND deleted_at IS NULL) WHERE id=$1", [r.rows[0].id, ref]);
  await createSession(Number(r.rows[0].id));
  return NextResponse.json({ ok: true });
}
