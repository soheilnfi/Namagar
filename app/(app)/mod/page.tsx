import { notFound } from "next/navigation";
import ModPage from "@/components/social/ModPage";
import { member, isMod } from "@/lib/server/social";
export const metadata = { title: "نظارت | نماگر", robots: { index: false } };
export default async function Page() { if (!isMod(await member())) notFound(); return <ModPage />; }
