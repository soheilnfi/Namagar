import { MarketList } from "@/components/social/Marketplace";
import { currentUser } from "@/lib/server/auth";
export const metadata = { title: "بازارچه‌ی اسکریپت | نماگر" };
export default async function Page() { const u = await currentUser(); return <MarketList loggedIn={!!u} />; }
