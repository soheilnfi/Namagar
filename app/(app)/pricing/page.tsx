import { currentUser } from "@/lib/server/auth";
import { Suspense } from "react";
import Pricing from "@/components/billing/Pricing";
export const metadata = { title: "اشتراک | نماگر" };
export default async function Page() { return <Suspense><Pricing signedIn={!!(await currentUser())} /></Suspense>; }
