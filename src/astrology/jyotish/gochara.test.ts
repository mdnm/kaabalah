import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { ASHTAKAVARGA_PLANETS, calculateAshtakavarga, type AshtakavargaPositions } from "./ashtakavarga";
import {
  GOCHARA_FAVORABLE,
  GOCHARA_PLANETS,
  GOCHARA_VEDHA,
  calculateGochara,
  calculateTransitsFromThemselves,
  getGochara,
  gradeBindus,
  type GocharaPlanet,
} from "./gochara";

const ARI = 0, TAU = 1, GEM = 2, CAN = 3, LEO = 4, VIR = 5, LIB = 6, SCO = 7, SAG = 8, CAP = 9, AQU = 10, PIS = 11;

/** Tropical transit signs on 1992-11-03 (the Moon is in Aquarius all day UTC). */
const NOV_3_1992: Record<GocharaPlanet, number> = { sun: SCO, moon: AQU, mars: CAN, mercury: SAG, jupiter: LIB, venus: SAG, saturn: AQU };

/** Signs that put each planet in house `h` from a Moon in `moon`. */
const inHouse = (moon: number, h: number) => (moon + h - 1) % 12;

describe("Gochara tables", () => {
  it("lists the favourable houses from the Moon", () => {
    expect(GOCHARA_FAVORABLE).toEqual({
      sun: [3, 6, 10, 11],
      moon: [1, 3, 6, 7, 10, 11],
      mars: [3, 6, 11],
      mercury: [2, 4, 6, 8, 10, 11],
      jupiter: [2, 5, 7, 9, 11],
      venus: [1, 2, 3, 4, 5, 8, 9, 11, 12],
      saturn: [3, 6, 11],
    });
    // Each Vedha house serves one favourable house only, so reverse Vedha has a single pair.
    for (const p of GOCHARA_PLANETS) {
      const v = Object.values(GOCHARA_VEDHA[p]);
      expect(new Set(v).size).toBe(v.length);
    }
  });
});

