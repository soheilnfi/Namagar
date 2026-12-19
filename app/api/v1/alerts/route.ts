import { NextResponse } from "next/server";
import { api } from "@/lib/server/apikeys";
import { db } from "@/lib/server/db";
export const GET = api("account:read", async (_req, c) => {
  const alerts = (await db.query("SELECT id,symbol,kind,value::float8 AS value,active,last_fired_at,created_at FROM alerts WHERE user_id=$1 ORDER BY created_at DESC", [c.userId])).rows;
  const events = (await db.query("SELECT alert_id,message,price::float8 AS price,created_at FROM alert_events WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50", [c.userId])).rows;
  return NextResponse.json({ alerts, events });
});
