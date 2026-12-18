// Pure indicator math. Output arrays align with input; NaN where undefined.
export type Series = number[];

export function sma(v: Series, n: number): Series {
  const out = new Array(v.length).fill(NaN); let s = 0;
  for (let i = 0; i < v.length; i++) { s += v[i]; if (i >= n) s -= v[i - n]; if (i >= n - 1) out[i] = s / n; }
  return out;
}
export function ema(v: Series, n: number): Series {
  const out = new Array(v.length).fill(NaN); const k = 2 / (n + 1);
  if (v.length < n) return out;
  let e = v.slice(0, n).reduce((a, b) => a + b, 0) / n; out[n - 1] = e;
  for (let i = n; i < v.length; i++) { e = v[i] * k + e * (1 - k); out[i] = e; }
  return out;
}
export function bollinger(v: Series, n = 20, mult = 2) {
  const mid = sma(v, n); const up = [...mid]; const lo = [...mid];
  for (let i = n - 1; i < v.length; i++) {
    let q = 0; for (let j = i - n + 1; j <= i; j++) q += (v[j] - mid[i]) ** 2;
    const sd = Math.sqrt(q / n); up[i] = mid[i] + mult * sd; lo[i] = mid[i] - mult * sd;
  }
  return { mid, up, lo };
}
/** Wilder RSI. */
export function rsi(v: Series, n = 14): Series {
  const out = new Array(v.length).fill(NaN); if (v.length <= n) return out;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = v[i] - v[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= n; l /= n; out[n] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  for (let i = n + 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = l === 0 ? 100 : 100 - 100 / (1 + g / l);
  }
  return out;
}
export function macd(v: Series, fast = 12, slow = 26, signal = 9) {
  const f = ema(v, fast), s = ema(v, slow);
  const line = v.map((_, i) => f[i] - s[i]);
  const start = line.findIndex((x) => !Number.isNaN(x));
  const sig = new Array(v.length).fill(NaN);
  if (start >= 0) { const e = ema(line.slice(start), signal); e.forEach((x, i) => (sig[start + i] = x)); }
  return { line, signal: sig, hist: line.map((x, i) => x - sig[i]) };
}
