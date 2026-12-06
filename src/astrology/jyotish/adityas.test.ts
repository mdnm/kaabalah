import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import {
  ADITYA_BODIES,
  ADITYA_METHOD,
  ADITYA_ROLES,
  ADITYA_TABLE,
  adityaAscii,
  getAditya,
  getAdityaChart,
  getAdityaForSign,
  getMainAditya,
  groupByAditya,
  type AdityaBody,
} from "./adityas";
import type { LajjitadiResult } from "./avasthas";

const at = (sign: number, degree = 15) => sign * 30 + degree;
const ARI = 0, TAU = 1, GEM = 2, CAN = 3, LEO = 4, VIR = 5, LIB = 6, SCO = 7, SAG = 8, CAP = 9, AQU = 10, PIS = 11;

describe("Aditya table", () => {
  it("has one row per sign, numbered round the circle from Pisces", () => {
    expect(ADITYA_TABLE).toHaveLength(12);
    expect(new Set(ADITYA_TABLE.map((r) => r.signIndex)).size).toBe(12);
    expect(ADITYA_TABLE.map((r) => r.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    ADITYA_TABLE.forEach((r, i) => expect(r.signIndex).toBe((PIS + i) % 12));
  });

  it("fills every role with a name and its printed spelling, and keeps aliases distinct from the name", () => {
    for (const row of ADITYA_TABLE) {
      const beings = { aditya: row.aditya, rishi: row.rishi, ...row.retinue };
      expect(Object.keys(beings).sort()).toEqual([...ADITYA_ROLES].sort());
      for (const role of ADITYA_ROLES) {
        expect(beings[role].name.length).toBeGreaterThan(0);
        expect(beings[role].printed.length).toBeGreaterThan(0);
        expect(row.aliases[role]).not.toContain(beings[role].name);
        const ascii = adityaAscii(beings[role].name);
        if (ascii !== beings[role].name) expect(row.aliases[role]).toContain(ascii);
      }
      expect(row.verse).toMatch(/^12\.11\.\d+$/);
    }
  });

  it("marks the Aditya and Rishi primary and the retinue provisional", () => {
    expect([...ADITYA_METHOD.primary, ...ADITYA_METHOD.provisional].sort()).toEqual([...ADITYA_ROLES].sort());
  });

  it("is frozen", () => {
    expect(Object.isFrozen(ADITYA_TABLE)).toBe(true);
  });

  it("writes IAST names in plain ASCII", () => {
    expect(adityaAscii("Śaṅkhapāla")).toBe("Shankhapala");
    expect(adityaAscii("Kṛtasthalī")).toBe("Kritasthali");
    expect(adityaAscii("Ṛtu")).toBe("Ritu");
    expect(adityaAscii("Aṁśu")).toBe("Amshu");
  });
});

describe("getAditya", () => {
  it("keeps hard sign boundaries", () => {
    expect(getAditya(359.9999)).toMatchObject({ signIndex: PIS, number: 1 });
    expect(getAditya(0)).toMatchObject({ signIndex: ARI, number: 2 });
    expect(getAditya(209.6)).toMatchObject({ signIndex: LIB, number: 8 });
    expect(getAditya(209.6).degreeInSign).toBeCloseTo(29.6, 9);
  });

  it("wraps 360 and negative longitudes", () => {
    expect(getAditya(360)).toEqual(getAditya(0));
    expect(getAditya(-0.5).signIndex).toBe(PIS);
    expect(getAditya(720 + at(LEO)).signIndex).toBe(LEO);
  });

  it("maps each sign to its row", () => {
    for (let s = 0; s < 12; s++) {
      const { frame, longitude, degreeInSign, ...row } = getAditya(at(s));
      expect(row).toEqual(ADITYA_TABLE.find((r) => r.signIndex === s));
      expect(row).toEqual(getAdityaForSign(s));
      expect(frame).toBe("tropical");
    }
  });

  it("echoes the frame and rejects bad input", () => {
    expect(getAditya(10, { frame: "lahiri" }).frame).toBe("lahiri");
    expect(() => getAditya(10, { frame: "sidereal" as never })).toThrow();
    expect(() => getAditya(Number.NaN)).toThrow();
    expect(() => getAdityaForSign(12)).toThrow();
  });
});

describe("groupByAditya", () => {
  it("groups bodies that share a sign, in circle order", () => {
    const placements = { sun: getAditya(at(LIB, 9)), mercury: getAditya(at(LIB, 29.6)), moon: getAditya(at(ARI)), venus: getAditya(at(PIS)) };
    const groups = groupByAditya(placements, ["sun", "moon", "mercury", "venus"] as const);
    expect(groups.map((g) => [g.signIndex, g.bodies])).toEqual([
      [PIS, ["venus"]],
      [ARI, ["moon"]],
      [LIB, ["sun", "mercury"]],
    ]);
  });
});

/** Longitudes for the main-Aditya rule; lagna in Aries unless overridden. */
function chartOf(signs: Partial<Record<AdityaBody, number>>, atmakaraka: "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn" = "saturn") {
  const defaults: Record<AdityaBody, number> = { lagna: ARI, sun: CAN, moon: LEO, mars: VIR, mercury: LIB, jupiter: SCO, venus: SAG, saturn: CAP, rahu: GEM, ketu: SAG };
  const merged = { ...defaults, ...signs };
  const longitudes = Object.fromEntries(Object.entries(merged).map(([b, s]) => [b, at(s, b === "ketu" || b === "rahu" ? 20 : 10)])) as Record<AdityaBody, number>;
  return { longitudes, atmakaraka };
}

describe("getMainAditya", () => {
  it("picks the Aditya with the most planets and ranks every occupied one", () => {
    const r = getMainAditya(chartOf({ sun: LIB, mercury: LIB }, "mercury"));
    expect(r.method).toBe("heuristic");
    expect(r.main.signIndex).toBe(LIB);
    expect(r.main).toMatchObject({ count: 2, includesSun: true, includesAK: true, weightedScore: 4 });
    expect(r.decidedBy).toBe("count");
    expect(r.ranking.map((e) => e.count)).toEqual([2, 1, 1, 1, 1, 1]);
    expect(r.ranking.flatMap((e) => e.planets).sort()).toEqual(["jupiter", "mars", "mercury", "moon", "saturn", "sun", "venus"]);
    expect(r.nodesExcluded).toBe(true);
  });

  it("counts a body that is both Atmakaraka and Sun once at the special weight", () => {
    const r = getMainAditya(chartOf({ sun: TAU, mercury: TAU }, "sun"));
    expect(r.main.weightedScore).toBe(3);
  });

  it("breaks a count tie by the weighted score and keeps both in the ranking", () => {
    const r = getMainAditya(chartOf({ moon: ARI, venus: ARI, mars: ARI, sun: TAU, mercury: TAU, jupiter: TAU }, "saturn"));
    const [first, second] = r.ranking;
    expect([first.signIndex, first.count, first.weightedScore]).toEqual([ARI, 3, 4]);
    expect([second.signIndex, second.count, second.weightedScore]).toEqual([TAU, 3, 4]);
    // Equal weighted scores (Moon 2 + 1 + 1 vs Sun 2 + 1 + 1): the health tie-break or circle order decides.
    expect(["health", "circleOrder"]).toContain(r.decidedBy);
    const weighted = getMainAditya(chartOf({ moon: ARI, venus: ARI, mars: ARI, mercury: TAU, jupiter: TAU, saturn: TAU }, "venus"));
    expect(weighted.main.signIndex).toBe(ARI);
    expect(weighted.main.weightedScore).toBe(5);
    expect(weighted.decidedBy).toBe("weightedScore");
  });

  it("follows the weights option", () => {
    const r = getMainAditya(chartOf({ moon: ARI, venus: ARI, sun: TAU, mercury: TAU }, "mercury"), { weights: { special: 5 } });
    expect(r.weights).toEqual({ special: 5, other: 1 });
    expect(r.main.signIndex).toBe(TAU);
    expect(r.main.weightedScore).toBe(10);
    expect(() => getMainAditya(chartOf({}), { weights: { special: -1 } })).toThrow();
  });

  it("flags a full tie and falls back to circle order", () => {
    const r = getMainAditya(chartOf({ mars: VIR, jupiter: VIR, venus: CAP, saturn: CAP }, "sun"), { health: "none" });
    expect(r.tied).toBe(true);
    expect(r.decidedBy).toBe("circleOrder");
    expect(r.main.signIndex).toBe(VIR);
    expect(r.notes.length).toBeGreaterThan(0);
  });

  it("counts a node that shames the planet it joins in the 5th from the lagna", () => {
    // Lagna Aries, Jupiter and Rahu in Leo (the 5th): Jupiter is Lajjita by Rahu.
    const r = getMainAditya(chartOf({ lagna: ARI, jupiter: LEO, rahu: LEO, ketu: AQU, moon: GEM }));
    expect(r.nodesExcluded).toBe(false);
    expect(r.nodesCounted).toEqual([{ node: "rahu", shames: ["jupiter"] }]);
    const leo = r.ranking.find((e) => e.signIndex === LEO)!;
    expect(leo.planets).toEqual(["jupiter", "rahu"]);
    expect(r.main.signIndex).toBe(LEO);
    // The same node outside the 5th is left out.
    const out = getMainAditya(chartOf({ lagna: TAU, jupiter: LEO, rahu: LEO, ketu: AQU, moon: GEM }));
    expect(out.nodesExcluded).toBe(true);
    expect(out.ranking.flatMap((e) => e.planets)).not.toContain("rahu");
  });

  it("reports health and dominant influences from the Lajjitaadi", () => {
    const r = getMainAditya(chartOf({ sun: LIB, mercury: LIB }, "mercury"));
    const libra = r.ranking[0];
    expect(typeof libra.health).toBe("number");
    expect(Object.keys(libra.influences).sort()).toEqual(["mercury", "sun"]);
    // Mercury joined by the Sun: some planet acts on it.
    expect(libra.influences.mercury).not.toBeNull();
    expect(getMainAditya(chartOf({}), { health: "none" }).ranking[0].health).toBeUndefined();
  });

  it("needs a weighted Lajjitaadi result for the net health", () => {
    expect(() => getMainAditya(chartOf({}), { health: "net" })).toThrow();
    const fake = {
      mode: "weighted",
      planets: Object.fromEntries(
        ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"].map((g) => [g, { planet: g, avasthas: [], net: { value: g === "sun" ? 500 : 100, severity: "none" } }])
      ),
    } as unknown as LajjitadiResult;
    const r = getMainAditya(chartOf({ moon: ARI, venus: ARI, sun: TAU, saturn: TAU }, "mercury"), { health: "net", lajjitadi: fake });
    expect(r.health).toBe("net");
    expect(r.ranking.find((e) => e.signIndex === TAU)!.health).toBe(600);
  });
});

describe("getAdityaChart", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  const input = { date: new Date("2000-01-01T12:00:00Z"), latitude: 0, longitude: 0 };

  it("places every body and groups them by sign", () => {
    const chart = getAdityaChart(input);
    expect(chart.frame).toBe("tropical");
    expect(Object.keys(chart.bodies)).toEqual([...ADITYA_BODIES]);
    for (const b of ADITYA_BODIES) expect(chart.bodies[b].signIndex).toBe(Math.floor(chart.longitudes[b] / 30));
    expect(chart.bySign.flatMap((g) => g.bodies).sort()).toEqual([...ADITYA_BODIES].sort());
    for (const g of chart.bySign) for (const b of g.bodies) expect(chart.bodies[b].signIndex).toBe(g.signIndex);
    expect((chart.bodies.ketu.signIndex - chart.bodies.rahu.signIndex + 12) % 12).toBe(6);
  });

  it("reads the signs in the chosen frame", () => {
    const tropical = getAdityaChart(input);
    const lahiri = getAdityaChart({ ...input, frame: "lahiri" });
    expect(lahiri.frame).toBe("lahiri");
    for (const b of ADITYA_BODIES) {
      const shift = (tropical.longitudes[b] - lahiri.longitudes[b] + 360) % 360;
      expect(shift).toBeGreaterThan(23);
      expect(shift).toBeLessThan(25);
    }
    expect(ADITYA_BODIES.some((b) => tropical.bodies[b].signIndex !== lahiri.bodies[b].signIndex)).toBe(true);
    expect(getAdityaChart({ ...input, frame: "dhruva" }).frame).toBe("dhruva");
  });

  it("feeds the main-Aditya heuristic", () => {
    const chart = getAdityaChart(input);
    const r = getMainAditya(chart);
    expect(r.ranking.reduce((s, e) => s + e.count, 0)).toBe(7 + r.nodesCounted.length);
  });
});
