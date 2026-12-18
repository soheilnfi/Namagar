import { Suspense } from "react";
import AuthForm from "@/components/auth/AuthForm";
export const metadata = { title: "ساخت حساب | نماگر" };
export default function Page() { return <Suspense><AuthForm mode="register" /></Suspense>; }
