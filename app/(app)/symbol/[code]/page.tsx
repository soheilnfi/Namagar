import { notFound } from "next/navigation";
import SymbolBoard from "@/components/tse/SymbolBoard";
export const metadata = { title: "تابلوی نماد | نماگر" };
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params; if (!/^\d{5,20}$/.test(code)) notFound();
  return <SymbolBoard code={code} />;
}
