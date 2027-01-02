import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Planet, calculateBodyAtJulianDay, closeSwissEph, getSwissEph } from "../swisseph";
import * as jyotish from "./index";
import { ephemerisFlags, julianDayOf } from "./bodies";

const WASM_PATH = process.env.WASM_PATH;
const EPHE_PATH = process.env.EPHE_PATH;

describe("rasi dasha subjects", () => {
  it("lists twelve, one for each bhava, in both languages", () => {
    const all = jyotish.listRasiDashaSubjects();
    expect(all.map((d) => d.bhava)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const d of all) {
      expect(jyotish.getRasiDashaSubject(d.id, "pt-BR")).toMatchObject({ bhava: d.bhava, language: "pt" });
      for (const v of [...d.vargas, ...d.secondaryVargas]) expect(jyotish.isSupportedVarga(v)).toBe(true);
      if (d.calculation) expect(typeof jyotish[d.calculation]).toBe("function");
    }
    for (const bad of [0, 13, "vimshottari"]) expect(() => jyotish.getRasiDashaSubject(bad as never)).toThrow();
  });
  it("puts the dashas whose main varga it is first", () => {
    expect(jyotish.getRasiDashasForVarga(3).map((d) => d.id)).toEqual(["svakendra", "drig"]);
    expect(jyotish.getRasiDashasForVarga(5)).toEqual([]);
  });
});

describe("bhava psychology", () => {
  it("crosses the four goals with the three strengths, each pair once", () => {
    const all = Array.from({ length: 12 }, (_, i) => jyotish.getBhavaPsychology(i + 1, "pt"));
    expect(new Set(all.map((p) => `${p.goal.id} ${p.strength.id}`)).size).toBe(12);
    expect(all.filter((p) => p.strength.id === "action").map((p) => p.bhava)).toEqual([1, 4, 7, 10]);
    expect(all.filter((p) => p.goal.id === "moksha").map((p) => p.bhava)).toEqual([4, 8, 12]);
    expect(() => jyotish.getBhavaPsychology(0)).toThrow();
  });
});

it("gives star class to exactly the planets that can be at war", () => {
  expect(Object.entries(jyotish.GRAHA_CLASS).filter(([, c]) => c === "star").map(([g]) => g)).toEqual(["mars", "mercury", "jupiter", "venus", "saturn"]);
  expect(Object.keys(jyotish.GRAHA_QUALITIES)).toEqual([...jyotish.GRAHAS]);
});

describe("with the ephemeris", () => {
  beforeAll(async () => { await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH }); });
  afterAll(() => closeSwissEph());
  const birth = { date: new Date("2000-01-01T12:00:00Z"), latitude: 40, longitude: 10 };
  const jd = 2451545; // 2000-01-01 12:00 UT

  it("says whether a planet nears the Sun or leaves it", () => {
    // Day 64 is in the retrograde of Mercury after its conjunction with the Sun on 1 March 2000: leaving the Sun, yet setting.
    for (const days of [0, 40, 64, 80, 120, 160, 200]) {
      const { nashta } = jyotish.getPrimeVerticalFacts(jd + days, 40, 10).conditions;
      const elongation = (planet: Planet, t: number) => {
        const [p, s] = [planet, Planet.SUN].map((b) => calculateBodyAtJulianDay(t, b, ephemerisFlags("swiss")).longitude);
        return Math.abs(((p - s + 540) % 360) - 180);
      };
      for (const [id, planet] of [["moon", Planet.MOON], ["mars", Planet.MARS], ["mercury", Planet.MERCURY], ["venus", Planet.VENUS], ["jupiter", Planet.JUPITER], ["saturn", Planet.SATURN]] as const) {
        const shrinking = elongation(planet, jd + days + 0.01) < elongation(planet, jd + days);
        const returning = (id === "mercury" || id === "venus") && calculateBodyAtJulianDay(jd + days, planet, ephemerisFlags("swiss")).longitudeSpeed! < 0;
        expect(`${id} ${days} ${nashta[id].phase}`).toBe(`${id} ${days} ${returning || shrinking ? "setting" : "rising"}`);
      }
    }
  });

  it("gives the lagna's own nakshatra to the first cusp, in both nakshatra frames", () => {
    const chart = jyotish.getJyotishChart(birth);
    for (const nakshatraFrame of ["dhruva", "lahiri"] as const) {
      const { connections } = jyotish.getBhavaReadoutChart({ ...birth, nakshatraFrame });
      const lagna = nakshatraFrame === "dhruva" ? chart.dhruva.points.lagna! : chart.lahiri.ascendant!;
      expect(connections[0].nakshatra).toMatchObject({ index: lagna.nakshatraIndex, pada: lagna.pada, lord: lagna.lord });
      expect(connections.every((c) => c.nakshatra)).toBe(true);
    }
  });

  it("gives both sides of a planetary war their strength ratio", () => {
    // The first war found by walking the months from 2000.
    let found = false;
    for (let days = 0; days < 900 && !found; days += 2) {
      const date = new Date(birth.date.getTime() + days * 86_400_000);
      if (!jyotish.getPrimeVerticalFacts(julianDayOf(date), 40, 10).conditions.wars.length) continue;
      found = true;
      const [war] = jyotish.getDashaLordFacts({ ...birth, date }).facts.primeVertical!.wars;
      const { planets } = jyotish.getShadBala({ ...birth, date, yuddha: "prime-vertical" });
      expect(war.winnerRatio).toBeCloseTo(planets[war.winner].ratio, 9);
      expect(war.loserRatio).toBeCloseTo(planets[war.loser].ratio, 9);
    }
    expect(found).toBe(true);
  });

  it("puts the galactic plane at the middle of Mula", () => {
    // Where the galactic plane (pole at J2000 192.85948, 27.12825) crosses the ecliptic, with precession.
    const rad = Math.PI / 180;
    const eps = 23.4392911 * rad;
    const pole = Math.atan2(Math.sin(192.85948 * rad) * Math.cos(eps) + Math.tan(27.12825 * rad) * Math.sin(eps), Math.cos(192.85948 * rad)) / rad;
    for (const years of [-50, 0, 26]) {
      const crossing = pole + 90 + (years * 50.29) / 3600;
      const sidereal = (crossing - jyotish.calculateAyanamsa(jd + years * 365.25, "galactic-plane") + 720) % 360;
      expect(Math.abs(sidereal - 18.5 * (40 / 3))).toBeLessThan(0.1);
    }
    expect(jyotish.calculateAyanamsa(jd, "lahiri")).toBe(jyotish.calculateLahiriAyanamsa(jd));
    expect(() => jyotish.calculateAyanamsa(jd, "raman" as never)).toThrow();
  });

  it("moves the sidereal chart and its dashas, not the Dhruva one", () => {
    const [lahiri, plane] = [jyotish.getJyotishChart({ ...birth, nakshatraFrame: "lahiri" }), jyotish.getJyotishChart({ ...birth, nakshatraFrame: "lahiri", ayanamsa: "galactic-plane" })];
    const shift = lahiri.lahiri.ayanamsa - plane.lahiri.ayanamsa;
    expect(plane.lahiri.points.moon!.longitude - lahiri.lahiri.points.moon!.longitude).toBeCloseTo(shift, 6);
    expect(plane.lahiri.ascendant!.longitude - lahiri.lahiri.ascendant!.longitude).toBeCloseTo(shift, 6);
    expect(plane.dhruva).toEqual(lahiri.dhruva);
    expect(plane.vimshottari!.mahas[1].start).not.toEqual(lahiri.vimshottari!.mahas[1].start);
  });
});
