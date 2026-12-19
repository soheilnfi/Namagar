import { NextResponse } from "next/server";
import { getSetting } from "@/lib/server/settings";
import { FEATURE_PATHS } from "@/lib/featurePaths";
/** Switched-off paths and maintenance mode, for the middleware (cached there for 15 s). */
export async function GET() {
  const f = await getSetting("features"); const m = await getSetting("maintenance"); const w = await getSetting("widgets");
  const off = Object.entries(f).filter(([, on]) => !on).flatMap(([k]) => FEATURE_PATHS[k] ?? []);
  return NextResponse.json({ off, maintenance: m, widgets: w }, { headers: { "cache-control": "no-store" } });
}
