import { syncInstruments } from "@/lib/market/instrumentsServer";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import { INSTRUMENTS } from "@/lib/market/instruments";
import Portfolio from "@/components/portfolio/Portfolio";
export const metadata = { title: "پرتفوی | نماگر" };
export default async function Page() {
  await syncInstruments();
  if (!(await currentUser())) redirect("/login?next=/portfolio");
  return <Portfolio instruments={INSTRUMENTS.map((i) => ({ symbol: i.symbol, nameFa: i.nameFa, quote: i.quote }))} />;
}
