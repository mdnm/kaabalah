import { describe, expect, it } from "vitest";
import { getDignityShares, getJaiminiShares, JAIMINI_GOOD_POINTS } from "./jaimini-shares";
import { getJaiminiSign } from "./jaimini-counting";
import { housesFromKarakamsha } from "./jaimini";
import { SUPPORTED_VARGAS } from "./vargas";

describe("Jaimini counts and shares", () => {
  it("counts from the origin and keeps fixed-forward techniques separate", () => {
    expect(getJaiminiSign(5, 11, "odd-even")).toBe(7);
    expect(getJaiminiSign(0, 11, "odd-even")).toBe(10);
    for (const use of ["bhava", "pada", "anucharat", "dasha-years"] as const) {
      expect(getJaiminiSign(5, 11, "odd-even", use)).toBe(3);
    }
    for (let from = 0; from < 12; from++) {
      for (let house = 1; house <= 12; house++) {
        const target = getJaiminiSign(from, house, "odd-even");
        // The first twelve navamsas start at Aries and advance one sign per 10/3 degrees.
        expect(housesFromKarakamsha(from, { p: (target + 0.5) * 10 / 3 }, "odd-even").p).toBe(house);
      }
    }
    expect(() => getJaiminiSign(12, 1)).toThrow();
    expect(() => getJaiminiSign(0, 0)).toThrow();
  });
  const chart = { sun: 10, moon: 33, mercury: 165, mars: 151, jupiter: 275, venus: 199, saturn: 92, rahu: 7, ketu: 187 };
  it("uses the full scale, preserving proportions when halving points", () => {
    expect(Object.values(JAIMINI_GOOD_POINTS)).toEqual([60, 45, 30, 22, 15, 8, 4, 2, 0]);
    expect(getDignityShares("mulatrikona", 9)).toMatchObject({ good: 22.5, bad: 7.5, goodShare: .75 });
    for (const d of SUPPORTED_VARGAS) {
      for (const row of getJaiminiShares(chart, d).rows) {
        expect(row.good + row.bad).toBe(d === 1 ? 60 : 30);
        expect(row.goodShare + row.badShare).toBeCloseTo(1);
      }
    }
  });
  it("uses degree boundaries and passes nodes through their ordinary lords", () => {
    const { rows } = getJaiminiShares(chart);
    expect(rows.find(r => r.body === "moon")).toMatchObject({ dignity: "mulatrikona", good: 45 });
    expect(rows.find(r => r.body === "mercury")).toMatchObject({ dignity: "mulatrikona" });
    expect(rows.find(r => r.body === "ketu")).toMatchObject({ via: "venus", dignity: "own" });
    expect(rows.find(r => r.body === "rahu")).toMatchObject({ via: "mars", dignity: "great-enemy" });
  });
  it("keeps the D1 temporary relationship in D9", () => {
    // Mars 4 Aries and Venus 44 Taurus are temporary friends. D9 places
    // them in Taurus and Taurus, where a new temporary relation
    // would instead be hostile.
    const rows = getJaiminiShares({ ...chart, mars: 4, venus: 44 }, 9).rows;
    expect(rows.find(r => r.body === "mars")).toMatchObject({ lord: "venus", dignity: "friend", d1LordSign: 1 });
  });
});
