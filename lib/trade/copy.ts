// Copy trading: a leader's filled order is mirrored to each active follower at follower qty = leader qty × ratio.
// Follower orders go through the follower's own risk checks; a failure for one follower never blocks the rest.
import { tdb } from "./db";
import { place } from "./service";
import { ADAPTERS } from "./adapters";
import { liveCopyAllowed } from "./algo";

export async function mirror(leaderId: number, o: { id: string; symbol: string; side: "buy" | "sell"; qty: number }) {
  const subs = (await tdb.query(`SELECT t.id, t.follower_id, t.connection_id, t.ratio::float8, c.adapter FROM trade_copies t JOIN trade_connections c ON c.id=t.connection_id
    JOIN trade_settings ls ON ls.user_id=t.leader_id AND ls.copy_leader
    WHERE t.leader_id=$1 AND t.status='active' AND c.status<>'revoked'`, [leaderId])).rows;
  for (const s of subs) {
    if (!liveCopyAllowed(s.adapter) || !ADAPTERS[s.adapter]?.markets().some((m) => m.symbol === o.symbol)) continue;
    const qty = Math.floor(o.qty * s.ratio * 1e8) / 1e8; if (!(qty > 0)) continue;
    await place(Number(s.follower_id), { connectionId: Number(s.connection_id), symbol: o.symbol, side: o.side, type: "market", qty, tif: "gtc", clientId: `copy-${o.id}-${s.id}`, origin: `copy:${o.id}` })
      .catch((e) => console.warn("copy", s.id, (e as Error).message));
  }
}
