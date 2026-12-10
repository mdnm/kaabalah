import { describe, expect, it } from "vitest";
import {
  getTajikaAspectRelation, getTajikaYogas, TAJIKA_YOGA_IDS,
  type TajikaYogaChart, type TajikaYogaId, type TajikaYogaOptions,
} from "./tajika-yogas";

const base: TajikaYogaChart = {
  lagna: 0,
  longitudes: { sun: 10, moon: 128, mars: 74, mercury: 237, jupiter: 275, venus: 298, saturn: 334 },
  speeds: { sun: 1, moon: 13, mars: 0.5, mercury: 1.4, jupiter: 0.08, venus: 1.1, saturn: 0.04 },
};
const make = (lons: Partial<TajikaYogaChart["longitudes"]>, speeds: Partial<TajikaYogaChart["speeds"]> = {}): TajikaYogaChart =>
  ({ ...base, longitudes: { ...base.longitudes, ...lons }, speeds: { ...base.speeds, ...speeds } });
const solePair = (lord: "mars" | "jupiter" | "venus" | "saturn"): TajikaYogaOptions => ({
  lagnaLord: "sun",
  houseLords: { 2: lord, 3: "sun", 4: "sun", 5: "sun", 6: "sun", 7: "sun", 8: "sun", 9: "sun", 10: "sun", 11: "sun", 12: "sun" },
});
const find = (id: TajikaYogaId, chart: TajikaYogaChart, opts?: TajikaYogaOptions) =>
  getTajikaYogas(chart, opts).yogas.filter(y => y.id === id);

describe("Tajika aspect contact", () => {
  it("uses the mean orb, the actual sign aspect and positional friendship", () => {
    const chart = make({ sun: 10, mars: 81.5 });
    expect(getTajikaAspectRelation("sun", "mars", chart)).toMatchObject({
      aspect: "sextile", phase: "applying", orb: 11.5, meanDeeptamsa: 11.5, withinOrb: true,
      friendship: { relation: "friend", kind: "secret" },
    });
    expect(getTajikaAspectRelation("sun", "mars", make({ sun: 10, mars: 81.51 }))).toMatchObject({ withinOrb: false });
    expect(getTajikaAspectRelation("sun", "mars", make({ sun: 10, mars: 40 }))).toMatchObject({
      aspect: null, phase: "none", withinOrb: false,
    });
  });

  it("uses signed relative motion across Aries and handles stationary relative motion", () => {
    const direct = make({ mars: 359, saturn: 298.5 });
    expect(getTajikaAspectRelation("mars", "saturn", direct).phase).toBe("separating");
    const retro = make({ mars: 359, saturn: 298.5 }, { mars: -0.5 });
    expect(getTajikaAspectRelation("mars", "saturn", retro).phase).toBe("applying");
    expect(getTajikaAspectRelation("saturn", "mars", retro).phase).toBe("applying");
    const still = make({ mars: 359, saturn: 299.5 }, { mars: 0.04 });
    expect(getTajikaAspectRelation("mars", "saturn", still).phase).toBe("stationary");
  });

  it("classifies Purna at one degree, Vartamana beyond it and Bhavishyata outside orb", () => {
    for (const [mars, kind] of [[71, "purna"], [71.01, "vartamana"], [82, "bhavishyata"]] as const) {
      expect(find("itthasala", make({ mars }, { mars: 0.1 }))).toContainEqual(expect.objectContaining({
        kind, planets: ["sun", "mars"], ruleId: `itthasala.${kind}`,
      }));
    }
    expect(find("itthasala", make({ sun: 28, mars: 89 }, { sun: 1, mars: 0.95 }))
      .some(y => y.planets.includes("sun") && y.planets.includes("mars"))).toBe(false);
  });

  it("identifies separating Isharapha from the one-degree boundary", () => {
    expect(find("isharapha", make({ mars: 69 }))).toContainEqual(expect.objectContaining({
      kind: "present", planets: ["sun", "mars"],
    }));
    expect(find("isharapha", make({ mars: 69.5 })).some(y => y.planets.includes("sun") && y.planets.includes("mars"))).toBe(false);
  });
});

