import { MarketList } from "@/components/social/Marketplace";
import { currentUser } from "@/lib/server/auth";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/market-scripts");
export default async function Page() { const u = await currentUser(); return <MarketList loggedIn={!!u} />; }
