import { currentUser } from "@/lib/server/auth";
import { Suspense } from "react";
import Pricing from "@/components/billing/Pricing";
import { freeForAll, guestLimits } from "@/lib/billing/server";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/pricing");
export default async function Page() { const free = (await freeForAll()) ? await guestLimits() : null; return <Suspense><Pricing signedIn={!!(await currentUser())} free={free} /></Suspense>; }
