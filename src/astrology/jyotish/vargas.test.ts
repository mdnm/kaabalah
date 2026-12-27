import { describe, expect, it } from "vitest";
import { DEFAULT_VARGA_VARIANTS, SUPPORTED_VARGAS, getVarga, getVargaChart, isVargottama, type VargaOptions } from "./vargas";
import { getVargaDeity } from "./varga-deities";

// [division, Aries first, Aries last, Taurus first, Taurus last] as sign indices (0 = Aries).
// Aries is an odd sign, Taurus an even sign. Expectations are counted by hand from the BPHS rules.
const BOUNDARIES: Array<[number, number, number, number, number]> = [
  [1, 0, 0, 1, 1],
  [2, 0, 6, 1, 7], // Hora (default): the sign itself, then its 7th
  [3, 0, 8, 1, 9], // sign, 5th, 9th
  [4, 0, 9, 1, 10], // sign, 4th, 7th, 10th
  [7, 0, 6, 7, 1], // odd from itself, even from its 7th
  [9, 0, 8, 9, 5], // fire from Aries, earth from Capricorn
  [10, 0, 9, 9, 0], // odd from itself, even from its 9th backwards
  [12, 0, 11, 1, 0],
  [16, 0, 3, 4, 7], // movable Aries, fixed Leo
  [20, 0, 7, 8, 3], // movable Aries, fixed Sagittarius
  [24, 4, 3, 3, 4], // odd from Leo, even from Cancer backwards
  [27, 0, 2, 3, 5], // fire Aries, earth Cancer
  [30, 0, 5, 6, 11], // one sign per degree, continuing from Aries
  [40, 0, 3, 6, 9], // odd from Aries, even from Libra
  [45, 0, 8, 4, 0], // movable Aries, fixed Leo
  [60, 0, 11, 1, 0],
];

describe("getVarga: known chart values", () => {
  it("29.61 Libra is Gemini in D9", () => {
    const v = getVarga(209.61, 9);
    expect(v.sign).toBe("Gemini");
    expect(v.signIndex).toBe(2);
    expect(v.division).toBe(9);
    // 29.61 in the 9th ninth (26.67-30): (29.61 - 26.6667) / 3.3333 * 30
    expect(v.degree).toBeCloseTo(((29.61 - (80 / 3)) / (10 / 3)) * 30, 6);
  });
  it("14.52 Virgo is Taurus in D9", () => {
    expect(getVarga(164.52, 9).sign).toBe("Taurus");
  });
  it("an ascendant at 2.56 Taurus is Capricorn in D9", () => {
    expect(getVarga(32.56, 9).sign).toBe("Capricorn");
  });
});

describe("getVarga: boundaries", () => {
  it("covers every supported division", () => {
    expect(BOUNDARIES.map((b) => b[0])).toEqual([...SUPPORTED_VARGAS]);
  });
  for (const [division, ariesFirst, ariesLast, taurusFirst, taurusLast] of BOUNDARIES) {
    it(`D${division}: first and last division of Aries and Taurus`, () => {
      expect(getVarga(0, division).signIndex).toBe(ariesFirst);
      expect(getVarga(29.9999, division).signIndex).toBe(ariesLast);
      expect(getVarga(30, division).signIndex).toBe(taurusFirst);
      expect(getVarga(59.9999, division).signIndex).toBe(taurusLast);
      expect(getVarga(0, division).degree).toBeCloseTo(0, 6);
      expect(getVarga(29.9999, division).degree).toBeGreaterThan(29.9);
      expect(getVarga(29.9999, division).degree).toBeLessThan(30);
    });
  }
  it("exact division edges start the next part", () => {
    expect(getVarga(10, 3).signIndex).toBe(4); // D3 second drekkana of Aries is Leo
    expect(getVarga(15, 2).signIndex).toBe(6); // second hora of Aries: its 7th, Libra
    expect(getVarga(30 / 9, 9).signIndex).toBe(1);
  });
});

