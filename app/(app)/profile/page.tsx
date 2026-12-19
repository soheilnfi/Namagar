import { redirect } from "next/navigation";
import { EditProfile } from "@/components/social/ProfilePage";
import { currentUser } from "@/lib/server/auth";
export const metadata = { title: "پروفایل | نماگر" };
export default async function Page() { if (!(await currentUser())) redirect("/login?next=/profile"); return <EditProfile />; }
