// Envelope encryption for exchange credentials (spec §13): every credential gets its own random data
// key; the data key is encrypted with the master key. Only the trade service has TRADE_MASTER_KEY.
// To move the master key into a KMS/HSM, replace wrapKey/unwrapKey with calls to it.
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";

function master() {
  const k = Buffer.from(process.env.TRADE_MASTER_KEY ?? "", "base64");
  if (k.length !== 32) throw new Error("TRADE_MASTER_KEY must be 32 bytes, base64 (openssl rand -base64 32)");
  return k;
}
function gcm(key: Buffer, data: Buffer, aad: string) { const iv = randomBytes(12); const c = createCipheriv("aes-256-gcm", key, iv); c.setAAD(Buffer.from(aad)); const ct = Buffer.concat([c.update(data), c.final()]); return Buffer.concat([iv, c.getAuthTag(), ct]); }
function ungcm(key: Buffer, buf: Buffer, aad: string) { const d = createDecipheriv("aes-256-gcm", key, buf.subarray(0, 12)); d.setAAD(Buffer.from(aad)); d.setAuthTag(buf.subarray(12, 28)); return Buffer.concat([d.update(buf.subarray(28)), d.final()]); }
const wrapKey = (dk: Buffer, aad: string) => gcm(master(), dk, `wrap:${aad}`);
const unwrapKey = (w: Buffer, aad: string) => ungcm(master(), w, `wrap:${aad}`);

/** Layout: [2-byte wrapped-key length][wrapped data key][encrypted payload]. aad binds it to one connection. */
export function sealCred(obj: unknown, aad: string): Buffer {
  const dk = randomBytes(32); const w = wrapKey(dk, aad); const body = gcm(dk, Buffer.from(JSON.stringify(obj)), aad);
  const len = Buffer.alloc(2); len.writeUInt16BE(w.length); dk.fill(0);
  return Buffer.concat([len, w, body]);
}
export function openCred<T>(buf: Buffer, aad: string): T {
  const n = buf.readUInt16BE(0); const dk = unwrapKey(buf.subarray(2, 2 + n), aad);
  try { return JSON.parse(ungcm(dk, buf.subarray(2 + n), aad).toString()) as T; } finally { dk.fill(0); }
}
