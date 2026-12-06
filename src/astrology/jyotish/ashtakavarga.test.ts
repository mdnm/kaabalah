import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import {
  ASHTAKAVARGA_CONTRIBUTORS,
  ASHTAKAVARGA_PLANETS,
  ASHTAKAVARGA_TOTALS,
  ASHTAKAVARGA_VARIANTS,
  SARVASHTAKAVARGA_TOTAL,
  calculateAshtakavarga,
  calculateBhinnashtakavarga,
  ekadhipatyaSodhana,
  getAshtakavarga,
  getBeneficHouses,
  getKaksha,
  getKakshaBindu,
  trikonaSodhana,
  type AshtakavargaPositions,
} from "./ashtakavarga";

// Sign indices: 0 Aries ... 11 Pisces.
const ARI = 0, TAU = 1, GEM = 2, CAN = 3, LEO = 4, VIR = 5, LIB = 6, SCO = 7, SAG = 8, CAP = 9, AQU = 10, PIS = 11;

/** The example chart of BPHS ch. 67-70 (Santhanam): lagna, Mercury, Jupiter, Venus Aquarius; Sun Capricorn; Mars Taurus; Moon Gemini; Saturn Scorpio. */
const BPHS_EXAMPLE: AshtakavargaPositions = { lagna: AQU, sun: CAP, moon: GEM, mars: TAU, mercury: AQU, jupiter: AQU, venus: AQU, saturn: SCO };

/** Values listed from Capricorn onwards, as the book prints them, put back by sign index. */
const fromCapricorn = (values: number[]) => values.map((_, i) => values[(i - CAP + 12) % 12]);

describe("Ashtakavarga tables", () => {
  it("keeps each planet's fixed total and the sarvashtakavarga at 337 for any chart and variant", () => {
    const charts: AshtakavargaPositions[] = [
      BPHS_EXAMPLE,
      { lagna: ARI, sun: ARI, moon: ARI, mars: ARI, mercury: ARI, jupiter: ARI, venus: ARI, saturn: ARI },
      { lagna: PIS, sun: LEO, moon: VIR, mars: SAG, mercury: LEO, jupiter: CAN, venus: LIB, saturn: TAU },
    ];
    for (const variant of ASHTAKAVARGA_VARIANTS) {
      for (const positions of charts) {
        const r = calculateAshtakavarga(positions, { variant });
        for (const p of ASHTAKAVARGA_PLANETS) expect(r.planets[p].total).toBe(ASHTAKAVARGA_TOTALS[p]);
        expect(r.sarvaTotal).toBe(SARVASHTAKAVARGA_TOTAL);
        expect(r.sarva.every((v, i) => v === ASHTAKAVARGA_PLANETS.reduce((s, p) => s + r.planets[p].bindus[i], 0))).toBe(true);
      }
    }
  });

  it("counts benefic houses from each contributor's sign", () => {
    // Everything in Aries: the Sun's bindus in sign n are the contributors whose list holds house n + 1.
    const all = Object.fromEntries(ASHTAKAVARGA_CONTRIBUTORS.map((c) => [c, ARI])) as AshtakavargaPositions;
    const sun = calculateBhinnashtakavarga("sun", all);
    for (let sign = 0; sign < 12; sign++) {
      const expected = ASHTAKAVARGA_CONTRIBUTORS.filter((c) => getBeneficHouses("sun", c).includes(sign + 1)).length;
      expect(sun.bindus[sign]).toBe(expected);
    }
    // The 11th place gets a bindu from all eight contributors in the Sun's table except Venus.
    expect(sun.bindus[10]).toBe(7);
    expect(sun.contributions.venus[10]).toBe(false);
  });

  it("differs between the variants only in the Moon-from-Jupiter and Venus-from-Mars cells", () => {
    const diffs: string[] = [];
    for (const p of ASHTAKAVARGA_PLANETS) {
      for (const c of ASHTAKAVARGA_CONTRIBUTORS) {
        const base = getBeneficHouses(p, c, "bphs").join();
        for (const v of ASHTAKAVARGA_VARIANTS) if (getBeneficHouses(p, c, v).join() !== base) diffs.push(`${v}:${p}/${c}`);
      }
    }
    expect(diffs.sort()).toEqual(["brihat-jataka:moon/jupiter", "brihat-jataka:venus/mars", "phaladeepika:venus/mars"]);
    expect(getBeneficHouses("moon", "jupiter", "brihat-jataka")).toContain(12);
    expect(getBeneficHouses("moon", "jupiter", "bphs")).toContain(2);
    expect(getBeneficHouses("venus", "mars", "bphs")).toContain(4);
    expect(getBeneficHouses("venus", "mars", "phaladeepika")).toContain(5);
  });

  it("rejects bad input", () => {
    expect(() => calculateAshtakavarga({ ...BPHS_EXAMPLE, sun: 12 })).toThrow(/sign index/);
    expect(() => calculateAshtakavarga(BPHS_EXAMPLE, { variant: "kerala" as never })).toThrow(/variant/);
  });
});

