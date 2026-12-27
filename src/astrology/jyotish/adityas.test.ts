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
  getAdityaElementCompatibility,
  getAdityaElementOfRasi,
  getAdityaElementRelation,
  getAdityaElements,
  getAdityaPlanetGroups,
  ADITYA_ELEMENTS,
  getAdityaHouseIndex,
  getAdityaLajjitadi,
  getAdityaPortion,
  toAdityaFrame,
  getAdityaForSign,
  getAdityaForces,
  getHoraDeity,
  getTrimsamsaDeity,
  getAdityaRasiStructure,
  getAdityaReading,
  getLagnaAditya,
  getStrongestAditya,
  STRONGEST_ADITYA_METHOD,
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
      const { frame, longitude, degreeInSign, rasi, ...row } = getAditya(at(s));
      expect(row).toEqual(ADITYA_TABLE.find((r) => r.signIndex === s));
      expect(row).toEqual(getAdityaForSign(s));
      expect(frame).toBe("tropical");
      expect(rasi.signIndex).toBe(s);
    }
  });

  it("reads the circle frame one sign on: the n-th Aditya sits on the n-th rasi from Aries", () => {
    expect(toAdityaFrame(at(PIS, 10))).toBeCloseTo(at(ARI, 10), 9);
    expect(toAdityaFrame(at(AQU, 29))).toBeCloseTo(at(PIS, 29), 9);
    expect(() => toAdityaFrame(Number.NaN)).toThrow();
    for (let lon = 0.5; lon < 360; lon += 7.3) {
      const tropical = getAditya(lon);
      const circle = getAditya(toAdityaFrame(lon), { frame: "aditya" });
      // The same Aditya, read on the next rasi, at the same degree in the sign.
      const { frame: _f, longitude: _l, degreeInSign: dTropical, rasi: _r, ...tropicalRow } = tropical;
      const { frame, longitude: _l2, degreeInSign: dCircle, rasi, ...circleRow } = circle;
      expect(circleRow).toEqual(tropicalRow);
      expect(frame).toBe("aditya");
      expect(rasi.signIndex).toBe((tropical.rasi.signIndex + 1) % 12);
      expect(dCircle).toBeCloseTo(dTropical, 9);
      expect(circle.number).toBe(rasi.signIndex + 1);
    }
    expect(getAditya(at(ARI), { frame: "aditya" }).number).toBe(1);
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
    expect(chart.frame).toBe("aditya");
    expect(Object.keys(chart.bodies)).toEqual([...ADITYA_BODIES]);
    for (const b of ADITYA_BODIES) expect(chart.bodies[b].rasi.signIndex).toBe(Math.floor(chart.longitudes[b] / 30));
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
    const tropical = getAdityaChart({ ...input, frame: "tropical" });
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
    expect(l.lagnaLord.planet).toBe(SIGN_LORDS[l.rasi.signIndex]);
    expect(l.lagnaLord.signIndex).toBe(chart.bodies[l.lagnaLord.planet].signIndex);
  });

  it("reads the lagna first, then the Atmakaraka, Sun and Moon, then the rest, with weighted conditions", () => {
    const chart = getAdityaChart(input);
    const r = getAdityaReading(chart);
    expect(r.conditionMode).toBe("weighted");
    expect(r.lajjitadiRules).toBe("masters");
    expect(r.notes).toEqual([]);
    expect(r.lagnaAditya).toEqual(getLagnaAditya(chart, getAdityaLajjitadi(chart).lajjitadi));
    expect(r.houses).toHaveLength(12);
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
      expect(getTrimsamsaDeity(lon).deity).toBe(SIGN_LORDS[getVarga(lon, 30, { d30: "parasari" }).signIndex]);
    }
    expect(getTrimsamsaDeity(at(0, 10))).toEqual({ deity: "jupiter", from: 10, to: 18 });
    expect(getTrimsamsaDeity(at(1, 4.9))).toEqual({ deity: "venus", from: 0, to: 5 });
  });

  it("counts the seven planets once per layer and names the strongest beings", () => {
    // Every planet in the first 5 degrees of Aries: Sun hora, Mars trimsamsa.
    const longitudes = { lagna: at(6, 20), sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 1.5, venus: 2.5, saturn: 3.5, rahu: at(3, 1), ketu: at(9, 1) };
    const f = getAdityaForces(longitudes);
    // The nodes count too (both are in the Moon hora and the Venus trimsamsa here).
    expect(f.hora.aditya).toHaveLength(7);
    expect(f.hora.naga).toEqual(["rahu", "ketu"]);
    expect(f.trimsamsa.gandharva).toHaveLength(7);
    expect(f.trimsamsa.apsara).toEqual(["rahu", "ketu"]);
    expect(f.strongest).toEqual({ hora: ["aditya"], trimsamsa: ["gandharva"] });
    const withoutNodes = getAdityaForces(longitudes, { countNodes: false });
    expect(withoutNodes.hora.naga).toHaveLength(0);
    expect(withoutNodes.trimsamsa.apsara).toHaveLength(0);
    // The lagna is reported but not counted.
    expect(f.portions.flatMap((p) => p.bodies)).not.toContain("lagna");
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

describe("portions, houses and verdict", () => {
  const housesOf = (planet: string, lagnaSign: number) =>
    SIGN_LORDS.flatMap((lord, s) => (lord === planet ? [((s - lagnaSign + 12) % 12) + 1] : [])).sort((a, b) => a - b);

  it("reads sign parity on the circle rasi: tropical Pisces is Aries in the circle frame", () => {
    // 10 degrees of tropical Pisces: even sign (Moon hora, Mercury trimsamsa) as it stands, odd (Sun hora, Jupiter) on the circle rasi.
    const tropical = getAdityaPortion(at(PIS, 10), "hora");
    const circle = getAdityaPortion(toAdityaFrame(at(PIS, 10)), "hora", { frame: "aditya" });
    expect([tropical.deity, circle.deity]).toEqual(["moon", "sun"]);
    expect(tropical.number).toBe(circle.number);
    expect(getAdityaPortion(at(PIS, 10), "trimsamsa").deity).toBe("mercury");
    expect(getAdityaPortion(toAdityaFrame(at(PIS, 10)), "trimsamsa", { frame: "aditya" }).deity).toBe("jupiter");
    const f = getAdityaForces({ sun: at(PIS, 10) }, { frame: "aditya" });
    expect(f.bodies.sun?.hora.deity).toBe("moon"); // already read as given: Pisces is even
    expect(getAdityaForces({ sun: toAdityaFrame(at(PIS, 10)) }, { frame: "aditya" }).bodies.sun?.hora.deity).toBe("sun");
  });

  it("gives the houses a portion's lord rules from the portion's own rasi", () => {
    for (const sign of [ARI, GEM, LEO, SCO, PIS]) {
      for (const degree of [2, 8, 14, 20, 27]) {
        for (const layer of ["hora", "trimsamsa"] as const) {
          const p = getAdityaPortion(at(sign, degree), layer);
          expect(p.houses).toEqual(housesOf(p.deity, sign));
          expect(p.houses.length).toBe(p.deity === "sun" || p.deity === "moon" ? 1 : 2);
        }
      }
    }
    // Mars rules the 1st (Aries) and the 8th (Scorpio) from Aries.
    expect(getAdityaPortion(at(ARI, 2), "trimsamsa")).toMatchObject({ deity: "mars", houses: [1, 8] });
  });

  it("lists every portion of the circle under each house its lord rules", () => {
    for (const frame of ["aditya", "tropical"] as const) {
      const index = getAdityaHouseIndex({ frame });
      expect(index.map((e) => e.house)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      const all = index.flatMap((e) => e.portions.map((p) => ({ house: e.house, key: `${p.number}:${p.layer}:${p.from}`, p })));
      for (const { house, p } of all) expect(p.houses).toContain(house);
      // 12 Adityas x (2 hora + 5 trimsamsa) portions, each listed once per house it lights.
      const portions = new Map(all.map(({ key, p }) => [key, p]));
      expect(portions.size).toBe(84);
      expect(all.length).toBe([...portions.values()].reduce((n, p) => n + p.houses.length, 0));
    }
    expect(() => getAdityaHouseIndex({ frame: "x" as never })).toThrow();
  });

  it("gives each occupied portion a verdict from the net of the planets in it", () => {
    const longitudes = { lagna: at(ARI, 4), sun: at(LEO, 3), moon: at(LEO, 4), mars: at(CAN, 3), mercury: at(LEO, 5), jupiter: at(SAG, 10), venus: at(TAU, 20), saturn: at(CAP, 28), rahu: at(LEO, 2), ketu: at(AQU, 2) };
    const lajjitadi = getLajjitadiAvasthas({ longitudes, ascendant: longitudes.lagna }, { mode: "weighted", weights: "virupa" });
    const f = getAdityaForces(longitudes, { lajjitadi });
    expect(f.portions.length).toBeGreaterThan(0);
    const lajjita = (g: string) => lajjitadi.planets[g as "sun"].avasthas.some((a) => a.avastha === "lajjita");
    for (const p of f.portions) {
      const grahas = p.bodies.filter((b) => b !== "rahu" && b !== "ketu");
      // Only nodes: the lords of their rasis decide.
      const judged = grahas.length ? grahas : [...new Set(p.bodies.map((b) => SIGN_LORDS[Math.floor(longitudes[b as "rahu"] / 30)]))];
      if (!grahas.length) expect(p.via).toEqual(judged);
      const net = judged.reduce((n, b) => n + lajjitadi.planets[b as "sun"].balance!.net, 0);
      expect(p.net).toBeCloseTo(net, 9);
      expect(p.works).toBe(net > 0 && !judged.some(lajjita));
      expect(p.favourable! - p.unfavourable!).toBeCloseTo(net, 9);
      expect(p.focus).toBe(p.bodies.length >= 2);
      expect(p.lord.planet).toBe(p.deity);
      const rasi = Math.floor(longitudes[p.bodies[0] as "sun"] / 30);
      expect(p.houses).toEqual(housesOf(p.deity, rasi));
    }
    // Several planets share a portion: Sun, Moon, Mercury and Rahu are all in the Sun hora of Leo's first half.
    const leoHora = f.portions.find((p) => p.layer === "hora" && p.from === 0 && p.bodies.includes("sun"));
    expect(leoHora?.bodies).toEqual(expect.arrayContaining(["sun", "moon", "mercury", "rahu"]));
    // Without a weighted result there is no verdict.
    expect(getAdityaForces(longitudes).portions.every((p) => p.works === null && p.net === undefined)).toBe(true);
    const bphs = getAdityaForces(longitudes, { lajjitadi: getLajjitadiAvasthas({ longitudes, ascendant: longitudes.lagna }, { mode: "bphs" }) });
    expect(bphs.portions.every((p) => p.works === null)).toBe(true);
  });

  it("does not call a net of zero working", () => {
    const longitudes = { sun: 10 };
    const lajjitadi = { mode: "weighted", planets: { sun: { balance: { net: 0, favourable: 0, unfavourable: 0 }, avasthas: [] } } } as never;
    expect(getAdityaForces(longitudes, { lajjitadi }).portions.every((p) => p.works === false)).toBe(true);
  });

  // A hand-made weighted result: each planet's net, and whether it is Lajjita or Garvita.
  const fakeLajjitadi = (spec: Partial<Record<string, { net: number; lajjita?: boolean; garvita?: boolean }>>) =>
    ({
      mode: "weighted",
      planets: Object.fromEntries(
        ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"].map((g) => {
          const s = spec[g] ?? { net: 1 };
          const avasthas = [...(s.lajjita ? [{ avastha: "lajjita", contributions: [] }] : []), ...(s.garvita ? [{ avastha: "garvita", contributions: [] }] : [])];
          return [g, { planet: g, avasthas, balance: { net: s.net, favourable: Math.max(s.net, 0), unfavourable: Math.max(-s.net, 0), bestOutweighsWorst: null } }];
        })
      ),
    }) as never;

  it("lets shame decide against a planet whatever its net", () => {
    const f = getAdityaForces({ sun: at(ARI, 3) }, { lajjitadi: fakeLajjitadi({ sun: { net: 500, lajjita: true } }) });
    expect(f.bodies.sun?.verdict).toMatchObject({ net: 500, works: false, shamed: true });
    expect(f.portions.every((p) => p.works === false && p.shamed.includes("sun"))).toBe(true);
  });

  it("reads Rahu and Ketu through the lord of their rasi", () => {
    const lajjitadi = fakeLajjitadi({ jupiter: { net: -10 }, mercury: { net: 20 } });
    const f = getAdityaForces({ rahu: at(PIS, 3), ketu: at(VIR, 3) }, { lajjitadi });
    expect(f.bodies.rahu?.verdict).toMatchObject({ via: "jupiter", net: -10, works: false });
    expect(f.bodies.ketu?.verdict).toMatchObject({ via: "mercury", net: 20, works: true });
    expect(f.portions.filter((p) => p.bodies.includes("rahu")).every((p) => p.via?.[0] === "jupiter" && p.works === false)).toBe(true);
  });

  it("flags a Garvita planet whose rasi lord fails", () => {
    // Moon exalted in Taurus, Venus (lord of Taurus) failing.
    const held = getAdityaForces({ moon: at(TAU, 3), venus: at(ARI, 3) }, { lajjitadi: fakeLajjitadi({ moon: { net: 50, garvita: true }, venus: { net: -50 } }) });
    expect(held.bodies.moon?.signLord).toMatchObject({ planet: "venus", works: false });
    expect(held.bodies.moon?.dignityHeldBack).toBe(true);
    const free = getAdityaForces({ moon: at(TAU, 3) }, { lajjitadi: fakeLajjitadi({ moon: { net: 50, garvita: true }, venus: { net: 50 } }) });
    expect(free.bodies.moon?.dignityHeldBack).toBe(false);
    // Garvita in its own rasi: no lord to hold it back.
    const own = getAdityaForces({ venus: at(LIB, 3) }, { lajjitadi: fakeLajjitadi({ venus: { net: 50, garvita: true } }) });
    expect(own.bodies.venus?.dignityHeldBack).toBeUndefined();
  });

  it("rolls the lit houses up from every body's portions, leaving the lagna out", () => {
    const longitudes = { lagna: at(GEM, 2), sun: at(SCO, 9), moon: at(TAU, 14), mars: at(AQU, 14), mercury: at(SCO, 29), jupiter: at(LEO, 14), venus: at(LIB, 14), saturn: at(CAN, 15), rahu: at(LEO, 1), ketu: at(AQU, 1) };
    const lajjitadi = fakeLajjitadi({ mercury: { net: -5 }, saturn: { net: -5 } });
    const f = getAdityaForces(longitudes, { lajjitadi });
    const lights = f.houses.flatMap((h) => h.lights.map((l) => ({ house: h.house, ...l })));
    for (const l of lights) {
      expect(l.body).not.toBe("lagna");
      const b = f.bodies[l.body]!;
      expect(b[l.layer].houses).toContain(l.house);
      expect(l.works).toBe(b.verdict!.works);
    }
    // Every counted body lights the houses of both its portions, once each.
    const expected = (Object.keys(f.bodies) as AdityaBody[]).filter((b) => b !== "lagna").reduce((n, b) => n + f.bodies[b]!.hora.houses.length + f.bodies[b]!.trimsamsa.houses.length, 0);
    expect(lights.length).toBe(expected);
  });
});

describe("lagna judges, planet groups and elements", () => {
  const fake = (nets: Partial<Record<string, number>>, moonContrib: Partial<Record<string, string>> = {}) =>
    ({
      mode: "weighted",
      planets: Object.fromEntries(
        ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"].map((g) => [
          g,
          {
            planet: g,
            avasthas: moonContrib[g] ? [{ avastha: moonContrib[g], contributions: [{ planet: "moon", source: "aspect" }] }] : [],
            balance: { net: nets[g] ?? 1, favourable: 0, unfavourable: 0, bestOutweighsWorst: null },
          },
        ])
      ),
    }) as never;

  it("judges the lagna by its lord, its hora lord and its trimsamsa lord", () => {
    // Circle Gemini 2 degrees: lord Mercury, Sun hora, Mars trimsamsa.
    const chart = { bodies: { lagna: getAditya(at(GEM, 2), { frame: "aditya" }), mercury: getAditya(at(SCO, 29), { frame: "aditya" }) } } as never;
    const l = getLagnaAditya(chart, fake({ mercury: -1, sun: 5, mars: 5 }));
    expect(l.judges.map((j) => [j.role, j.planet, j.works])).toEqual([["lord", "mercury", false], ["hora", "sun", true], ["trimsamsa", "mars", true]]);
    expect(l.working).toBe(2);
    expect(getLagnaAditya(chart).judges.every((j) => j.works === null)).toBe(true);
  });

  it("splits the planets into the relationship camps and the adult mind, and lists what the Moon does", () => {
    const g = getAdityaPlanetGroups(fake({ venus: -3 }, { sun: "mudita", venus: "kshudhita", saturn: "trishita" }));
    expect(g.companion.map((m) => m.planet)).toEqual(["sun", "jupiter", "mars"]);
    expect(g.choosing.map((m) => m.planet)).toEqual(["saturn", "mercury", "venus"]);
    expect(g.adultMind.map((m) => m.planet)).toEqual(["mercury", "venus", "jupiter"]);
    expect(g.choosing.find((m) => m.planet === "venus")?.works).toBe(false);
    expect(g.moon.delights).toEqual(["sun"]);
    expect(g.moon.afflicts).toEqual([{ planet: "venus", avasthas: ["kshudhita"] }, { planet: "saturn", avasthas: ["trishita"] }]);
    expect(g.moon.lord).toBeUndefined();
    // With the longitudes: the Moon in Taurus has Venus (failing here) as its lord.
    expect(getAdityaPlanetGroups(fake({ venus: -3 }), { longitudes: { moon: at(TAU, 4) } }).moon.lord).toMatchObject({ planet: "venus", works: false });
  });

  it("counts the seven planets by element and relates two charts' elements", () => {
    expect([ARI, TAU, GEM, CAN, LEO, SAG].map(getAdityaElementOfRasi)).toEqual(["fire", "earth", "air", "water", "fire", "fire"]);
    expect(getAdityaElementRelation("fire", "air")).toBe("paired");
    expect(getAdityaElementRelation("earth", "water")).toBe("paired");
    expect(getAdityaElementRelation("fire", "fire")).toBe("same");
    expect(getAdityaElementRelation("fire", "water")).toBe("contrary");
    expect(getAdityaElementRelation("air", "earth")).toBe("contrary");
    const a = getAdityaElements(
      { lagna: at(ARI, 1), rahu: at(ARI, 2), sun: at(SCO, 9), moon: at(TAU, 14), mars: at(AQU, 14), mercury: at(SCO, 29), jupiter: at(LEO, 14), venus: at(LIB, 14), saturn: at(CAN, 15) },
      { lajjitadi: fake({ mercury: -1, saturn: -1 }) }
    );
    expect(ADITYA_ELEMENTS.reduce((n, e) => n + a.elements[e].planets.length, 0)).toBe(7);
    expect(a.elements.water).toMatchObject({ healthy: 1, afflicted: 2 });
    expect(a.dominant).toEqual(["water"]);
    expect(a.missing).toEqual([]);
    const b = getAdityaElements(
      { sun: at(GEM, 29), moon: at(TAU, 4), mars: at(TAU, 21), mercury: at(GEM, 26), jupiter: at(PIS, 26), venus: at(TAU, 15), saturn: at(LIB, 15) },
      { lajjitadi: fake({ moon: -1, mars: -1, venus: -1, mercury: -1, jupiter: -1 }) }
    );
    expect(b.missing).toEqual(["fire"]);
    expect(b.withoutHealth).toEqual(["fire", "earth", "water"]);
    const c = getAdityaElementCompatibility(a, b);
    expect(c.supplies.aToB).toEqual(["fire", "earth", "water"]);
    expect(c.supplies.bToA).toEqual([]);
    expect(c.relations).toContainEqual({ a: "fire", b: "air", relation: "paired", aHealthy: 1, bHealthy: 2 });
    expect(c.relations.length).toBe(4 * 3);
    expect(c.jupiter).toMatchObject({ sameRasi: false, sameElement: false, bothWork: false });
    // A chart that holds an element only with failing planets is an unreliable source of it.
    const d = getAdityaElements({ moon: at(TAU, 1) }, { lajjitadi: fake({ moon: -1 }) });
    const e = getAdityaElements({ sun: at(ARI, 1) }, { lajjitadi: fake({}) });
    expect(getAdityaElementCompatibility(d, e).unreliableSupply.aToB).toEqual(["earth"]);
  });
});

