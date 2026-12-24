import GoldTools from "@/components/tools/GoldTools";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/tools/gold");
export default function Page() { return <GoldTools />; }
