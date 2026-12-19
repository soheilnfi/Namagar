import { redirect } from "next/navigation";
import TradePage from "@/components/trade/TradePage";
import { currentUser } from "@/lib/server/auth";
export const metadata = { title: "معامله | نماگر" };
export default async function Page() {
  if (!(await currentUser())) redirect("/login?next=/trade");
  return <TradePage />;
}
