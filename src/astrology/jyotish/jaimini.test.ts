import { describe, expect, it } from "vitest";
import {
  getKarakamsha,
  getParivartana,
  getRasiDrishti,
  getRasiDrishtiOnSign,
  getSvamsa,
  getLagnaYogas,
  getYogakarakas,
  isYogakaraka,
  housesFromKarakamsha,
} from "./jaimini";
import { calculateCharaKarakas, type KarakaBody } from "./karakas";

const names = (sign: number | string) => getRasiDrishti(sign as never).map((s) => s.sign);

describe("Karakamsha", () => {
  // Hand-built chart: Mercury has the highest degree in sign (29.61 Libra).
  const longitudes = {
    sun: 100,
    moon: 140,
    mars: 20,
    mercury: 209.61,
    jupiter: 250,
    venus: 300,
    saturn: 194, // Libra 14: air signs start from Libra, ninth navamsa part 5 -> Aquarius
  };
  const degreeInSign = (lon: number) => lon % 30;
  const karakas = calculateCharaKarakas(
    (Object.keys(longitudes) as Array<keyof typeof longitudes>).map((body) => ({
      body: body as KarakaBody,
      degreeInSign: degreeInSign(longitudes[body]),
    })),
    { scheme: 7, degreeFrame: "tropical" }
  );

  it("takes the Navamsa sign of the Atmakaraka", () => {
    expect(karakas.entries[0].body).toBe("mercury");
    const k = getKarakamsha(karakas, longitudes);
    expect(k.atmakaraka).toBe("mercury");
    expect(k.sign).toBe("Gemini");
    expect(k.signIndex).toBe(2);
    expect(getSvamsa).toBe(getKarakamsha);
  });

  it("counts houses from the Karakamsha using D9", () => {
    const houses = housesFromKarakamsha(getKarakamsha(karakas, longitudes), longitudes);
    expect(houses.mercury).toBe(1);
    expect(houses.saturn).toBe(9); // D9 Aquarius is the ninth from Gemini
    expect(housesFromKarakamsha("Gemini", { saturn: 194 }).saturn).toBe(9);
    expect(housesFromKarakamsha(2, { saturn: 194 }).saturn).toBe(9);
  });

  it("throws when the Atmakaraka has no longitude", () => {
    expect(() => getKarakamsha(karakas, { sun: 10 })).toThrow();
  });
});

describe("getRasiDrishti", () => {
  it("movable signs aspect fixed signs except the adjacent one", () => {
    expect(names("Aries")).toEqual(["Leo", "Scorpio", "Aquarius"]);
    expect(names("Capricorn")).toEqual(["Taurus", "Leo", "Scorpio"]); // Aquarius is the adjacent fixed sign
  });
  it("fixed signs aspect movable signs except the adjacent one", () => {
    expect(names("Taurus")).toEqual(["Cancer", "Libra", "Capricorn"]);
    expect(names("Aquarius")).toEqual(["Aries", "Cancer", "Libra"]);
  });
  it("dual signs aspect the other three duals", () => {
    expect(names("Gemini")).toEqual(["Virgo", "Sagittarius", "Pisces"]);
    expect(names(11)).toEqual(["Gemini", "Virgo", "Sagittarius"]);
  });
  it("is symmetric", () => {
    for (let a = 0; a < 12; a++) {
      for (const t of getRasiDrishti(a)) {
        expect(getRasiDrishti(t.signIndex).map((x) => x.signIndex)).toContain(a);
      }
    }
  });
  it("lists the bodies aspecting a sign", () => {
    const placements = { sun: "Aries", moon: "Taurus", mars: "Cancer", saturn: 8 } as const;
    expect(getRasiDrishtiOnSign("Leo", placements)).toEqual(["sun"]);
    expect(getRasiDrishtiOnSign("Pisces", placements)).toEqual(["saturn"]);
    expect(getRasiDrishtiOnSign("Capricorn", placements)).toEqual(["moon"]);
  });
});

