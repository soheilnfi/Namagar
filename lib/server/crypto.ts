import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
// AES-256-GCM for sensitive rows (portfolio). Layout: version(1) | iv(12) | tag(16) | ciphertext.
// Key rotation: add a new version byte and key; keep the old key to read old rows.
function key(): Buffer {
  const k = Buffer.from(process.env.PORTFOLIO_KEY || "", "base64");
  if (k.length !== 32) throw new Error("PORTFOLIO_KEY must be 32 bytes base64");
  return k;
}
export function seal(obj: unknown, aad: string): Buffer {
  const iv = randomBytes(12); const c = createCipheriv("aes-256-gcm", key(), iv); c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), ct]);
}
export function open<T>(b: Buffer, aad: string): T {
  if (b[0] !== 1) throw new Error("unknown version");
  const d = createDecipheriv("aes-256-gcm", key(), b.subarray(1, 13)); d.setAAD(Buffer.from(aad)); d.setAuthTag(b.subarray(13, 29));
  return JSON.parse(Buffer.concat([d.update(b.subarray(29)), d.final()]).toString("utf8"));
}
