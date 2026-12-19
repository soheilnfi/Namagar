import { NextResponse } from "next/server";
import { api } from "@/lib/server/apikeys";
import { db } from "@/lib/server/db";
export const GET = api("account:read", async (_req, c) => NextResponse.json((await db.query("SELECT symbol FROM watchlist_items WHERE user_id=$1 ORDER BY position, symbol", [c.userId])).rows.map((r) => r.symbol)));
