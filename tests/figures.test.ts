import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
import { buildSync } from "esbuild";
import { FIGURES } from "@/lib/learn/figureList";

// Vitest takes "jsx": "preserve" from tsconfig.json (Next needs it there) and cannot read a .tsx itself, so the component is compiled here.
const js = buildSync({ entryPoints: ["components/learn/figures.tsx"], bundle: true, write: false, format: "cjs", platform: "node", jsx: "automatic", external: ["react", "react/*"] }).outputFiles[0].text;
const mod = { exports: {} as { default: typeof import("@/components/learn/figures").default } };
new Function("require", "module", "exports", js)(createRequire(import.meta.url), mod, mod.exports);
const Figure = mod.exports.default;
const draw = (name: string, variant: string, alt = "شرح تصویر", caption = "زیرنویس") => renderToStaticMarkup(createElement(Figure, { name, variant, alt, caption }));
const all = Object.entries(FIGURES).flatMap(([name, f]) => (f.variants ?? [""]).map((v) => [name, v] as const));

describe("drawings of the educational articles", () => {
  it("every name and variant of the list is drawn as an accessible, sized svg", () => {
    expect(all.length).toBeGreaterThan(70);
    for (const [name, v] of all) {
      const id = `${name}:${v}`, alt = `شرح ${id}`, html = draw(name, v, alt, `زیرنویس ${id}`);
      expect(html, id).toMatch(/^<figure class="art-fig"><svg /);
      expect(html, id).toContain('role="img"');
      expect(html, id).toContain(`aria-label="${alt}"`);
      expect(html, id).toContain(`<title>${alt}</title>`);
      expect(html, id).toContain(`<figcaption>زیرنویس ${id}</figcaption>`);
      const [, w, h] = html.match(/<svg [^>]*\bwidth="(\d+)" height="(\d+)"/) ?? [];
      expect(+w, id).toBe(720); expect(+h, id).toBeGreaterThanOrEqual(300); expect(+h, id).toBeLessThanOrEqual(400);
      expect(html, id).toContain(`viewBox="0 0 ${w} ${h}"`);
      expect(html, id).not.toMatch(/NaN|undefined|Infinity/);
      // colours only through the theme's variables, nothing that needs an id or an outside file, Persian digits in the labels
      expect(html, id).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|<defs|<image|foreignObject|\bid="|url\(/i);
      expect(html.match(/<text[^>]*>([^<]*)/g)?.join("") ?? "", id).not.toMatch(/>[^<]*[0-9]/);
      expect(html, id).not.toContain("هٔ");
    }
  });
  it("the variants of one name are different drawings", () => {
    for (const [name, f] of Object.entries(FIGURES)) if (f.variants) expect(new Set(f.variants.map((v) => draw(name, v))).size, name).toBe(f.variants.length);
  });
  it("without a caption there is no figcaption", () => { expect(draw("gap", "", "شکاف", "")).not.toContain("figcaption"); });
  it("an unknown name or variant draws nothing", () => {
    for (const [name, v] of [["nothing", ""], ["candle", ""], ["candle", "nope"], ["gap", "x"], ["constructor", ""], ["toString", ""]]) expect(draw(name, v), `${name}:${v}`).toBe("");
  });
});
