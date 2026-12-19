// Black-Scholes (European) pricing, Greeks, implied volatility and strategy payoff.
// TSE options are European-style with cash or physical settlement at expiry.
// Reference test: Hull, Options Futures & Other Derivatives, Ex. 15.6 (S=42, K=40, r=10%, σ=20%, T=0.5).

const SQ2PI = Math.sqrt(2 * Math.PI);
export const pdf = (x: number) => Math.exp(-0.5 * x * x) / SQ2PI;
/** Normal CDF (Zelen & Severo 26.2.17 refined via erf, |err| < 1e-7). */
export function cdf(x: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const p = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const v = 1 - pdf(x) * p; return x >= 0 ? v : 1 - v;
}
export type Kind = "call" | "put";
export type BSIn = { S: number; K: number; T: number; r: number; sigma: number; kind: Kind };

export function bs({ S, K, T, r, sigma, kind }: BSIn) {
  if (T <= 0 || sigma <= 0) {
    const iv = kind === "call" ? Math.max(0, S - K) : Math.max(0, K - S);
    return { price: iv, delta: kind === "call" ? (S > K ? 1 : 0) : (S < K ? -1 : 0), gamma: 0, theta: 0, vega: 0, rho: 0 };
  }
  const sq = Math.sqrt(T); const d1 = (Math.log(S / K) + (r + (sigma * sigma) / 2) * T) / (sigma * sq); const d2 = d1 - sigma * sq;
  const disc = K * Math.exp(-r * T);
  const price = kind === "call" ? S * cdf(d1) - disc * cdf(d2) : disc * cdf(-d2) - S * cdf(-d1);
  const gamma = pdf(d1) / (S * sigma * sq); const vega = (S * pdf(d1) * sq) / 100; // per 1 vol point
  const thetaY = kind === "call" ? -(S * pdf(d1) * sigma) / (2 * sq) - r * disc * cdf(d2) : -(S * pdf(d1) * sigma) / (2 * sq) + r * disc * cdf(-d2);
  const rho = (kind === "call" ? T * disc * cdf(d2) : -T * disc * cdf(-d2)) / 100;
  return { price, delta: kind === "call" ? cdf(d1) : cdf(d1) - 1, gamma, theta: thetaY / 365, vega, rho };
}

/** Implied volatility by bisection (robust for deep ITM/OTM). null when price is outside no-arbitrage bounds. */
export function impliedVol(price: number, p: Omit<BSIn, "sigma">): number | null {
  const lower = p.kind === "call" ? Math.max(0, p.S - p.K * Math.exp(-p.r * p.T)) : Math.max(0, p.K * Math.exp(-p.r * p.T) - p.S);
  const upper = p.kind === "call" ? p.S : p.K * Math.exp(-p.r * p.T);
  if (!(price > lower + 1e-9) || price >= upper || p.T <= 0) return null;
  let lo = 1e-4, hi = 5;
  for (let i = 0; i < 100; i++) { const mid = (lo + hi) / 2; if (bs({ ...p, sigma: mid }).price > price) hi = mid; else lo = mid; if (hi - lo < 1e-6) break; }
  return (lo + hi) / 2;
}

// ---- strategies ----
export type Leg = { type: "call" | "put" | "stock"; side: 1 | -1; qty: number; strike: number; premium: number };
/** P&L at expiry for one unit set of legs, at underlying price S. */
export function payoffAt(legs: Leg[], S: number) {
  return legs.reduce((s, l) => {
    const v = l.type === "stock" ? S - l.premium : (l.type === "call" ? Math.max(0, S - l.strike) : Math.max(0, l.strike - S)) - l.premium;
    return s + l.side * l.qty * v;
  }, 0);
}
/** P&L before expiry (Black-Scholes value of each leg). */
export function valueAt(legs: Leg[], S: number, T: number, r: number, sigma: number) {
  return legs.reduce((s, l) => {
    const v = l.type === "stock" ? S - l.premium : bs({ S, K: l.strike, T, r, sigma, kind: l.type }).price - l.premium;
    return s + l.side * l.qty * v;
  }, 0);
}
export function analyze(legs: Leg[], spot: number) {
  const ks = legs.filter((l) => l.type !== "stock").map((l) => l.strike);
  const lo = Math.max(0, Math.min(spot, ...ks) * 0.5), hi = Math.max(spot, ...ks) * 1.5;
  const N = 600; const xs = Array.from({ length: N + 1 }, (_, i) => lo + ((hi - lo) * i) / N);
  const ys = xs.map((x) => payoffAt(legs, x));
  const breakevens: number[] = [];
  for (let i = 1; i < xs.length; i++) if (Math.sign(ys[i]) !== Math.sign(ys[i - 1]) && ys[i] !== 0) breakevens.push(xs[i - 1] + ((xs[i] - xs[i - 1]) * -ys[i - 1]) / (ys[i] - ys[i - 1]));
  // slope beyond the range tells whether profit/loss is unbounded
  const slopeUp = legs.reduce((s, l) => s + l.side * l.qty * (l.type === "put" ? 0 : 1), 0);
  const slopeDown = legs.reduce((s, l) => s + l.side * l.qty * (l.type === "call" ? 0 : -1), 0);
  return {
    xs, ys, breakevens,
    maxProfit: slopeUp > 0 ? Infinity : Math.max(...ys, slopeDown < 0 ? payoffAt(legs, 0) : -Infinity),
    maxLoss: slopeUp < 0 ? -Infinity : Math.min(...ys, slopeDown > 0 ? payoffAt(legs, 0) : Infinity),
  };
}
/** Probability that S_T ends above x under lognormal dynamics. */
export const probAbove = (S: number, x: number, T: number, r: number, sigma: number) =>
  x <= 0 ? 1 : cdf((Math.log(S / x) + (r - (sigma * sigma) / 2) * T) / (sigma * Math.sqrt(T)));
