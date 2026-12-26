// The app menu and the website menu: defaults live in code, the admin panel stores only what differs from them
// (hidden, renamed, reordered), so a deploy that adds a page shows it without anyone touching the settings.
export type NavItem = { href: string; ic: string; fa: string; sub?: string };
export type NavGroup = { fa: string; items: NavItem[] };
/** Stored under the `nav` and `siteNav` settings. A group is known by its default name, an item by its address. */
export type NavOverride = {
  groups: { id: string; fa?: string; hidden?: boolean; items?: string[] }[];
  items: Record<string, { fa?: string; sub?: string; hidden?: boolean }>;
  custom: { group: string; href: string; fa: string; sub?: string; ic?: string }[];
};
export const NO_OVERRIDE: NavOverride = { groups: [], items: {}, custom: [] };
export const MAX_CUSTOM = 8;
/** A page of this site, never another site: one leading slash, no scheme, no protocol-relative address. */
export const sitePath = (h: string) => /^\/(?!\/)[^\s\\]{0,199}$/.test(h);

/** Puts the listed keys in the listed order inside the slots they already hold; everything not listed (a page added
 *  after the order was saved) keeps its own slot, and listed keys that no longer exist are skipped. */
export function reorder<T>(list: T[], key: (x: T) => string, order: string[] | undefined): T[] {
  if (!order?.length) return list;
  const by = new Map(list.map((x) => [key(x), x])); const want = [...new Set(order)].filter((k) => by.has(k)); const listed = new Set(want);
  let n = 0; return list.map((x) => (listed.has(key(x)) ? by.get(want[n++])! : x));
}
const text = (v: string | undefined, d: string | undefined) => (v?.trim() ? v.trim() : d);

/** The menu to show: defaults with the stored overrides applied. Feature flags are applied by the caller, after this. */
export function applyNav(defaults: NavGroup[], ov: Partial<NavOverride> | null | undefined): NavGroup[] {
  const groups = ov?.groups ?? [], items = ov?.items ?? {}; const known = new Set(defaults.flatMap((d) => d.items.map((i) => i.href)));
  // an operator's own link: a page of this site that the menu does not hold yet, once, in a group that exists
  const custom = (ov?.custom ?? []).filter((c, k, a) => sitePath(c.href) && c.fa?.trim() && !known.has(c.href) && defaults.some((d) => d.fa === c.group) && a.findIndex((x) => x.href === c.href) === k).slice(0, MAX_CUSTOM);
  const g = new Map(groups.map((x) => [x.id, x]));
  const out = defaults.map((d) => {
    const extra = custom.filter((c) => c.group === d.fa).map((c) => ({ href: c.href, ic: c.ic || "link", fa: c.fa.trim(), sub: c.sub ?? "" }));
    const all = reorder([...d.items, ...extra], (i) => i.href, g.get(d.fa)?.items);
    return { id: d.fa, fa: text(g.get(d.fa)?.fa, d.fa)!, hidden: !!g.get(d.fa)?.hidden,
      items: all.filter((i) => !items[i.href]?.hidden).map((i) => ({ ...i, fa: text(items[i.href]?.fa, i.fa)!, sub: text(items[i.href]?.sub, i.sub) ?? "" })) };
  });
  return reorder(out, (x) => x.id, groups.map((x) => x.id)).filter((x) => !x.hidden && x.items.length).map(({ fa, items: it }) => ({ fa, items: it }));
}

export type SiteMenu = { fa: string; cols: { title?: string; items: { href: string; fa: string; sub?: string }[] }[] }[];
/** While everything is free, the subscription link says so (a name the admin has given it stays). */
export function freeLabel<T extends { href: string; fa: string; sub?: string }>(i: T): T {
  return i.href === "/pricing" && i.fa === "اشتراک" ? { ...i, fa: "همه‌چیز رایگان", sub: "فهرست امکانات باز" } : i.href === "/partners" && i.sub === "دعوت دوستان، اشتراک هدیه" ? { ...i, sub: "دعوت دوستان" } : i;
}
/** The website's mega menu with the same overrides: a menu can be renamed, hidden or moved, a link renamed, hidden or
 *  moved inside its column. Own links are not offered here. */
export function applySiteMenu(defaults: SiteMenu, ov: Partial<NavOverride> | null | undefined): SiteMenu {
  const groups = ov?.groups ?? [], items = ov?.items ?? {}; const g = new Map(groups.map((x) => [x.id, x]));
  const out = defaults.map((d) => ({ id: d.fa, fa: text(g.get(d.fa)?.fa, d.fa)!, hidden: !!g.get(d.fa)?.hidden,
    cols: d.cols.map((c) => ({ ...c, items: reorder(c.items, (i) => i.href, g.get(d.fa)?.items).filter((i) => !items[i.href]?.hidden).map((i) => ({ ...i, fa: text(items[i.href]?.fa, i.fa)!, sub: text(items[i.href]?.sub, i.sub) })) })).filter((c) => c.items.length) }));
  return reorder(out, (x) => x.id, groups.map((x) => x.id)).filter((x) => !x.hidden && x.cols.length).map(({ fa, cols }) => ({ fa, cols }));
}

