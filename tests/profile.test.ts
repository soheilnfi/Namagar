import { describe, it, expect } from "vitest";
import { niceStep, sessionKey, sessions, sessionUnit, tpoLetter, tpoProfile, valueArea, volumeProfile, type PBar } from "../lib/chart/profile";

const b = (t: number, l: number, h: number, v: number, up = true): PBar => ({ t, o: up ? l : h, h, l, c: up ? h : l, v });
describe("session profiles", () => {
  it("a session is a day, a week or a month depending on the bar length", () => {
    expect(sessionUnit(300)).toBe("day"); expect(sessionUnit(3600)).toBe("day"); expect(sessionUnit(14400)).toBe("week"); expect(sessionUnit(86400)).toBe("month"); expect(sessionUnit(604800)).toBeNull();
  });
  it("sessions follow the Tehran calendar", () => {
    const midnight = Date.UTC(2026, 11, 23, 20, 30) / 1000; // 00:00 in Tehran on 24 December 2026
    expect(sessionKey(midnight - 1, "day")).not.toBe(sessionKey(midnight, "day")); expect(sessionKey(midnight, "day")).toBe(sessionKey(midnight + 86399, "day"));
    const sat = Date.UTC(2026, 11, 25, 20, 30) / 1000; // Saturday 26 December, Tehran midnight
    expect(sessionKey(sat - 1, "week")).not.toBe(sessionKey(sat, "week")); expect(sessionKey(sat, "week")).toBe(sessionKey(sat + 6 * 86400, "week"));
    const dey = Date.UTC(2026, 11, 21, 20, 30) / 1000; // 1 Dey 1405
    expect(sessionKey(dey - 1, "month")).not.toBe(sessionKey(dey, "month")); expect(sessionKey(dey, "month")).toBe(sessionKey(dey + 20 * 86400, "month"));
    expect(sessions([{ t: midnight - 600 }, { t: midnight - 300 }, { t: midnight }, { t: midnight + 300 }], "day")).toEqual([{ from: 0, to: 1 }, { from: 2, to: 3 }]);
  });
  it("value area grows from the busiest row towards the heavier side", () => {
    expect(valueArea([1, 2, 10, 6, 1], 2)).toEqual([2, 3]); // 16 of 20 is past seventy percent
    expect(valueArea([5, 5, 5, 5], 1, 1)).toEqual([0, 3]);
  });
  it("volume profile spreads a bar over its range and keeps the total", () => {
    const p = volumeProfile([b(0, 100, 104, 40), b(60, 102, 103, 30, false)], 0, 1, 1)!;
    expect(p.p0).toBe(100); expect(p.total.length).toBe(5); expect(p.total.reduce((x, y) => x + y, 0)).toBeCloseTo(70, 10); expect(p.volume).toBe(70);
    expect(p.up).toEqual([10, 10, 10, 10, 0]); expect(p.down[2]).toBe(30); expect(p.poc).toBe(2); expect(p.max).toBe(40);
    expect(volumeProfile([b(0, 100, 100, 5)], 0, 0, 1)!.total).toEqual([5]);
    expect(volumeProfile([b(0, 1, 2, 0)], 0, 0, 1)).toBeNull();
  });
  it("market profile counts the periods at each price", () => {
    const t = tpoProfile([b(0, 100, 102.5, 1), b(1, 101, 103.5, 1), b(2, 101, 101.5, 1)], 0, 2, 1, 2)!;
    expect(t.rows).toEqual([[0], [0, 1, 2], [0, 1], [1]]); expect(t.poc).toBe(1); expect(t.max).toBe(3); expect(t.periods).toBe(3);
    expect(t.ibLow).toBe(100); expect(t.ibHigh).toBe(103.5); expect([t.val, t.vah]).toEqual([1, 2]);
    expect(tpoLetter(0)).toBe("A"); expect(tpoLetter(26)).toBe("a"); expect(tpoLetter(60)).toBe("•"); expect(niceStep(3)).toBe(5);
  });
});
