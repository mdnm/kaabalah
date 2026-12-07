import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { getCompatibility, getCompatibilitySummary } from "./compatibility-chart";
import { COMPATIBILITY_READING_IDS, getNavamsaDeityReadings } from "./compatibility-interpretations";
import {
  NAVAMSA_DEITY_BODIES,
  compareNavamsaDeities,
  getNavamsaDeity,
  getNavamsaDeityBalance,
  getNavamsaDeityCompatibility,
  type NavamsaDeity,
} from "./navamsa-deities";

const width = 30 / 9;
/** Middle of the n-th navamsa (1..9) of a sign. */
const at = (signIndex: number, navamsa: number) => signIndex * 30 + (navamsa - 0.5) * width;

describe("navamsa deity", () => {
  it("follows the navamsa sign's modality by default, so every sign runs Deva, Nri, Rakshasa", () => {
    for (let sign = 0; sign < 12; sign++) {
      const deities = Array.from({ length: 9 }, (_, i) => getNavamsaDeity(at(sign, i + 1)).deity);
      expect(deities).toEqual(["deva", "nri", "rakshasa", "deva", "nri", "rakshasa", "deva", "nri", "rakshasa"]);
    }
    // The navamsa sign is reported: Taurus starts from Capricorn.
    expect(getNavamsaDeity(at(1, 1))).toMatchObject({ navamsa: 1, navamsaSignIndex: 9, navamsaSign: "Capricorn" });
  });

  it("follows the rasi's modality with the santhanam rule", () => {
    const run = (sign: number) => Array.from({ length: 3 }, (_, i) => getNavamsaDeity(at(sign, i + 1), "santhanam").deity);
    expect(run(0)).toEqual(["deva", "nri", "rakshasa"]);
    expect(run(1)).toEqual(["nri", "rakshasa", "deva"]);
    expect(run(2)).toEqual(["rakshasa", "nri", "deva"]);
    // The order repeats through the nine navamsas.
    expect(getNavamsaDeity(at(1, 4), "santhanam").deity).toBe("nri");
  });

  it("handles boundaries and wraps the longitude", () => {
    expect(getNavamsaDeity(0).navamsa).toBe(1);
    expect(getNavamsaDeity(29.9999).navamsa).toBe(9);
    expect(getNavamsaDeity(360 + at(0, 2)).deity).toBe(getNavamsaDeity(at(0, 2)).deity);
    expect(getNavamsaDeity(-1).navamsaSign).toBe(getNavamsaDeity(359).navamsaSign);
    expect(() => getNavamsaDeity(Number.NaN)).toThrow();
    expect(() => getNavamsaDeity(10, "nope" as never)).toThrow();
  });

  it("compares deities: same, Nri shareable with either, Deva and Rakshasa conflicting", () => {
    const all: NavamsaDeity[] = ["deva", "nri", "rakshasa"];
    for (const d of all) expect(compareNavamsaDeities(d, d)).toBe("same");
    expect(compareNavamsaDeities("nri", "deva")).toBe("shareable");
    expect(compareNavamsaDeities("rakshasa", "nri")).toBe("shareable");
    expect(compareNavamsaDeities("deva", "rakshasa")).toBe("conflicting");
    expect(compareNavamsaDeities("rakshasa", "deva")).toBe("conflicting");
  });
});

