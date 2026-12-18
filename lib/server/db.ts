import { Pool } from "pg";
const g = globalThis as unknown as { __pool?: Pool };
export const db = (g.__pool ??= new Pool({ connectionString: process.env.DATABASE_URL, max: 10 }));
