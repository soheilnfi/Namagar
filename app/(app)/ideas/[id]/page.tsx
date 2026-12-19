import type { Metadata } from "next";
import IdeaPage from "@/components/social/IdeaPage";
import { currentUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params; const r = await db.query("SELECT title,symbol_name FROM ideas WHERE id=$1 AND NOT hidden AND deleted_at IS NULL", [Number(id) || 0]).catch(() => null);
  const i = r?.rows[0]; return { title: i ? `${i.title} — ${i.symbol_name} | نماگر` : "تحلیل | نماگر" };
}
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const u = await currentUser();
  return <IdeaPage id={Number(id) || 0} loggedIn={!!u} />;
}