export function probProfit(legs: Leg[], S: number, T: number, r: number, sigma: number) {
  // integrate over a fine grid of terminal prices
  const a = analyze(legs, S); let p = 0;
  for (let i = 1; i < a.xs.length; i++) if ((a.ys[i] + a.ys[i - 1]) / 2 > 0) p += probAbove(S, a.xs[i - 1], T, r, sigma) - probAbove(S, a.xs[i], T, r, sigma);
  if (a.ys[a.ys.length - 1] > 0) p += probAbove(S, a.xs[a.xs.length - 1], T, r, sigma);
  if (a.ys[0] > 0) p += 1 - probAbove(S, a.xs[0], T, r, sigma);
  return p;
}
/** Covered call: buy stock at S, sell call at premium. Returns in %; annualized is simple (×365/days), not compounded. */
export function coveredCall(S: number, K: number, premium: number, days: number) {
  const cost = S - premium;
  const staticReturn = ((Math.min(K, S) - cost) / cost) * 100; // price unchanged at expiry
  const ifCalledReturn = ((K - cost) / cost) * 100;              // price at or above K at expiry
  return { cost, staticReturn, ifCalledReturn, annualized: days > 0 ? (staticReturn * 365) / days : NaN, downsideProtection: (premium / S) * 100 };
}

// ---- binomial (Cox-Ross-Rubinstein) ----
/** CRR binomial price. `american` allows early exercise (TSE options are European; shown for comparison). */
export function binomial({ S, K, T, r, sigma, kind }: BSIn, steps = 200, american = false): number {
  if (T <= 0 || sigma <= 0) return kind === "call" ? Math.max(0, S - K) : Math.max(0, K - S);
  const dt = T / steps; const u = Math.exp(sigma * Math.sqrt(dt)); const d = 1 / u;
  const disc = Math.exp(-r * dt); const q = (Math.exp(r * dt) - d) / (u - d);
  const pay = (s: number) => (kind === "call" ? Math.max(0, s - K) : Math.max(0, K - s));
  const v = new Float64Array(steps + 1);
  for (let i = 0; i <= steps; i++) v[i] = pay(S * Math.pow(u, steps - i) * Math.pow(d, i));
  for (let n = steps - 1; n >= 0; n--) for (let i = 0; i <= n; i++) {
    const cont = disc * (q * v[i] + (1 - q) * v[i + 1]);
    v[i] = american ? Math.max(cont, pay(S * Math.pow(u, n - i) * Math.pow(d, i))) : cont;
  }
  return v[0];
}

// ---- margin ----
/** Initial margin for a short option, per share, in the shape of the TSE rule:
 *  max(A·S − OTM, B·K), rounded up to a multiple of C. A, B, C are set per underlying by the exchange,
 *  so they are inputs here (defaults: A 20%, B 10%, C 10,000 toman per contract → 10 per share). */
export function shortMargin(kind: Kind, S: number, K: number, a = 0.2, b = 0.1, roundTo = 10) {
  const otm = kind === "call" ? Math.max(0, K - S) : Math.max(0, S - K);
  const m = Math.max(a * S - otm, b * K);
  return roundTo > 0 ? Math.ceil(m / roundTo) * roundTo : m;
}
