import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import {
  MRITYU_BHAGA_MOON,
  MRITYU_BHAGA_TABLE,
  getBandhanaYoga,
  getBlemishRemovers,
  getMrityuBhaga,
  getMrityuBhagas,
  getMuhurtaChecks,
  getPanchangaLordsDignity,
} from "./muhurta-checks";
import { getPanchanga } from "./panchanga";

const sign = (index: number, degree: number) => index * 30 + degree;

describe("mrityu bhaga", () => {
  it("every table has twelve degrees between 1 and 29", () => {
    for (const table of [...Object.values(MRITYU_BHAGA_TABLE), ...Object.values(MRITYU_BHAGA_MOON)]) {
      expect(table).toHaveLength(12);
      for (const d of table) expect(d >= 1 && d <= 29).toBe(true);
    }
  });

  it("flags a point within 1 degree of its fatal degree, inside the same sign", () => {
    expect(getMrityuBhaga("moon", sign(0, 26))).toMatchObject({ fatalDegree: 26, distance: 0, within: true });
    expect(getMrityuBhaga("moon", sign(0, 25.2)).within).toBe(true);
    expect(getMrityuBhaga("moon", sign(0, 24.9)).within).toBe(false);
    expect(getMrityuBhaga("moon", sign(10, 5.5))).toMatchObject({ sign: "Aquarius", fatalDegree: 5, within: true });
    expect(getMrityuBhaga("sun", sign(0, 20.4)).within).toBe(true);
    expect(getMrityuBhaga("sun", sign(1, 20)).within).toBe(false); // Taurus is 9
    expect(getMrityuBhaga("lagna", sign(0, 0.3)).within).toBe(true); // Aries 1
    expect(getMrityuBhaga("mars", sign(8, 2.5)).within).toBe(true); // Sagittarius 2
    expect(getMrityuBhaga("ketu", sign(11, 14)).within).toBe(true);
  });

  it("offers the second Moon list and a custom orb", () => {
    expect(getMrityuBhaga("moon", sign(0, 8)).within).toBe(false);
    expect(getMrityuBhaga("moon", sign(0, 8), { moonTable: "phaladeepika-13.11" }).within).toBe(true);
    expect(getMrityuBhaga("moon", sign(0, 25.4), { orb: 0.5 }).within).toBe(false);
    expect(getMrityuBhaga("moon", sign(0, 25.6), { orb: 0.5 }).within).toBe(true);
  });

  it("reads N as the Nth degree with reference: ordinal", () => {
    expect(getMrityuBhaga("moon", sign(0, 25.5), { reference: "ordinal" }).distance).toBe(0);
    expect(getMrityuBhaga("moon", sign(0, 24.5), { reference: "ordinal" })).toMatchObject({ distance: 0.5, within: true });
    expect(getMrityuBhaga("moon", sign(0, 23.5), { reference: "ordinal" }).within).toBe(false);
    expect(getMrityuBhaga("moon", sign(0, 26.5), { reference: "ordinal" }).distance).toBeCloseTo(0.5, 12);
  });

  it("lists the points given and which are in a fatal degree", () => {
    const r = getMrityuBhagas({ lagna: sign(0, 1), sun: sign(1, 20), moon: sign(0, 26) });
    expect(r.points.map((p) => p.point)).toEqual(["sun", "moon", "lagna"]);
    expect(r.inFatalDegree).toEqual(["moon", "lagna"]);
    expect(getMrityuBhagas({ mandi: sign(6, 8) }).inFatalDegree).toEqual(["mandi"]);
  });

  it("rejects bad input", () => {
    expect(() => getMrityuBhaga("moon", Number.NaN)).toThrow();
    expect(() => getMrityuBhaga("moon", 10, { moonTable: "saravali" as never })).toThrow();
    expect(() => getMrityuBhaga("moon", 10, { orb: -1 })).toThrow();
    expect(() => getMrityuBhaga("moon", 10, { reference: "range" as never })).toThrow();
  });
});