describe("getYogakarakas", () => {
  const planets = (sign: string) => getYogakarakas(sign as never).map((y) => y.planet);
  it("matches the known results", () => {
    expect(getYogakarakas("Taurus")).toEqual([{ planet: "saturn", houses: [9, 10] }]);
    expect(getYogakarakas("Libra")).toEqual([{ planet: "saturn", houses: [4, 5] }]);
    expect(planets("Cancer")).toEqual(["mars"]);
    expect(planets("Leo")).toEqual(["mars"]);
    expect(planets("Capricorn")).toEqual(["venus"]);
    expect(planets("Aquarius")).toEqual(["venus"]);
  });
  it("does not count a lagna lord ruling only the 1st, nor Mars for Aries", () => {
    expect(planets("Aries")).toEqual([]);
    expect(planets("Scorpio")).toEqual([]);
  });
  it("does not count a lagna lord that also rules a kendra", () => {
    expect(planets("Gemini")).toEqual([]);
    expect(planets("Virgo")).toEqual([]);
    expect(planets("Sagittarius")).toEqual([]);
    expect(planets("Pisces")).toEqual([]);
  });
});

describe("yogakarakas alone and in pairs", () => {
  it("reports placement only when signs are given", () => {
    expect(getYogakarakas("Libra", { saturn: "Capricorn" })[0]).toMatchObject({ planet: "saturn", placed: true });
    expect(getYogakarakas("Libra", { saturn: "Aries", moon: 0 })[0].placed).toBe(true);
    expect(getYogakarakas("Libra", { saturn: { signIndex: 11 } })[0].placed).toBe(false);
    expect(getYogakarakas("Libra", {})[0]).not.toHaveProperty("placed");
  });

  it("keeps the single planet and the pair as separate facts", () => {
    const libra = getLagnaYogas("Libra");
    expect(libra.yogakarakas.map((y) => y.planet)).toEqual(["saturn"]);
    expect(libra.pair).toEqual({ planets: ["moon", "mercury"], houses: [[10], [9, 12]] });
    const leo = getLagnaYogas("Leo");
    expect(leo.yogakarakas.map((y) => y.planet)).toEqual(["mars"]);
    expect(leo).toMatchObject({ pair: null, named: [], denied: { planets: ["jupiter", "venus"] } });
    expect(getLagnaYogas("Taurus")).toMatchObject({ pair: null, denied: null, named: ["saturn"] });
  });

  it("names or refuses only pairs that hold an angle and a trine between them", () => {
    for (let lagna = 0; lagna < 12; lagna++) {
      const { pair, denied } = getLagnaYogas(lagna);
      for (const found of [pair, denied]) {
        if (!found) continue;
        const [a, b] = found.houses;
        const angle = (h: number[]) => h.some((n) => [1, 4, 7, 10].includes(n));
        const trine = (h: number[]) => h.some((n) => [1, 5, 9].includes(n));
        expect((angle(a) && trine(b)) || (angle(b) && trine(a))).toBe(true);
      }
    }
  });

  it("counts a planet as a yogakaraka by either definition", () => {
    expect(isYogakaraka("saturn", "Libra")).toBe(true);
    expect(isYogakaraka("moon", "Libra")).toBe(true);
    expect(isYogakaraka("mars", "Leo")).toBe(true);
    expect(isYogakaraka("jupiter", "Leo")).toBe(false);
    expect(isYogakaraka("moon", 0)).toBe(false);
  });
});

describe("getParivartana", () => {
  it("finds a mutual exchange with the houses from the ascendant", () => {
    // Sun in Aries (ruled by Mars), Mars in Leo (ruled by Sun); Taurus rising.
    const r = getParivartana({ sun: "Aries", mars: "Leo", moon: "Gemini" }, "Taurus");
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ a: "mars", b: "sun", houses: { a: 4, b: 12 } });
    expect(r[0].signA.sign).toBe("Leo");
    expect(r[0].signB.sign).toBe("Aries");
  });
  it("omits houses without an ascendant and ignores one-way and node placements", () => {
    const r = getParivartana({ sun: "Aries", mars: "Leo" });
    expect(r[0].houses).toBeUndefined();
    expect(getParivartana({ sun: "Aries", mars: "Cancer", rahu: "Leo" })).toEqual([]);
  });
  it("finds several exchanges and Mercury/Venus pairs", () => {
    const r = getParivartana({ moon: "Gemini", mercury: "Cancer", venus: "Gemini", saturn: "Taurus" });
    expect(r.map((p) => [p.a, p.b])).toEqual([["mercury", "moon"]]);
    const r2 = getParivartana({ venus: "Virgo", mercury: "Libra" });
    expect(r2).toHaveLength(1);
  });
});
