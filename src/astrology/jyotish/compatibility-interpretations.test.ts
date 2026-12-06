import { describe, expect, it } from "vitest";
import { evaluateKuja, evaluateKutas, type KutaPlacement } from "./compatibility";
import data from "./compatibility-interpretations.json";
import {
  COMPATIBILITY_READING_IDS,
  compatibilityReadingBand,
  getCompatibilityBodyTheme,
  getCompatibilityReadings,
  getGanaReading,
  getNadiReading,
  getYoniAnimalReading,
} from "./compatibility-interpretations";
import { YONI_BY_NAKSHATRA } from "./compatibility-tables";

const MAN_A = { man: "A", woman: "B" } as const;
/** A placement in the middle of a nakshatra, with its sign. */
const place = (nakshatraIndex: number, offset = 0.5): KutaPlacement => {
  const lon = (nakshatraIndex + offset) * (40 / 3);
  const signIndex = Math.floor(lon / 30);
  return { signIndex, degreeInSign: lon - signIndex * 30, nakshatraIndex, pada: Math.floor(offset * 4) + 1 };
};

describe("compatibility readings", () => {
  it("bands the points at 15 and 20", () => {
    expect(compatibilityReadingBand(15)).toBe("low");
    expect(compatibilityReadingBand(15.5)).toBe("mid");
    expect(compatibilityReadingBand(19.5)).toBe("mid");
    expect(compatibilityReadingBand(20)).toBe("high");
  });

  it("finds a text for every factor of every pair of nakshatras, with roles", () => {
    const always = ["vedha", "rajju", "striDirgha", "points", "nadi", "bhakoot", "gana", "grahaMaitri", "yoni", "varna", "mahendra", "conclusion", "nakshatraSex"];
    for (let w = 0; w < 27; w++) {
      for (let m = 0; m < 27; m++) {
        const man = place(m, w === m ? 0.25 : 0.5);
        const woman = place(w, 0.5);
        const match = evaluateKutas(man, woman, { roles: MAN_A });
        const factors = new Set(getCompatibilityReadings(match, { roles: MAN_A }).map((r) => r.factor));
        for (const f of always) expect(factors.has(f as never), `${f} for man ${m}, woman ${w}`).toBe(true);
        // Tara and Vashya have a text whenever their points are full or zero.
        const tara = match.kutas.find((k) => k.id === "tara")!;
        if (tara.points === 0 || tara.points === tara.max) expect(factors.has("tara")).toBe(true);
        if (match.sameNakshatra) expect(factors.has("sameNakshatra")).toBe(true);
      }
    }
  });

  it("gives a Kuja reading by balance and who has more", () => {
    const v = (mars: number) => ({ lagna: 0, moon: 0, venus: 0, mars });
    const heavy = { vargas: { D1: v(6), D9: v(6), D30: v(0) } };
    const light = { vargas: { D1: v(0), D9: v(0), D30: v(0) } };
    const match = evaluateKutas(place(0), place(13), { roles: MAN_A });
    const ids = (k: ReturnType<typeof evaluateKuja>) => getCompatibilityReadings(match, { kuja: k, roles: MAN_A }).filter((r) => r.factor === "kuja").map((r) => r.id);
    expect(ids(evaluateKuja(light, light, "modern", MAN_A))).toEqual(["kuja.balanced"]);
    expect(ids(evaluateKuja(heavy, light, "modern", MAN_A))).toEqual(["kuja.manMore"]);
    expect(ids(evaluateKuja(light, heavy, "modern", MAN_A))[0]).toMatch(/^kuja\.womanMore/);
    // Stri Dirgha 9 to 13 (man Hasta, woman Ashwini: count 13) with the man heavier has its own reading.
    const reduced = evaluateKutas(place(12), place(0), { roles: MAN_A });
    expect(reduced.striDirgha!.status).toBe("reduced");
    const kujaIds = getCompatibilityReadings(reduced, { kuja: evaluateKuja(heavy, light, "modern", MAN_A), roles: MAN_A })
      .filter((r) => r.factor === "kuja").map((r) => r.id);
    expect(kujaIds).toEqual(["kuja.manMore.striDirghaReduced"]);
  });

  it("skips the role-dependent readings without roles", () => {
    const match = evaluateKutas(place(0), place(13));
    const factors = new Set(getCompatibilityReadings(match).map((r) => r.factor));
    expect(factors.has("striDirgha")).toBe(false);
    expect(factors.has("nakshatraSex")).toBe(false);
    expect(factors.has("points")).toBe(true);
  });

  it("has English and Portuguese for every text", () => {
    const check = (t: { en: string; pt: string } | undefined, where: string) => {
      expect(t?.en, where).toBeTruthy();
      expect(t?.pt, where).toBeTruthy();
    };
    for (const id of COMPATIBILITY_READING_IDS) {
      const e = (data.conditions as Record<string, Record<"title" | "summary" | "text", { en: string; pt: string }>>)[id];
      check(e.title, `${id}.title`);
      check(e.summary, `${id}.summary`);
      check(e.text, `${id}.text`);
    }
    for (const animal of new Set(YONI_BY_NAKSHATRA.map((y) => y.animal))) {
      const r = getYoniAnimalReading(animal);
      check(r?.text, animal);
      expect(r!.keywords.en.length).toBe(r!.keywords.pt.length);
    }
    for (const g of ["deva", "manushya", "rakshasa"] as const) check(getGanaReading(g), g);
    for (const n of ["adi", "madhya", "antya"] as const) check(getNadiReading(n), n);
    for (const b of ["moon", "sun", "mars", "mercury", "jupiter", "venus", "saturn", "lagna"] as const) check(getCompatibilityBodyTheme(b), b);
  });
});