describe("bandhana yoga", () => {
  const allInLagna = { sun: 5, moon: 6, mars: 7, mercury: 8, jupiter: 9, venus: 10, saturn: 11 };

  it("forms with Rahu alone in the 4th and Ketu alone in the 10th, nine bodies only", () => {
    const lons = { lagna: 1, ...allInLagna, rahu: sign(3, 10), ketu: sign(9, 10) };
    const r = getBandhanaYoga(lons);
    expect(r.present).toBe(true);
    expect(r.pairs.find((p) => p.houses[0] === 4)).toMatchObject({ bodies: [["rahu"], ["ketu"]], present: true });
    expect(getBandhanaYoga(lons, { bodies: "seven" }).present).toBe(false);
  });

  it("needs equal non-zero counts in both houses of a pair", () => {
    const base = { lagna: 1, ...allInLagna, rahu: sign(6, 1), ketu: sign(0, 15) }; // nodes in 7th and 1st
    expect(getBandhanaYoga(base).present).toBe(false);
    // Saturn in the 2nd and Mars in the 12th: 2/12, and a papakartari of the lagna.
    const hemmed = getBandhanaYoga({ ...base, saturn: sign(1, 5), mars: sign(11, 5) });
    expect(hemmed.present).toBe(true);
    expect(hemmed.lagnaPapakartari).toMatchObject({ present: true, second: ["saturn"], twelfth: ["mars"] });
    // Two in the 3rd, one in the 11th: unequal.
    const unequal = getBandhanaYoga({ ...base, venus: sign(2, 5), mercury: sign(2, 9), jupiter: sign(10, 5) });
    expect(unequal.present).toBe(false);
    expect(unequal.pairs.find((p) => p.houses[0] === 3)!.bodies.map((b) => b.length)).toEqual([2, 1]);
    // Benefics hemming the lagna are bandhana by count but not papakartari.
    const benefic = getBandhanaYoga({ ...base, venus: sign(1, 5), jupiter: sign(11, 5) });
    expect(benefic.present).toBe(true);
    expect(benefic.lagnaPapakartari.present).toBe(false);
  });

  it("uses the five pairs of the source (6th/12th, not 6th/8th) unless 6th/8th is asked for", () => {
    const base = { lagna: 1, ...allInLagna, rahu: sign(6, 1), ketu: sign(0, 15) };
    // Venus in the 6th and Jupiter in the 8th: only the 6th/8th pair.
    const sixEight = { ...base, venus: sign(5, 5), jupiter: sign(7, 5) };
    expect(getBandhanaYoga(sixEight).present).toBe(false);
    expect(getBandhanaYoga(sixEight, { pairs: "with-6-8" }).present).toBe(true);
    // Venus in the 6th and Jupiter in the 12th: the 6th/12th pair.
    expect(getBandhanaYoga({ ...base, venus: sign(5, 5), jupiter: sign(11, 5) }).pairs.find((p) => p.houses[0] === 6 && p.houses[1] === 12)!.present).toBe(true);
  });

  it("reports the classical combinations: malefics in 12/2/5/9 with the bond, the 1st and 6th lords with Saturn, Saturn in a malefic sign", () => {
    // Taurus lagna: malefics in Aries (12), Gemini (2), Virgo (5), Capricorn (9): bound by ropes.
    const four = getBandhanaYoga({ lagna: sign(1, 10), sun: sign(0, 5), mars: sign(2, 5), saturn: sign(5, 5), rahu: sign(9, 5), ketu: sign(3, 5), moon: sign(1, 20) });
    expect(four.classical.maleficsIn12_2_5_9).toEqual({ present: true, bonds: ["ropes"] });
    // Aries lagna: lords of the 1st (Mars) and 6th (Mercury) with Saturn in the 10th (Capricorn).
    const lords = getBandhanaYoga({ lagna: sign(0, 10), mars: sign(9, 2), mercury: sign(9, 8), saturn: sign(9, 15) });
    expect(lords.classical.lagnaAndSixthLordsWithSaturn.present).toBe(true);
    // Aries lagna: Saturn in Leo (5th, owned by the Sun), aspected by Mars from Aquarius (7th from Leo): fixed sign, long term.
    const saturn = getBandhanaYoga({ lagna: sign(0, 10), saturn: sign(4, 10), mars: sign(10, 10) });
    expect(saturn.classical.saturnInMaleficSign).toEqual({ present: true, term: "long" });
  });

  it("counts houses from the lagna's sign", () => {
    const r = getBandhanaYoga({ lagna: sign(4, 29), sun: sign(5, 1), saturn: sign(3, 1) }); // Leo lagna: Virgo 2nd, Cancer 12th
    expect(r.present).toBe(true);
    expect(() => getBandhanaYoga({ sun: 1 })).toThrow();
  });
});