describe("getVarga: D30 unequal parts (parasari)", () => {
  const parasari = { d30: "parasari" } as const;
  it("odd sign: Mars 5, Saturn 5, Jupiter 8, Mercury 7, Venus 5", () => {
    const signs = [2, 7, 12, 20, 27].map((d) => getVarga(d, 30, parasari).sign);
    expect(signs).toEqual(["Aries", "Aquarius", "Sagittarius", "Gemini", "Libra"]);
    expect([4.99, 5, 9.99, 10, 17.99, 18, 24.99, 25].map((d) => getVarga(d, 30, parasari).signIndex)).toEqual([
      0, 10, 10, 8, 8, 2, 2, 6,
    ]);
  });
  it("even sign: Venus 5, Mercury 7, Jupiter 8, Saturn 5, Mars 5", () => {
    const signs = [2, 8, 15, 22, 28].map((d) => getVarga(30 + d, 30, parasari).sign);
    expect(signs).toEqual(["Taurus", "Virgo", "Pisces", "Capricorn", "Scorpio"]);
  });
  it("scales the degree across the unequal part", () => {
    expect(getVarga(7.5, 30, parasari).degree).toBeCloseTo(15, 6); // middle of Saturn's 5-10
    expect(getVarga(14, 30, parasari).degree).toBeCloseTo(15, 6); // middle of Jupiter's 10-18
  });
});

describe("getVarga: input handling", () => {
  it("normalizes longitudes outside 0..360", () => {
    expect(getVarga(-150.39, 9).signIndex).toBe(getVarga(209.61, 9).signIndex);
    expect(getVarga(360 + 32.56, 9).sign).toBe("Capricorn");
  });
  it("rejects unsupported divisions and non-finite longitudes", () => {
    expect(() => getVarga(10, 5)).toThrow();
    expect(() => getVarga(Number.NaN, 9)).toThrow();
  });
});

describe("getVargaChart", () => {
  const points = { lagna: 32.56, sun: 209.61, moon: 164.52 };
  it("maps points and counts whole-sign houses from the varga lagna", () => {
    const chart = getVargaChart(points, 9);
    expect(chart.lagnaKey).toBe("lagna");
    expect(chart.placements.lagna.sign).toBe("Capricorn");
    expect(chart.placements.lagna.house).toBe(1);
    expect(chart.placements.sun.sign).toBe("Gemini");
    expect(chart.placements.sun.house).toBe(6); // Capricorn -> Gemini: 6th
    expect(chart.placements.moon.sign).toBe("Taurus");
    expect(chart.placements.moon.house).toBe(5);
  });
  it("omits houses without a lagna", () => {
    const chart = getVargaChart({ sun: 209.61 }, 9);
    expect(chart.placements.sun.house).toBeUndefined();
    expect(chart.lagnaKey).toBeUndefined();
  });
  it("accepts a custom lagna key", () => {
    const chart = getVargaChart({ asc: 32.56, sun: 209.61 }, 9, { lagnaKey: "asc" });
    expect(chart.placements.sun.house).toBe(6);
  });
});

