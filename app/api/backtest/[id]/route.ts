import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad } from "@/lib/server/http";
import { open } from "@/lib/server/crypto";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!/^[0-9a-f-]{36}$/.test(id)) return bad("bad id");
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const r = await db.query("SELECT status,error,result,created_at,started_at,finished_at,(SELECT count(*)::int FROM backtest_jobs q WHERE q.status='queued' AND q.created_at < j.created_at) AS ahead FROM backtest_jobs j WHERE id=$1 AND user_id=$2", [id, u.id]);
  const j = r.rows[0]; if (!j) return bad("پیدا نشد", 404);
  return NextResponse.json({ status: j.status, error: j.error, ahead: j.ahead, created: j.created_at, finished: j.finished_at, result: j.result ? open(j.result, `btr:${id}`) : null });
}
