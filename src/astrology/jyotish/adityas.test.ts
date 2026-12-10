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
  getAdityaReading,
  getLagnaAditya,
  groupByAditya,
  type AdityaBody,
} from "./adityas";
import { getLajjitadiAvasthas } from "./avasthas";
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

  it("keeps all geocentric Aditya fields fixed across hemispheres", () => {
    const northern = getAdityaChart({ ...input, latitude: 23 });
    const southern = getAdityaChart({ ...input, latitude: -23 });
    for (const body of ADITYA_BODIES) {
      if (body !== "lagna") expect(southern.bodies[body]).toEqual(northern.bodies[body]);
    }
    expect(southern.summary).toEqual(northern.summary);
    expect(northern.summary.northward + northern.summary.southward).toBe(7);
    expect(getAdityaForSign(AQU).month).toMatchObject({ name: "Tapasya", lunarApprox: "Phālguna" });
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

  it("gives the lagna Aditya, the bodies in its sign and the lagna lord's Aditya", () => {
    const chart = getAdityaChart(input);
    const l = getLagnaAditya(chart);
    expect(l.signIndex).toBe(chart.bodies.lagna.signIndex);
    expect(l.aditya).toEqual(chart.bodies.lagna.aditya);
    expect(l.bodies).not.toContain("lagna");
    for (const b of l.bodies) expect(chart.bodies[b].signIndex).toBe(l.signIndex);
    expect(l.lagnaLord.planet).toBe(SIGN_LORDS[l.signIndex]);
    expect(l.lagnaLord.signIndex).toBe(chart.bodies[l.lagnaLord.planet].signIndex);
  });

  it("reads the lagna first, then the Atmakaraka, Sun and Moon, then the rest, with weighted conditions", () => {
    const chart = getAdityaChart(input);
    const r = getAdityaReading(chart);
    expect(r.conditionMode).toBe("weighted");
    expect(r.lajjitadiRules).toBe("masters");
    expect(r.notes).toEqual([]);
    expect(r.lagnaAditya).toEqual(getLagnaAditya(chart));
    const signs = r.entries.map((e) => e.profile.sign);
    const expectedHead = [...new Set([chart.bodies.lagna.sign, chart.bodies[chart.atmakaraka].sign, chart.bodies.sun.sign, chart.bodies.moon.sign])];
    expect(signs.slice(0, expectedHead.length)).toEqual(expectedHead);
    expect(new Set(signs).size).toBe(signs.length);
    expect(signs.sort()).toEqual(chart.bySign.map((g) => g.sign).sort());
    expect(r.entries[0].roles[0]).toBe("lagna");
    const roleEntry = (role: string) => r.entries.find((e) => e.roles.includes(role as never))!;
    expect(roleEntry("sun").bodies).toContain("sun");
    expect(roleEntry("moon").bodies).toContain("moon");
    expect(roleEntry("atmakaraka").bodies).toContain(chart.atmakaraka);
    expect(roleEntry("lagnaLord").bodies).toContain(r.lagnaLord);
    for (const e of r.entries) {
      for (const c of e.placementConditions) {
        expect(typeof c.net).toBe("number");
        expect(c.states).toEqual(c.condition.avasthas.map((a) => a.avastha));
        if (c.dominantInfluence) expect(typeof c.dominantInfluence.shadBalaDelta).toBe("number");
      }
    }
  });

  it("keeps the BPHS conditions, the heart rules and the empty Adityas as options", () => {
    const chart = getAdityaChart(input);
    const bphs = getAdityaReading(chart, { conditionMode: "bphs" });
    expect(bphs.conditionMode).toBe("bphs");
    expect(bphs.entries.flatMap((e) => e.placementConditions).every((c) => c.net === undefined)).toBe(true);
    expect(getAdityaReading(chart, { lajjitadiRules: "heart" }).lajjitadiRules).toBe("heart");
    const all = getAdityaReading(chart, { includeEmpty: true });
    expect(all.entries).toHaveLength(12);
    expect(all.entries.slice(0, chart.bySign.length).every((e) => e.bodies.length > 0)).toBe(true);
    expect(all.entries.slice(chart.bySign.length).every((e) => e.bodies.length === 0 && e.roles.length === 0)).toBe(true);
    const dhruva = getAdityaReading(getAdityaChart({ ...input, frame: "dhruva" }));
    expect(dhruva.conditionMode).toBe("bphs");
    expect(dhruva.notes.join(" ")).toMatch(/Dhruva/);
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
