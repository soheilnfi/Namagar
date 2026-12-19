export type Side = "buy" | "sell";
export type OrderReq = { symbol: string; side: Side; type: "market" | "limit"; qty: number; price?: number; tif: "day" | "gtc" | "date"; expiresAt?: string; clientId: string };
export type Balance = { asset: string; free: number; locked: number };
export type Fill = { status: "open" | "partial" | "filled" | "canceled" | "rejected"; filledQty: number; avgPrice: number | null; fee: number; exchangeId?: string; error?: string };
export type Conn = { id: number; userId: number; level: "read" | "trade"; cred: Record<string, string> };
export type Market = { symbol: string; base: string; quote: "IRT" | "USDT"; market: "crypto" | "tse" | "gold" };

export interface Adapter {
  id: string; name: string; kind: "crypto" | "tse" | "gold";
  /** false: listed in the UI but cannot be connected (needs a contract, licence or verification). */
  ready(): boolean; note: string;
  credFields: { key: string; label: string; secret?: boolean }[];
  markets(): Market[];
  /** Validate credentials; for trading level the key must not be able to withdraw. Returns a hint for the user. */
  validate(cred: Record<string, string>, level: "read" | "trade", connId?: number): Promise<{ ok: true; hint: string } | { ok: false; error: string }>;
  balances(c: Conn): Promise<Balance[]>;
  place(c: Conn, o: OrderReq & { id: string }): Promise<Fill>;
  cancel(c: Conn, exchangeId: string): Promise<void>;
  status(c: Conn, exchangeId: string): Promise<Fill>;
  onConnect?(connId: number): Promise<void>;
}
