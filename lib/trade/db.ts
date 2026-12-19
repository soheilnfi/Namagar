// The trade service's own connection. In production point TRADE_DATABASE_URL at a role that alone can
// touch the trade_* tables (or at a separate database); locally it falls back to DATABASE_URL.
import { Pool } from "pg";
const g = globalThis as unknown as { __tradePool?: Pool };
export const tdb = (g.__tradePool ??= new Pool({ connectionString: process.env.TRADE_DATABASE_URL ?? process.env.DATABASE_URL, max: 5 }));
