import { NextResponse } from "next/server";
import { getPlans, periods } from "@/lib/billing/catalog";
import { priceOf } from "@/lib/billing/plans";
import { getSetting } from "@/lib/server/settings";
/** Public plan catalog for the pricing page (only plans marked public; prices for every period). */
export async function GET() {
  const all = await getPlans(); const pers = await periods(); const b = await getSetting("billing");
  const plans = all.filter((p) => p.public).map((p) => ({ id: p.id, fa: p.fa, monthlyToman: p.monthlyToman, perks: p.perks, buyable: !!p.active && !!p.monthlyToman, prices: Object.fromEntries(pers.map((x) => [x.months, p.active ? priceOf(all, pers, p.id, x.months) : null])) }));
  return NextResponse.json({ plans, periods: pers, vatPct: b.vatPct, open: b.gatewayOpen && !b.freeForAll, freeForAll: b.freeForAll, names: Object.fromEntries(all.map((p) => [p.id, p.fa])) }, { headers: { "cache-control": "no-store" } });
}
