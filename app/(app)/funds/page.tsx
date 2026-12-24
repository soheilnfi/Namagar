import FundsPage from "@/components/tse/FundsPage";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/funds");
export default function Page() { return <FundsPage />; }
