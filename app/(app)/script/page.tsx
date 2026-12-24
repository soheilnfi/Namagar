import { syncInstruments } from "@/lib/market/instrumentsServer";
import ScriptStudio from "@/components/script/ScriptStudio";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { currentUser } from "@/lib/server/auth";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/script");
export default async function Page() {
  await syncInstruments();
  const u = await currentUser();
  return <ScriptStudio loggedIn={!!u} instruments={INSTRUMENTS.map((i) => ({ symbol: i.symbol, nameFa: i.nameFa, quote: i.quote, market: i.market, timeframes: i.timeframes }))} />;
}
