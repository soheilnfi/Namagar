import { currentUser } from "@/lib/server/auth";
import { Suspense } from "react";
import Pricing from "@/components/billing/Pricing";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/pricing");
export default async function Page() { return <Suspense><Pricing signedIn={!!(await currentUser())} /></Suspense>; }