describe("isVargottama", () => {
  const SIGN_NAMES = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
  const NAVAMSA = 30 / 9; // 3 deg 20
  // Movable signs: first navamsa. Fixed: fifth. Dual: ninth.
  const SPAN_BY_MODALITY: Array<[number, number]> = [
    [0, NAVAMSA],
    [4 * NAVAMSA, 5 * NAVAMSA],
    [8 * NAVAMSA, 30],
  ];
  const STEP = 0.001;

  for (let s = 0; s < 12; s++) {
    const [from, to] = SPAN_BY_MODALITY[s % 3];
    it(`${SIGN_NAMES[s]}: vargottama from ${from.toFixed(2)} to ${to.toFixed(2)} degrees only`, () => {
      const at = (degree: number) => s * 30 + degree;
      // Just inside each end of the span.
      expect(isVargottama(at(from))).toBe(true);
      expect(isVargottama(at(from + STEP))).toBe(true);
      expect(isVargottama(at((from + to) / 2))).toBe(true);
      expect(isVargottama(at(to - STEP))).toBe(true);
      // Just outside each end, inside the same sign. (A movable sign's span starts at 0 and a
      // dual sign's ends at 30, so on that side the neighbour is another sign: checked below.)
      if (from > 0) expect(isVargottama(at(from - STEP))).toBe(false);
      if (to < 30) expect(isVargottama(at(to))).toBe(false);
      if (to < 30) expect(isVargottama(at(to + STEP))).toBe(false);
      // Every navamsa of the sign: exactly one is vargottama.
      const flags = Array.from({ length: 9 }, (_, k) => isVargottama(at((k + 0.5) * NAVAMSA)));
      expect(flags.filter(Boolean)).toHaveLength(1);
      expect(flags.indexOf(true)).toBe([0, 4, 8][s % 3]);
      expect(getVarga(at((from + to) / 2), 9).signIndex).toBe(s);
    });
  }

  it("the end of a dual sign and the start of the movable sign after it are both vargottama, in their own signs", () => {
    for (const boundary of [90, 180, 270, 360]) {
      expect(isVargottama(boundary - STEP)).toBe(true);
      expect(isVargottama(boundary + STEP)).toBe(true);
      expect(getVarga(boundary - STEP, 9).signIndex).toBe(boundary / 30 - 1);
      expect(getVarga(boundary + STEP, 9).signIndex).toBe((boundary / 30) % 12);
    }
  });

  it("matches the definition for other divisions and normalizes the longitude", () => {
    expect(isVargottama(123.4, 1)).toBe(true);
    expect(isVargottama(5, 3)).toBe(true); // first drekkana is the sign itself
    expect(isVargottama(15, 3)).toBe(false);
    expect(isVargottama(-359)).toBe(isVargottama(1));
    expect(isVargottama(361)).toBe(true);
    expect(() => isVargottama(Number.NaN)).toThrow();
    expect(() => isVargottama(10, 5)).toThrow();
  });

  it("known chart values: none of 29.61 Libra, 14.52 Virgo, 2.56 Taurus is vargottama; 15 Leo is", () => {
    expect([209.61, 164.52, 32.56].map((l) => isVargottama(l))).toEqual([false, false, false]);
    expect(isVargottama(135)).toBe(true);
  });
});

describe("getVargaChart: vargottama flag", () => {
  const points = { lagna: 32.56, sun: 209.61, moon: 164.52, mars: 1.5, venus: 135, jupiter: 268, saturn: 100 };
  it("agrees with isVargottama on every D9 placement, with or without a lagna", () => {
    const chart = getVargaChart(points, 9);
    for (const key of Object.keys(points) as Array<keyof typeof points>) {
      expect(chart.placements[key].vargottama).toBe(isVargottama(points[key]));
    }
    expect(chart.placements.mars.vargottama).toBe(true); // 1.5 Aries
    expect(chart.placements.venus.vargottama).toBe(true); // 15 Leo
    expect(chart.placements.jupiter.vargottama).toBe(true); // 28 Sagittarius
    expect(chart.placements.sun.vargottama).toBe(false);
    expect(chart.placements.mars.house).toBeDefined();
    expect(getVargaChart({ mars: 1.5, sun: 209.61 }, 9).placements).toMatchObject({
      mars: { vargottama: true },
      sun: { vargottama: false },
    });
  });
  it("is absent from the other divisions", () => {
    for (const division of SUPPORTED_VARGAS.filter((d) => d !== 9)) {
      expect(getVargaChart(points, division).placements.mars).not.toHaveProperty("vargottama");
    }
  });
});