describe("Tajika yoga combinations", () => {
  it("distinguishes Ikkavala, Induvara and a mixed cadent chart", () => {
    expect(find("ikkavala", make({ sun: 4, moon: 35, mars: 95, mercury: 125, jupiter: 188, venus: 218, saturn: 308 }))).toHaveLength(1);
    const cadent = make({ sun: 64, moon: 155, mars: 245, mercury: 335, jupiter: 68, venus: 158, saturn: 248 });
    expect(find("induvara", cadent)).toHaveLength(1);
    expect(find("ikkavala", cadent)).toHaveLength(0);
    expect(find("induvara", make({ ...cadent.longitudes, moon: 10 }))).toHaveLength(0);
  });

  it("requires a swift intermediary with separating and applying contacts for Nakta", () => {
    const chart = make({ sun: 10, jupiter: 45, moon: 132 });
    expect(find("nakta", chart, solePair("jupiter"))).toContainEqual(expect.objectContaining({ planets: ["sun", "jupiter", "moon"], houses: [2] }));
    expect(find("nakta", make({ ...chart.longitudes, moon: 137 }), solePair("jupiter"))).toHaveLength(0);
  });

  it("requires a slow intermediary within its own orb for Yamaya", () => {
    const chart = make({ sun: 16, venus: 36, jupiter: 100 });
    expect(find("yamaya", chart, solePair("venus"))).toContainEqual(expect.objectContaining({ planets: ["sun", "venus", "jupiter"] }));
    expect(find("yamaya", make({ ...chart.longitudes, jupiter: 110 }), solePair("venus"))
      .some(y => y.planets.includes("jupiter"))).toBe(false);
  });

  it("finds inimical intervention for Manahoo while the two lords apply", () => {
    const chart = make({ sun: 10, jupiter: 74, mars: 101 });
    expect(find("manahoo", chart, solePair("jupiter"))).toContainEqual(expect.objectContaining({ planets: ["sun", "jupiter", "mars"] }));
    expect(find("manahoo", make({ ...chart.longitudes, mars: 131 }), solePair("jupiter"))
      .some(y => y.planets.includes("mars"))).toBe(false);
  });

  it("reports all three dignity grades for a lunar Kamboola", () => {
    expect(find("kamboola", base, solePair("mars"))).toContainEqual(expect.objectContaining({
      planets: ["sun", "mars", "moon"], grades: { sun: "uttam", mars: "madhyam", moon: "undignified" },
    }));
    expect(find("kamboola", make({ moon: 149 }), solePair("mars"))).toHaveLength(0);
  });

  it("distinguishes Gairi-Kamboola after ingress from Khallasara", () => {
    const chart = make({ moon: 179, saturn: 184, mercury: 227, jupiter: 254, venus: 313 });
    expect(find("gairi-kamboola", chart, solePair("mars"))).toContainEqual(expect.objectContaining({
      kind: "dignified-ingress", planets: ["sun", "mars", "moon", "saturn"],
    }));
    expect(find("khallasara", chart, solePair("mars"))).toHaveLength(0);
    const earlier = make({ ...chart.longitudes, moon: 177 });
    expect(find("gairi-kamboola", earlier, solePair("mars"))).toHaveLength(0);
    expect(find("khallasara", earlier, solePair("mars"))).toHaveLength(1);
  });

  it("detects Radda and Duhphali-kuttha using the condition of each lord", () => {
    const chart = make({ sun: 187, saturn: 189 });
    expect(find("radda", chart, solePair("saturn"))).toHaveLength(1);
    expect(find("duhphali-kuttha", chart, solePair("saturn"))).toContainEqual(expect.objectContaining({ kind: "afflicted-swifter" }));
    expect(find("radda", make({ sun: 10, mars: 74 }), solePair("mars"))).toHaveLength(0);
    expect(find("duhphali-kuttha", make({ sun: 10, mars: 74 }), solePair("mars"))).toHaveLength(0);
  });

  it("detects Dutthottha-davira when two fallen lords apply and one has a dignified helper", () => {
    const chart = make({ sun: 187, saturn: 9, mars: 6 });
    expect(find("dutthottha-davira", chart, solePair("saturn"))).toContainEqual(expect.objectContaining({
      planets: ["sun", "saturn", "mars"],
    }));
    expect(find("dutthottha-davira", make({ ...chart.longitudes, mars: 151 }), solePair("saturn"))
      .some(y => y.planets.includes("mars"))).toBe(false);
  });

  it("detects Tambira when the faster lord applies to a planet in the next sign", () => {
    const chart = make({ sun: 29, mars: 80, venus: 34 }, { venus: 0.3 });
    expect(find("tambira", chart, solePair("mars"))).toContainEqual(expect.objectContaining({
      kind: "next-sign", planets: ["sun", "mars", "venus"],
    }));
    expect(find("tambira", make(chart.longitudes, { venus: 1.1 }), solePair("mars"))).toHaveLength(0);
  });

  it("reports positional Kuttha and individual Durupha conditions with unavailable branches", () => {
    const chart = make({ moon: 104 }, { saturn: -0.04 });
    expect(find("kuttha", chart)).toContainEqual(expect.objectContaining({ kind: "positional", planets: ["sun", "moon"] }));
    expect(find("kuttha", make({ moon: 119 })).some(y => y.planets.includes("moon"))).toBe(false);
    expect(find("durupha", chart)).toContainEqual(expect.objectContaining({ kind: "retrograde", planets: ["saturn"] }));
    expect(find("durupha", base).some(y => y.kind === "retrograde")).toBe(false);
    const res = getTajikaYogas(chart);
    expect(res.notEvaluated.map(x => x.id)).toEqual(["radda", "kuttha", "durupha"]);
    const indices = res.yogas.map(x => TAJIKA_YOGA_IDS.indexOf(x.id));
    expect(indices).toEqual([...indices].sort((a, b) => a - b));
  });
});
