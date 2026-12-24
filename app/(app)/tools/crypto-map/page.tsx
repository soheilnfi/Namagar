import CryptoMap from "@/components/tools/CryptoMap";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/tools/crypto-map");
export default function Page() { return <CryptoMap />; }
