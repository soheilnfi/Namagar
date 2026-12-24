import Breadth from "@/components/tools/Breadth";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/tools/breadth");
export default function Page() { return <Breadth />; }
