import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import {
  ADITYA_BEING_PLANET,
  ADITYA_BEINGS,
  ADITYA_BODIES,
  ADITYA_METHOD,
  ADITYA_ROLES,
  ADITYA_TABLE,
  adityaAscii,
  getAditya,
  getAdityaChart,
  getAdityaForSign,
  getAdityaForces,
  getHoraDeity,
  getTrimsamsaDeity,
  getAdityaRasiStructure,
  getMainAditya,
  groupByAditya,
  type AdityaBody,
} from "./adityas";
import { getLajjitadiAvasthas, type LajjitadiResult } from "./avasthas";
import { getVarga } from "./vargas";
import { EXALTATION, MULATRIKONA, SIGN_LORDS } from "./relationships";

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
      // A role that differs from the verse names the verse's being, and it is a different one.
      for (const role of ADITYA_ROLES) if (beings[role].bhagavatam !== undefined) expect(beings[role].bhagavatam).not.toBe(beings[role].name);
    }
  });

  it("marks the Aditya and Rishi primary and leaves no role provisional", () => {
    expect(ADITYA_METHOD.primary.every((r) => ADITYA_ROLES.includes(r))).toBe(true);
    expect(ADITYA_METHOD.provisional).toEqual([]);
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

describe("getAdityaRasiStructure", () => {
  it("reads the n-th rasi from Aries for the n-th Aditya", () => {
    for (let n = 1; n <= 12; n++) {
      const st = getAdityaRasiStructure(n);
      expect(st.rasi.signIndex).toBe(n - 1);
      expect(st.aditya).toEqual(ADITYA_TABLE[n - 1].aditya);
      expect(st.lord).toBe(SIGN_LORDS[n - 1]);
      expect(st.lordExaltation.signIndex).toBe(EXALTATION[st.lord].signIndex);
      expect((st.lordDebilitation.signIndex - st.lordExaltation.signIndex + 12) % 12).toBe(6);
      for (const s of [st.lordOtherSign, st.lordExaltation, st.lordDebilitation]) {
        if (s) expect(s.house).toBe(((s.signIndex - (n - 1) + 12) % 12) + 1);
      }
      if (st.lordOtherSign) expect(SIGN_LORDS[st.lordOtherSign.signIndex]).toBe(st.lord);
      for (const g of [st.exalted, st.debilitated]) {
        if (!g) continue;
        expect(g.mulatrikona.signIndex).toBe(MULATRIKONA[g.planet].signIndex);
        expect(g.own.every((o) => SIGN_LORDS[o.signIndex] === g.planet)).toBe(true);
      }
    }
  });

  it("counts houses inclusively for a worked case", () => {
    // First Aditya, read as Aries: lord Mars, Scorpio 8th, exalted in the 10th, debilitated in the 4th;
    // the Sun exalted (Aries is the 9th from Leo, Leo the 5th from Aries), Saturn debilitated.
    const st = getAdityaRasiStructure(1);
    expect([st.lord, st.lordOtherSign?.house, st.lordExaltation.house, st.lordDebilitation.house]).toEqual(["mars", 8, 10, 4]);
    expect(st.exalted).toMatchObject({ planet: "sun", mulatrikona: { housesToRasi: 9 }, own: [{ house: 5 }] });
    expect(st.debilitated).toMatchObject({ planet: "saturn", mulatrikona: { housesToRasi: 3 } });
    expect(st.debilitated!.own.map((o) => o.house)).toEqual([10, 11]);
  });

  it("has no other rasi for the luminaries and no exalted graha where none is", () => {
    expect(getAdityaRasiStructure(4).lordOtherSign).toBeNull(); // Cancer, the Moon
    expect(getAdityaRasiStructure(3).exalted).toBeNull(); // Gemini
    expect(() => getAdityaRasiStructure(0)).toThrow();
    expect(() => getAdityaRasiStructure(13)).toThrow();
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

describe("forces of the beings in the hora and trimsamsa", () => {
  it("splits the hora at 15 degrees, Sun first in odd signs and Moon first in even ones", () => {
    expect(getHoraDeity(at(0, 14.99))).toBe("sun");
    expect(getHoraDeity(at(0, 15))).toBe("moon");
    expect(getHoraDeity(at(1, 14.99))).toBe("moon");
    expect(getHoraDeity(at(1, 15))).toBe("sun");
    expect(getHoraDeity(-0.5)).toBe("sun"); // 29.5 Pisces, even sign, second half
  });

  it("agrees with the Parasari trimsamsa: the portion's deity is the lord of the D30 sign", () => {
    for (let lon = 0.25; lon < 360; lon += 0.5) {
      expect(getTrimsamsaDeity(lon).deity).toBe(SIGN_LORDS[getVarga(lon, 30).signIndex]);
    }
    expect(getTrimsamsaDeity(at(0, 10))).toEqual({ deity: "jupiter", from: 10, to: 18 });
    expect(getTrimsamsaDeity(at(1, 4.9))).toEqual({ deity: "venus", from: 0, to: 5 });
  });

  it("counts the seven planets once per layer and names the strongest beings", () => {
    // Every planet in the first 5 degrees of Aries: Sun hora, Mars trimsamsa.
    const longitudes = { lagna: at(6, 20), sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 1.5, venus: 2.5, saturn: 3.5, rahu: at(3, 1), ketu: at(9, 1) };
    const f = getAdityaForces(longitudes);
    expect(f.hora.aditya).toHaveLength(7);
    expect(f.hora.naga).toHaveLength(0);
    expect(f.trimsamsa.gandharva).toHaveLength(7);
    expect(f.strongest).toEqual({ hora: ["aditya"], trimsamsa: ["gandharva"] });
    // The lagna and nodes are reported but not counted.
    expect(f.bodies.lagna?.trimsamsa.being).toBe("yaksha");
    expect(f.bodies.rahu?.hora.being).toBe("naga"); // 1 Cancer: even sign, Moon first
    expect(f.bodies.sun?.aditya.name).toBe(getAditya(1).aditya.name);
    // Ties list every being with the most planets.
    const tie = getAdityaForces({ sun: 1, moon: 20 });
    expect(tie.strongest.hora.sort()).toEqual(["aditya", "naga"]);
  });

  it("attaches each planet's Lajjitaadi states when a result is given", () => {
    const longitudes = { sun: 100, moon: 200, mars: 250, mercury: 101, jupiter: 160, venus: 70, saturn: 300, rahu: 340, ketu: 160 };
    const lajjitadi = getLajjitadiAvasthas({ longitudes, ascendant: 0 }, { mode: "weighted", weights: "virupa" });
    const f = getAdityaForces(longitudes, { lajjitadi });
    expect(f.bodies.sun?.lajjitadi?.states).toEqual(lajjitadi.planets.sun.avasthas.map((a) => a.avastha));
    expect(f.bodies.sun?.lajjitadi?.balanceNet).toBe(lajjitadi.planets.sun.balance!.net);
    expect(f.bodies.rahu?.lajjitadi).toBeUndefined();
    expect(getAdityaForces(longitudes).bodies.sun?.lajjitadi).toBeUndefined();
  });

  it("gives each being one planet and a profile in both languages", () => {
    expect(new Set(Object.values(ADITYA_BEING_PLANET)).size).toBe(7);
    expect(ADITYA_BEINGS.map((b) => b.role).sort()).toEqual([...ADITYA_ROLES].sort());
    for (const b of ADITYA_BEINGS) {
      expect(b.planet).toBe(ADITYA_BEING_PLANET[b.role]);
      for (const t of [b.place, b.responsibility]) expect(t.en.length > 0 && t.pt.length > 0).toBe(true);
    }
  });
});
