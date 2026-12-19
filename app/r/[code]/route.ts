import { NextRequest, NextResponse } from "next/server";
/** Referral link: remembers the code for 30 days, then sends the visitor to sign-up. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params; const res = NextResponse.redirect(new URL("/register", req.url));
  if (/^[a-z0-9]{4,10}$/.test(code)) res.cookies.set("ng_ref", code, { httpOnly: true, sameSite: "lax", maxAge: 30 * 86400, path: "/" });
  return res;
}
