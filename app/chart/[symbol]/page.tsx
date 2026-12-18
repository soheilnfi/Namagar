import { notFound } from "next/navigation";
import { findInstrument, INSTRUMENTS } from "@/lib/market/instruments";
import { currentUser } from "@/lib/server/auth";
import Workspace from "@/components/Workspace";

export async function generateMetadata({ params }: { params: Promise<{ symbol: string }> }) {
  const i = findInstrument((await params).symbol);
  return { title: i ? `${i.symbol} — ${i.nameFa} | نماگر` : "نماگر" };
}
export default async function ChartPage({ params }: { params: Promise<{ symbol: string }> }) {
  const inst = findInstrument((await params).symbol);
  if (!inst) notFound();
  const user = await currentUser();
  return <Workspace instrument={inst} instruments={INSTRUMENTS} user={user ? { displayName: user.displayName } : null} />;
}
