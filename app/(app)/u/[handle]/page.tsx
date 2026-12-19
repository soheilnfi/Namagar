import ProfilePage from "@/components/social/ProfilePage";
import { currentUser } from "@/lib/server/auth";
export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }) { const { handle } = await params; return { title: `@${handle} | نماگر` }; }
export default async function Page({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params; const u = await currentUser();
  return <ProfilePage handle={handle} loggedIn={!!u} />;
}
