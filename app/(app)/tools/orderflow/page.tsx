import OrderFlow from "@/components/orderflow/OrderFlow";
import { syncInstruments } from "@/lib/market/instrumentsServer";
import { INSTRUMENTS } from "@/lib/market/instruments";

export const dynamic = "force-dynamic";
export const metadata = { title: "جریان سفارش: فوت‌پرینت، دلتا، عمق بازار و نقشه‌ی گرمایی دفتر سفارش | نماگر" };
export default async function Page({ searchParams }: { searchParams: Promise<{ symbol?: string }> }) {
  await syncInstruments(); const q = (await searchParams).symbol?.toUpperCase();
  // symbols whose price comes from Binance: only they have trade-side volume and a public order book
  const symbols = INSTRUMENTS.filter((i) => i.sources[0]?.provider === "binance").map((i) => ({ symbol: i.symbol, nameFa: i.nameFa }));
  return <OrderFlow symbols={symbols} initial={symbols.some((s) => s.symbol === q) ? q! : symbols[0]?.symbol ?? "BTCUSDT"} />;
}
