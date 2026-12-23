// Small line illustrations for the company pages, in the language of the home hero: thin white lines, a dot-matrix
// price path in light blue, a soft glow. Plain SVG animated with CSS only (globals.css, .ha-*), so nothing runs in
// script; with reduced motion every drawing stands still in its finished state.
import type { CSSProperties, ReactNode } from "react";

const d = (s: number): CSSProperties => ({ animationDelay: `${s}s` });

/** Dot grid; the dots along a rising path light up from left to right. */
function Dots({ x, y, cols, rows, gap = 8 }: { x: number; y: number; cols: number; rows: number; gap?: number }) {
  const at = (u: number) => Math.round((0.86 - u * 0.68 + Math.sin(u * 11) * 0.1) * (rows - 1));
  return <g>{Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols, r = Math.floor(i / cols), p = at(c / (cols - 1)), on = r === p;
    return <circle key={i} cx={x + c * gap} cy={y + r * gap} r={on ? 1.9 : 1.1} className={on ? "ha-on" : r > p ? "ha-dim2" : "ha-dim"} style={on ? d(c * 0.06) : undefined} />;
  })}</g>;
}
/** A line with a light running along it. */
const Flow = ({ p, s = 0, rev }: { p: string; s?: number; rev?: boolean }) => <><path d={p} className="ha-f" /><path d={p} pathLength={100} className={`ha-flow ${rev ? "rev" : ""}`} style={d(s)} /></>;
const Mark = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <g transform={`translate(${x} ${y}) scale(${s})`}><rect width="64" height="64" rx="16" className="ha-l ha-bg" /><path d="M14 44l12-14 8 8 16-18" pathLength={1} className="ha-a ha-draw" /></g>;
const Person = ({ x, y, on }: { x: number; y: number; on?: boolean }) => <g transform={`translate(${x} ${y})`} className={on ? "ha-a" : "ha-l"}><circle r="22" className="ha-bg" /><circle cy="-5" r="6" /><path d="M-11 12c2-8 20-8 22 0" /></g>;

