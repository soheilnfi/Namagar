import { NextRequest, NextResponse } from "next/server";
import { destroySession } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  await destroySession(); return NextResponse.json({ ok: true });
}
