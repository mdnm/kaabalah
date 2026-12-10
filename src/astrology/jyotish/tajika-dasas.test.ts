import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph, Planet } from "../swisseph";
import { sampleBodyAtJd } from "../returns";
import { HADDA_TABLE } from "./tajika";
import { getHaddaDasa, getPatyayiniDasa, type PatyayiniLord } from "./tajika-dasas";
import { getVarshaphala } from "./varshaphala";

const lon = (sign: number, degree: number) => sign * 30 + degree;
const chart: Record<PatyayiniLord, number> = {
  sun: lon(3, 13.78), moon: lon(5, 5.49), mars: lon(3, 12.65), mercury: lon(3, 15.29),
  jupiter: lon(2, 1.07), venus: lon(3, 20.39), saturn: lon(1, 27.11), lagna: lon(4, 19.43),
};

describe("getPatyayiniDasa", () => {
  const d = getPatyayiniDasa(chart);

  it("orders the grahas and the lagna by degrees in the sign and deducts each from the next", () => {
    expect(d.entries.map((e) => e.lord)).toEqual(["jupiter", "moon", "mars", "sun", "mercury", "lagna", "venus", "saturn"]);
    let previous = 0;
    for (const e of d.entries) {
      expect(e.deductedDegrees).toBeCloseTo(e.reducedDegrees - previous, 12);
      expect(e.share).toBeCloseTo(e.deductedDegrees / 27.11, 12);
      previous = e.reducedDegrees;
    }
    expect(d.entries.reduce((s, e) => s + e.share, 0)).toBeCloseTo(1, 12);
  });

  it("chains the periods over the year", () => {
    expect(d.periods[0].from).toBe(0);
    expect(d.periods.at(-1)!.to).toBe(1);
    for (let i = 1; i < d.periods.length; i++) expect(d.periods[i].from).toBe(d.periods[i - 1].to);
  });

  it("starts the sub-periods from the period's lord, wraps round and scales by each share", () => {
    for (const [i, p] of d.periods.entries()) {
      const subs = p.periods!;
      expect(subs.map((s) => s.lord)).toEqual(d.entries.map((_, k) => d.entries[(i + k) % 8].lord));
      expect(subs[0].from).toBe(p.from);
      expect(subs.at(-1)!.to).toBe(p.to);
      for (const s of subs.slice(0, -1)) {
        expect(s.share).toBeCloseTo(p.share * d.entries.find((e) => e.lord === s.lord)!.share, 12);
      }
    }
  });

  it("breaks ties by strength, then by the listing order", () => {
    const tied = { ...chart, moon: lon(5, 13.78) }; // same degrees as the Sun
    expect(getPatyayiniDasa(tied).entries.findIndex((e) => e.lord === "sun")).toBeLessThan(getPatyayiniDasa(tied).entries.findIndex((e) => e.lord === "moon"));
    const stronger = getPatyayiniDasa(tied, { strength: { moon: 10, sun: 5 } }).entries;
    expect(stronger.findIndex((e) => e.lord === "moon")).toBeLessThan(stronger.findIndex((e) => e.lord === "sun"));
    expect(getPatyayiniDasa(chart, { depth: 1 }).periods[0].periods).toBeUndefined();
  });
});

describe("getHaddaDasa", () => {
  it("opens with the rest of the lagna's Hadda, runs through the sign and closes with the part risen", () => {
    // Leo 8 deg 53': Leo's Haddas are Jupiter 0-6, Venus 6-11, Saturn 11-18, Mercury 18-24, Mars 24-30.
    const d = getHaddaDasa(lon(4, 8 + 53 / 60));
    expect(d.lagnaHadda).toMatchObject({ lord: "venus", from: 6, to: 11 });
    expect(d.periods.map((p) => [p.lord, p.fragment ?? null])).toEqual([
      ["venus", "remaining"], ["saturn", null], ["mercury", null], ["mars", null], ["jupiter", null], ["venus", "elapsed"],
    ]);
    // 12 solar days a degree.
    expect(d.periods[0].share * 360).toBeCloseTo((11 - (8 + 53 / 60)) * 12, 9);
    expect(d.periods[1].share * 360).toBeCloseTo(84, 9);
    expect(d.periods.at(-1)!.share * 360).toBeCloseTo((8 + 53 / 60 - 6) * 12, 9);
    expect(d.periods.at(-1)!.to).toBe(1);
  });

  it("uses each sign's own Haddas and has no closing piece at a Hadda's start", () => {
    for (let sign = 0; sign < 12; sign++) {
      const d = getHaddaDasa(lon(sign, HADDA_TABLE[sign][2][0]));
      expect(d.periods).toHaveLength(5);
      expect(d.periods[0].lord).toBe(HADDA_TABLE[sign][3][1]);
      expect(d.periods.every((p) => p.fragment === undefined)).toBe(true);
      expect(d.periods.reduce((s, p) => s + p.share, 0)).toBeCloseTo(1, 12);
    }
  });
});

describe("Varshaphala dasas", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  const input = { birth: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352, completedYears: 36 };

  it("times Patyayini in days and Hadda by the Sun's motion", () => {
    const v = getVarshaphala(input);
    const { patyayini, hadda } = v.dasas;
    expect([patyayini.timing, hadda.timing]).toEqual(["days", "sun"]);
    const returnJd = patyayini.periods[0].startJd;
    expect(patyayini.periods.at(-1)!.endJd).toBeCloseTo(returnJd + 365.2422, 6);
    expect(hadda.periods[0].startJd).toBe(returnJd);
    const returnSun = sampleBodyAtJd(Planet.SUN, returnJd).longitude;
    for (const p of hadda.periods.slice(0, -1)) {
      const moved = (((sampleBodyAtJd(Planet.SUN, p.endJd).longitude - returnSun) % 360) + 360) % 360;
      expect(moved).toBeCloseTo(p.to * 360, 4);
    }
    expect(hadda.periods.at(-1)!.end.getTime()).toBe(v.nextReturnUtc.getTime());
  });

  it("times the Sun-measured periods for births in every month", () => {
    for (let month = 0; month < 12; month++) {
      const v = getVarshaphala({ ...input, birth: new Date(Date.UTC(1990, month, 17, 14, 30)), dasaTiming: { patyayini: "sun" } });
      expect(v.dasas.hadda.periods.at(-1)!.end.getTime()).toBe(v.nextReturnUtc.getTime());
      expect(v.dasas.patyayini.periods.at(-1)!.end.getTime()).toBe(v.nextReturnUtc.getTime());
    }
  });

  it("can swap the timings", () => {
    const v = getVarshaphala({ ...input, dasaTiming: { patyayini: "sun", hadda: "days", yearLengthDays: 360 } });
    expect(v.dasas.patyayini.periods.at(-1)!.end.getTime()).toBe(v.nextReturnUtc.getTime());
    const h = v.dasas.hadda.periods;
    expect(h.at(-1)!.endJd - h[0].startJd).toBeCloseTo(360, 6);
  });
});
