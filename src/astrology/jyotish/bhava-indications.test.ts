import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HouseSystem, calculateHousesAtJulianDay, closeSwissEph, getSwissEph } from "../swisseph";
import { BHAVA_INDICATIONS, BHAVA_MATTERS, getBhavaIndications, getBhavasForMatter, getDerivedBhava, listBhavaIndications } from "./bhava-indications";
import { julianDayOf } from "./bodies";
import { getPlanetSummaryChart } from "./planet-summary-chart";
import { getPrimeVerticalFacts } from "./prime-vertical";
import { getVargaTimeMargins } from "./varga-time-margins";
import { getVarga } from "./vargas";

const WASM_PATH = process.env.WASM_PATH;
const EPHE_PATH = process.env.EPHE_PATH;

describe("bhava indications", () => {
  it("covers the twelve bhavas in both languages with unique ids", () => {
    expect(listBhavaIndications().map((b) => b.bhava)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const b of Object.values(BHAVA_INDICATIONS.bhavas)) {
      expect(new Set(b.indications.map((i) => i.id)).size).toBe(b.indications.length);
      for (const { en, pt } of [b.title, ...b.indications.map((i) => i.text)]) expect(en && pt).toBeTruthy();
    }
    expect(getBhavaIndications(9, "pt-BR")).toMatchObject({ bhava: 9, language: "pt", verse: "BPHS 11.10" });
    for (const bad of [0, 13, 1.5]) expect(() => getBhavaIndications(bad)).toThrow();
  });

  it("counts derived bhavas inclusively, and every stored derivation lands on its bhava", () => {
    expect(getDerivedBhava(7, 3)).toBe(9);
    expect(getDerivedBhava(9, 7)).toBe(3);
    expect(getDerivedBhava(4, 1)).toBe(4);
    for (const { bhava, indications } of listBhavaIndications())
      for (const { derivation } of indications) if (derivation) expect(getDerivedBhava(derivation.from, derivation.count)).toBe(bhava);
    expect(() => getDerivedBhava(0, 3)).toThrow();
  });

  it("gives distinct bhavas for every matter", () => {
    for (const m of BHAVA_MATTERS) {
      const rows = getBhavasForMatter(m, "pt");
      expect(new Set(rows.map((r) => r.bhava)).size).toBe(rows.length);
      for (const r of rows) expect(r.role && getBhavaIndications(r.bhava)).toBeTruthy();
    }
    expect(() => getBhavasForMatter("weather" as never)).toThrow();
  });
});

describe("with the ephemeris", () => {
  beforeAll(async () => { await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH }); });
  afterAll(() => closeSwissEph());
  const birth = { date: new Date("2000-01-01T12:00:00Z"), latitude: 40, longitude: 10 };

  it("finds the instant each cusp changes sign in a varga", () => {
    const windowMinutes = 20;
    const { vargas } = getVargaTimeMargins({ ...birth, divisions: [1, 9, 24, 60], windowMinutes });
    const signAt = (seconds: number, bhava: number, division: number) =>
      getVarga(calculateHousesAtJulianDay(julianDayOf(birth.date) + seconds / 86_400, birth.latitude, birth.longitude, HouseSystem.CAMPANUS).houses[bhava], division).signIndex;
    let changes = 0;
    for (const v of vargas) {
      for (const c of v.cusps) for (const [side, seconds] of [[-1, c.secondsBefore], [1, c.secondsAfter]] as const) {
        const held = seconds ?? windowMinutes * 60;
        for (const part of [0, 0.25, 0.5, 0.75, 1]) expect(signAt(side * held * part, c.bhava, v.division)).toBe(c.signIndex);
        if (seconds === null) continue;
        changes++;
        expect(signAt(side * (seconds + 0.2), c.bhava, v.division)).not.toBe(c.signIndex);
      }
      const after = v.cusps.flatMap((c) => c.secondsAfter ?? []);
      expect(v.secondsAfter).toBe(after.length ? Math.min(...after) : null);
    }
    expect(changes).toBeGreaterThan(40);
    // Every D60 part is half a degree, so no cusp can hold through the window.
    expect(vargas[3].cusps.every((c) => c.secondsBefore !== null && c.secondsAfter !== null)).toBe(true);
  });

  it("refuses bad input", () => {
    expect(() => getVargaTimeMargins({ ...birth, divisions: [5] })).toThrow();
    for (const windowMinutes of [0, 181, NaN]) expect(() => getVargaTimeMargins({ ...birth, windowMinutes })).toThrow();
  });

  it("puts the birthplace's combustion in the planet summary", () => {
    const { nashta } = getPrimeVerticalFacts(julianDayOf(birth.date), birth.latitude, birth.longitude).conditions;
    for (const p of getPlanetSummaryChart(birth).planets) {
      expect(p.combustion).toEqual(p.body in nashta ? nashta[p.body as keyof typeof nashta] : null);
    }
    expect(getPlanetSummaryChart({ ...birth, timed: false }).planets.every((p) => p.combustion === null)).toBe(true);
  });
});
