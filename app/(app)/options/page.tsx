import OptionsPage from "@/components/options/OptionsPage";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/options");
export default function Page() { return <OptionsPage />; }
