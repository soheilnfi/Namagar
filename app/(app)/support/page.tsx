import { Suspense } from "react";
import SupportPage from "@/components/support/SupportPage";
export const metadata = { title: "پشتیبانی | نماگر" };
export default function Page() { return <Suspense><SupportPage /></Suspense>; }
