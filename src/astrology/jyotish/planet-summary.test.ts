import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { READOUT_BODIES, type ReadoutBody } from "./dasha-lord";
import { nakshatraFromPosition } from "./nakshatra";
import { readPlanetSummaries } from "./planet-summary";
import { getPlanetSummaryChart } from "./planet-summary-chart";
import { getCompoundRelationship, getDignity, type Graha } from "./relationships";

const longitudes: Record<ReadoutBody, number> = {
  sun: 15, // Aries
  moon: 100, // Cancer, 85 degrees ahead of the Sun
  mars: 200, // Libra
  mercury: 20, // Aries, with the Sun
  jupiter: 280, // Capricorn
  venus: 40, // Taurus
  saturn: 190, // Libra, with Mars
  rahu: 130, // Leo
  ketu: 310, // Aquarius
};
const cuspLongitudes = [10, 25, 62, 95, 125, 155, 190, 215, 242, 275, 305, 335];
const rasiSigns = Object.fromEntries(Object.entries(longitudes).map(([b, l]) => [b, Math.floor(l / 30)])) as Record<Graha, number>;
const nakshatras = Object.fromEntries(Object.entries(longitudes).map(([b, l]) => [b, nakshatraFromPosition(l)]));

const reading = readPlanetSummaries({ longitudes, lagna: 10, cuspLongitudes, nakshatras });
const of = (body: ReadoutBody) => reading.planets.find((p) => p.body === body)!;

describe("readPlanetSummaries", () => {
  it("summarizes every body in order", () => {
    expect(reading.planets.map((p) => p.body)).toEqual(READOUT_BODIES);
    expect(reading.lagna).toEqual({ longitude: 10, signIndex: 0, sign: "Aries" });
    expect(of("jupiter")).toMatchObject({ signIndex: 9, degree: 10 });
  });

  it("counts whole-sign houses and groups them", () => {
    expect(of("sun")).toMatchObject({ house: 1, houseGroup: "smooth" });
    expect(of("venus")).toMatchObject({ house: 2, houseGroup: "effort" });
    expect(of("ketu")).toMatchObject({ house: 11, houseGroup: "effort" });
    expect(of("mars")).toMatchObject({ house: 7, houseGroup: "smooth" });
    const challenging = readPlanetSummaries({ longitudes, lagna: 70 }).planets.find((p) => p.body === "venus")!;
    expect(challenging).toMatchObject({ house: 12, houseGroup: "challenging" });
  });

  it("lists the houses each graha rules and none for the nodes", () => {
    expect(of("venus").rules).toEqual([2, 7]);
    expect(of("sun").rules).toEqual([5]);
    expect(of("rahu").rules).toEqual([]);
  });

  it("reads the Moon's phase and quarter and Mercury's company", () => {
    expect(of("moon")).toMatchObject({ nature: "gentle", moonPhase: { quarter: "new", waxing: true } });
    expect(of("moon").moonPhase!.elongation).toBeCloseTo(85, 10);
    const waning = readPlanetSummaries({ longitudes: { ...longitudes, moon: 200 } }).planets.find((p) => p.body === "moon")!;
    expect(waning).toMatchObject({ nature: "cruel", moonPhase: { quarter: "full", waxing: false } });
    expect(of("mercury").mercury!.cruel).toEqual(["sun"]);
    expect(of("mercury").nature).toBe(of("mercury").mercury!.benefic ? "gentle" : "cruel");
    expect(of("sun").moonPhase).toBeUndefined();
  });

  it("takes dignity from the shared helper, and a node's from its sign lord", () => {
    for (const g of ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const) {
      expect(of(g).dignity).toBe(getDignity(g, longitudes[g], rasiSigns));
      expect(of(g).dignityVia).toBeNull();
    }
    expect(of("rahu")).toMatchObject({ dignityVia: "sun", dignity: of("sun").dignity });
    expect(of("ketu")).toMatchObject({ dignityVia: "saturn", dignity: of("saturn").dignity });
  });

  it("lists joined and aspecting bodies with the graha's own relationship", () => {
    expect(of("saturn").joined).toEqual([{ body: "mars", relation: getCompoundRelationship("saturn", "mars", rasiSigns) }]);
    expect(of("sun").joined.map((c) => c.body)).toEqual(["mercury"]);
    // Mars in Libra aspects the 4th, 7th and 8th: Capricorn, Aries, Taurus. Saturn the 3rd, 7th and 10th. The Moon in Cancer the 7th.
    expect(of("jupiter").aspectedBy.map((c) => c.body)).toEqual(["moon", "mars"]);
    expect(of("venus").aspectedBy.map((c) => c.body)).toEqual(["mars", "jupiter"]); // Jupiter in Capricorn: the 5th
    expect(of("moon").aspectedBy.map((c) => c.body)).toEqual(["jupiter", "saturn"]); // Jupiter's 7th, Saturn's 10th
    expect(of("sun").aspectedBy.map((c) => c.body)).toEqual(["mars", "saturn"]);
  });

  it("gives the nodes no aspects and no relationships", () => {
    expect(of("ketu").aspectedBy.map((c) => c.body)).not.toContain("rahu");
    expect(of("rahu").joined).toEqual([]);
    for (const p of reading.planets) for (const c of [...p.joined, ...p.aspectedBy]) {
      if (p.body === "rahu" || p.body === "ketu" || c.body === "rahu" || c.body === "ketu") expect(c.relation).toBeNull();
    }
  });

  it("collects friends and enemies from the contacts", () => {
    for (const p of reading.planets) {
      const contacts = [...p.joined, ...p.aspectedBy];
      for (const f of p.friends) expect(contacts.some((c) => c.body === f && (c.relation === "friend" || c.relation === "great-friend"))).toBe(true);
      for (const e of p.enemies) expect(contacts.some((c) => c.body === e && (c.relation === "enemy" || c.relation === "great-enemy"))).toBe(true);
    }
  });

  it("lists every cusp in the body's sign", () => {
    expect(of("sun").cusps).toEqual([1, 2]);
    expect(of("mars").cusps).toEqual([7]);
    expect(of("venus").cusps).toEqual([]);
  });

  it("gives nakshatras and groups shared nakshatra lords", () => {
    expect(of("moon").nakshatra).toMatchObject({ index: nakshatras.moon.nakshatraIndex, lord: nakshatras.moon.lord, pada: nakshatras.moon.pada });
    for (const g of reading.sharedNakshatraLords) {
      expect(g.bodies.length).toBeGreaterThan(1);
      for (const b of g.bodies) expect(of(b).nakshatra!.lord).toBe(g.lord);
    }
    const grouped = reading.sharedNakshatraLords.flatMap((g) => g.bodies).length;
    const lords = reading.planets.map((p) => p.nakshatra!.lord);
    expect(grouped).toBe(lords.filter((l) => lords.indexOf(l) !== lords.lastIndexOf(l)).length);
  });

  it("works untimed: no Moon, lagna, houses or cusps", () => {
    const { moon: _moon, ...rest } = longitudes;
    const untimed = readPlanetSummaries({ longitudes: rest });
    expect(untimed.lagna).toBeNull();
    expect(untimed.planets.map((p) => p.body)).not.toContain("moon");
    for (const p of untimed.planets) expect(p).toMatchObject({ house: null, houseGroup: null, rules: [], cusps: [] });
    expect(untimed.sharedNakshatraLords).toEqual([]);
  });

  it("needs the Sun", () => {
    expect(() => readPlanetSummaries({ longitudes: { moon: 10 } })).toThrow(/Sun/);
  });
});

