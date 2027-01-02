import { describe, expect, it } from "vitest";
import { getSecondStrength } from "./second-strength";
import type { NineLongitudes } from "./jaimini-strength";

const at = (sign: number, degree = 15) => sign * 30 + degree;
// Nothing helps Gemini here: Mercury and Jupiter stand in signs that do not aspect it.
const CHART: NineLongitudes = { sun: at(3), moon: at(1), mars: at(6), mercury: at(3), jupiter: at(3), venus: at(4), saturn: at(4), rahu: at(0), ketu: at(6) };
const of = (sign: number, placed: Partial<NineLongitudes>) => getSecondStrength(sign, { ...CHART, ...placed });

describe("Second Source of Strength", () => {
  it("counts Mercury over its own sign twice, as Mercury and as the lord", () => {
    const r = of(2, { mercury: at(5, 5) });
    expect(r.factors.map((f) => [f.role, f.by, f.dignity])).toEqual([["lord", "aspect", "exalted"], ["mercury", "aspect", "exalted"]]);
    expect(r).toMatchObject({ count: 2, strong: true, grade: "above-average" });
  });
  it("reaches three with Jupiter joined and the lord Mercury in mulatrikona", () => {
    expect(of(2, { mercury: at(5, 18), jupiter: at(2) })).toMatchObject({ count: 3, strong: true, grade: "high" });
  });
  it("lists a debilitated factor without counting it", () => {
    // Aquarius: exalted Jupiter helps, its lord Saturn in Aries does not.
    const r = of(10, { saturn: at(0), mercury: at(8) });
    expect(r.factors.map((f) => [f.role, f.helps])).toEqual([["lord", false], ["jupiter", true]]);
    expect(r).toMatchObject({ count: 1, grade: "average" });
    // Mercury is debilitated in the first half of Pisces only.
    expect([10, 20].map((d) => of(11, { mercury: at(11, d), jupiter: at(3) }).count)).toEqual([0, 1]);
  });
  it("grades by count and strength", () => {
    expect(of(2, {}).grade).toBe("none");
    expect(of(8, { mercury: at(2) }).grade).toBe("average"); // Mercury alone, in its own sign
    expect(of(4, { mercury: at(6), sun: at(2) }).grade).toBe("slight");
  });
  it("reads the signs and aspects of the varga", () => {
    for (let s = 0; s < 12; s++) {
      const r = getSecondStrength(s, CHART, { division: 9 });
      expect(r.division).toBe(9);
      expect(r.count).toBe(r.factors.filter((f) => f.helps).length);
    }
    // 15 degrees of Cancer is Scorpio in the navamsa: Jupiter and Mercury join it there.
    expect(getSecondStrength(7, CHART, { division: 9 }).factors.filter((f) => f.by === "join").map((f) => f.role)).toEqual(["jupiter", "mercury"]);
  });
  it("marks a combust factor and still counts it", () => {
    const fact = { separation: 4, method: "setting", orb: 11, withinOrb: true, exempt: false, nashta: true } as const;
    const r = getSecondStrength(8, { ...CHART, jupiter: at(8) }, { combustion: { jupiter: fact } });
    expect(r.factors.every((f) => f.combust && f.sunSeparation === 4)).toBe(true);
    expect(r.count).toBe(2);
    expect(of(8, { jupiter: at(8) }).factors[0]).not.toHaveProperty("combust");
  });
  it("refuses a bad sign", () => { expect(() => getSecondStrength(12, CHART)).toThrow(RangeError); });
});
