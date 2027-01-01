import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getAvasthas } from "./avastha-chart";
import { julianDayOf } from "./bodies";
import { getDashaLordFacts } from "./dasha-lord-chart";
import { getJyotishChart } from "./index";
import { getPrimeVerticalConditions, getPrimeVerticalFacts, getSettingSeparation } from "./prime-vertical";
import { evaluateRelationshipCapacity, getCapacityLongitudes, getRelationshipCapacity } from "./relationship-capacity";
import { GRAHAS, type Graha } from "./relationships";

describe("getSettingSeparation", () => {
  const point = (rightAscension: number, declination: number, longitude = rightAscension) => ({ rightAscension, declination, longitude });

  it("is the difference of right ascension at the equator, across 0/360", () => {
    expect(getSettingSeparation(point(355, 20), point(5, -10), 0)).toBeCloseTo(10, 9);
  });

  it("adds the ascensional difference: a northern body sets later in the north and earlier in the south", () => {
    const ad = (Math.asin(Math.tan((20 * Math.PI) / 180)) * 180) / Math.PI; // latitude 45: tan = 1
    expect(getSettingSeparation(point(100, 20), point(100, 0), 45)).toBeCloseTo(ad, 9);
    expect(getSettingSeparation(point(100 + ad, 0), point(100, 20), 45)).toBeCloseTo(0, 9);
    expect(getSettingSeparation(point(100 - ad, 0), point(100, 20), -45)).toBeCloseTo(0, 9);
  });

  it("uses the longitudes where the planet or the Sun does not rise or set", () => {
    expect(getSettingSeparation(point(100, 10, 98), point(110, 23, 109), 70)).toBeCloseTo(11, 9);
    expect(getSettingSeparation(point(100, 23, 98), point(110, 10, 109), 70)).toBeCloseTo(11, 9);
  });
});

describe("combustion by setting", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  // Synthetic instants. Mercury and Saturn set close to the Sun here and stand far from it on the prime vertical.
  const near = { date: new Date("1955-11-23T11:11:00Z"), latitude: 52, longitude: 0 };
  // Venus is retrograde and sets with the Sun.
  const retro = { date: new Date("1972-06-16T15:19:00Z"), latitude: 52, longitude: 0 };
  const at = (i: typeof near, combustion?: "setting" | "prime-vertical") =>
    getPrimeVerticalFacts(julianDayOf(i.date), i.latitude, i.longitude, "swiss", undefined, { combustion }).conditions.nashta;

  it("is the default, with the prime vertical as an option", () => {
    expect(at(near).mercury).toMatchObject({ method: "setting", nashta: true });
    expect(at(near).saturn.nashta).toBe(true);
    expect(at(near, "prime-vertical").mercury).toMatchObject({ method: "prime-vertical", nashta: false });
    expect(() => at(near, "ecliptic" as never)).toThrow(/combustion/);
  });

  it("exempts retrograde Mercury and Venus", () => {
    expect(at(retro).venus).toMatchObject({ withinOrb: true, exempt: true, nashta: false });
  });

  it("is the same in the dasha-lord facts, the avasthas and relationship capacity", () => {
    for (const i of [near, retro]) {
      const nashta = at(i);
      expect(getDashaLordFacts(i).facts.primeVertical!.nashta).toEqual(nashta);
      const other = getAvasthas(i).other;
      for (const g of GRAHAS) if (g !== "sun") expect(other[g].deeptadi.combust).toBe(nashta[g].nashta);
      const chart = getJyotishChart(i);
      const lons = getCapacityLongitudes(chart)!;
      const combust = Object.fromEntries(Object.entries(nashta).map(([g, f]) => [g, f.nashta])) as Record<Graha, boolean>;
      const full = getRelationshipCapacity(chart, null, i)!;
      const same = evaluateRelationshipCapacity(lons, null, full.mahabhagya.day, undefined, combust);
      expect(full.marriages).toEqual(same.marriages);
      expect(full.partner).toEqual(same.partner);
    }
  });

  it("follows the option in the dasha-lord facts and the avasthas", () => {
    expect(getDashaLordFacts({ ...near, combustion: "prime-vertical" }).facts.primeVertical!.nashta.mercury.nashta).toBe(false);
    expect(getAvasthas({ ...near, combustion: "prime-vertical" }).other.mercury.deeptadi.combust).toBe(false);
  });

  it("reads the prime vertical in the pure function when no separations are given", () => {
    const zero = Object.fromEntries(GRAHAS.map((g) => [g, 0])) as Record<Graha, number>;
    const direct = Object.fromEntries(GRAHAS.map((g) => [g, false])) as Record<Graha, boolean>;
    const primeVertical = { ...zero, mars: 100 };
    const settingSeparations = { moon: 13, mars: 1, mercury: 1, jupiter: 1, venus: 1, saturn: 1 };
    expect(getPrimeVerticalConditions({ primeVertical, declinations: zero, retrograde: direct }).nashta.moon).toMatchObject({ method: "prime-vertical", nashta: true });
    expect(getPrimeVerticalConditions({ primeVertical, declinations: zero, retrograde: direct, settingSeparations }).nashta).toMatchObject({
      moon: { method: "setting", nashta: false }, mars: { nashta: true },
    });
  });
});