describe("varga variants", () => {
  const SIGN = (name: string) =>
    ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"].indexOf(name);
  // Middle of part k (1-based) of a sign of width 30/n.
  const partMiddle = (sign: string, n: number, part: number) => SIGN(sign) * 30 + (part - 0.5) * (30 / n);

  it("D2: the sign itself then its 7th by default, Leo and Cancer with parasari", () => {
    const half = (sign: string, h: number) => SIGN(sign) * 30 + (h - 0.5) * 15;
    for (const [sign, first, second] of [["Aries", "Aries", "Libra"], ["Taurus", "Taurus", "Scorpio"], ["Pisces", "Pisces", "Virgo"]]) {
      expect(getVarga(half(sign, 1), 2).sign).toBe(first);
      expect(getVarga(half(sign, 2), 2, { d2: "opposite" }).sign).toBe(second);
    }
    expect(getVarga(half("Aries", 1), 2, { d2: "parasari" }).sign).toBe("Leo");
    expect(getVarga(half("Aries", 2), 2, { d2: "parasari" }).sign).toBe("Cancer");
    expect(getVarga(half("Taurus", 1), 2, { d2: "parasari" }).sign).toBe("Cancer");
    expect(getVarga(half("Taurus", 2), 2, { d2: "parasari" }).sign).toBe("Leo");
    expect(() => getVarga(10, 2, { d2: "bad" as never })).toThrow(/d2/);
  });

  it("D10: the 4th dasamsa of Aries is Cancer in every variant", () => {
    for (const d10 of ["standard", "reverse-even", "parivritti"] as const) {
      expect(getVarga(partMiddle("Aries", 10, 4), 10, { d10 }).sign).toBe("Cancer");
    }
  });

  it("D10: the 4th dasamsa of Capricorn is Sagittarius (standard) and Gemini (reverse-even)", () => {
    expect(getVarga(partMiddle("Capricorn", 10, 4), 10).sign).toBe("Gemini");
    expect(getVarga(partMiddle("Capricorn", 10, 4), 10, { d10: "standard" }).sign).toBe("Sagittarius");
    expect(getVarga(partMiddle("Capricorn", 10, 4), 10, { d10: "reverse-even" }).sign).toBe("Gemini");
  });

  it("D10 reverse-even: Taurus runs Capricorn, Sagittarius ... Aries", () => {
    const signs = Array.from({ length: 10 }, (_, k) => getVarga(partMiddle("Taurus", 10, k + 1), 10, { d10: "reverse-even" }).sign);
    expect(signs).toEqual(["Capricorn", "Sagittarius", "Scorpio", "Libra", "Virgo", "Leo", "Cancer", "Gemini", "Taurus", "Aries"]);
  });

  it("D10 reverse-even leaves odd signs as in the standard rule", () => {
    for (const sign of ["Aries", "Gemini", "Leo", "Libra", "Sagittarius", "Aquarius"]) {
      for (let k = 1; k <= 10; k++) {
        const lon = partMiddle(sign, 10, k);
        expect(getVarga(lon, 10, { d10: "reverse-even" }).signIndex).toBe(getVarga(lon, 10, { d10: "standard" }).signIndex);
      }
    }
  });

  it("D10 parivritti: continuous from Aries (Aries from Aries, Taurus from Aquarius)", () => {
    expect(getVarga(partMiddle("Aries", 10, 1), 10, { d10: "parivritti" }).sign).toBe("Aries");
    expect(getVarga(partMiddle("Aries", 10, 10), 10, { d10: "parivritti" }).sign).toBe("Capricorn");
    expect(getVarga(partMiddle("Taurus", 10, 1), 10, { d10: "parivritti" }).sign).toBe("Aquarius");
    expect(getVarga(partMiddle("Taurus", 10, 3), 10, { d10: "parivritti" }).sign).toBe("Aries");
    // 120 parts cycle the zodiac exactly ten times: Pisces ends in Pisces.
    expect(getVarga(partMiddle("Pisces", 10, 10), 10, { d10: "parivritti" }).sign).toBe("Pisces");
    for (let i = 0; i < 120; i++) {
      expect(getVarga((i + 0.5) * 3, 10, { d10: "parivritti" }).signIndex).toBe(i % 12);
    }
  });

  it("D24 reverse-even: the 2nd part of Cancer is Gemini instead of Leo", () => {
    expect(getVarga(partMiddle("Cancer", 24, 2), 24, { d24: "standard" }).sign).toBe("Leo");
    expect(getVarga(partMiddle("Cancer", 24, 2), 24).sign).toBe("Gemini");
    expect(getVarga(partMiddle("Cancer", 24, 2), 24, { d24: "reverse-even" }).sign).toBe("Gemini");
    expect(getVarga(partMiddle("Cancer", 24, 1), 24, { d24: "reverse-even" }).sign).toBe("Cancer");
    expect(getVarga(partMiddle("Taurus", 24, 24), 24, { d24: "reverse-even" }).sign).toBe("Leo");
    // Odd signs unchanged.
    expect(getVarga(partMiddle("Aries", 24, 2), 24, { d24: "reverse-even" }).sign).toBe("Virgo");
  });

  it("D30 equal: one sign per degree from Aries, any sign possible", () => {
    expect(getVarga(0.5, 30, { d30: "equal" }).sign).toBe("Aries");
    expect(getVarga(1.5, 30, { d30: "equal" }).sign).toBe("Taurus");
    expect(getVarga(30.5, 30, { d30: "equal" }).sign).toBe("Libra"); // 30 mod 12 = 6
    for (let degree = 0; degree < 360; degree++) {
      expect(getVarga(degree + 0.25, 30, { d30: "equal" }).signIndex).toBe(degree % 12);
    }
    const signs = new Set(Array.from({ length: 30 }, (_, k) => getVarga(120 + k + 0.5, 30, { d30: "equal" }).signIndex));
    expect(signs.size).toBe(12); // Leo reaches Cancer and Leo, which the Parasari trimsamsa never does
    expect(getVarga(7.5, 30, { d30: "equal" }).degree).toBeCloseTo(15, 6);
  });

  it("DEFAULT_VARGA_VARIANTS are what every division uses when nothing is given", () => {
    expect(DEFAULT_VARGA_VARIANTS).toEqual({ d2: "opposite", d10: "reverse-even", d24: "reverse-even", d30: "equal" });
    for (const division of SUPPORTED_VARGAS) {
      for (let lon = 0.4; lon < 360; lon += 3.7) expect(getVarga(lon, division)).toEqual(getVarga(lon, division, DEFAULT_VARGA_VARIANTS));
    }
  });

  it("the trimsamsa deities keep the five unequal portions", () => {
    // 7 Aries: Saturn's portion (5 to 10). An explicit equal D30 has no such deity.
    expect(getVargaDeity(7, 30)).toMatchObject({ part: 2, lordSign: "Aquarius", lord: "saturn" });
    expect(getVargaDeity(7, 30).deity).not.toBeNull();
    expect(getVargaDeity(7, 30, { d30: "equal" }).deity).toBeNull();
  });

  it("options do not change the other divisions, and empty options keep every default", () => {
    const all: VargaOptions = { d2: "parasari", d10: "reverse-even", d24: "reverse-even", d30: "equal" };
    for (const division of SUPPORTED_VARGAS.filter((d) => d !== 2 && d !== 10 && d !== 24 && d !== 30)) {
      for (const lon of [3.3, 47.1, 101.9, 199.99, 333.3]) {
        expect(getVarga(lon, division, all)).toEqual(getVarga(lon, division));
      }
    }
    for (const division of SUPPORTED_VARGAS) {
      for (const lon of [3.3, 47.1, 101.9, 199.99, 333.3]) expect(getVarga(lon, division, {})).toEqual(getVarga(lon, division));
    }
  });

  it("getVargaChart and isVargottama pass the variants through", () => {
    const points = { lagna: partMiddle("Aries", 10, 1), mars: partMiddle("Capricorn", 10, 4) };
    expect(getVargaChart(points, 10, { d10: "standard" }).placements.mars.sign).toBe("Sagittarius");
    const reverse = getVargaChart(points, 10);
    expect(reverse.placements.mars.sign).toBe("Gemini");
    expect(reverse.placements.mars.house).toBe(3); // Aries -> Gemini
    expect(isVargottama(4.5, 30, { d30: "parasari" })).toBe(true); // Parasari: Mars's first 5 degrees of Aries fall in Aries
    expect(isVargottama(4.5, 30, { d30: "equal" })).toBe(false); // equal: the 5th degree is Leo
    expect(isVargottama(0.5, 30, { d30: "equal" })).toBe(true);
    expect(isVargottama(1.5, 30, { d30: "equal" })).toBe(false);
  });

  it("rejects unknown variants", () => {
    expect(() => getVarga(10, 10, { d10: "tajika" as never })).toThrow();
    expect(() => getVarga(10, 24, { d24: "parivritti" as never })).toThrow();
    expect(() => getVarga(10, 30, { d30: "unequal" as never })).toThrow();
  });
});
