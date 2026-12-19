import { notFound } from "next/navigation";
import ArticleEditor from "@/components/social/ArticleEditor";
import { member, isMod } from "@/lib/server/social";
export const metadata = { title: "نوشتن مقاله | نماگر", robots: { index: false } };
export default async function Page() { if (!isMod(await member())) notFound(); return <ArticleEditor />; }
