import { syncInstruments } from "@/lib/market/instrumentsServer";
import PaperPage from "@/components/paper/PaperPage";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { currentUser } from "@/lib/server/auth";
export const metadata = { title: "معامله‌ی کاغذی | نماگر" };
export default async function Page() {
  await syncInstruments();
  const u = await currentUser();
  return <PaperPage loggedIn={!!u} instruments={INSTRUMENTS.map((i) => ({ symbol: i.symbol, nameFa: i.nameFa, quote: i.quote, timeframes: i.timeframes }))} />;
}
