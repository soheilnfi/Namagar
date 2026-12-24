import IdeasFeed from "@/components/social/IdeasFeed";
import { currentUser } from "@/lib/server/auth";
import { findInstrument, tseCode } from "@/lib/market/instruments";
import { watch } from "@/lib/tse/server";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/ideas");
export default async function Page({ searchParams }: { searchParams: Promise<{ symbol?: string; feed?: string }> }) {
  const u = await currentUser(); const { symbol, feed } = await searchParams;
  const inst = symbol ? findInstrument(symbol) : undefined; let name = inst?.nameFa;
  const code = inst ? tseCode(inst.symbol) : null; if (code) name = (await watch().then((w) => w.byCode.get(code)?.symbol).catch(() => undefined)) ?? name;
  return <IdeasFeed loggedIn={!!u} symbol={inst?.symbol} symbolName={name} initialFeed={feed} />;
}
