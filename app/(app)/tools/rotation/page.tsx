import Rotation from "@/components/tools/Rotation";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/tools/rotation");
export default function Page() { return <Rotation />; }