describe("calculateGochara", () => {
  it("reproduces the 3 November 1992 houses from a Taurus Moon: Moon, Mars, Mercury, Venus favourable", () => {
    const r = calculateGochara(TAU, NOV_3_1992);
    const houses = Object.fromEntries(GOCHARA_PLANETS.map((p) => [p, r.planets[p].house]));
    expect(houses).toEqual({ sun: 7, moon: 10, mars: 3, mercury: 8, jupiter: 6, venus: 8, saturn: 10 });
    const good = GOCHARA_PLANETS.filter((p) => r.planets[p].result === "favorable");
    expect(good.sort()).toEqual(["mars", "mercury", "moon", "venus"]);
    expect(r.counts.favorable).toBe(4);
    expect(r.counts.obstructed).toBe(0);
  });

  it("reproduces the houses from a Libra Moon: only Venus favourable, obstructed by Jupiter in the 1st", () => {
    const r = calculateGochara(LIB, NOV_3_1992);
    const houses = Object.fromEntries(GOCHARA_PLANETS.map((p) => [p, r.planets[p].house]));
    expect(houses).toEqual({ sun: 2, moon: 5, mars: 10, mercury: 3, jupiter: 1, venus: 3, saturn: 5 });
    expect(r.planets.venus).toMatchObject({ favorable: true, vedhaHouse: 1, obstructedBy: ["jupiter"], result: "obstructed" });
    expect(r.counts.favorable).toBe(0);
    // The Moon in the 5th (Vedha house of the 1st) is relieved by Jupiter in the 1st.
    expect(r.planets.moon).toMatchObject({ favorable: false, reverseVedha: { house: 1, by: ["jupiter"] }, result: "relieved" });
  });

  it("obstructs the Sun's 3rd by a planet in the 9th, except Saturn", () => {
    const signs = { ...NOV_3_1992, sun: inHouse(ARI, 3), moon: inHouse(ARI, 9), mars: ARI, mercury: ARI, jupiter: ARI, venus: ARI, saturn: ARI };
    expect(calculateGochara(ARI, signs).planets.sun).toMatchObject({ house: 3, vedhaHouse: 9, obstructedBy: ["moon"], result: "obstructed" });
    const saturnOnly = { ...signs, moon: ARI, saturn: inHouse(ARI, 9) };
    expect(calculateGochara(ARI, saturnOnly).planets.sun).toMatchObject({ obstructedBy: [], result: "favorable" });
    // And the reverse: the Sun does not obstruct Saturn.
    const saturn3 = { ...signs, moon: ARI, saturn: inHouse(ARI, 3), sun: inHouse(ARI, 12) };
    expect(calculateGochara(ARI, saturn3).planets.saturn).toMatchObject({ vedhaHouse: 12, result: "favorable" });
  });

  it("exempts the Moon and Mercury from obstructing each other", () => {
    const base = { sun: ARI, moon: ARI, mars: ARI, mercury: ARI, jupiter: ARI, venus: ARI, saturn: ARI };
    const moon7 = { ...base, moon: inHouse(CAP, 7), mercury: inHouse(CAP, 2), sun: inHouse(CAP, 1), mars: inHouse(CAP, 1), jupiter: inHouse(CAP, 1), venus: inHouse(CAP, 1), saturn: inHouse(CAP, 1) };
    expect(calculateGochara(CAP, moon7).planets.moon).toMatchObject({ house: 7, vedhaHouse: 2, result: "favorable" });
    const merc8 = { ...moon7, moon: inHouse(CAP, 1), mercury: inHouse(CAP, 8), sun: inHouse(CAP, 12), mars: inHouse(CAP, 12), jupiter: inHouse(CAP, 12), venus: inHouse(CAP, 12), saturn: inHouse(CAP, 12) };
    // Mercury 8th, Vedha 1st holds only the Moon: no obstruction.
    expect(calculateGochara(CAP, merc8).planets.mercury).toMatchObject({ house: 8, vedhaHouse: 1, result: "favorable" });
  });

  it("obstructs Venus's 3rd by any planet in the 1st", () => {
    const signs = { sun: inHouse(GEM, 6), moon: inHouse(GEM, 6), mars: inHouse(GEM, 1), mercury: inHouse(GEM, 6), jupiter: inHouse(GEM, 6), venus: inHouse(GEM, 3), saturn: inHouse(GEM, 6) };
    expect(calculateGochara(GEM, signs).planets.venus).toMatchObject({ vedhaHouse: 1, obstructedBy: ["mars"], result: "obstructed" });
  });

  it("rejects bad sign indices", () => {
    expect(() => calculateGochara(12, NOV_3_1992)).toThrow(/sign index/);
    expect(() => calculateGochara(0, { ...NOV_3_1992, sun: -1 })).toThrow(/sign index/);
  });
});

