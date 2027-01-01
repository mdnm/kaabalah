import { describe, expect, it } from "vitest";
import { getKarakamsha } from "./jaimini";
import { calculateCharaKarakas, type KarakaBody } from "./karakas";

const degrees: Record<KarakaBody, number> = {
  sun: 12.5, moon: 3.25, mars: 28.1, mercury: 19.9, jupiter: 0.5, venus: 7.75, saturn: 22, lagna: 29, rahu: 0.4,
};
const inputs = (Object.keys(degrees) as KarakaBody[]).map((body) => ({ body, degreeInSign: degrees[body] }));
const roles = (r: ReturnType<typeof calculateCharaKarakas>) => Object.fromEntries(r.entries.map((e) => [e.abbreviation, e.body]));

describe("chara karaka schemes", () => {
  it("7: one planet holds the mother's and the child's role, and the next one the father's", () => {
    const r = calculateCharaKarakas(inputs, { scheme: 7, degreeFrame: "tropical" });
    expect(roles(r)).toEqual({ AK: "mars", AmK: "saturn", BK: "mercury", MK: "sun", PiK: "venus", GK: "moon", DK: "jupiter" });
    expect(r.entries.filter((e) => e.alsoKaraka).map((e) => [e.abbreviation, e.alsoKaraka!.abbreviation])).toEqual([["MK", "PuK"]]);
    expect(r.eighth).toBeUndefined();
  });

  it("8: the lagna is the eighth factor by default and ranks by its own degree", () => {
    const r = calculateCharaKarakas(inputs.filter((i) => i.body !== "rahu"), { scheme: 8, degreeFrame: "tropical" });
    expect(r.eighth).toBe("lagna");
    expect(r.rahuConvention).toBeUndefined();
    expect(roles(r)).toEqual({ AK: "lagna", AmK: "mars", BK: "saturn", MK: "mercury", PiK: "sun", PuK: "venus", GK: "moon", DK: "jupiter" });
    expect(r.entries.some((e) => e.alsoKaraka)).toBe(false);
  });

  it("8: needs the degree of the factor it ranks and rejects any other", () => {
    expect(() => calculateCharaKarakas(inputs.filter((i) => i.body !== "lagna"), { scheme: 8, degreeFrame: "tropical" })).toThrow(/lagna/);
    expect(() => calculateCharaKarakas(inputs.filter((i) => i.body !== "rahu"), { scheme: 8, eighth: "rahu", degreeFrame: "tropical" })).toThrow(/rahu/);
    expect(() => calculateCharaKarakas(inputs, { scheme: 8, eighth: "ketu" as never, degreeFrame: "tropical" })).toThrow(/eighth/);
  });

  it("the Karakamsha comes from the seven planets whichever ranking is given", () => {
    const longitudes = Object.fromEntries(Object.entries(degrees).map(([body, d], i) => [body, i * 30 + d]));
    const seven = getKarakamsha(calculateCharaKarakas(inputs, { scheme: 7, degreeFrame: "tropical" }), longitudes);
    for (const eighth of ["lagna", "rahu"] as const) {
      const r = calculateCharaKarakas(inputs, { scheme: 8, eighth, degreeFrame: "tropical" });
      expect(r.entries[0].body).toBe(eighth);
      expect(getKarakamsha(r, longitudes)).toEqual(seven);
    }
  });
});
