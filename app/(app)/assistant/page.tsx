import AssistantPage from "@/components/ai/AssistantPage";
import { currentUser } from "@/lib/server/auth";
export const metadata = { title: "دستیار هوش مصنوعی | نماگر" };
export default async function Page() { const u = await currentUser(); return <AssistantPage loggedIn={!!u} />; }
