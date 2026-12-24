import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/server/db";
import { currentUser } from "@/lib/server/auth";
import { bad, ip, limited, sameOrigin } from "@/lib/server/http";
import { adminLog } from "@/lib/server/admin";
import { enabled, check } from "@/lib/server/totp";
import { tradeSession } from "@/lib/server/tradeSession";
import { tradeCall, tradeConfigured, TradeCallError } from "@/lib/trade/client";
import { open } from "@/lib/server/crypto";
import { canRun, runCode } from "@/lib/server/listings";
import type { Op } from "@/lib/trade/rpc";

// read-only operations need a login; everything else also needs an open trading session (two-step code)
const READ: Op[] = ["overview", "balances", "orders", "conditionals", "events"];
const WRITE: Op[] = ["connect", "disconnect", "place", "cancel", "addConditional", "cancelConditional", "kill", "saveSettings", "algo", "basket", "schedule"];

export async function GET(req: NextRequest) {
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  const base = { configured: tradeConfigured(), totp: await enabled(u.id), session: await tradeSession(u.id, ip(req)) };
  if (!base.configured) return NextResponse.json(base);
  try { return NextResponse.json({ ...base, ...(await tradeCall<object>("overview", u.id)) }); }
  catch (e) { return NextResponse.json({ ...base, error: (e as Error).message }); }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const u = await currentUser(); if (!u) return bad("unauthorized", 401);
  if (limited(`trade:${u.id}`, 60, 60_000)) return bad("درخواست زیاد است", 429);
  const b = await req.json().catch(() => null); if (!b || typeof b.op !== "string") return bad("ورودی نامعتبر");
  const op = b.op as Op; const args = (b.args ?? {}) as Record<string, unknown>;
  // Emergency stop for the whole platform: an admin's login is enough to stop, since stopping must never be harder than
  // starting. Resuming is done in the panel, with 2FA.
  if (op === "setGlobalHalt") {
    if (!args.value) return bad("ازسرگیری معاملات فقط از پنل مدیریت انجام می‌شود", 403);
    const role = (await db.query("SELECT role FROM users WHERE id=$1 AND banned_at IS NULL", [u.id])).rows[0]?.role;
    if (role !== "admin") return bad("forbidden", 403);
    try {
      const out = await tradeCall(op, u.id, { value: true }, { ip: ip(req) });
      await adminLog({ id: u.id, role, ip: ip(req), areas: [] }, "trade.halt", "trade:halt_all", null, { value: true, via: "/api/trade" }).catch(() => {});
      return NextResponse.json(out);
    } catch (e) { return bad((e as Error).message, 503); }
  }
  if (op !== "kill" && !READ.includes(op) && !WRITE.includes(op)) return bad("عملیات نامعتبر");
  if (WRITE.includes(op) && op !== "kill" && !(await tradeSession(u.id, ip(req)))) return bad("جلسه‌ی معامله باز نیست؛ کد دومرحله‌ای را وارد کنید", 403);
  try {
    if (op === "place" && args.confirmCode != null) { // large order: a second, fresh code
      if (!(await check(u.id, String(args.confirmCode)))) return bad("کد تأیید درست نیست", 401);
      args.confirmed = true; delete args.confirmCode;
    } else if (op === "place") args.confirmed = false;
    if (op === "basket") { // one fresh code confirms every row of the basket
      if (args.confirmCode != null) { if (!(await check(u.id, String(args.confirmCode)))) return bad("کد تأیید درست نیست", 401); args.confirmed = true; delete args.confirmCode; }
      else args.confirmed = false;
    }
    if (op === "algo" && args.act === "create") {
      // the web app resolves the code (protected marketplace code never leaves the server) and hands the
      // trade service a frozen copy; the service re-encrypts it with its own key
      const src = String(args.source ?? "");
      if (src.startsWith("script:")) {
        const r = (await db.query("SELECT id,payload FROM scripts WHERE id=$1 AND user_id=$2", [src.slice(7), u.id])).rows[0]; if (!r) return bad("اسکریپت پیدا نشد", 404);
        args.code = open<{ code: string }>(r.payload, `sc:${r.id}`).code;
      } else if (src.startsWith("listing:")) {
        const id = Number(src.slice(8)); if (!(await canRun(id, u.id))) return bad("به این اسکریپت دسترسی ندارید", 403);
        args.code = await runCode(id);
      } else return bad("منبع کد نامعتبر");
    }
    if (op === "algo" && args.act === "follow") {
      const l = (await db.query("SELECT id FROM users WHERE lower(handle)=lower($1)", [String(args.handle ?? "")])).rows[0]; if (!l) return bad("کاربر پیدا نشد", 404);
      args.leaderId = Number(l.id);
    }
    const out = await tradeCall<Record<string, unknown>>(op, u.id, args, { ip: ip(req) });
    if (op === "algo" && args.act === "list") { // show leaders by public handle
      const copies = (out.copies as { leader_id: number }[]) ?? [];
      const ids = [...new Set(copies.map((c) => Number(c.leader_id)))];
      const names = ids.length ? (await db.query("SELECT id,handle,display_name FROM users WHERE id=ANY($1)", [ids])).rows : [];
      for (const c of copies as Record<string, unknown>[]) { const n = names.find((x) => Number(x.id) === Number(c.leader_id)); c.leader = n ? { handle: n.handle, name: n.display_name } : null; }
    }
    return NextResponse.json(out);
  } catch (e) { return bad((e as Error).message, e instanceof TradeCallError ? e.status : 500); }
}
