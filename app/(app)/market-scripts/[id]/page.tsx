import { syncInstruments } from "@/lib/market/instrumentsServer";
import { ListingPage } from "@/components/social/Marketplace";
import { currentUser } from "@/lib/server/auth";
import { INSTRUMENTS } from "@/lib/market/instruments";
export const metadata = { title: "اسکریپت | بازارچه‌ی نماگر" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await syncInstruments();
  const { id } = await params; const u = await currentUser();
  return <ListingPage id={Number(id) || 0} loggedIn={!!u} instruments={INSTRUMENTS.map((i) => ({ symbol: i.symbol, nameFa: i.nameFa, quote: i.quote, market: i.market, timeframes: i.timeframes }))} />;
}
