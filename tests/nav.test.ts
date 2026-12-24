import { describe, expect, it } from "vitest";
import { applyNav, applySiteMenu, editorView, NAV, reorder, sitePath, toOverride, type NavGroup, type NavOverride, type SiteMenu } from "../lib/shell/nav";

const D: NavGroup[] = [
  { fa: "الف", items: [{ href: "/a1", ic: "x", fa: "یک", sub: "s1" }, { href: "/a2", ic: "x", fa: "دو" }, { href: "/a3", ic: "x", fa: "سه" }] },
  { fa: "ب", items: [{ href: "/b1", ic: "x", fa: "چهار" }] },
  { fa: "ج", items: [{ href: "/c1", ic: "x", fa: "پنج" }] },
];
const hrefs = (n: NavGroup[]) => n.map((g) => `${g.fa}:${g.items.map((i) => i.href).join(",")}`);

describe("menu overrides", () => {
  it("returns the defaults when nothing is stored", () => {
    expect(applyNav(D, null)).toEqual(D.map((g) => ({ fa: g.fa, items: g.items.map((i) => ({ ...i, sub: i.sub ?? "" })) })));
    expect(applyNav(NAV, { groups: [], items: {}, custom: [] }).map((g) => g.items.length)).toEqual(NAV.map((g) => g.items.length));
  });
  it("renames, hides and reorders; empty names fall back to the default", () => {
    const n = applyNav(D, { groups: [{ id: "ج" }, { id: "الف", fa: "اول", items: ["/a3", "/a1", "/a2"] }, { id: "ب", hidden: true }], items: { "/a1": { fa: "  ", sub: "تازه" }, "/a2": { hidden: true }, "/c1": { fa: "نو" } }, custom: [] });
    expect(hrefs(n)).toEqual(["ج:/c1", "اول:/a3,/a1"]);
    expect(n[1].items[1]).toMatchObject({ fa: "یک", sub: "تازه" }); expect(n[0].items[0].fa).toBe("نو");
  });
  it("keeps a page added after the order was saved at its default place and ignores what no longer exists", () => {
    // saved when the group held only /a1 and /a3 (in that swapped order) and a page that was later removed
    const n = applyNav(D, { groups: [{ id: "رفته" }, { id: "ب" }, { id: "الف", items: ["/a3", "/gone", "/a1"] }], items: { "/gone": { hidden: true } }, custom: [] });
    expect(hrefs(n)).toEqual(["ب:/b1", "الف:/a3,/a2,/a1", "ج:/c1"]);
    expect(reorder(["a", "b", "c", "d"], (x) => x, ["d", "zz", "b"])).toEqual(["a", "d", "c", "b"]);
  });
  it("adds the operator's own links only for pages of this site, and never twice", () => {
    const n = applyNav(D, { groups: [{ id: "ب", items: ["/p/terms", "/b1"] }], items: {}, custom: [
      { group: "ب", href: "/p/terms", fa: "قوانین" }, { group: "ب", href: "https://evil.example", fa: "x" }, { group: "ب", href: "//evil.example", fa: "x" },
      { group: "ب", href: "/a1", fa: "تکراری" }, { group: "ناموجود", href: "/x", fa: "x" }, { group: "ج", href: "/p/terms", fa: "دوباره" }] });
    expect(hrefs(n)).toEqual(["الف:/a1,/a2,/a3", "ب:/p/terms,/b1", "ج:/c1"]);
    expect(n[1].items[0]).toMatchObject({ ic: "link", fa: "قوانین" });
    expect([sitePath("/chart/BTCUSDT"), sitePath("/"), sitePath("//x.y"), sitePath("https://x.y"), sitePath("javascript:alert(1)"), sitePath("/a b"), sitePath("/\\x.y")]).toEqual([true, true, false, false, false, false, false]);
    const many = Array.from({ length: 20 }, (_, k) => ({ group: "ج", href: `/n${k}`, fa: `n${k}` }));
    expect(applyNav(D, { groups: [], items: {}, custom: many })[2].items.length).toBe(1 + 8);
  });
  it("drops a group whose items are all hidden", () => {
    expect(hrefs(applyNav(D, { groups: [], items: { "/b1": { hidden: true } }, custom: [] }))).toEqual(["الف:/a1,/a2,/a3", "ج:/c1"]);
  });
  it("applies the same overrides to the website menu, column by column", () => {
    const S: SiteMenu = [{ fa: "محصول", cols: [{ title: "تحلیل", items: [{ href: "/a", fa: "آ" }, { href: "/b", fa: "ب" }] }, { title: "پیگیری", items: [{ href: "/c", fa: "ج" }] }] }, { fa: "شرکت", cols: [{ items: [{ href: "/d", fa: "د" }] }] }];
    const m = applySiteMenu(S, { groups: [{ id: "شرکت" }, { id: "محصول", fa: "ابزارها", items: ["/b", "/a"] }], items: { "/c": { hidden: true }, "/d": { fa: "درباره" } }, custom: [] });
    expect(m).toEqual([{ fa: "شرکت", cols: [{ items: [{ href: "/d", fa: "درباره", sub: undefined }] }] }, { fa: "ابزارها", cols: [{ title: "تحلیل", items: [{ href: "/b", fa: "ب", sub: undefined }, { href: "/a", fa: "آ", sub: undefined }] }] }]);
    expect(applySiteMenu(S, undefined)).toEqual(S.map((x) => ({ fa: x.fa, cols: x.cols.map((c) => ({ ...c, items: c.items.map((i) => ({ ...i, sub: undefined })) })) })));
  });
  it("the editor's view goes back to the same stored override, and an untouched menu stores nothing", () => {
    const def: SiteMenu = D.map((g) => ({ fa: g.fa, cols: [{ items: g.items }] }));
    expect(toOverride(def, editorView(def, { groups: [], items: {}, custom: [] }))).toEqual({ groups: [], items: {}, custom: [] });
    const ov: NavOverride = { groups: [{ id: "ج" }, { id: "الف", fa: "اول", items: ["/a3", "/a1", "/a2"] }, { id: "ب", hidden: true, items: ["/p/x", "/b1"] }], items: { "/a1": { sub: "تازه" }, "/a2": { hidden: true } },
      custom: [{ group: "ب", href: "/p/x", fa: "من", sub: "", ic: "key" }] };
    const v = editorView(def, ov); const back = toOverride(def, v);
    expect(back).toEqual(ov);
    // hidden entries stay in the editor, and what the editor shows as visible is what visitors get
    expect(v.map((g) => g.id)).toEqual(["ج", "الف", "ب"]); expect(v[1].cols[0].items.map((i) => i.href)).toEqual(["/a3", "/a1", "/a2"]);
    const live = applyNav(D, back);
    expect(live.map((g) => g.items.map((i) => i.href))).toEqual(v.filter((g) => !g.hidden).map((g) => g.cols[0].items.filter((i) => !i.hidden).map((i) => i.href)));
    // moving one group only stores the order, not a copy of every name
    const moved = [v[1], v[0], v[2]]; expect(toOverride(def, moved).groups.map((g) => g.id)).toEqual(["الف", "ج", "ب"]);
  });
});