describe("blemish removers", () => {
  // Aries lagna in its first navamsa (vargottama). Moon 15 Aquarius (11th, vargottama), Sun and
  // Mercury in Cancer (4th), Jupiter 2 Cancer (4th, Cancer navamsa = exalted), Venus Libra (7th),
  // Mars Capricorn (10th), Saturn Taurus (2nd).
  const good = { lagna: 1.5, sun: 100, moon: 315, mercury: 110, jupiter: 92, venus: 200, mars: 280, saturn: 50 };

  it("finds each remover in a chart built to hold them", () => {
    const r = getBlemishRemovers(good);
    expect(r.lagnaLord).toBe("mars");
    expect(r.navamsaLord).toBe("mars");
    expect(r.present).toEqual([
      "moon-vargottama",
      "lagna-vargottama",
      "moon-eleventh",
      "jupiter-kendra-trikona",
      "benefic-kendra-trikona",
      "lagna-lord-kendra-eleventh",
      "navamsa-lord-kendra-eleventh",
      "benefics-in-kendras",
      "exalted-in-navamsa",
    ]);
    const byId = Object.fromEntries(r.items.map((i) => [i.id, i]));
    expect(byId["benefic-kendra-trikona"].bodies).toEqual(["mercury", "jupiter"]); // the verse names Mercury outright; Venus in the 7th does not count
    expect(byId["benefics-in-kendras"].bodies).toEqual(["jupiter", "venus"]); // waning Moon and Mercury with the Sun are not benefic
    expect(byId["exalted-in-navamsa"].bodies).toEqual(["jupiter"]);
  });

  it("reports none when nothing qualifies", () => {
    // Lagna 5 Aries (2nd navamsa), Moon 20 Gemini (3rd), Sun Virgo (6th), Jupiter Scorpio (8th),
    // Mercury and Venus in Virgo (6th), Mars in Pisces (12th), Saturn in Gemini (3rd).
    const none = { lagna: 5, moon: sign(2, 20), sun: sign(5, 5), jupiter: sign(7, 20), mercury: sign(5, 12), venus: sign(5, 20), mars: sign(11, 10), saturn: sign(2, 5) };
    const r = getBlemishRemovers(none);
    expect(r.present).toEqual([]);
    expect(r.navamsaLord).toBe("venus"); // 5 Aries is the Taurus navamsa
  });

  it("requires the lagna and the seven grahas", () => {
    expect(() => getBlemishRemovers({ lagna: 1 })).toThrow();
  });
});

describe("panchanga lords' dignity", () => {
  const lons = { sun: 100, moon: 315, mercury: 110, jupiter: 92, venus: 200, mars: 280, saturn: 30, rahu: 45, ketu: 225 };

  it("gives rasi and navamsa dignity and the relationship to each sign's lord", () => {
    const r = getPanchangaLordsDignity({ vara: "mars", tithi: "venus", nakshatra: "rahu", yoga: "sun", karana: null }, lons);
    expect(r.map((x) => x.limb)).toEqual(["vara", "tithi", "nakshatra", "yoga", "karana"]);
    const [vara, tithi, nakshatra, yoga, karana] = r;
    // Mars 10 Capricorn: exalted; Saturn's sign, Mars neutral to Saturn by nature, Saturn 5th from Mars (temporal enemy).
    expect(vara.rasi).toMatchObject({ sign: "Capricorn", dignity: "exalted", signLord: "saturn", relationshipToSignLord: "enemy" });
    expect(vara.navamsa).toMatchObject({ sign: "Aries", dignity: "own", relationshipToSignLord: null });
    // Venus 20 Libra: own sign (past its mulatrikona range).
    expect(tithi.rasi).toMatchObject({ sign: "Libra", dignity: "own", relationshipToSignLord: null });
    expect(nakshatra).toMatchObject({ lord: "rahu", rasi: { sign: "Taurus", dignity: null, relationshipToSignLord: null } });
    // Sun 10 Cancer: no dignity in the rasi; Libra navamsa: debilitated.
    expect(yoga.rasi).toMatchObject({ sign: "Cancer", dignity: null, signLord: "moon" });
    expect(yoga.navamsa).toMatchObject({ sign: "Libra", dignity: "debilitated", signLord: "venus", relationshipToSignLord: "neutral" }); // enemy by nature, temporal friend (4th)
    expect(karana).toEqual({ limb: "karana", lord: null, rasi: null, navamsa: null });
  });

  it("rejects unknown lords and missing longitudes", () => {
    expect(() => getPanchangaLordsDignity({ vara: "pluto" as never, tithi: null, nakshatra: null, yoga: null, karana: null }, lons)).toThrow();
    const { rahu: _r, ...noNodes } = lons;
    expect(() => getPanchangaLordsDignity({ vara: null, tithi: null, nakshatra: "rahu", yoga: null, karana: null }, noNodes)).toThrow();
  });
});

