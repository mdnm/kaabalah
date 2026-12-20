import { describe, expect, it } from "vitest";
import {
  compareFirstStrength,
  compareGrahaStrength,
  countToLord,
  firstStrengthComparator,
  getJaiminiStrengthDignity,
  getSignStrengthFacts,
  rankSignsByFirstStrength,
  type NineLongitudes,
} from "./jaimini-strength";

// Synthetic placements only (sign index * 30 + degree).
const at = (sign: number, degree: number) => sign * 30 + degree;

// Cancer: Jupiter, Mars, Moon; Leo: Venus, Saturn; Virgo: Mercury (5°, exalted), Sun; Rahu Libra, Ketu Aries.
const crowded: NineLongitudes = {
  sun: at(5, 15), moon: at(3, 29.9), mars: at(3, 5), mercury: at(5, 5), jupiter: at(3, 3),
  venus: at(4, 14), saturn: at(4, 23.8), rahu: at(6, 10), ketu: at(0, 10),
};

const flip = { stronger: "weaker", weaker: "stronger", equal: "equal" } as const;

describe("compareFirstStrength", () => {
  it("decides by karaka presence, then by karaka count", () => {
    const presence = compareFirstStrength(3, 2, crowded);
    expect(presence).toMatchObject({ relation: "stronger", winner: 3, decidedBy: "karaka-presence" });
    const count = compareFirstStrength("Cancer", "Leo", crowded);
    expect(count).toMatchObject({ relation: "stronger", winner: 3, decidedBy: "karaka-count" });
    expect(count.steps.map((s) => s.tier)).toEqual(["karaka-presence", "karaka-count"]);
  });

  it("never counts the nodes as karakas", () => {
    // Libra holds only Rahu, Gemini nothing: both empty of karakas, so modality (dual) decides.
    const r = compareFirstStrength(6, 2, crowded);
    expect(r.facts.a.nodes).toEqual(["rahu"]);
    expect(r.facts.a.karakas).toEqual([]);
    expect(r).toMatchObject({ relation: "weaker", winner: 2, decidedBy: "modality" });
  });

  it("compares dignities best first, with compound relationships and degree exaltation", () => {
    const r = compareFirstStrength(4, 5, crowded);
    expect(r).toMatchObject({ relation: "weaker", winner: 5, decidedBy: "dignity" });
    expect(r.steps[2]).toMatchObject({
      tier: "dignity",
      a: ["venus:neutral", "saturn:neutral"],
      b: ["mercury:exalted", "sun:enemy"],
    });
    expect(compareFirstStrength(4, 5, crowded, { dignityCompare: "highest" }).winner).toBe(5);
  });

  it("separates the sorted and highest dignity readings when the best dignities tie", () => {
    // Aries: Sun exalted + Moon (enemy); Libra: Saturn exalted + Mars (friend). Second-best dignity differs.
    const l: NineLongitudes = {
      sun: at(0, 10), moon: at(0, 20), mars: at(6, 5), mercury: at(2, 10), jupiter: at(8, 20),
      venus: at(4, 20), saturn: at(6, 15), rahu: at(10, 1), ketu: at(4, 1),
    };
    const sorted = compareFirstStrength(0, 6, l);
    const highest = compareFirstStrength(0, 6, l, { dignityCompare: "highest" });
    expect(sorted).toMatchObject({ decidedBy: "dignity", winner: 6 });
    expect(sorted.steps[2]).toMatchObject({ a: ["sun:exalted", "moon:enemy"], b: ["saturn:exalted", "mars:friend"] });
    expect(highest.steps.find((s) => s.tier === "dignity")?.result).toBe("equal");
    expect(highest.decidedBy).not.toBe("dignity");
  });

  it("decides equal dignities by modality: dual over fixed over movable", () => {
    const l: NineLongitudes = {
      sun: at(3, 10), moon: at(5, 25), mars: at(10, 5), mercury: at(2, 10), jupiter: at(8, 15),
      venus: at(1, 15), saturn: at(11, 5), rahu: at(6, 1), ketu: at(0, 1),
    };
    const r = compareFirstStrength(8, 1, l);
    expect(r.steps[2]).toMatchObject({ tier: "dignity", a: ["jupiter:own"], b: ["venus:own"], result: "equal" });
    expect(r).toMatchObject({ relation: "stronger", decidedBy: "modality", winner: 8 });
  });

  it("reads the lords through their signs by default and keeps the lords' own dignity as an option", () => {
    // Taurus and Leo empty and fixed; Venus, Jupiter and the Sun share Aquarius, the Sun later in the
    // sign than Venus; Saturn 8th from them in Virgo, so Venus is neutral and the Sun a great enemy.
    const l: NineLongitudes = {
      sun: at(10, 20), moon: at(2, 10), mars: at(3, 10), mercury: at(6, 20), jupiter: at(10, 15),
      venus: at(10, 6), saturn: at(5, 10), rahu: at(0, 15), ketu: at(6, 15),
    };
    // Default: one shared sign ties the lords, so the count decides (Taurus 9, Leo 6).
    const r = compareFirstStrength("Taurus", "Leo", l);
    expect(r).toMatchObject({ relation: "stronger", winner: 1, decidedBy: "lord-count", options: { lordReading: "sign", lordDegrees: false } });
    expect(r.steps.find((s) => s.tier === "lord")).toMatchObject({ result: "equal" });
    expect(r.steps.at(-1)).toMatchObject({ tier: "lord-count", a: 9, b: 6 });

    // The older reading weighs the lords themselves: Venus's dignity beats the Sun's. Same winner.
    const byLord = compareFirstStrength(1, 4, l, { lordReading: "lord" });
    expect(byLord).toMatchObject({ relation: "stronger", winner: 1, decidedBy: "lord" });
    const lord = byLord.steps.find((s) => s.tier === "lord")!;
    expect(lord.detail?.map((s) => [s.tier, s.result])).toEqual([["karaka-count", "equal"], ["dignity", "stronger"]]);
    expect(lord.detail?.[1]).toMatchObject({ a: "venus:neutral", b: "sun:great-enemy" });

    // Signs plus the older degrees tier would give Leo (the Sun later in Aquarius): the combination
    // the default avoids.
    expect(compareFirstStrength(1, 4, l, { lordDegrees: true })).toMatchObject({ winner: 4, decidedBy: "lord-degrees" });
  });

  it("ties two different lords in one sign and lets the count decide (2.3.10-11)", () => {
    // Gemini and Pisces empty and dual; Mercury and Jupiter together in Aries. Gemini counts 10 to
    // Aries, Pisces 1: Gemini, whichever lord has more degrees.
    for (const [mercury, jupiter] of [[20, 10], [10, 20]]) {
      const l: NineLongitudes = {
        sun: at(1, 20), moon: at(3, 3), mars: at(4, 2), mercury: at(0, mercury), jupiter: at(0, jupiter),
        venus: at(1, 12), saturn: at(9, 8), rahu: at(6, 4), ketu: at(0, 4),
      };
      const r = compareFirstStrength("Gemini", "Pisces", l);
      expect(r.steps.find((s) => s.tier === "lord")).toMatchObject({ result: "equal" });
      expect(r).toMatchObject({ winner: 2, decidedBy: "lord-count" });
      expect(r.steps.at(-1)).toMatchObject({ a: 10, b: 1 });
      // The older lord reading would hand it to Pisces by Jupiter's better dignity in Aries.
      expect(compareFirstStrength("Gemini", "Pisces", l, { lordReading: "lord" })).toMatchObject({ winner: 11, decidedBy: "lord" });
    }

    // Gemini and Sagittarius with Mercury (25°) and Jupiter (5°) together in Leo: the count decides
    // (Gemini 2, Sagittarius 8), not the degrees.
    const leo: NineLongitudes = {
      sun: at(1, 20), moon: at(3, 3), mars: at(0, 2), mercury: at(4, 25), jupiter: at(4, 5),
      venus: at(1, 12), saturn: at(9, 8), rahu: at(6, 4), ketu: at(0, 4),
    };
    expect(compareFirstStrength("Gemini", "Sagittarius", leo)).toMatchObject({ winner: 8, decidedBy: "lord-count" });
    expect(compareFirstStrength("Gemini", "Sagittarius", leo, { lordDegrees: true })).toMatchObject({ winner: 2, decidedBy: "lord-degrees" });
  });

  it("separates two rasis of one lord by the forward count to that lord (2.3.11)", () => {
    // Gemini and Virgo empty, Mercury in Aries: Gemini counts 10, Virgo 7.
    const l: NineLongitudes = {
      sun: at(0, 20), moon: at(1, 3), mars: at(0, 2), mercury: at(0, 10), jupiter: at(7, 5),
      venus: at(1, 12), saturn: at(9, 8), rahu: at(4, 4), ketu: at(10, 4),
    };
    const r = compareFirstStrength("Gemini", "Virgo", l);
    expect(r.steps.find((s) => s.tier === "lord")).toMatchObject({ result: "equal" });
    expect(r.steps.at(-1)).toMatchObject({ tier: "lord-count", a: 10, b: 7 });
    expect(r).toMatchObject({ relation: "stronger", winner: 2, decidedBy: "lord-count" });
    expect(compareFirstStrength("Gemini", "Virgo", l, { lordReading: "lord", lordDegrees: true }).winner).toBe(2);
  });

  it("goes from the lord tier to the count, with the degrees tier only as an option, and reports a true tie", () => {
    // Aries and Libra empty and movable; Mars own in Scorpio (10°), Venus own in Taurus (20°).
    const l: NineLongitudes = {
      sun: at(3, 10), moon: at(5, 10), mars: at(7, 10), mercury: at(2, 10), jupiter: at(8, 20),
      venus: at(1, 20), saturn: at(9, 10), rahu: at(11, 10), ketu: at(5, 20),
    };
    const r = compareFirstStrength(0, 6, l);
    expect(r.steps.map((s) => s.tier)).toEqual([
      "karaka-presence", "karaka-count", "dignity", "modality", "lord", "lord-count",
    ]);
    expect(r.steps.at(-1)).toMatchObject({ tier: "lord-count", a: 7, b: 7, result: "equal" });
    expect(r).toMatchObject({ relation: "equal", winner: null, decidedBy: null });

    const withDegrees = compareFirstStrength(0, 6, l, { lordDegrees: true });
    expect(withDegrees).toMatchObject({ relation: "weaker", winner: 6, decidedBy: "lord-degrees" });
  });

  it("separates two rasis of one lord when Mercury sits between them", () => {
    const l: NineLongitudes = {
      sun: at(4, 10), moon: at(0, 10), mars: at(6, 10), mercury: at(4, 20), jupiter: at(8, 20),
      venus: at(9, 10), saturn: at(10, 10), rahu: at(1, 10), ketu: at(7, 10),
    };
    const r = compareFirstStrength("Gemini", "Virgo", l);
    expect(r.steps.find((s) => s.tier === "lord")).toMatchObject({ result: "equal" });
    expect(r.steps.at(-1)).toMatchObject({ tier: "lord-count", a: 2, b: 11 });
    expect(r).toMatchObject({ relation: "weaker", winner: 5, decidedBy: "lord-count" });
  });

  it("is antisymmetric and equal only for the same rasi", () => {
    for (let a = 0; a < 12; a++) {
      for (let b = 0; b < 12; b++) {
        const ab = compareFirstStrength(a, b, crowded).relation;
        expect(compareFirstStrength(b, a, crowded).relation).toBe(flip[ab]);
        if (a === b) expect(ab).toBe("equal");
      }
    }
    expect(compareFirstStrength(3, 3, crowded).steps).toEqual([]);
  });

  it("rejects bad input", () => {
    expect(() => compareFirstStrength(12, 0, crowded)).toThrow(RangeError);
    expect(() => compareFirstStrength(0, 1, { ...crowded, ketu: Number.NaN })).toThrow(RangeError);
    expect(() => compareFirstStrength(0, 1, crowded, { lordReading: "x" as "sign" })).toThrow(RangeError);
  });
});

