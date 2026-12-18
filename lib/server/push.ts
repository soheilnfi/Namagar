import webpush from "web-push";
import { db } from "./db";

let ready = false;
function init() {
  if (ready) return true;
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: sub } = process.env;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(sub || "mailto:admin@localhost", pub, priv); ready = true; return true;
}
/** Send to every browser of a user; drop subscriptions the push service says are gone. */
export async function pushToUser(userId: number, payload: { title: string; body: string; url?: string }) {
  if (!init()) return 0;
  const subs = (await db.query("SELECT endpoint,p256dh,auth FROM push_subscriptions WHERE user_id=$1", [userId])).rows;
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 600 }); sent++; }
    catch (e) { const code = (e as { statusCode?: number }).statusCode; if (code === 404 || code === 410) await db.query("DELETE FROM push_subscriptions WHERE endpoint=$1", [s.endpoint]); }
  }));
  return sent;
}