describe("BPHS worked example (ch. 67-70)", () => {
  it("reproduces the Sun's Ashtakavarga and its trikona reduction (ch. 67)", () => {
    const sun = calculateBhinnashtakavarga("sun", BPHS_EXAMPLE);
    expect(sun.bindus).toEqual(fromCapricorn([5, 3, 2, 4, 3, 4, 6, 5, 2, 3, 6, 5]));
    const trikona = trikonaSodhana(sun.bindus);
    expect(trikona).toEqual(fromCapricorn([3, 0, 0, 0, 1, 1, 4, 1, 0, 0, 4, 1]));
    // Ch. 68 notes: no ekadhipatya change for the Sun in this chart.
    const occupied = ASHTAKAVARGA_PLANETS.map((p) => BPHS_EXAMPLE[p]);
    expect(ekadhipatyaSodhana(trikona, occupied)).toEqual(trikona);
  });

  it("reproduces the ekadhipatya step of the Moon's example (ch. 70) from the printed trikona row", () => {
    expect(calculateBhinnashtakavarga("moon", BPHS_EXAMPLE).bindus[VIR]).toBe(4);
    const occupied = ASHTAKAVARGA_PLANETS.map((p) => BPHS_EXAMPLE[p]);
    const trikona = new Array(12).fill(0);
    Object.assign(trikona, { [GEM]: 2, [VIR]: 2, [SCO]: 3, [AQU]: 1, [PIS]: 2, [TAU]: 2 });
    const expected = [...trikona];
    expected[VIR] = 0; // Gemini (Moon) occupied, Virgo empty, equal numbers.
    expect(ekadhipatyaSodhana(trikona, occupied)).toEqual(expected);
  });
});

describe("Sodhana rules", () => {
  it("trikona: subtracts the smallest, skips a group with a zero, zeroes equal groups", () => {
    const v = [4, 3, 0, 6, 5, 2, 1, 6, 5, 7, 2, 6];
    const r = trikonaSodhana(v);
    expect([r[ARI], r[LEO], r[SAG]]).toEqual([0, 1, 1]);
    expect([r[TAU], r[VIR], r[CAP]]).toEqual([1, 0, 5]);
    expect([r[GEM], r[LIB], r[AQU]]).toEqual([0, 1, 2]); // a zero in the group: unchanged
    expect([r[CAN], r[SCO], r[PIS]]).toEqual([0, 0, 0]); // all equal
  });

  it("ekadhipatya: the verse rules for occupied and unoccupied pairs", () => {
    const base = new Array(12).fill(0);
    const set = (pairs: Record<number, number>) => Object.assign([...base], pairs) as number[];
    // Aries occupied with fewer than an empty Scorpio: Scorpio loses Aries' number.
    expect(ekadhipatyaSodhana(set({ [ARI]: 1, [SCO]: 3 }), [ARI])).toEqual(set({ [ARI]: 1, [SCO]: 2 }));
    // Occupied with more, or equal: the empty sign becomes 0.
    expect(ekadhipatyaSodhana(set({ [CAP]: 2, [AQU]: 2 }), [CAP])).toEqual(set({ [CAP]: 2 }));
    expect(ekadhipatyaSodhana(set({ [TAU]: 3, [LIB]: 1 }), [TAU])).toEqual(set({ [TAU]: 3 }));
    // Both empty and equal: both 0; unequal: both take the smaller.
    expect(ekadhipatyaSodhana(set({ [GEM]: 4, [VIR]: 4 }), [])).toEqual(base);
    expect(ekadhipatyaSodhana(set({ [SAG]: 1, [PIS]: 2 }), [])).toEqual(set({ [SAG]: 1, [PIS]: 1 }));
    // Both occupied, or one of them 0: unchanged. Cancer and Leo are never touched.
    expect(ekadhipatyaSodhana(set({ [SAG]: 1, [PIS]: 2 }), [SAG, PIS])).toEqual(set({ [SAG]: 1, [PIS]: 2 }));
    expect(ekadhipatyaSodhana(set({ [SAG]: 0, [PIS]: 2 }), [])).toEqual(set({ [PIS]: 2 }));
    expect(ekadhipatyaSodhana(set({ [CAN]: 3, [LEO]: 3 }), [])).toEqual(set({ [CAN]: 3, [LEO]: 3 }));
  });
});