describe("helpers", () => {
  it("counts forward to the lord as for dasha years", () => {
    expect(countToLord(3, 3)).toBe(12);
    expect(countToLord(3, 4)).toBe(1);
    expect(countToLord(4, 3)).toBe(11);
  });

  it("reads Mercury's exaltation by degree", () => {
    expect(getJaiminiStrengthDignity("mercury", crowded).dignity).toBe("exalted");
    expect(getJaiminiStrengthDignity("mercury", { ...crowded, mercury: at(5, 17) }).dignity).toBe("mulatrikona");
  });

  it("collects the facts of a rasi", () => {
    const f = getSignStrengthFacts("Leo", crowded);
    expect(f).toMatchObject({ karakas: ["venus", "saturn"], modality: "fixed", lord: "sun", lordSign: "Virgo", countToLord: 1 });
    expect(f.lordSignKarakas).toEqual(["sun", "mercury"]);
  });

  it("compares two grahas by their signs' karakas, own dignity, modality, then degrees", () => {
    // Same company size, better dignity wins.
    const byDignity = compareGrahaStrength("venus", "saturn", { ...crowded, venus: at(11, 20) });
    expect(byDignity).toMatchObject({ decidedBy: "dignity", winner: "venus" });
    const r = compareGrahaStrength("venus", "saturn", crowded);
    expect(r.steps.map((s) => s.tier)).toEqual(["karaka-count", "dignity", "modality", "degrees"]);
    expect(r).toMatchObject({ relation: "weaker", winner: "saturn", decidedBy: "degrees" });
    expect(compareGrahaStrength("sun", "sun", crowded).relation).toBe("equal");
  });

  it("plugs into an argala-style comparator", () => {
    const compare = firstStrengthComparator(crowded);
    expect(compare(5, 4)).toBe("stronger");
    expect(compare(4, 5)).toBe("weaker");
  });

  it("ranks rasis consistently with the pairwise comparison", () => {
    const { groups } = rankSignsByFirstStrength(crowded);
    expect(groups.flat().sort((x, y) => x - y)).toEqual([...Array(12).keys()]);
    expect(groups[0]).toEqual([3]);
    for (let i = 0; i + 1 < groups.length; i++) {
      expect(compareFirstStrength(groups[i][0], groups[i + 1][0], crowded).relation).toBe("stronger");
    }
  });
});
