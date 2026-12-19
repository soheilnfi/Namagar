import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/server/auth";
import { bad, sameOrigin } from "@/lib/server/http";
import { getScript, versions, deleteScript } from "@/lib/server/scripts";

const ok = (id: string) => /^[0-9a-f-]{36}$/.test(id);
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!ok(id)) return bad("bad id");
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const v = Number(req.nextUrl.searchParams.get("version") || 0) || undefined;
  const s = await getScript(u.id, id, v); if (!s) return bad("پیدا نشد", 404);
  return NextResponse.json({ ...s, versions: await versions(u.id, id) });
}
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const { id } = await params; if (!ok(id)) return bad("bad id");
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  await deleteScript(u.id, id); return NextResponse.json({ ok: true });
}
