import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import AlertsPage from "@/components/alerts/AlertsPage";
import { INSTRUMENTS } from "@/lib/market/instruments";
export const metadata = { title: "هشدارها | نماگر" };
export default async function Page({ searchParams }: { searchParams: Promise<{ symbol?: string }> }) {
  if (!(await currentUser())) redirect("/login?next=/alerts");
  const sp = await searchParams;
  return <AlertsPage instruments={INSTRUMENTS.map((i) => ({ symbol: i.symbol, nameFa: i.nameFa }))} initialSymbol={sp.symbol?.toUpperCase()} />;
}
