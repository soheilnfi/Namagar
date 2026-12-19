import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import Messages from "@/components/social/Messages";
export const metadata = { title: "پیام‌ها | نماگر" };
export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string; to?: string }> }) {
  if (!(await currentUser())) redirect("/login?next=/messages");
  const sp = await searchParams;
  return <Messages initialThread={Number(sp.t) || null} to={sp.to?.slice(0, 30) ?? ""} />;
}
