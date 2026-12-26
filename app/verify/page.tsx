import { redirect } from "next/navigation";
import VerifyEmail from "@/components/auth/VerifyEmail";
import { safeNext } from "@/lib/safeNext";
import { currentUser } from "@/lib/server/auth";
import { configured } from "@/lib/server/channels";
import { db } from "@/lib/server/db";
export const metadata = { title: "تأیید ایمیل | نماگر", robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const q = (await searchParams).next; const next = safeNext(typeof q === "string" ? q : null);
  const u = await currentUser(); if (!u) redirect(`/login?next=${encodeURIComponent("/verify")}`);
  const r = (await db.query(`SELECT email_verified_at IS NOT NULL AS done, EXISTS (SELECT 1 FROM channel_codes c WHERE c.user_id=u.id AND c.channel='email' AND c.expires_at>now())
    OR u.created_at > now() - interval '1 minute' AS sent FROM users u WHERE id=$1`, [u.id])).rows[0];
  if (r.done || !configured().email) redirect(next);
  return <VerifyEmail email={u.email} sent={r.sent} next={next} />;
}