describe("strongest Aditya", () => {
  /** Circle-frame longitudes (already shifted): every body parked, then moved where a test needs it. */
  const circle = (overrides: Partial<Record<AdityaBody, number>>) => ({
    frame: "aditya" as const,
    atmakaraka: "sun" as const,
    longitudes: { lagna: at(ARI), sun: at(GEM, 10), mercury: at(GEM, 20), moon: at(CAN), mars: at(ARI, 10), jupiter: at(LIB, 5), saturn: at(LIB, 22), venus: at(PIS), rahu: at(LIB, 25), ketu: at(ARI, 25), ...overrides },
  });

  it("counts only the seven grahas: a node does not break a tie in the count, dignity does", () => {
    // Gemini: the Sun and Mercury. Libra: Jupiter, Saturn (exalted) and Rahu.
    const s = getStrongestAditya(circle({}));
    expect(s.strongest.map((e) => e.rasi.signIndex)).toEqual([LIB]);
    expect(s.strongest[0]).toMatchObject({ number: LIB + 1, grahas: ["jupiter", "saturn"], count: 2 });
    expect(s.decidedBy).toBe("dignity");
    expect(s.steps.map((x) => x.tier)).toEqual(["karaka-presence", "karaka-count", "dignity"]);
    expect(s.tieSteps).toBeUndefined();
    // Only occupied Adityas are ranked, and each once.
    const ranked = s.ranking.flat().map((e) => e.rasi.signIndex);
    expect(new Set(ranked).size).toBe(ranked.length);
    expect(ranked.sort((a, b) => a - b)).toEqual([ARI, GEM, CAN, LIB, PIS]);
  });

  it("puts the most grahas first and flags the Sun, Moon, Atmakaraka and lagna lord without weighing them", () => {
    // Venus joins Jupiter and Saturn in Libra; Taurus rises, so Venus is the lagna lord; the Atmakaraka is Rahu.
    const s = getStrongestAditya({ ...circle({ venus: at(LIB, 12), lagna: at(TAU) }), atmakaraka: "rahu" });
    expect(s.decidedBy).toBe("karaka-count");
    expect(s.strongest).toHaveLength(1);
    expect(s.strongest[0]).toMatchObject({ count: 3, holdsSun: false, holdsMoon: false, holdsAtmakaraka: true, holdsLagnaLord: true });
    const gemini = s.ranking.flat().find((e) => e.rasi.signIndex === GEM)!;
    expect(gemini).toMatchObject({ count: 2, holdsSun: true, holdsAtmakaraka: false, holdsLagnaLord: false });
    // A single graha with the Sun does not outrank a larger group.
    expect(s.ranking[1].map((e) => e.rasi.signIndex)).toEqual([GEM]);
  });

  it("returns every tied Aditya when every tier ties", () => {
    // Gemini: the Sun and Mercury (own); Sagittarius: Jupiter (own) and Saturn; lords in their own signs.
    const s = getStrongestAditya(circle({ sun: at(GEM, 3.7), mercury: at(GEM, 17.2), jupiter: at(SAG, 23.2), saturn: at(SAG, 11.3), moon: at(LIB, 1.2), mars: at(CAP, 10), venus: at(CAN, 18.8), rahu: at(LIB, 8.1), ketu: at(ARI, 8.1), lagna: at(ARI, 5.8) }));
    expect(s.strongest.map((e) => e.rasi.signIndex)).toEqual([GEM, SAG]);
    expect(s.tieSteps!.every((x) => x.result === "equal")).toBe(true);
    expect(s.tieSteps![s.tieSteps!.length - 1].tier).toBe("lord-count");
    expect(s.decidedBy).not.toBeNull();
  });

  it("names the Aditya of the rasi read in the frame", () => {
    const longitudes = circle({}).longitudes;
    const tropical = getStrongestAditya({ frame: "tropical", atmakaraka: "sun", longitudes });
    // The same rasi (Libra) holds Vishnu's number in the circle frame and the tropical Aditya of Libra otherwise.
    expect(tropical.strongest[0].number).toBe(getAdityaForSign(LIB).number);
    expect(getStrongestAditya(circle({})).strongest[0].number).toBe(ADITYA_TABLE[LIB].number);
    expect(STRONGEST_ADITYA_METHOD.count).toMatch(/Rahu, Ketu/);
  });
});