describe("Kaksha", () => {
  it("divides each sign into eight parts ruled from Saturn to the lagna", () => {
    // Gemini 18 deg 45 min to 22 deg 30 min is Mercury's kaksha.
    expect(getKaksha(60 + 18.75)).toMatchObject({ signIndex: GEM, index: 5, lord: "mercury", start: 18.75, end: 22.5 });
    expect(getKaksha(60 + 22.49).lord).toBe("mercury");
    expect(getKaksha(60 + 22.5).lord).toBe("moon");
    expect(getKaksha(0).lord).toBe("saturn");
    expect(getKaksha(359.99)).toMatchObject({ signIndex: PIS, lord: "lagna" });
  });

  it("reports whether the kaksha lord gave a bindu in that sign", () => {
    const sun = calculateBhinnashtakavarga("sun", BPHS_EXAMPLE);
    // Sun at 20 Capricorn: Mercury's kaksha; Mercury (Aquarius) has Capricorn as its 12th, a benefic place in the Sun's table.
    expect(getKakshaBindu(sun, 270 + 20)).toMatchObject({ lord: "mercury", contributed: true });
    // Sun at 13 Capricorn: the Sun's kaksha; Capricorn is the Sun's own 1st, benefic.
    expect(getKakshaBindu(sun, 270 + 13)).toMatchObject({ lord: "sun", contributed: true });
    // Sun at 16 Capricorn: Venus's kaksha; Capricorn is Venus's 12th, benefic for the Sun as well.
    expect(getKakshaBindu(sun, 270 + 16)).toMatchObject({ lord: "venus", contributed: true });
    // Sun at 25 Capricorn: the Moon's kaksha; Capricorn is the Moon's 8th, not benefic.
    expect(getKakshaBindu(sun, 270 + 25)).toMatchObject({ lord: "moon", contributed: false });
  });
});

describe("Ashtakavarga from the ephemeris", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("builds the natal tables in both rasi frames with the fixed totals", () => {
    const input = { date: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352 };
    const tropical = getAshtakavarga(input);
    expect(tropical.rasiFrame).toBe("tropical");
    expect(tropical.sarvaTotal).toBe(337);
    expect(tropical.signs.sun?.sign).toBe("Gemini");
    const lahiri = getAshtakavarga({ ...input, rasiFrame: "lahiri", variant: "brihat-jataka" });
    expect(lahiri.variant).toBe("brihat-jataka");
    // Lahiri is about 23.7 degrees behind tropical in 1990.
    expect(tropical.longitudes.sun! - lahiri.longitudes.sun!).toBeCloseTo(23.7, 0);
    for (const p of ASHTAKAVARGA_PLANETS) {
      expect(lahiri.planets[p].total).toBe(ASHTAKAVARGA_TOTALS[p]);
      expect(tropical.sodhana[p].ekadhipatya.every((v, i) => v <= tropical.sodhana[p].trikona[i])).toBe(true);
      expect(tropical.kakshas[p].signIndex).toBe(tropical.signs[p]!.signIndex);
    }
  });
});
