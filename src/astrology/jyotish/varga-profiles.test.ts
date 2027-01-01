import { describe, expect, it } from "vitest";
import { GRAHAS, SIGN_LORDS, EXALTATION, MULATRIKONA, DIGNITY_VALUES, getDignity, getDignityValue, getNaturalRelationship, type Dignity, type Graha } from "./relationships";
import { VARGA_MATTERS, VARGA_PROFILES, getVargaGroup, getVargaProfile, getVargasForMatter, listVargaProfiles } from "./varga-profiles";
import { COMBINED_VARGA_PORTIONS, SUPPORTED_VARGAS, getCombinedVargaPortion, getVarga, getVargaAngularity } from "./vargas";
import { GRAHA_AVATARAS } from "./graha-avataras";

describe("varga profiles", () => {
  it("covers the sixteen vargas in both languages", () => {
    expect(listVargaProfiles().map((p) => p.division)).toEqual([...SUPPORTED_VARGAS]);
    const pairs: { en: unknown; pt: unknown }[] = [];
    const walk = (v: unknown): void => {
      if (!v || typeof v !== "object") return;
      if ("en" in v && "pt" in v) pairs.push(v as { en: unknown; pt: unknown });
      else Object.values(v).forEach(walk);
    };
    walk(VARGA_PROFILES);
    for (const { en, pt } of pairs) {
      expect(en && pt).toBeTruthy();
      if (Array.isArray(en)) expect(pt).toHaveLength(en.length);
    }
    expect(getVargaProfile(9, "pt-BR").language).toBe("pt");
    expect(getVargaProfile(9, "fr")).toEqual(getVargaProfile(9));
    expect(() => getVargaProfile(5)).toThrow();
  });

  it("places a division in its group of twelve", () => {
    // Number, group, position in the group.
    for (const [division, group, position] of [[1, 1, 1], [12, 1, 12], [20, 2, 8], [27, 3, 3], [40, 4, 4], [60, 5, 12]] as const) {
      const p = getVargaProfile(division);
      expect([p.group.number, p.position, p.bhavas.primary]).toEqual([group, position, position]);
    }
    expect(getVargaGroup(13)).toMatchObject({ number: 2, from: 13, to: 24 });
    for (const bad of [0, 61, 1.5]) expect(() => getVargaGroup(bad)).toThrow();
  });

  it("finds supported vargas for every matter", () => {
    for (const m of VARGA_MATTERS) {
      const vargas = getVargasForMatter(m);
      expect(vargas.length).toBeGreaterThan(0);
      for (const v of vargas) expect(SUPPORTED_VARGAS).toContain(v);
    }
    expect(() => getVargasForMatter("nothing" as never)).toThrow();
  });
});

describe("getVargaAngularity", () => {
  const points = { sun: 15, moon: 100, mars: 200, mercury: 20, jupiter: 280, venus: 40, saturn: 190, lagna: 10 };
  it("counts the seven grahas in angles from each varga's own lagna", () => {
    const all = getVargaAngularity(points);
    expect(all.map((v) => v.division)).toEqual([...SUPPORTED_VARGAS]);
    // Aries lagna: only Venus in Taurus is outside the angles.
    expect(all[0]).toEqual({ division: 1, count: 6, grahas: ["sun", "moon", "mars", "mercury", "jupiter", "saturn"] });
    for (const { division, count, grahas } of all) {
      const lagna = getVarga(points.lagna, division).signIndex;
      expect(grahas).toEqual(GRAHAS.filter((g) => (getVarga(points[g], division).signIndex - lagna + 12) % 3 === 0));
      expect(count).toBe(grahas.length);
    }
  });
  it("ignores the nodes and needs every graha and the lagna", () => {
    expect(getVargaAngularity({ ...points, rahu: 10, ketu: 190 } as typeof points, [1])[0].count).toBe(6);
    expect(() => getVargaAngularity({ ...points, lagna: undefined } as never)).toThrow();
  });
});

describe("combined varga portions", () => {
  const signature = (lon: number, d30: "equal" | "parasari") => SUPPORTED_VARGAS.map((d) => getVarga(lon, d, { d30 }).signIndex).join();
  it("cuts a sign into 150 portions that average 12 minutes", () => {
    expect(COMBINED_VARGA_PORTIONS).toBe(150);
    let edge = 30;
    for (let n = 1; n <= 150; n++) {
      const p = getCombinedVargaPortion(edge + 1e-7);
      expect(p).toMatchObject({ signIndex: 1, portion: n });
      expect(30 + p.from).toBeCloseTo(edge, 9);
      edge = 30 + p.to;
    }
    expect(edge).toBeCloseTo(60, 9);
  });
  it("keeps every varga sign the same inside a portion", () => {
    for (const d30 of ["equal", "parasari"] as const)
      for (let lon = 0.05; lon < 360; lon += 7.31) {
        const { signIndex, from, to } = getCombinedVargaPortion(lon);
        const [a, b] = [from, to].map((d) => signIndex * 30 + d);
        expect(signature(a + 1e-6, d30)).toBe(signature(b - 1e-6, d30));
      }
  });
});

describe("dignity values", () => {
  it("separates supporting, maintaining and disrupting dignities and halves the value outside the rasi", () => {
    const order: Dignity[] = ["exalted", "mulatrikona", "own", "great-friend", "friend", "neutral", "enemy", "great-enemy", "debilitated"];
    expect(order.map((d) => getDignityValue(d).effect)).toEqual([...Array(5).fill("supports"), "maintains", ...Array(3).fill("disrupts")]);
    const values = order.map((d) => DIGNITY_VALUES[d]);
    expect(values).toEqual([...values].sort((a, b) => b - a));
    // The published totals of the good and the bad values.
    expect(values.filter((v) => v > 0).reduce((a, b) => a + b)).toBe(172);
    expect(values.filter((v) => v < 0).reduce((a, b) => a + b)).toBe(-174);
    expect(getDignityValue("mulatrikona", 9)).toEqual({ effect: "supports", value: 22.5 });
    expect(() => getDignityValue("high" as never)).toThrow();
  });

  it("reads Mars in Virgo with Mercury in Aquarius as a great enemy's sign", () => {
    expect(getDignity("mars", 160, { mars: 5, mercury: 10 })).toBe("great-enemy");
  });

  it("has the natural relationships the mulatrikona rule gives", () => {
    // Lords of the 2nd, 4th, 5th, 8th, 9th and 12th from the mulatrikona sign and of the exaltation sign are friends; mixed is neutral.
    const derive = (of: Graha, toward: Graha) => {
      const friendly = SIGN_LORDS.flatMap((lord, s) =>
        lord === toward ? [[2, 4, 5, 8, 9, 12].includes(((s - MULATRIKONA[of].signIndex + 12) % 12) + 1) || EXALTATION[of].signIndex === s] : []);
      return friendly.every(Boolean) ? "friend" : friendly.some(Boolean) ? "neutral" : "enemy";
    };
    for (const a of GRAHAS) for (const b of GRAHAS) if (a !== b) expect(`${a}-${b} ${getNaturalRelationship(a, b)}`).toBe(`${a}-${b} ${derive(a, b)}`);
  });
});

it("gives each of the nine grahas its own avatara", () => {
  expect(Object.keys(GRAHA_AVATARAS).sort()).toEqual([...GRAHAS, "rahu", "ketu"].sort());
  expect(new Set(Object.values(GRAHA_AVATARAS).map((a) => a.id)).size).toBe(9);
});