describe("getPlanetSummaryChart", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  const input = { date: new Date("2024-03-20T12:00:00Z"), latitude: -23.55, longitude: -46.63 };

  it("reads a timed chart with cusps and nakshatras", () => {
    const chart = getPlanetSummaryChart(input);
    expect(chart).toMatchObject({ frame: "tropical", nakshatraFrame: "dhruva", cusps: "campanus" });
    expect(chart.planets).toHaveLength(9);
    expect(chart.lagna).not.toBeNull();
    const listed = new Set(chart.planets.flatMap((p) => p.cusps));
    expect(listed.size).toBeGreaterThan(0);
    for (const h of listed) expect(h >= 1 && h <= 12).toBe(true);
    // Bodies in one sign share that sign's cusps.
    for (const p of chart.planets) for (const q of chart.planets) if (p.signIndex === q.signIndex) expect(p.cusps).toEqual(q.cusps);
    for (const p of chart.planets) expect(p.nakshatra).toBeDefined();
    const rahu = chart.planets.find((p) => p.body === "rahu")!;
    const ketu = chart.planets.find((p) => p.body === "ketu")!;
    expect((ketu.longitude - rahu.longitude + 360) % 360).toBeCloseTo(180, 9);
  });

  it("shifts signs, not nakshatras, with the sign frame", () => {
    const tropical = getPlanetSummaryChart(input);
    const lahiri = getPlanetSummaryChart({ ...input, frame: "lahiri" });
    const sun = (c: typeof tropical) => c.planets.find((p) => p.body === "sun")!;
    expect((sun(tropical).longitude - sun(lahiri).longitude + 360) % 360).toBeGreaterThan(20);
    expect(sun(lahiri).nakshatra).toEqual(sun(tropical).nakshatra);
    expect(getPlanetSummaryChart({ ...input, nakshatraFrame: "lahiri" }).nakshatraFrame).toBe("lahiri");
  });

  it("drops the Moon, lagna and cusps when untimed", () => {
    const chart = getPlanetSummaryChart({ ...input, timed: false });
    expect(chart.lagna).toBeNull();
    expect(chart.planets.map((p) => p.body)).not.toContain("moon");
    expect(chart.planets.every((p) => p.cusps.length === 0 && p.house === null)).toBe(true);
  });

  it("rejects unknown options", () => {
    expect(() => getPlanetSummaryChart({ ...input, frame: "x" as never })).toThrow(/frame/);
    expect(() => getPlanetSummaryChart({ ...input, cusps: "x" as never })).toThrow(/cusps/);
  });
});
