import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parseListed, parseMarketWatch } from "@/lib/tse/parse";

const row = (yVal: number, lva: string, flow = 1) => ({ insCode: String(1000 + yVal), lva, lvc: `${lva} name`, yVal, flow, qtc: 500, pcl: 100, pdv: 100, py: 100 });
describe("list of exchange instruments", () => {
  it("knows boards, rights issues, funds and bonds, and leaves options out", () => {
    const l = parseListed({ marketwatch: [row(300, "فولاد"), row(303, "فزر", 2), row(309, "خپارس", 4), row(313, "کوچک", 2), row(400, "فولادح"), row(403, "فزرح", 2), row(305, "چتر"), row(706, "اراد310", 2), row(311, "ضفلا1"), row(999, "دیگر", 7)] as never });
    expect(l.map((x) => [x.symbol, x.kind])).toEqual([["فولاد", "stock"], ["فزر", "stock"], ["خپارس", "stock"], ["کوچک", "stock"], ["فولادح", "right"], ["فزرح", "right"], ["چتر", "fund"], ["اراد310", "bond"], ["دیگر", "other"]]);
    expect(l[0]).toMatchObject({ market: "bourse", value: 50 }); expect(l[1].market).toBe("farabourse");
  });
  it("rights issues are not counted as stocks on the board", () => {
    expect(parseMarketWatch({ marketwatch: [row(400, "فولادح")] } as never)[0].kind).toBe("right");
  });
  it("reads every row of the recorded funds and bonds watch", () => {
    const j = JSON.parse(readFileSync("data/tse-sample/marketwatch-funds-bonds.json", "utf8")); const l = parseListed(j);
    expect(l.length).toBe(j.marketwatch.length); expect(l.filter((x) => x.kind === "fund").length).toBe(246); expect(l.some((x) => x.kind === "other")).toBe(false);
  });
});
