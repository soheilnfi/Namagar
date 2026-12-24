import { describe, expect, it } from "vitest";
import { ogKey, pageByOgKey, PAGES } from "@/lib/seo/pages";

const all = Object.entries(PAGES);
describe("page titles and search descriptions", () => {
  it("fit what a search result shows", () => {
    for (const [path, p] of all) {
      expect(`${p.title} | نماگر`.length, path).toBeLessThanOrEqual(60);
      expect(p.description.length, path).toBeGreaterThanOrEqual(80);
      expect(p.description.length, path).toBeLessThanOrEqual(160);
    }
  });
  it("are never shared between two pages", () => {
    expect(new Set(all.map(([, p]) => p.title)).size).toBe(all.length);
    expect(new Set(all.map(([, p]) => p.description)).size).toBe(all.length);
  });
  it("give every page its own share image, found back by its file name", () => {
    expect(new Set(all.map(([path]) => ogKey(path))).size).toBe(all.length);
    expect(pageByOgKey("tools-gold")).toBe(PAGES["/tools/gold"]);
    expect(pageByOgKey("home")).toBe(PAGES["/"]);
    expect(pageByOgKey("anything-else")).toBeUndefined();
  });
});
