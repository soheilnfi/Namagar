import Intermarket from "@/components/tools/Intermarket";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/tools/intermarket");
export default function Page() { return <Intermarket />; }
