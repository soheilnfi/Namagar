import NewIdea from "@/components/social/NewIdea";
import { member } from "@/lib/server/social";
import { redirect } from "next/navigation";
export const metadata = { title: "انتشار تحلیل | نماگر" };
export default async function Page({ searchParams }: { searchParams: Promise<{ symbol?: string }> }) {
  const m = await member(); if (!m) redirect("/login?next=/ideas/new");
  const { symbol } = await searchParams;
  return <NewIdea handle={m.handle} symbol={symbol?.toUpperCase()} />;
}
