import { notFound } from "next/navigation";
import { staffMember, roles } from "@/lib/server/admin";
import AdminApp from "@/components/admin/AdminApp";
export const metadata = { title: "پنل مدیریت | نماگر", robots: { index: false } };
export default async function Page() {
  const s = await staffMember(); if (!s) notFound();
  if (!s.totp) return <div className="page"><h1 className="page-title">پنل مدیریت</h1><p>برای ورود به پنل مدیریت، اول <a href="/account">ورود دومرحله‌ای</a> را در حساب خود فعال کنید.</p></div>;
  return <AdminApp areas={s.areas} role={s.role} roleFa={(await roles())[s.role]?.fa ?? s.role} />;
}