// ---- the admin editor's side: the same menu with hidden entries kept, and back to the stored form ----
export type VItem = { href: string; dFa: string; dSub: string; fa: string; sub: string; hidden: boolean; custom?: boolean; ic?: string };
export type VGroup = { id: string; fa: string; hidden: boolean; cols: { title?: string; items: VItem[] }[] };
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Defaults with the stored changes laid over them, hidden entries kept (the editor must show them to bring them back). */
export function editorView(def: SiteMenu, ov: NavOverride): VGroup[] {
  const g = new Map(ov.groups.map((x) => [x.id, x])); const known = new Set(def.flatMap((d) => d.cols.flatMap((c) => c.items.map((i) => i.href))));
  const out = def.map((d) => ({ id: d.fa, fa: g.get(d.fa)?.fa ?? "", hidden: !!g.get(d.fa)?.hidden, cols: d.cols.map((c, k) => {
    const own: VItem[] = c.items.map((i) => ({ href: i.href, dFa: i.fa, dSub: i.sub ?? "", fa: ov.items[i.href]?.fa ?? "", sub: ov.items[i.href]?.sub ?? "", hidden: !!ov.items[i.href]?.hidden }));
    const extra: VItem[] = k ? [] : ov.custom.filter((x, n, a) => x.group === d.fa && !known.has(x.href) && a.findIndex((y) => y.href === x.href) === n).map((x) => ({ href: x.href, dFa: x.fa, dSub: x.sub ?? "", fa: x.fa, sub: x.sub ?? "", hidden: false, custom: true, ic: x.ic ?? "link" }));
    return { title: c.title, items: reorder([...own, ...extra], (i) => i.href, g.get(d.fa)?.items) };
  }) }));
  return reorder(out, (x) => x.id, ov.groups.map((x) => x.id));
}
/** Back to the stored form: only what differs from the defaults. */
export function toOverride(def: SiteMenu, v: VGroup[]): NavOverride {
  const moved = !same(v.map((x) => x.id), def.map((d) => d.fa)); const items: NavOverride["items"] = {}; const custom: NavOverride["custom"] = [];
  const groups = v.map((g) => {
    const d = def.find((x) => x.fa === g.id)!; const order = g.cols.flatMap((c) => c.items.map((i) => i.href));
    for (const i of g.cols.flatMap((c) => c.items)) {
      if (i.custom) { custom.push({ group: g.id, href: i.href, fa: i.fa.trim() || i.dFa, sub: i.sub.trim(), ic: i.ic }); continue; }
      const o = { ...(i.fa.trim() && i.fa.trim() !== i.dFa ? { fa: i.fa.trim() } : {}), ...(i.sub.trim() && i.sub.trim() !== i.dSub ? { sub: i.sub.trim() } : {}), ...(i.hidden ? { hidden: true } : {}) };
      if (Object.keys(o).length) items[i.href] = o;
    }
    const natural = d.cols.flatMap((c) => c.items.map((i) => i.href)); const sorted = !same(order.filter((h) => natural.includes(h)), natural) || order.length !== natural.length;
    return { id: g.id, ...(g.fa.trim() && g.fa.trim() !== g.id ? { fa: g.fa.trim() } : {}), ...(g.hidden ? { hidden: true } : {}), ...(sorted ? { items: order } : {}) };
  }).filter((g) => moved || Object.keys(g).length > 1);
  return { groups, items, custom };
}