describe("getMuhurtaChecks", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => {
    closeSwissEph();
  });

  const place = { latitude: 23.1765, longitude: 75.7885, timeZoneSettings: { timeZone: "Asia/Kolkata" } };
  const date = new Date("2026-11-25T06:30:00Z");

  it("runs every check on the chart of the moment", () => {
    const r = getMuhurtaChecks({ date, ...place });
    expect(r.frame).toBe("tropical");
    expect(Object.keys(r.longitudes).sort()).toEqual(["jupiter", "ketu", "lagna", "mars", "mercury", "moon", "rahu", "saturn", "sun", "venus"]);
    expect(r.mrityuBhaga).toEqual(getMrityuBhagas(r.longitudes));
    expect(r.bandhana).toEqual(getBandhanaYoga(r.longitudes));
    expect(r.blemishRemovers).toEqual(getBlemishRemovers(r.longitudes));
    const panchanga = getPanchanga({ date, ...place });
    if (!panchanga.available) throw new Error("expected a panchanga");
    const lords = r.panchangaLords!.lords;
    expect(lords.map((l) => l.lord)).toEqual([
      panchanga.vara.lord.toLowerCase(),
      panchanga.tithi.atDate.lord,
      panchanga.nakshatra.atDate.lord,
      panchanga.yoga.atDate.lord,
      panchanga.karana.atDate.lord,
    ]);
    expect(lords[0].lord).toBe("mercury"); // a Wednesday
  });

  it("uses Lahiri signs when asked, about 24 degrees behind the tropical ones", () => {
    const tropical = getMuhurtaChecks({ date, ...place });
    const lahiri = getMuhurtaChecks({ date, ...place, frame: "lahiri" });
    const diff = (((tropical.longitudes.sun - lahiri.longitudes.sun) % 360) + 360) % 360;
    expect(diff).toBeGreaterThan(23.5);
    expect(diff).toBeLessThan(24.5);
    expect(lahiri.frame).toBe("lahiri");
  });

  it("reads the vara lord at Yamakoti when asked", () => {
    // 2026-11-25 20:00 UTC is after the Yamakoti sunrise of the 26th (Thursday) but before the Ujjain one.
    const late = new Date("2026-11-25T20:00:00Z");
    const local = getMuhurtaChecks({ date: late, ...place });
    const yamakoti = getMuhurtaChecks({ date: late, ...place, varaBasis: "yamakoti" });
    expect(local.panchangaLords!.lords[0].lord).toBe("mercury");
    expect(yamakoti.panchangaLords!.lords[0].lord).toBe("jupiter");
  });

  it("returns no panchanga lords where the Sun does not rise or set", () => {
    const polar = getMuhurtaChecks({ date: new Date("2026-06-21T12:00:00Z"), latitude: 80, longitude: 15 });
    expect(polar.panchangaLords).toBeNull();
    expect(polar.mrityuBhaga.points).toHaveLength(10);
  });

  it("rejects unknown options", () => {
    expect(() => getMuhurtaChecks({ date, ...place, frame: "dhruva" as never })).toThrow();
    expect(() => getMuhurtaChecks({ date, ...place, varaBasis: "ujjain" as never })).toThrow();
  });
});
