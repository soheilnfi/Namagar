import DayReport from "@/components/tse/DayReport";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/market/report");
export default function Page() { return <DayReport />; }
