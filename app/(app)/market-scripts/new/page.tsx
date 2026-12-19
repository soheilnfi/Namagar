import { redirect } from "next/navigation";
import { PublishListing } from "@/components/social/Marketplace";
import { currentUser } from "@/lib/server/auth";
export const metadata = { title: "انتشار در بازارچه | نماگر" };
export default async function Page({ searchParams }: { searchParams: Promise<{ script?: string }> }) {
  if (!(await currentUser())) redirect("/login?next=/market-scripts");
  const { script } = await searchParams; if (!script) redirect("/script");
  return <PublishListing scriptId={script} />;
}
