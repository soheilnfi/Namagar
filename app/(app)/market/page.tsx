import MarketWatch from "@/components/tse/MarketWatch";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/market");
export default function Page() { return <MarketWatch />; }
