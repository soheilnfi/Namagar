import SharedPortfolio from "@/components/portfolio/SharedPortfolio";
export const metadata = { title: "پرتفوی عمومی | نماگر", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ token: string }> }) { return <SharedPortfolio token={(await params).token} />; }
