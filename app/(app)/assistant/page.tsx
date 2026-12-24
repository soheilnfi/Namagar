import AssistantPage from "@/components/ai/AssistantPage";
import { currentUser } from "@/lib/server/auth";
import { pageMeta } from "@/lib/server/pageMeta";
export const generateMetadata = () => pageMeta("/assistant");
export default async function Page() { const u = await currentUser(); return <AssistantPage loggedIn={!!u} />; }
