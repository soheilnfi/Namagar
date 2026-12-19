// Give a member a role: npm run role -- someone@example.com admin|support|finance|content|mod|user
// (first admin: run this once on the server; after that, roles are changed in the admin panel)
import { db } from "../lib/server/db.ts";
const [email, role] = process.argv.slice(2);
if (!email || !["admin", "support", "finance", "content", "mod", "user"].includes(role)) { console.error("usage: npm run role -- <email> admin|support|finance|content|mod|user"); process.exit(1); }
const r = await db.query("UPDATE users SET role=$2 WHERE lower(email)=lower($1) RETURNING id", [email, role]);
console.log(r.rowCount ? `user ${r.rows[0].id} is now ${role}` : "no such user");
await db.query("INSERT INTO mod_log(actor_id,action,kind,ref,note) VALUES(NULL,'role','user',$1,$2)", [String(r.rows[0]?.id ?? 0), `cli ${role}`]).catch(() => 0);
await db.end();