describe("navamsa deity comparison", () => {
  // Navamsa 1 is Deva, 2 Nri, 3 Rakshasa in every sign by default.
  const deva = at(0, 1);
  const nri = at(0, 2);
  const rakshasa = at(0, 3);

  it("lets the Moons decide the path and lists conflicts most important first", () => {
    const A = { moon: deva, venus: deva, jupiter: rakshasa, mars: deva, sun: nri, lagna: rakshasa };
    const B = { moon: rakshasa, venus: rakshasa, jupiter: deva, mars: nri, sun: nri, lagna: deva };
    const r = getNavamsaDeityCompatibility(A, B);
    expect(r.moon).toBe("conflicting");
    expect(r.path).toBe("conflicting");
    expect(r.conflicts).toEqual(["moon", "venus", "jupiter", "lagna"]);
    expect(r.counts).toEqual({ same: 1, shareable: 1, conflicting: 4 });
    expect(r.pairs.map((p) => p.body)).toEqual(NAVAMSA_DEITY_BODIES.filter((b) => b in A));
    expect(getNavamsaDeityCompatibility({ moon: deva }, { moon: nri }).path).toBe("workable");
    expect(getNavamsaDeityCompatibility({ moon: nri }, { moon: nri }).path).toBe("shared");
  });

  it("skips bodies missing on either side, and has no path without both Moons", () => {
    const r = getNavamsaDeityCompatibility({ venus: deva, moon: deva }, { venus: rakshasa });
    expect(r.pairs.map((p) => p.body)).toEqual(["venus"]);
    expect(r.moon).toBeNull();
    expect(r.path).toBeNull();
  });

  it("counts the seven planets per deity, without the lagna", () => {
    const b = getNavamsaDeityBalance({ sun: deva, moon: deva, mars: deva, mercury: nri, jupiter: rakshasa, venus: rakshasa, saturn: rakshasa, lagna: rakshasa });
    expect(b.counts).toEqual({ deva: 3, nri: 1, rakshasa: 3 });
    expect(b.dominant).toBeNull();
    expect(b.steadiness).toBe("low");
    const steady = getNavamsaDeityBalance({ sun: nri, moon: nri, mars: nri, mercury: nri, jupiter: deva });
    expect(steady).toMatchObject({ dominant: "nri", steadiness: "high" });
    expect(getNavamsaDeityBalance({}).dominant).toBeNull();
  });

  it("compares the two dominant deities", () => {
    const r = getNavamsaDeityCompatibility({ moon: deva, sun: deva, mars: deva }, { moon: nri, sun: rakshasa, mars: rakshasa });
    expect(r.balance.A.dominant).toBe("deva");
    expect(r.balance.B.dominant).toBe("rakshasa");
    expect(r.dominantRelation).toBe("conflicting");
  });

  it("gives a reading for every state it selects", () => {
    const states = [deva, nri, rakshasa];
    for (const a of states) {
      for (const b of states) {
        const lons = (x: number) => Object.fromEntries(NAVAMSA_DEITY_BODIES.map((body) => [body, x]));
        const r = getNavamsaDeityCompatibility(lons(a), lons(b));
        const readings = getNavamsaDeityReadings(r);
        // One per Moon state, one per other conflicting body, the dominant conflict, and the steadiness when not medium.
        const expected = 1 + r.conflicts.filter((x) => x !== "moon").length + (r.dominantRelation === "conflicting" ? 1 : 0);
        expect(readings.couple).toHaveLength(expected);
        for (const side of ["A", "B"] as const) expect(readings[side]).toHaveLength(r.balance[side].steadiness === "medium" ? 0 : 1);
        for (const reading of [...readings.couple, ...readings.A, ...readings.B]) {
          expect(COMPATIBILITY_READING_IDS).toContain(reading.id);
          expect(reading.factor).toBe("navamsaDeity");
        }
      }
    }
  });
});

describe("navamsa deities in getCompatibility", () => {
  // Two invented moments.
  const A = { date: new Date("1975-09-30T00:00:00Z"), latitude: 41.9, longitude: 12.5 };
  const B = { date: new Date("1975-10-05T03:00:00Z"), latitude: 41.9, longitude: 12.5 };

  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("compares every body on the frame's signs and echoes the frame and rule", () => {
    const c = getCompatibility({ A, B });
    expect(c.navamsaDeities.frame).toBe("tropical-dhruva");
    expect(c.navamsaDeities.rule).toBe("navamsa-sign");
    expect(c.navamsaDeities.pairs.map((p) => p.body)).toEqual([...NAVAMSA_DEITY_BODIES]);
    expect(c.navamsaDeities.path).not.toBeNull();
    const santhanam = getCompatibility({ A, B, navamsaDeityRule: "santhanam" });
    expect(santhanam.navamsaDeities.rule).toBe("santhanam");
    expect(() => getCompatibility({ A, B, navamsaDeityRule: "x" as never })).toThrow();
  });

  it("copies the navamsa deity values into the summary", () => {
    const c = getCompatibility({ A, B, frame: "lahiri" });
    const s = getCompatibilitySummary(c);
    expect(s.navamsaDeities).toMatchObject({
      rule: c.navamsaDeities.rule,
      moon: c.navamsaDeities.moon,
      path: c.navamsaDeities.path,
      conflicts: c.navamsaDeities.conflicts,
      readings: c.navamsaDeities.readings.couple.map((r) => r.id),
    });
  });
});
