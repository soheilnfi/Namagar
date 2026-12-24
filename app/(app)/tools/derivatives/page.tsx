import Derivatives from "@/components/tools/Derivatives";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/tools/derivatives");
export default function Page() { return <Derivatives />; }
