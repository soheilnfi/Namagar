// Stock-exchange brokers (TSE). Placeholder: connecting to a broker's order system needs a contract with the
// broker (OMS access such as their API or FIX gateway) and SEO rules on algorithmic orders. The adapter
// interface is ready; fill in place/cancel/status once a broker signs.
import type { Adapter } from "../types";
const NO = async (): Promise<never> => { throw new Error("اتصال کارگزاری هنوز فعال نیست"); };
export const broker: Adapter = {
  id: "tse-broker", name: "کارگزاری بورس (به‌زودی)", kind: "tse",
  note: "نیازمند قرارداد با کارگزاری و دسترسی به سامانه‌ی معاملاتی آن (OMS). پس از امضای قرارداد فعال می‌شود.",
  ready: () => false, credFields: [{ key: "username", label: "نام کاربری کارگزاری" }, { key: "password", label: "رمز", secret: true }],
  markets: () => [], async validate() { return { ok: false, error: "اتصال کارگزاری هنوز فعال نیست" }; },
  balances: NO, place: NO, cancel: NO, status: NO,
};
