import { NextResponse } from "next/server";
import { api } from "@/lib/server/apikeys";
import { db } from "@/lib/server/db";
export const GET = api("data:read", async (_req, c) => NextResponse.json((await db.query("SELECT day,count FROM api_usage WHERE key_id=$1 AND day > current_date - 30 ORDER BY day", [c.keyId])).rows));
