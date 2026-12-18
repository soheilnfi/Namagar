import { Suspense } from "react";
import AuthForm from "@/components/auth/AuthForm";
export const metadata = { title: "ورود | نماگر" };
export default function Page() { return <Suspense><AuthForm mode="login" /></Suspense>; }
