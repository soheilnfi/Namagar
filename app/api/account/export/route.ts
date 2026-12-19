import { NextResponse } from "next/server";
import { currentUser, logEvent } from "@/lib/server/auth";
import { bad, limited } from "@/lib/server/http";
import { exportData } from "@/lib/server/account";

/** Everything the user created, as one JSON download (no passwords, keys or other users' data). */
export async function GET() {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`export:${u.id}`, 5, 3600_000)) return bad("حداکثر ۵ خروجی در ساعت", 429);
  const data = await exportData(u.id); await logEvent(u.id, "data-export", null);
  return new NextResponse(JSON.stringify(data, null, 2), { headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="namagar-data-${new Date().toISOString().slice(0, 10)}.json"`, "cache-control": "no-store" } });
}