const ART = {
  // laptop and phone showing the same chart; the app drops onto the phone
  downloads: <>
    <rect x="70" y="60" width="270" height="172" rx="12" className="ha-l ha-bg" /><path d="M44 250h322l-14 14H58z" className="ha-l ha-bg" />
    <Dots x={94} y={92} cols={28} rows={14} />
    <g className="ha-float"><rect x="306" y="112" width="92" height="172" rx="16" className="ha-l ha-bg" /><path d="M340 122h24" className="ha-l" />
      <rect x="330" y="186" width="44" height="44" rx="12" className="ha-a" /><g className="ha-drop"><path d="M352 150v52M343 194l9 9 9-9" className="ha-a" /></g><path d="M334 250h36" className="ha-f" /></g>
  </>,
  // chart on one side, brokerage on the other, orders and fills running between
  brokers: <>
    <rect x="40" y="86" width="140" height="140" rx="22" className="ha-l ha-bg" /><Dots x={62} y={116} cols={13} rows={11} />
    <rect x="290" y="96" width="120" height="120" rx="22" className="ha-l ha-bg" /><path d="M322 140l28-18 28 18zM328 148v28M343 148v28M357 148v28M372 148v28M320 184h60" className="ha-l" />
    <Flow p="M180 134h110" /><Flow p="M180 156h110" s={-1.2} rev /><Flow p="M180 178h110" s={-0.6} />
    <circle cx="235" cy="156" r="17" className="ha-l ha-bg" /><path d="M228 155v-4a7 7 0 0 1 14 0v4M226 155h18v10h-18z" className="ha-a" />
  </>,
  // the logo on its construction grid
  media: <>
    <path d="M60 160h320M220 20v280M90 30l260 260M350 30L90 290" className="ha-f" /><circle cx="220" cy="160" r="124" className="ha-f" /><circle cx="220" cy="160" r="88" className="ha-f ha-spin" strokeDasharray="4 8" />
    <Mark x={140} y={80} s={2.5} />
    {["#2962FF", "#089981", "#F23645"].map((c, i) => <circle key={c} cx={196 + i * 24} cy={292} r="7" fill={c} className="ha-pop" style={d(0.8 + i * 0.15)} />)}
  </>,
  // a board with a lesson being drawn, the class in front of it
  education: <>
    <rect x="80" y="34" width="280" height="170" rx="10" className="ha-l ha-bg" /><path d="M106 178h228M106 178V60" className="ha-f" />
    <path d="M112 166l36-28 28 14 40-44 30 18 40-46 34 10" pathLength={1} className="ha-a ha-draw loop" /><path d="M112 130L326 70" pathLength={1} className="ha-l ha-draw loop" strokeDasharray="1" style={d(0.6)} />
    {[110, 183, 257, 330].map((x, i) => <g key={x} className="ha-nod" style={d(i * 0.4)}><circle cx={x} cy="240" r="11" className="ha-l ha-bg" /><path d={`M${x - 24} 288c2-34 46-34 48 0`} className="ha-l ha-bg" /></g>)}
  </>,
  // layers of the platform under someone else's name
  business: <>
    {[0, 1, 2].map((i) => <g key={i} className="ha-layer" style={{ "--i": i } as CSSProperties}><path d={`M220 ${196 - i * 52}l130 48-130 48-130-48z`} className={i === 2 ? "ha-a ha-bg" : "ha-l ha-bg"} />
      {i === 2 && <path d="M172 144l28-14 20 12 46-22" pathLength={1} className="ha-a ha-draw loop" />}</g>)}
  </>,
  // four markets, one view
  about: <>
    {[["بورس", 54], ["طلا", 124], ["ارز", 194], ["رمزارز", 264]].map(([t, y], i) => <g key={t}><Flow p={`M112 ${y}C200 ${y} 210 160 288 160`} s={-i * 0.7} /><rect x="30" y={+y - 17} width="82" height="34" rx="17" className="ha-l ha-bg" /><text x="71" y={+y + 5} className="ha-t">{t}</text></g>)}
    <circle cx="332" cy="160" r="60" className="ha-pulse" /><Mark x={292} y={120} s={1.25} />
  </>,
  // a post being written
  blog: <>
    <g className="ha-float"><rect x="190" y="50" width="180" height="224" rx="14" className="ha-f ha-bg" transform="rotate(5 280 160)" /></g>
    <rect x="110" y="42" width="190" height="236" rx="14" className="ha-l ha-bg" /><rect x="130" y="62" width="150" height="76" rx="8" className="ha-f" /><path d="M140 126l30-24 24 12 34-32 42 12" pathLength={1} className="ha-a ha-draw loop" />
    {[164, 186, 208, 230, 252].map((y, i) => <path key={y} d={`M280 ${y}H${i === 4 ? 210 : 130 + (i % 2) * 22}`} pathLength={1} className="ha-l ha-draw loop" style={d(0.5 + i * 0.35)} />)}
  </>,
  // a chart built block by block, one place still open
  careers: <>
    <path d="M70 270h300" className="ha-l" />
    {[2, 3, 3, 5].map((n, c) => Array.from({ length: n }, (_, r) => { const open = c === 3 && r === 4; const x = 86 + c * 70, y = 226 - r * 44;
      return open ? <g key={`${c}${r}`}><rect x={x} y={y} width="58" height="36" rx="8" className="ha-f" strokeDasharray="5 5" /><rect x={x} y={y} width="58" height="36" rx="8" className="ha-a ha-bg ha-land" /></g>
        : <rect key={`${c}${r}`} x={x} y={y} width="58" height="36" rx="8" className="ha-l ha-bg ha-pop" style={d(c * 0.15 + r * 0.1)} />; }))}
  </>,
  // you in the middle, friends joining
  partners: <>
    {[[80, 70], [90, 250], [360, 66], [356, 252]].map(([x, y], i) => <g key={x}><Flow p={`M${x} ${y}L220 160`} s={-i * 0.6} /><g className="ha-pop" style={d(0.3 + i * 0.25)}><Person x={x} y={y} /></g></g>)}
    <circle cx="220" cy="160" r="52" className="ha-pulse" /><g transform="translate(220 160) scale(1.6) translate(-220 -160)"><Person x={220} y={160} on /></g>
  </>,
  // the message reaching its audience
  advertising: <>
    {[0, 1, 2].map((i) => <circle key={i} cx="150" cy="160" r="110" className="ha-wave" style={d(-i * 1.3)} />)}
    <path d="M122 146h22l34-20v68l-34-20h-22zM132 174l6 22h12l-5-22" className="ha-a ha-bg" />
    {[[300, 70], [352, 118], [292, 160], [362, 186], [306, 246]].map(([x, y], i) => <g key={y} className="ha-nod" style={d(i * 0.3)}><Person x={x} y={y} on={i === 2} /></g>)}
  </>,
  // keyboard focus stepping through controls of growing text
  accessibility: <>
    <circle cx="220" cy="118" r="74" className="ha-l ha-bg" /><circle cx="220" cy="118" r="92" className="ha-f ha-spin" strokeDasharray="4 9" /><circle cx="220" cy="78" r="9" className="ha-a" /><path d="M182 102c24 8 52 8 76 0M220 108v24M220 132l-18 36M220 132l18 36" className="ha-a" />
    {[0, 1, 2].map((i) => <g key={i}><rect x={92 + i * 90} y="240" width="76" height="44" rx="12" className="ha-f" /><text x={130 + i * 90} y={268 + i} className="ha-t" style={{ fontSize: 14 + i * 5 }}>الف</text></g>)}
    <rect x="87" y="235" width="86" height="54" rx="16" className="ha-a ha-focus" />
  </>,
  // one line of code becomes a live widget on another site
  widgets: <>
    <rect x="150" y="50" width="250" height="210" rx="14" className="ha-l ha-bg" /><path d="M150 80h250" className="ha-l" />{[166, 180, 194].map((x) => <circle key={x} cx={x} cy="65" r="3" className="ha-l" />)}
    <path d="M170 104h90M170 122h64" className="ha-f" /><g className="ha-pop" style={d(0.5)}><rect x="206" y="140" width="176" height="102" rx="12" className="ha-a ha-bg" /><Dots x={224} y={158} cols={18} rows={9} /></g>
    <Flow p="M118 192H206" /><g className="ha-float"><rect x="34" y="162" width="84" height="60" rx="14" className="ha-l ha-bg" /><path d="M62 180l-12 12 12 12M90 180l12 12-12 12M81 176l-10 32" className="ha-a" /></g>
  </>,
  // question, answer
  help: <>
    <g className="ha-float"><path d="M250 50h110a18 18 0 0 1 18 18v56a18 18 0 0 1-18 18h-14l-14 18-4-18h-78a18 18 0 0 1-18-18V68a18 18 0 0 1 18-18z" className="ha-l ha-bg" /><path d="M292 84c0-17 26-17 26 0 0 11-13 11-13 21M305 116v1" className="ha-a" strokeWidth="2.4" /></g>
    <path d="M80 150h150a18 18 0 0 1 18 18v74a18 18 0 0 1-18 18H120l-18 20-4-20H80a18 18 0 0 1-18-18v-74a18 18 0 0 1 18-18z" className="ha-l ha-bg" />
    {[180, 204, 228].map((y, i) => <path key={y} d={`M226 ${y}H${i === 2 ? 150 : 86}`} pathLength={1} className={`${i ? "ha-l" : "ha-a"} ha-draw loop`} style={d(0.4 + i * 0.4)} />)}
  </>,
} satisfies Record<string, ReactNode>;
export type ArtName = keyof typeof ART;

export default function HeroArt({ name }: { name: ArtName }) {
  return <div className="st-art" aria-hidden><svg viewBox="0 0 440 320" fill="none" direction="rtl">{ART[name]}</svg></div>;
}
