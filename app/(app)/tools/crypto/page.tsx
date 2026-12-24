import CryptoTools from "@/components/tools/CryptoTools";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/tools/crypto");
export default function Page() { return <CryptoTools />; }
