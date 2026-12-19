import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import AccountPage from "@/components/account/AccountPage";
export const metadata = { title: "حساب کاربری | نماگر" };
export default async function Page() { if (!(await currentUser())) redirect("/login?next=/account"); return <AccountPage />; }
