import AppShell from "@/components/shell/AppShell";
import { baseMetadata } from "@/lib/server/seo";
export const generateMetadata = baseMetadata;
export default function Layout({ children }: { children: React.ReactNode }) { return <AppShell>{children}</AppShell>; }
