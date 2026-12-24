import { headers } from "next/headers";
import DevelopersPage from "@/components/dev/DevelopersPage";
import { currentUser } from "@/lib/server/auth";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/developers");
export default async function Page() {
  const u = await currentUser(); const h = await headers();
  const origin = process.env.PUBLIC_ORIGIN || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  return <DevelopersPage loggedIn={!!u} origin={origin} />;
}
