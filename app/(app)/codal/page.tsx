import { Suspense } from "react";
import CodalPage from "@/components/tse/CodalPage";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/codal");
export default function Page() { return <Suspense><CodalPage /></Suspense>; }