describe("Transits from themselves", () => {
  const natal = { sun: ARI, mercury: TAU, venus: GEM, mars: CAN, jupiter: LEO, saturn: VIR };
  const seventh = (s: number) => (s + 6) % 12;

  it("triggers a house with three or more planets including Mars, Jupiter or Saturn", () => {
    const transit = { sun: seventh(ARI), mercury: seventh(TAU), venus: PIS, mars: seventh(CAN), jupiter: LEO, saturn: VIR };
    const r = calculateTransitsFromThemselves(natal, transit);
    expect(r.planets.sun.house).toBe(7);
    expect(r.lineups[0]).toMatchObject({ house: 7, planets: ["sun", "mercury", "mars"], triggered: true });
    expect(r.triggered).toHaveLength(1);
    // Jupiter and Saturn in their own 1st: two planets only, not a trigger.
    expect(r.lineups.find((l) => l.house === 1)).toMatchObject({ planets: ["jupiter", "saturn"], triggered: false });
  });

  it("does not trigger on the Sun, Mercury and Venus alone, and honours minPlanets", () => {
    const transit = { sun: seventh(ARI), mercury: seventh(TAU), venus: seventh(GEM), mars: CAN, jupiter: PIS, saturn: ARI };
    const r = calculateTransitsFromThemselves(natal, transit);
    expect(r.lineups[0]).toMatchObject({ house: 7, planets: ["sun", "mercury", "venus"], triggered: false });
    const withMars = { ...transit, mars: seventh(CAN) };
    expect(calculateTransitsFromThemselves(natal, withMars, { minPlanets: 4 }).lineups[0]).toMatchObject({ house: 7, triggered: true });
    expect(calculateTransitsFromThemselves(natal, { ...withMars, venus: PIS }, { minPlanets: 4 }).triggered).toHaveLength(0);
    expect(() => calculateTransitsFromThemselves(natal, transit, { minPlanets: 1 })).toThrow(/minPlanets/);
  });

  it("grades each planet by its own bindus and averages a lineup", () => {
    expect([gradeBindus(0), gradeBindus(3), gradeBindus(4), gradeBindus(5), gradeBindus(8)]).toEqual(["weak", "weak", "average", "good", "good"]);
    const positions: AshtakavargaPositions = { lagna: ARI, sun: ARI, moon: SCO, mars: CAN, mercury: TAU, jupiter: LEO, venus: GEM, saturn: VIR };
    const av = calculateAshtakavarga(positions);
    const bindus = Object.fromEntries(ASHTAKAVARGA_PLANETS.map((p) => [p, av.planets[p].bindus]));
    const transit = { sun: seventh(ARI), mercury: seventh(TAU), venus: PIS, mars: seventh(CAN), jupiter: LEO, saturn: VIR };
    const r = calculateTransitsFromThemselves(natal, transit, { bindus: bindus as never });
    expect(r.planets.sun.bindus).toBe(av.planets.sun.bindus[seventh(ARI)]);
    expect(r.planets.sun.grade).toBe(gradeBindus(r.planets.sun.bindus!));
    const l = r.lineups[0];
    expect(l.meanBindus).toBeCloseTo((r.planets.sun.bindus! + r.planets.mercury.bindus! + r.planets.mars.bindus!) / 3, 10);
  });
});

describe("Gochara from the ephemeris", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  const date = new Date("1992-11-03T12:00:00Z");

  it("computes the tropical transit signs of 3 November 1992, 12:00 UTC", () => {
    // Natal chart at the same instant: the natal Moon is in Aquarius, so the houses follow from Aquarius.
    const r = getGochara({ natal: { date }, date });
    expect(r.rasiFrame).toBe("tropical");
    const signs = Object.fromEntries(GOCHARA_PLANETS.map((p) => [p, r.planets[p].signIndex]));
    expect(signs).toEqual(NOV_3_1992);
    expect(r.natalMoon.signIndex).toBe(AQU);
    expect(r.planets.moon.house).toBe(1);
    // No place: no lagna, so no Ashtakavarga bindus.
    expect(r.variant).toBeNull();
    expect(r.planets.sun.bindus).toBeUndefined();
  });

  it("puts Jupiter in Virgo and Saturn in Capricorn with Lahiri rasis", () => {
    const r = getGochara({ natal: { date }, date, rasiFrame: "lahiri" });
    expect(r.planets.jupiter.signIndex).toBe(VIR);
    expect(r.planets.saturn.signIndex).toBe(CAP);
  });

  it("adds each transit's own bindus, kaksha and the lineups when the birth place is known", () => {
    const natal = { date: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352 };
    const r = getGochara({ natal, date: new Date("2026-12-06T12:00:00Z") });
    expect(r.variant).toBe("bphs");
    for (const p of GOCHARA_PLANETS) {
      expect(r.planets[p].bindus).toBeGreaterThanOrEqual(0);
      expect(r.planets[p].bindus).toBeLessThanOrEqual(8);
      expect(r.planets[p].kaksha?.signIndex).toBe(r.planets[p].signIndex);
    }
    expect(Object.keys(r.fromThemselves.planets).sort()).toEqual(["jupiter", "mars", "mercury", "saturn", "sun", "venus"]);
    expect(Object.values(r.counts).reduce((a, b) => a + b, 0)).toBe(7);
    expect(() => getGochara({ natal, date, rasiFrame: "sidereal" as never })).toThrow(/rasiFrame/);
  });
});