export const NAV: NavGroup[] = [
  { fa: "محصولات", items: [
    { href: "/chart/BTCUSDT", ic: "candles", fa: "چارت", sub: "چارت پیشرفته با اندیکاتور و ابزار رسم" },
    { href: "/screener", ic: "filter", fa: "فیلتر", sub: "غربال سهم‌ها با شرط‌های دلخواه" },
    { href: "/script", ic: "code", fa: "اسکریپت و بک‌تست", sub: "نماگراسکریپت، آزمون گذشته و بهینه‌سازی" },
    { href: "/paper", ic: "game", fa: "معامله‌ی کاغذی", sub: "تمرین بی‌ریسک، ربات و مسابقه" },
    { href: "/trade", ic: "swap", fa: "معامله", sub: "اتصال به صرافی، سفارش شرطی، الگوریتم و کپی" },
    { href: "/assistant", ic: "ai", fa: "دستیار هوش مصنوعی", sub: "پرسش، خلاصه‌ی کدال، ساخت اسکریپت" },
    { href: "/portfolio", ic: "wallet", fa: "پرتفوی", sub: "دارایی‌ها و بازده" },
    { href: "/alerts", ic: "bell", fa: "هشدارها", sub: "قیمت، اندیکاتور، اسکریپت" },
  ] },
  { fa: "بازارها", items: [
    { href: "/market", ic: "board", fa: "دیده‌بان بورس", sub: "نقشه‌ی بازار، صنایع، جریان پول" },
    { href: "/funds", ic: "pie", fa: "صندوق و اوراق", sub: "صندوق‌های طلا و درآمد ثابت، بازده اوراق" },
    { href: "/options", ic: "flow", fa: "آپشن", sub: "زنجیره‌ی قراردادها و استراتژی" },
    { href: "/codal", ic: "list", fa: "کدال", sub: "اطلاعیه‌ها و صورت‌های مالی" },
    { href: "/tools/gold", ic: "gold", fa: "طلا و سکه", sub: "حباب سکه و دلار ضمنی" },
    { href: "/tools/crypto", ic: "btc", fa: "رمزارز و تتر", sub: "مقایسه‌ی صرافی‌ها و پرمیوم تتر" },
  ] },
  { fa: "تحلیل", items: [
    { href: "/tools/derivatives", ic: "flow", fa: "بازار آتی رمزارز", sub: "موقعیت‌های باز، فاندینگ، لیکوییدیشن" },
    { href: "/tools/orderflow", ic: "volume", fa: "جریان سفارش", sub: "فوت‌پرینت، دلتا، عمق و نقشه‌ی گرمایی" },
    { href: "/tools/crypto-map", ic: "btc", fa: "نقشه‌ی بازار رمزارز", sub: "پرمعامله‌ترین‌ها، اندازه با ارزش معاملات" },
    { href: "/tools/position", ic: "coins", fa: "حجم معامله", sub: "ماشین‌حساب ریسک و اندازه‌ی موقعیت" },
    { href: "/tools/breadth", ic: "bars", fa: "پهنای بازار", sub: "نمادهای مثبت و منفی، مک‌کللان، صف‌ها" },
    { href: "/tools/rotation", ic: "replay", fa: "چرخش نسبی", sub: "صنایع و دارایی‌ها در برابر مبنا" },
    { href: "/tools/intermarket", ic: "compare", fa: "بین‌بازاری", sub: "همبستگی و عملکرد دلار، طلا، رمزارز، بورس" },
  ] },
  { fa: "جامعه", items: [
    { href: "/ideas", ic: "edit", fa: "تحلیل‌ها", sub: "تحلیل‌های کاربران با کارنامه‌ی واقعی" },
    { href: "/market-scripts", ic: "cart", fa: "بازارچه‌ی اسکریپت", sub: "اندیکاتور و استراتژی آماده" },
    { href: "/messages", ic: "mail", fa: "پیام‌ها", sub: "گفت‌وگوی خصوصی با تحلیلگران" },
    { href: "/room/BTCUSDT", ic: "chat", fa: "گفت‌وگوی نمادها", sub: "اتاق زنده برای هر نماد" },
    { href: "/learn", ic: "book", fa: "آموزش", sub: "مقاله‌ها و واژه‌نامه" },
    { href: "/rules", ic: "shield", fa: "قواعد انتشار", sub: "چه چیزی مجاز نیست" },
  ] },
  { fa: "بیشتر", items: [
    { href: "/help", ic: "help", fa: "مرکز راهنما", sub: "پاسخ پرسش‌ها" },
    { href: "/downloads", ic: "download", fa: "دانلودها", sub: "نصب وب‌اپ و ربات‌ها" },
    { href: "/business", ic: "building", fa: "برای کسب‌وکارها", sub: "سفیدبرچسب، API، ویجت" },
    { href: "/pricing", ic: "plan", fa: "اشتراک", sub: "پلن‌ها و امکانات" },
    { href: "/news", ic: "news", fa: "اخبار", sub: "خبرهای بازار با برچسب نماد" },
    { href: "/calendar", ic: "calendar", fa: "تقویم اقتصادی", sub: "رویدادهای مهم پیش رو" },
    { href: "/widgets", ic: "apps", fa: "همه‌ی ویجت‌ها", sub: "برای سایت شما" },
    { href: "/developers", ic: "key", fa: "API و مستندات", sub: "کلید API و وب‌هوک" },
    { href: "/brokers", ic: "link", fa: "اتصال کارگزاری", sub: "سفارش از روی چارت" },
    { href: "/partners", ic: "users", fa: "برنامه‌ی همکاری", sub: "دعوت دوستان، اشتراک هدیه" },
    { href: "/education", ic: "study", fa: "برنامه‌ی آموزشی", sub: "برای دانشگاه و مدرس" },
    { href: "/advertising", ic: "speaker", fa: "تبلیغات", sub: "جایگاه‌های تبلیغاتی" },
    { href: "/about", ic: "compass", fa: "درباره‌ی ما", sub: "" },
    { href: "/blog", ic: "sympage", fa: "وبلاگ و اخبار نماگر", sub: "" },
    { href: "/careers", ic: "work", fa: "فرصت‌های شغلی", sub: "" },
    { href: "/media-kit", ic: "image", fa: "کیت رسانه", sub: "" },
    { href: "/accessibility", ic: "user", fa: "بیانیه‌ی دسترس‌پذیری", sub: "" },
  ] },
];
