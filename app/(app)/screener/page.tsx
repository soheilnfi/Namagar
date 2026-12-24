import Screener from "@/components/screener/Screener";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/screener");
export default function Page() { return <Screener />; }