describe("the circle frame in a chart", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  const input = { date: new Date("2000-01-01T12:00:00Z"), latitude: 0, longitude: 0 };

  it("moves every longitude one sign on and keeps each body's Aditya", () => {
    const circle = getAdityaChart(input);
    const tropical = getAdityaChart({ ...input, frame: "tropical" });
    expect(circle.frame).toBe("aditya");
    for (const b of ADITYA_BODIES) {
      expect((circle.longitudes[b] - tropical.longitudes[b] + 360) % 360).toBeCloseTo(30, 6);
      expect(circle.bodies[b].number).toBe(tropical.bodies[b].number);
      expect(circle.bodies[b].rasi.signIndex).toBe((tropical.bodies[b].rasi.signIndex + 1) % 12);
    }
    expect(circle.atmakaraka).toBe(tropical.atmakaraka);
    expect(circle.bySign.map((g) => [g.number, g.bodies])).toEqual(tropical.bySign.map((g) => [g.number, g.bodies]));
    for (const g of circle.bySign) expect(g.rasi.signIndex).toBe(g.number - 1);
  });

  it("reads the lagna lord and the hora and trimsamsa lords of the lagna on the circle rasi", () => {
    const circle = getAdityaChart(input);
    const l = getLagnaAditya(circle);
    expect(l.lagnaLord.planet).toBe(SIGN_LORDS[circle.bodies.lagna.rasi.signIndex]);
    expect(l.portions.hora.deity).toBe(getHoraDeity(circle.longitudes.lagna));
    expect(l.portions.trimsamsa.deity).toBe(getTrimsamsaDeity(circle.longitudes.lagna).deity);
    expect(l.portions.hora.number).toBe(l.number);
    const lagnaSign = Math.floor(circle.longitudes.lagna / 30);
    for (const p of [l.portions.hora, l.portions.trimsamsa]) expect(p.houses).toEqual(SIGN_LORDS.flatMap((lord, s) => (lord === p.deity ? [((s - lagnaSign + 12) % 12) + 1] : [])).sort((a, b) => a - b)); // the lagna's own rasi
  });

  it("computes the weighted Lajjitaadi on the shifted signs without a fallback, and lists the portions in the reading", () => {
    const circle = getAdityaChart(input);
    const weighted = getAdityaLajjitadi(circle);
    expect(weighted.fallback).toBeUndefined();
    expect(weighted.lajjitadi.mode).toBe("weighted");
    // Two rasis of one lord are never joined here; the water-sign option passes through.
    expect(weighted.lajjitadi.sameLord).toBe(false);
    expect(weighted.lajjitadi.enemyWaterSign).toBe("kshudhita");
    expect(getAdityaLajjitadi(circle, "masters", { enemyWaterSign: "trishita" }).lajjitadi.enemyWaterSign).toBe("trishita");
    expect(getAdityaReading(circle, { enemyWaterSign: "trishita" }).enemyWaterSign).toBe("trishita");
    // The chart carries its strongest Aditya.
    expect(circle.strongest).toEqual(getStrongestAditya(circle));
    expect(circle.strongest.strongest.every((e) => e.count === circle.strongest.strongest[0].count)).toBe(true);
    const r = getAdityaReading(circle);
    expect(r.frame).toBe("aditya");
    expect(r.notes).toEqual([]);
    for (const e of r.entries) {
      expect(e.rasi.signIndex).toBe(e.profile.number - 1);
      expect(e.signLord.planet).toBe(SIGN_LORDS[e.rasi.signIndex]);
      for (const p of e.portions) {
        expect(p.number).toBe(e.profile.number);
        expect(p.bodies.every((b) => e.bodies.includes(b))).toBe(true);
      }
      for (const b of e.bodies) {
        if (b === "rahu" || b === "ketu" || b === "lagna") continue;
        expect(e.portions.filter((p) => p.bodies.includes(b)).map((p) => p.layer).sort()).toEqual(["hora", "trimsamsa"]);
      }
    }
    // The tropical frame still reads the signs as they stand.
    const tropical = getAdityaReading(getAdityaChart({ ...input, frame: "tropical" }));
    for (const e of tropical.entries) expect(e.rasi.signIndex).toBe(ADITYA_TABLE[e.profile.number - 1].signIndex);
  });

  it("marks the Adityas of Rahu and Ketu and gives every entry its lord's verdict", () => {
    const circle = getAdityaChart(input);
    const r = getAdityaReading(circle);
    for (const node of ["rahu", "ketu"] as const) {
      const holders = r.entries.filter((e) => e.roles.includes(node));
      expect(holders.map((e) => e.profile.number)).toEqual([circle.bodies[node].number]);
    }
    for (const e of r.entries) expect(e.signLordVerdict.net).toBe(e.signLord.net);
    expect(r.lagnaAditya.judges.map((j) => j.role)).toEqual(["lord", "hora", "trimsamsa"]);
    expect(r.lagnaAditya.working).toBe(r.lagnaAditya.judges.filter((j) => j.works).length);
  });
});
