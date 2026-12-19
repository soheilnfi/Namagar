import { syncInstruments } from "@/lib/market/instrumentsServer";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { currentUser } from "@/lib/server/auth";
import MultiChart from "@/components/chart/MultiChart";
export const metadata = { title: "چند چارت | نماگر" };
export default async function Page() {
  await syncInstruments();
  const u = await currentUser();
  return <MultiChart instruments={INSTRUMENTS.map((i) => ({ symbol: i.symbol, nameFa: i.nameFa, timeframes: i.timeframes }))} loggedIn={!!u} />;
}
