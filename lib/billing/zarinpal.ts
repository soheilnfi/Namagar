// Zarinpal REST v4. Card data never touches our server: the user pays on the gateway page.
const live = () => !!process.env.ZARINPAL_MERCHANT && process.env.ZARINPAL_SANDBOX !== "1";
export const mockMode = () => !process.env.ZARINPAL_MERCHANT && process.env.NODE_ENV !== "production";
const base = () => (live() ? "https://payment.zarinpal.com" : "https://sandbox.zarinpal.com");

/** The gateway page of a payment that was already requested. */
export const payUrlOf = (authority: string) => (mockMode() ? `/api/billing/mock?authority=${authority}` : `${base()}/pg/StartPay/${authority}`);

export async function requestPayment(amountRial: number, callback: string, description: string): Promise<{ authority: string; payUrl: string }> {
  if (mockMode()) {
    const authority = "MOCK" + crypto.randomUUID().replace(/-/g, "");
    return { authority, payUrl: payUrlOf(authority) };
  }
  if (!process.env.ZARINPAL_MERCHANT) throw new Error("payment gateway not configured");
  const r = await fetch(`${base()}/pg/v4/payment/request.json`, {
    method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ merchant_id: process.env.ZARINPAL_MERCHANT, amount: amountRial, callback_url: callback, description }),
  });
  const j = await r.json();
  if (j?.data?.code !== 100) throw new Error(`zarinpal request failed (${j?.errors?.code ?? r.status})`);
  return { authority: j.data.authority, payUrl: payUrlOf(j.data.authority) };
}

/** Server-to-server verification. 100 = verified now, 101 = already verified earlier. */
export async function verifyPayment(authority: string, amountRial: number): Promise<{ ok: boolean; refId?: string; cardPan?: string }> {
  if (mockMode()) return authority.startsWith("MOCK") ? { ok: true, refId: "MOCK-" + authority.slice(4, 12), cardPan: "6037****1234" } : { ok: false };
  const r = await fetch(`${base()}/pg/v4/payment/verify.json`, {
    method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ merchant_id: process.env.ZARINPAL_MERCHANT, amount: amountRial, authority }),
  });
  const j = await r.json();
  const code = j?.data?.code;
  return code === 100 || code === 101 ? { ok: true, refId: String(j.data.ref_id), cardPan: j.data.card_pan } : { ok: false };
}
