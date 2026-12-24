// Article covers, generated from the title and the category so every cover is in the site's own visual language and
// costs nothing to regenerate: near-black surface, thin white line art, a dot-matrix price path in the accent colour.
// The drawing is SVG (rasterised by sharp); the Persian text is laid out by Pango with the site's own font file, which
// handles joining, right-to-left order and mixed Latin terms. Server only.
import path from "node:path";
import sharp from "sharp";
import { brand } from "../brand";
import { categoryOf } from "./categories";

const W = 1200, H = 630;
const FONT = path.join(process.cwd(), "public/fonts/IRANYekanXVF.ttf");
const ACCENT = brand.accent, INK = "#0a0a0b";

function rng(seed: string) { let h = 2166136261; for (const c of seed) { h ^= c.codePointAt(0)!; h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; }
const L = `fill="none" stroke="#fff" stroke-opacity=".82" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;   // main line
const F = `fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`;  // faint line
const Aw = (w: number) => `fill="none" stroke="${ACCENT}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const A = Aw(3);                                                                                                               // accent line
const B = `fill="#141416" stroke="#fff" stroke-opacity=".82" stroke-width="2" stroke-linejoin="round"`;                         // filled shape

/** Line illustration per category, drawn in a 400×400 box. */
const MOTIF: Record<string, string> = {
  bourse: `<rect x="40" y="70" width="320" height="230" rx="18" ${B}/><path d="M40 122h320" ${F}/><rect x="64" y="146" width="120" height="130" rx="8" ${L}/><rect x="196" y="146" width="140" height="58" rx="8" ${L}/><rect x="196" y="216" width="64" height="60" rx="8" ${L}/><rect x="272" y="216" width="64" height="60" rx="8" ${F}/><path d="M80 250l28-34 24 16 38-52" ${A}/><circle cx="66" cy="96" r="5" fill="#fff" fill-opacity=".5"/><circle cx="86" cy="96" r="5" fill="#fff" fill-opacity=".25"/>`,
  tablo: `<rect x="50" y="60" width="300" height="280" rx="18" ${B}/>${[0, 1, 2, 3, 4].map((i) => `<path d="M200 ${104 + i * 44}h${-30 - ((i * 37) % 90)}" stroke="#089981" stroke-width="16" stroke-linecap="round" stroke-opacity="${0.95 - i * 0.14}"/><path d="M212 ${104 + i * 44}h${28 + ((i * 53) % 100)}" stroke="#f23645" stroke-width="16" stroke-linecap="round" stroke-opacity="${0.95 - i * 0.14}"/>`).join("")}<path d="M206 84v232" ${F}/>`,
  technical: `<path d="M40 330h330M40 330V60" ${F}/>${[[70, 250, 290, 210, 300, 1], [110, 215, 255, 180, 262, 1], [150, 190, 232, 170, 244, 0], [190, 200, 208, 150, 220, 1], [230, 160, 190, 120, 200, 1], [270, 130, 172, 110, 180, 0], [310, 140, 150, 80, 160, 1]].map(([x, t, b, hi, lo, up]) => `<path d="M${x} ${hi}v${lo - hi}" stroke="${up ? "#089981" : "#f23645"}" stroke-width="2"/><rect x="${x - 10}" y="${t}" width="20" height="${b - t}" rx="3" fill="${up ? "#089981" : "#f23645"}"/>`).join("")}<path d="M52 318L350 108" ${A} stroke-dasharray="2 9"/>`,
  indicators: `<rect x="40" y="56" width="320" height="170" rx="16" ${B}/><path d="M60 190c30-10 40-70 70-60s30 40 60 20 40-70 70-60 40 30 80-20" ${L}/><path d="M60 170c40 0 50-40 80-34s40 26 70 14 50-46 130-44" ${A}/><rect x="40" y="244" width="320" height="100" rx="16" ${B}/><path d="M56 268h288M56 320h288" ${F} stroke-dasharray="4 7"/><path d="M60 300c24-40 40-40 60 0s40 30 60-10 40-30 60 4 40 20 80-30" ${A}/>`,
  fundamental: `<rect x="70" y="50" width="220" height="290" rx="16" ${B}/><path d="M100 100h120M100 132h160M100 164h90" ${F}/><path d="M104 300v-50M144 300v-84M184 300v-64M224 300v-110" stroke="#fff" stroke-opacity=".82" stroke-width="14" stroke-linecap="round"/><circle cx="296" cy="270" r="58" ${B}/><path d="M270 282l18-22 14 12 22-28" ${A}/><path d="M338 312l30 30" ${L}/>`,
  gold: `<circle cx="170" cy="200" r="120" ${B}/><circle cx="170" cy="200" r="94" ${F} stroke-dasharray="3 8"/><path d="M130 232l26-34 22 18 34-46" ${A}/><circle cx="300" cy="286" r="62" ${B}/><circle cx="300" cy="286" r="44" ${F}/><path d="M286 300l12-22 16 12" ${L}/>`,
  currency: `<circle cx="140" cy="170" r="86" ${B}/><path d="M112 190c8 14 48 16 50-6 2-24-50-12-48-36 2-20 38-22 48-8M138 116v108" ${L}/><circle cx="278" cy="262" r="78" ${B}/><path d="M250 232h56M278 232v66" ${L}/><path d="M226 98c40-28 96-10 112 34M332 110l8 24-24 4" ${A}/><path d="M190 330c-44 8-84-18-92-56M88 296l-2-24 22 6" ${A}/>`,
  crypto: `<path d="M200 50l112 64v130l-112 64-112-64V114z" ${B}/><path d="M200 50v258M88 114l224 130M312 114L88 244" ${F}/><circle cx="200" cy="179" r="34" ${B}/><path d="M186 190l10-14 8 8 12-16" ${A}/>${[[200, 50], [312, 114], [312, 244], [200, 308], [88, 244], [88, 114]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="${INK}" stroke="#fff" stroke-opacity=".82" stroke-width="2"/>`).join("")}<path d="M312 244l44 44M88 114L50 80" ${F}/><circle cx="364" cy="296" r="9" fill="${ACCENT}"/><circle cx="44" cy="74" r="7" fill="${ACCENT}"/>`,
  funds: `<circle cx="180" cy="190" r="118" ${B}/><circle cx="180" cy="190" r="58" ${L}/><path d="M180 72v60M282 249l-52-30M78 249l52-30" ${L}/><path d="M180 72a118 118 0 0 1 102 177" ${Aw(6)}/><rect x="270" y="270" width="100" height="70" rx="12" ${B}/><path d="M288 322v-18M310 322v-34M332 322v-26M354 322v-40" stroke="#fff" stroke-opacity=".82" stroke-width="8" stroke-linecap="round"/>`,
  options: `<path d="M50 330h320M70 350V50" ${F}/><path d="M50 200h320" ${F} stroke-dasharray="4 8"/><path d="M70 260h150l130-170" ${Aw(4)}/><path d="M70 120l150 150h130" ${L}/><circle cx="220" cy="260" r="8" fill="${INK}" stroke="${ACCENT}" stroke-width="3"/><path d="M220 60v280" ${F} stroke-dasharray="2 8"/>`,
  filter: `<path d="M60 70h280l-104 130v110l-72 30V200z" ${B}/><path d="M112 116h176M146 158h108" ${F}/>${[0, 1, 2].map((i) => `<rect x="${250 + i * 8}" y="${240 + i * 34}" width="${120 - i * 8}" height="22" rx="11" ${i === 0 ? `fill="${ACCENT}"` : L}/>`).join("")}<circle cx="110" cy="44" r="6" fill="#fff" fill-opacity=".6"/><circle cx="200" cy="38" r="6" fill="${ACCENT}"/><circle cx="286" cy="46" r="6" fill="#fff" fill-opacity=".3"/>`,
  risk: `<path d="M200 46l124 44v96c0 78-54 128-124 158-70-30-124-80-124-158V90z" ${B}/><path d="M200 82l88 32v72c0 56-38 94-88 118" ${F}/><path d="M146 196l38 38 72-84" ${Aw(5)}/>`,
  algo: `<rect x="40" y="60" width="320" height="230" rx="18" ${B}/><path d="M40 108h320" ${F}/><circle cx="66" cy="84" r="5" fill="#fff" fill-opacity=".5"/><circle cx="86" cy="84" r="5" fill="#fff" fill-opacity=".25"/><path d="M96 150l-30 30 30 30M150 150l30 30-30 30" ${L}/><path d="M210 150h110M210 180h70M210 210h96" ${F}/><path d="M76 262l40-18 30 8 44-22 40 6 50-26 50 4" ${A}/><rect x="150" y="312" width="100" height="44" rx="22" ${B}/><path d="M200 290v22" ${L}/><circle cx="184" cy="334" r="5" fill="${ACCENT}"/><circle cx="216" cy="334" r="5" fill="#fff" fill-opacity=".7"/>`,
};

/** Dot matrix with one lit dot per column along a wandering path: a different path for every article. */
function dots(seed: string) {
  const r = rng(seed); const cols = 34, rows = 16, gap = 14, x0 = 62, y0 = 394; let p = 9 + Math.floor(r() * 4); const out: string[] = [];
  const fade = (c: number) => Math.min(1, (cols - c) / 9); // the grid dissolves towards the text
  for (let c = 0; c < cols; c++) {
    p = Math.max(1, Math.min(rows - 2, p + Math.round((r() - 0.56) * 3.2)));
    for (let k = 0; k < rows; k++) out.push(`<circle cx="${x0 + c * gap}" cy="${y0 + k * gap}" r="${k === p ? 2.6 : 1.5}" fill="${k === p ? "#7da2ff" : "#fff"}" fill-opacity="${((k === p ? 1 : k > p ? 0.16 : 0.07) * fade(c)).toFixed(3)}"/>`);
  }
  return out.join("");
}
function backdrop(category: string, seed: string, chipW: number) {
  const motif = MOTIF[category] ?? MOTIF.technical;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><radialGradient id="g" cx="24%" cy="46%" r="52%"><stop offset="0" stop-color="${ACCENT}" stop-opacity=".30"/><stop offset=".55" stop-color="${ACCENT}" stop-opacity=".06"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></radialGradient></defs>
<rect width="${W}" height="${H}" fill="${INK}"/><rect width="${W}" height="${H}" fill="url(#g)"/>
<g>${dots(seed)}</g>
<g transform="translate(74 44) scale(.86)">${motif}</g>
<rect x="${W - 72 - 52}" y="56" width="52" height="52" rx="13" fill="${ACCENT}"/><path d="M${W - 72 - 41} 92l10-12 6.5 6.5 13-16" fill="none" stroke="#fff" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>
<rect x="${W - 72 - chipW}" y="170" width="${chipW}" height="40" rx="20" fill="#fff" fill-opacity=".08" stroke="#fff" stroke-opacity=".2"/>
<path d="M${W - 72} 548H560" stroke="#fff" stroke-opacity=".14"/>
</svg>`;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** One block of text as a transparent image; the leading right-to-left mark keeps a title that starts with a Latin term in Persian order. */
async function text(s: string, o: { size: number; weight: string; color: string; width?: number; spacing?: number }) {
  const r = await sharp({ text: { text: `<span foreground="${o.color}">\u200f${esc(s)}</span>`, font: `IRANYekanX ${o.weight} ${o.size}`, fontfile: FONT, dpi: 72, rgba: true, align: "right", ...(o.width ? { width: o.width } : {}), ...(o.spacing ? { spacing: o.spacing } : {}) } }).png().toBuffer({ resolveWithObject: true });
  return { data: r.data, w: r.info.width, h: r.info.height };
}

const cache = new Map<string, Buffer>();
/** PNG cover (1200×630) or its thumbnail (600×315) for an article. */
export async function coverPng(a: { slug: string; title: string; category: string; /** pages that are not articles bring their own label and foot line */ chip?: string; foot?: string }, width: 1200 | 600 = 1200): Promise<Buffer> {
  const key = `${width}|${a.slug}|${a.title}|${a.category}|${a.chip ?? ""}`; const hit = cache.get(key); if (hit) return hit;
  const right = W - 72; const n = a.title.length; const size = n <= 26 ? 62 : n <= 44 ? 54 : n <= 62 ? 47 : 41;
  const [title, chip, name, foot] = await Promise.all([
    text(a.title, { size, weight: "Heavy", color: "#ffffff", width: 590, spacing: Math.round(size * 0.34) }),
    text(a.chip ?? categoryOf(a.category)?.fa ?? "آموزش", { size: 21, weight: "Medium", color: "#d6d6da" }),
    text(brand.name, { size: 33, weight: "Black", color: "#ffffff" }),
    text(a.foot ?? `آموزش ${brand.name}  ·  ابزار تحلیل، نه توصیه‌ی خرید و فروش`, { size: 20, weight: "Regular", color: "#8b8b90" }),
  ]);
  const chipW = chip.w + 40; const top = 236 + Math.max(0, Math.round((270 - title.h) / 2.6));
  const full = await sharp(Buffer.from(backdrop(a.category, a.slug, chipW))).composite([
    { input: name.data, left: right - 52 - 16 - name.w, top: 56 + Math.round((52 - name.h) / 2) },
    { input: chip.data, left: right - 20 - chip.w, top: 170 + Math.round((40 - chip.h) / 2) },
    { input: title.data, left: right - title.w, top: Math.min(top, 530 - title.h) },
    { input: foot.data, left: right - foot.w, top: 566 },
  ]).png().toBuffer();
  const out = await sharp(full).resize(width, Math.round((H * width) / W)).png({ compressionLevel: 9 }).toBuffer();
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}
