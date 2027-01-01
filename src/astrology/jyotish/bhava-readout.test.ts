import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { readBhavas } from "./bhava-readout";
import { getBhavaReadoutChart } from "./bhava-readout-chart";
import { READOUT_BODIES, type ReadoutBody } from "./dasha-lord";
import { getSputaDrishti } from "./drishti";
import { getPlanetSummaryChart } from "./planet-summary-chart";
import { GRAHAS, SIGN_LORDS, getDignity, getDignityValue, type Graha } from "./relationships";
import { SUPPORTED_VARGAS, getVarga } from "./vargas";

const WASM_PATH = process.env.WASM_PATH;
const EPHE_PATH = process.env.EPHE_PATH;

const longitudes: Record<ReadoutBody, number> = { sun: 15, moon: 100, mars: 200, mercury: 20, jupiter: 280, venus: 40, saturn: 190, rahu: 130, ketu: 310 };
const cuspLongitudes = [10, 25, 62, 95, 125, 155, 190, 215, 242, 275, 305, 335];
const facts = { longitudes, cuspLongitudes };
const rasiSigns = Object.fromEntries(GRAHAS.map((g) => [g, Math.floor(longitudes[g] / 30)])) as Record<Graha, number>;

describe("readBhavas", () => {
  const all = readBhavas(facts, { divisions: SUPPORTED_VARGAS });

  it("lists what reaches a cusp: joined bodies nearest first, aspects strongest first", () => {
    expect(all.connections[1].joined).toEqual([{ body: "mercury", separation: 5 }, { body: "sun", separation: 10 }]);
    for (const c of all.connections) {
      const virupas = c.aspects.map((a) => a.virupas);
      expect(virupas).toEqual([...virupas].sort((a, b) => b - a));
      for (const g of GRAHAS) expect(c.aspects.find((a) => a.body === g)?.virupas ?? 0).toBe(getSputaDrishti(longitudes[g], c.longitude, g).value);
      // In the cusp's own sign a graha joins it and does not aspect it.
      for (const j of c.joined) expect(c.aspects.some((a) => a.body === j.body)).toBe(false);
    }
  });

  it("keeps the connections and natures of the rasi whatever varga is read", () => {
    const d9 = readBhavas(facts, { divisions: [9] });
    expect(d9.connections).toEqual(all.connections);
    expect(d9.natures).toEqual(all.natures);
  });

  it("takes the temporary friendship from the rasi, so a graha has one dignity per sign in every varga", () => {
    const seen = new Map<string, string>();
    for (const v of all.vargas) for (const g of GRAHAS) {
      const b = v.bodies[g];
      expect(b.dignity).toBe(getDignity(g, b.signIndex * 30 + b.degree, rasiSigns));
      if (!["great-friend", "friend", "neutral", "enemy", "great-enemy"].includes(b.dignity)) continue;
      const key = `${g} ${b.signIndex}`;
      expect(seen.get(key) ?? b.dignity).toBe(b.dignity);
      seen.set(key, b.dignity);
      expect({ effect: b.effect, value: b.value }).toEqual(getDignityValue(b.dignity, v.division));
    }
  });

  it("reads Rahu and Ketu through the lord of their sign in the varga", () => {
    for (const v of all.vargas) for (const node of ["rahu", "ketu"] as const) {
      const lord = SIGN_LORDS[v.bodies[node].signIndex];
      expect(v.bodies[node]).toMatchObject({ dignityVia: lord, dignity: v.bodies[lord].dignity, rules: [] });
    }
  });

  it("counts houses from the chosen bhava's cusp in each varga", () => {
    const seventh = readBhavas(facts, { divisions: [1, 9], from: 7 });
    for (const v of seventh.vargas) {
      const first = getVarga(cuspLongitudes[6], v.division).signIndex;
      expect(v.bhavas[6].house).toBe(1);
      for (const b of READOUT_BODIES) expect(v.bodies[b].house).toBe(((v.bodies[b].signIndex - first + 12) % 12) + 1);
    }
    // Libra first: Saturn rules Capricorn and Aquarius, the 4th and 5th.
    expect(seventh.vargas[0].bodies.saturn.rules).toEqual([4, 5]);
  });

  it("refuses bad input", () => {
    for (const from of [0, 13, 1.5]) expect(() => readBhavas(facts, { from })).toThrow();
    expect(() => readBhavas(facts, { divisions: [5] })).toThrow();
    expect(() => readBhavas({ ...facts, cuspLongitudes: [1] })).toThrow();
    expect(() => readBhavas({ ...facts, longitudes: { ...longitudes, rahu: undefined as never } })).toThrow();
  });
});

describe("getBhavaReadoutChart", () => {
  beforeAll(async () => { await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH }); });
  afterAll(() => closeSwissEph());
  const birth = { date: new Date("2000-01-01T12:00:00Z"), latitude: 40, longitude: 10 };

  it("agrees with the planet summary in both frames and cusp systems", () => {
    for (const frame of ["tropical", "lahiri"] as const) for (const cusps of ["campanus", "sripati"] as const) {
      const r = getBhavaReadoutChart({ ...birth, frame, cusps });
      const summary = getPlanetSummaryChart({ ...birth, frame, cusps });
      for (const p of summary.planets) {
        expect(r.vargas[0].bodies[p.body]).toMatchObject({ signIndex: p.signIndex, house: p.house, rules: p.rules, dignity: p.dignity, dignityVia: p.dignityVia, ...p.dignityValue });
        expect(r.natures[p.body]).toBe(p.nature);
        expect(r.connections.filter((c) => c.joined.some((j) => j.body === p.body)).map((c) => c.bhava)).toEqual(p.cusps);
      }
    }
  });
});
