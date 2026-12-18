// Inline stroke icons (no external icon fonts: works when foreign CDNs are blocked).
const P: Record<string, string> = {
  search: "M11 11l5 5M7.5 13a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11z",
  plus: "M9 3v12M3 9h12",
  candles: "M5 2v3M5 12v4M3 5h4v7H3zM13 2v5M13 13v3M11 7h4v6h-4z",
  bars: "M5 2v14M3 5h2M5 11h2M13 2v14M11 7h2M13 13h2",
  line: "M2 14l4-6 4 3 6-8",
  area: "M2 14l4-6 4 3 6-8v13H2z",
  fx: "M3 15c3 0 3-12 6-12M5 8h5M11 8l5 7M16 8l-5 7",
  sun: "M9 12.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM9 1v2M9 15v2M1 9h2M15 9h2M3.3 3.3l1.4 1.4M13.3 13.3l1.4 1.4M3.3 14.7l1.4-1.4M13.3 4.7l1.4-1.4",
  moon: "M15 11A7 7 0 0 1 7 3a7 7 0 1 0 8 8z",
  gear: "M9 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 1.5v2M9 14.5v2M1.5 9h2M14.5 9h2M3.7 3.7l1.4 1.4M12.9 12.9l1.4 1.4M3.7 14.3l1.4-1.4M12.9 5.1l1.4-1.4",
  user: "M9 9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 16.5c.8-3.2 3.4-5 6.5-5s5.7 1.8 6.5 5",
  cursor: "M9 2v14M2 9h14",
  trend: "M3 15L15 3M3 15h0M15 3h0",
  ray: "M3 13L16 4M3 13h0",
  hline: "M1 9h16M9 9h0",
  vline: "M9 1v16",
  rect: "M3 4h12v10H3z",
  fib: "M2 3h14M2 7h14M2 10h14M2 15h14",
  list: "M6 4h10M6 9h10M6 14h10M2 4h.01M2 9h.01M2 14h.01",
  trash: "M3 5h12M7 5V3h4v2M5 5l1 11h6l1-11",
};
export function Icon({ n, size = 18 }: { n: string; size?: number }) {
  const big = n === "trend" || n === "ray";
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth={big ? 1.4 : 1.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={P[n] ?? ""} />
      {big && <><circle cx="3" cy={n === "ray" ? 13 : 15} r="1.6" fill="currentColor" /><circle cx={n === "ray" ? 9.5 : 15} cy={n === "ray" ? 8.5 : 3} r="1.6" fill="currentColor" /></>}
    </svg>
  );
}
