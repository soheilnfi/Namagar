import { syncInstruments } from "@/lib/market/instrumentsServer";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { currentUser } from "@/lib/server/auth";
import MultiChart from "@/components/chart/MultiChart";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/charts");
export default async function Page() {
  await syncInstruments();
  const u = await currentUser();
  return <><h1 className="sr-only">چند چارت</h1><MultiChart instruments={INSTRUMENTS.map((i) => ({ symbol: i.symbol, nameFa: i.nameFa, timeframes: i.timeframes }))} loggedIn={!!u} /></>;
}
