import { syncInstruments } from "@/lib/market/instrumentsServer";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import AlertsPage from "@/components/alerts/AlertsPage";
import { INSTRUMENTS, findInstrument } from "@/lib/market/instruments";
import { watch } from "@/lib/tse/server";
export const metadata = { title: "هشدارها | نماگر" };
const isTse = (i: { sources: { provider: string }[] }) => i.sources.some((x) => x.provider === "tsetmc");
export default async function Page({ searchParams }: { searchParams: Promise<{ symbol?: string; price?: string; line?: string; screener?: string }> }) {
  await syncInstruments();
  if (!(await currentUser())) redirect("/login?next=/alerts");
  const sp = await searchParams; const sym = sp.symbol?.toUpperCase();
  const line = sp.line?.split(",").map(Number); const price = Number(sp.price);
  const list = INSTRUMENTS.map((i) => ({ symbol: i.symbol, nameFa: i.nameFa, tse: isTse(i) }));
  // a stock opened from its board (/alerts?symbol=TSE_<code>) joins the list with its name
  if (sym && !list.some((i) => i.symbol === sym) && /^TSE_\d{5,20}$/.test(sym)) {
    await watch().catch(() => null);
    const i = findInstrument(sym); if (i) list.unshift({ symbol: i.symbol, nameFa: i.nameFa, tse: true });
  }
  return <AlertsPage instruments={list} initialSymbol={sym} initialPrice={Number.isFinite(price) && price > 0 ? price : undefined} initialLine={line?.length === 4 && line.every(Number.isFinite) ? line : undefined} initialScreener={/^[0-9a-f-]{36}$/.test(sp.screener ?? "") ? sp.screener : undefined} />;
}
