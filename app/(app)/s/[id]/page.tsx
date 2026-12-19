import { notFound } from "next/navigation";
import { db } from "@/lib/server/db";
import { SharedChart } from "@/components/chart/SharedChart";

export const metadata = { title: "چارت اشتراکی | نماگر", robots: { index: false } };
export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!/^[A-Za-z0-9_-]{16,40}$/.test(id)) notFound();
  const r = await db.query("UPDATE chart_shares SET views=views+1 WHERE id=$1 RETURNING data, views, created_at", [id]);
  const s = r.rows[0]; if (!s) notFound();
  const d = s.data;
  return (
      <div className="page" style={{ maxWidth: 1100 }}>
        <h1 style={{ display: "flex", gap: 10, alignItems: "center" }}><span className="ltr">{d.symbol}</span><span className="muted" style={{ fontSize: 14 }}>{d.tf} · {s.views} بازدید</span></h1>
        <SharedChart symbol={d.symbol} tf={d.tf} type={d.type} overlays={d.overlays} studies={d.studies} drawings={d.drawings} />
        <p style={{ marginTop: 12 }}><a className="btn sm primary" href={`/chart/${encodeURIComponent(d.symbol)}`}>باز کردن در چارت</a></p>
        <p className="disclaimer">این چارت را یک کاربر به اشتراک گذاشته است و توصیه‌ی خرید یا فروش نیست.</p>
      </div>
  );
}
