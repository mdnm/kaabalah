import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HouseSystem } from "../../../wasm/src/swisseph";
import { calculateHousePosition, calculateHousesAtJulianDay, closeSwissEph, getSwissEph } from "../swisseph";
import { julianDayOf, trueObliquity } from "./bodies";
import {
  DASHA_LORD_METHOD,
  YOGINI_PLANETS,
  getHousePlacement,
  readDashaChain,
  readDashaStart,
  readDashaLord,
  relateDashaLords,
  type DashaLordFacts,
  type ReadoutBody,
} from "./dasha-lord";
import { getDashaLordFacts, getDashaLordReadouts } from "./dasha-lord-chart";
import { getPrimeVerticalConditions } from "./prime-vertical";
import { getMuddaDasha } from "./mudda-chart";
import type { MuddaFirstPeriod } from "./mudda";
import { GRAHAS, type Graha } from "./relationships";

// Sign indices: Aries 0 ... Pisces 11. Invented placements, not anyone's chart.
type Signs = Record<ReadoutBody | "lagna", number>;
const baseSigns: Signs = { sun: 0, moon: 3, mars: 9, mercury: 11, jupiter: 3, venus: 1, saturn: 10, rahu: 4, ketu: 10, lagna: 0 };
type FactsOverride = Partial<Omit<DashaLordFacts, "signs" | "degrees" | "retrograde">> & {
  signs?: Partial<Signs>;
  degrees?: Partial<Record<ReadoutBody, number>>;
  retrograde?: Partial<Record<Graha, boolean>>;
};
const facts = (over: FactsOverride = {}): DashaLordFacts => ({
  ...over,
  signs: { ...baseSigns, ...over.signs },
  degrees: { sun: 15, moon: 15, mars: 15, mercury: 15, jupiter: 15, venus: 15, saturn: 15, rahu: 15, ketu: 15, ...over.degrees },
  cuspSigns: over.cuspSigns,
  moonWaxing: over.moonWaxing ?? true,
  retrograde: { sun: false, moon: false, mars: false, mercury: false, jupiter: false, venus: false, saturn: false, ...over.retrograde },
  primeVertical: over.primeVertical,
});
const sources = (r: ReturnType<typeof readDashaLord>, source: string) => r.agenda.filter((a) => a.source === source).map((a) => a.house);

describe("getHousePlacement", () => {
  it("classes the houses", () => {
    expect(getHousePlacement(1)).toEqual({ house: 1, qualities: ["angle", "trine"], fortunate: true });
    expect(getHousePlacement(10).fortunate).toBe(true);
    expect(getHousePlacement(8).qualities).toEqual(["dusthana"]);
    expect(getHousePlacement(11).qualities).toEqual(["effort"]);
    expect(getHousePlacement(2)).toEqual({ house: 2, qualities: ["effort"], fortunate: false });
  });
});

describe("getPrimeVerticalConditions", () => {
  const zero = Object.fromEntries(GRAHAS.map((g) => [g, 0])) as Record<Graha, number>;
  const noRetro = Object.fromEntries(GRAHAS.map((g) => [g, false])) as Record<Graha, boolean>;
  const pv = (over: Partial<Record<Graha, number>>) => ({ sun: 100, moon: 300, mars: 200, mercury: 250, jupiter: 20, venus: 330, saturn: 60, ...over });

  it("measures combustion on the prime vertical and across 0/360", () => {
    const r = getPrimeVerticalConditions({ primeVertical: pv({ sun: 355, jupiter: 5 }), declinations: zero, retrograde: noRetro });
    expect(r.nashta.jupiter).toMatchObject({ orb: 11, withinOrb: true, nashta: true });
    expect(r.nashta.jupiter.separation).toBeCloseTo(10, 9);
    expect(r.nashta.saturn.nashta).toBe(false);
  });

  it("does not make retrograde Mercury or Venus Nashta", () => {
    const r = getPrimeVerticalConditions({
      primeVertical: pv({ mercury: 105, venus: 95 }),
      declinations: zero,
      retrograde: { ...noRetro, mercury: true },
    });
    expect(r.nashta.mercury).toMatchObject({ withinOrb: true, exempt: true, nashta: false });
    expect(r.nashta.venus).toMatchObject({ withinOrb: true, exempt: false, nashta: true });
  });

  it("finds wars within a degree: Venus always wins, otherwise the northern declination without magnitudes", () => {
    const decl = { ...zero, mars: 10, saturn: 12, venus: -20, jupiter: 5 };
    const r = getPrimeVerticalConditions({ primeVertical: pv({ mars: 200, saturn: 200.6, venus: 20.5 }), declinations: decl, retrograde: noRetro });
    expect(r.wars).toHaveLength(2);
    const ms = r.wars.find((w) => w.bodies.includes("mars"))!;
    expect(ms).toMatchObject({ winner: "saturn", loser: "mars", rule: "north" });
    const vj = r.wars.find((w) => w.bodies.includes("venus"))!;
    expect(vj).toMatchObject({ winner: "venus", loser: "jupiter", rule: "venus" });
    // The Sun and the Moon never fight.
    const none = getPrimeVerticalConditions({ primeVertical: pv({ moon: 200, sun: 200.2, mars: 50 }), declinations: zero, retrograde: noRetro });
    expect(none.wars).toEqual([]);
  });
});

describe("readDashaLord", () => {
  it("collects rulership, bhavat bhavam and karaka agendas from the lagna", () => {
    // Aries lagna: Jupiter rules Sagittarius (9th) and Pisces (12th).
    const r = readDashaLord(facts(), "jupiter");
    expect(r.rules).toEqual([9, 12]);
    expect(sources(r, "rules-rasi")).toEqual([9, 12]);
    // The 5th from the 5th and the 11th from the 11th are the 9th.
    expect(sources(r, "bhavat-bhavam-rasi")).toEqual(expect.arrayContaining([5, 11]));
    expect(r.naturalKaraka).toEqual([5, 7, 11]);
    expect(r.placement.house).toBe(4);
    expect(r.influence).toBe("manifesting");
    expect(r.agendaHouses).toEqual([...new Set(r.agenda.map((a) => a.house))].sort((a, b) => a - b));
    expect(r.coreHouses.every((h) => r.agendaHouses.includes(h))).toBe(true);
  });

  it("adds the cusp agenda only when cusps are given", () => {
    const cuspSigns = [0, 1, 2, 3, 4, 5, 6, 7, 8, 8, 10, 11];
    const r = readDashaLord(facts({ cuspSigns }), "jupiter");
    expect(r.rulesCusps).toEqual([9, 10, 12]);
    expect(sources(r, "rules-cusp")).toEqual([9, 10, 12]);
    expect(readDashaLord(facts(), "jupiter").rulesCusps).toEqual([]);
  });

  it("carries the agendas of the bodies it disposes", () => {
    // Moon and Jupiter in Cancer: the Moon disposes Jupiter.
    const r = readDashaLord(facts(), "moon");
    const viaJupiter = r.agenda.filter((a) => a.source === "dispositor" && a.via === "jupiter");
    expect(viaJupiter.map((a) => a.house)).toEqual(expect.arrayContaining([9, 12]));
    expect(viaJupiter.every((a) => a.viaSource !== undefined)).toBe(true);
  });

  it("reads Rahu and Ketu by cusp, rasi and the bodies joined", () => {
    const cuspSigns = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const ketu = readDashaLord(facts({ cuspSigns }), "ketu");
    expect(ketu.condition).toBeNull();
    expect(ketu.rules).toEqual([]);
    expect(sources(ketu, "node-cusp")).toEqual([11]);
    expect(sources(ketu, "node-rasi")).toEqual([11]);
    // Saturn shares Ketu's sign (Aquarius) and rules the 10th and 11th.
    expect(ketu.agenda.filter((a) => a.source === "node-joined" && a.via === "saturn").map((a) => a.house)).toEqual(expect.arrayContaining([10, 11]));
    expect(ketu.influence).toBe("stress");
    expect(readDashaLord(facts(), "rahu").influence).toBe("separating");
  });

  it("uses sign aspects by default and graha drishti on request", () => {
    // Saturn in Aquarius (fixed): sign aspects reach Aries, Cancer and Libra; graha drishti the 3rd, 7th, 10th.
    const rasi = readDashaLord(facts(), "saturn");
    expect(rasi.influences.map((i) => i.signIndex).sort((a, b) => a - b)).toEqual([0, 3, 6, 10]);
    const graha = readDashaLord(facts(), "saturn", { aspects: "graha" });
    expect(graha.influences.map((i) => i.signIndex).sort((a, b) => a - b)).toEqual([0, 4, 7, 10]);
    expect(() => readDashaLord(facts(), "saturn", { aspects: "sputa" as "rasi" })).toThrow();
    expect(() => readDashaLord(facts(), "pluto" as ReadoutBody)).toThrow();
  });

  it("weighs Subha influence by dignity and leaves the waning Moon out", () => {
    // Mars (Aries lagna) rules the 1st and 8th. By graha drishti Jupiter in Cancer aspects Scorpio (its 5th).
    const r = readDashaLord(facts(), "mars", { aspects: "graha" });
    const scorpio = r.rasis.find((x) => x.house === 8)!;
    const jup = scorpio.subha.find((s) => s.body === "jupiter")!;
    expect(jup).toMatchObject({ dignity: "exalted", weight: 1, share: 1, benefit: 1, lowPoint: false });
    // The Moon in Taurus aspects Scorpio by the 7th.
    const waxing = readDashaLord(facts({ signs: { moon: 1 } }), "mars", { aspects: "graha" });
    const waning = readDashaLord(facts({ signs: { moon: 1 }, moonWaxing: false }), "mars", { aspects: "graha" });
    expect(waxing.rasis.find((x) => x.house === 8)!.subha.some((s) => s.body === "moon")).toBe(true);
    expect(waning.rasis.find((x) => x.house === 8)!.subha.some((s) => s.body === "moon")).toBe(false);
    for (const rasi of r.rasis) expect(rasi.subhaBenefit).toBeCloseTo(rasi.subha.reduce((s, x) => s + x.benefit, 0), 12);
  });

  it("flags the welfaring and losing conditions", () => {
    // Mars in Capricorn (exalted) at 15 degrees: Yuva, Jagrat, 10th from an Aries lagna.
    const good = readDashaLord(facts(), "mars");
    expect(good.condition).toMatchObject({ dignity: "exalted", jagradadi: "jagrat", inTenth: true });
    expect(good.welfaring).toEqual(expect.arrayContaining(["yuva", "jagrat", "in-tenth"]));
    // Mars in Cancer (debilitated) at 2 degrees of an even sign: Mrita, Sushupti, joined with Jupiter (lord of the 12th).
    const bad = readDashaLord(facts({ signs: { mars: 3 }, degrees: { mars: 2 } }), "mars");
    expect(bad.condition).toMatchObject({ dignity: "debilitated", jagradadi: "sushupti", baladi: { state: "mrita" } });
    expect(bad.condition!.trikLordsJoined).toEqual([{ body: "jupiter", houses: [12] }]);
    expect(bad.lost).toEqual(expect.arrayContaining(["sushupti", "mrita", "joined-trik-lord"]));
    expect(bad.condition!.neechaBhanga).not.toBeNull();
    expect(bad.condition!.primeVerticalComputed).toBe(false);
    expect(bad.condition!.nashta).toBeNull();
  });

  it("marks Nashta and Piidita from the prime-vertical facts", () => {
    const pvFacts = {
      nashta: Object.fromEntries(GRAHAS.filter((g) => g !== "sun").map((g) => [g, { separation: 50, orb: 10, withinOrb: false, exempt: false, nashta: g === "saturn" }])),
      wars: [{ bodies: ["mars", "saturn"], separation: 0.5, winner: "mars", loser: "saturn", rule: "north" }],
    } as unknown as DashaLordFacts["primeVertical"];
    const saturn = readDashaLord(facts({ primeVertical: pvFacts }), "saturn");
    expect(saturn.lost).toEqual(expect.arrayContaining(["nashta", "piidita"]));
    expect(readDashaLord(facts({ primeVertical: pvFacts }), "mars").condition!.warWon?.loser).toBe("saturn");
  });

  it("finds a sign exchange", () => {
    // Mars in Capricorn and Saturn in Aries exchange signs.
    const r = readDashaLord(facts({ signs: { saturn: 0 } }), "mars");
    expect(r.condition!.parivartana).toBe("saturn");
    expect(readDashaLord(facts(), "mars").condition!.parivartana).toBeNull();
  });

  it("times the effects by drekkana, reversed when retrograde and for the nodes", () => {
    expect(readDashaLord(facts({ degrees: { venus: 3 } }), "venus").effectsTiming).toBe("beginning");
    expect(readDashaLord(facts({ degrees: { venus: 3 }, retrograde: { venus: true } }), "venus").effectsTiming).toBe("end");
    expect(readDashaLord(facts({ degrees: { venus: 15 } }), "venus").effectsTiming).toBe("middle");
    expect(readDashaLord(facts({ degrees: { rahu: 25 } }), "rahu").effectsTiming).toBe("beginning");
  });
});

describe("readDashaLord: karakas, separators, cusps", () => {
  it("counts the matter's house and its bhavat bhavam from the chara karaka of that matter", () => {
    // DK Saturn in Aquarius (index 10): the 7th from it is Leo (Sun), the 1st (bhavat bhavam of the 7th) Aquarius (Saturn).
    const f = facts({ charaKarakas: { DK: "saturn", MK: "venus" } });
    const sun = readDashaLord(f, "sun");
    expect(sun.agenda).toContainEqual({ house: 7, source: "from-karaka", via: "saturn", role: "DK" });
    const saturn = readDashaLord(f, "saturn");
    expect(saturn.charaKaraka).toEqual(["DK"]);
    expect(saturn.agenda).toContainEqual({ house: 7, source: "chara-karaka", role: "DK" });
    expect(saturn.agenda).toContainEqual({ house: 7, source: "bhavat-bhavam-from-karaka", via: "saturn", role: "DK" });
    // With seven karakas the MK is also the PuK (the 5th).
    expect(readDashaLord(f, "venus").charaKaraka).toEqual(["MK", "PuK"]);
  });

  it("includes Rahu joining or casting a sign aspect on the ruled sign", () => {
    for (const [rahu, relation] of [[1, "joins"], [9, "aspects"]] as const) {
      const result = readDashaLord(facts({ signs: { rahu, ketu: (rahu + 6) % 12 } }), "venus");
      expect(result.rasis.find(x => x.signIndex === 1)?.separating).toContainEqual({ body: "rahu", relation, reason: "rahu" });
    }
  });

  it("reports the Sun, Saturn and the 12th lord from a rasi as separating it", () => {
    // Venus (Aries lagna) rules Taurus (2nd): the 12th from Taurus is Aries (Mars, in Capricorn, which aspects Taurus by sign).
    const r = readDashaLord(facts(), "venus");
    const taurus = r.rasis.find((x) => x.signIndex === 1)!;
    expect(taurus.separating).toContainEqual({ body: "mars", relation: "aspects", reason: "twelfth-lord" });
    expect(taurus.separating.every((s) => s.body !== "venus")).toBe(true);
  });

  it("gives the waning Moon inner growth and the nodes no graha drishti", () => {
    expect(readDashaLord(facts({ moonWaxing: false }), "moon").influence).toBe("inner-growth");
    expect(readDashaLord(facts(), "moon").influence).toBe("growth");
    const rahu = readDashaLord(facts(), "rahu", { aspects: "graha" });
    expect(rahu.influences.map((i) => i.relation)).toEqual(["joins"]);
    expect(readDashaLord(facts(), "rahu").influences.length).toBeGreaterThan(1);
  });

  it("takes the temporary relationships from the rasi chart", () => {
    // Saturn toward Mars (lord of Aries): natural enemy; temporary friend when Mars is 2nd-4th or 10th-12th from Saturn.
    const inVarga = facts({ signs: { saturn: 0 } });
    expect(readDashaLord(inVarga, "saturn").condition!.dignity).toBe("debilitated");
    const signs = { ...baseSigns, venus: 0 };
    const venusInRasi = readDashaLord(facts({ signs: { venus: 0 }, rasiSigns: { sun: 0, moon: 3, mars: 9, mercury: 11, jupiter: 3, venus: 5, saturn: 10 } }), "venus");
    const venusSame = readDashaLord(facts({ signs }), "venus");
    expect(venusInRasi.condition!.dignity).not.toBe(venusSame.condition!.dignity);
  });

  it("reads the cusps it rules by exact aspect", () => {
    const cuspSigns = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    const cuspLongitudes = cuspSigns.map((s) => s * 30 + 10);
    const rasiLongitudes = { sun: 15, moon: 105, mars: 285, mercury: 345, jupiter: 100, venus: 45, saturn: 315 };
    const r = readDashaLord(facts({ cuspSigns, cuspLongitudes, rasiLongitudes }), "mars");
    expect(r.bhavas.map((b) => b.house)).toEqual([1, 8]);
    const first = r.bhavas[0];
    // Mars at 285 aspects the cusp at 10 (an angle of 85 degrees, its 4th-house aspect).
    expect(first.lord.virupas).toBeGreaterThan(0);
    for (const b of r.bhavas) {
      for (const a of b.subha) expect(a.benefit).toBeCloseTo(((a.joins ? 60 : a.virupas) / 60) * a.weight * a.share, 12);
    }
    expect(readDashaLord(facts({ cuspSigns }), "mars").bhavas).toEqual([]);
  });
});

describe("readDashaLord: degree dignity and the lagna as a karaka", () => {
  it("debilitates the Moon only in the first 3 degrees of Scorpio", () => {
    const early = readDashaLord(facts({ signs: { moon: 7 }, degrees: { moon: 2 } }), "moon");
    expect(early.condition).toMatchObject({ dignity: "debilitated", jagradadi: "sushupti" });
    const later = readDashaLord(facts({ signs: { moon: 7 }, degrees: { moon: 15 } }), "moon");
    expect(later.condition!.dignity).not.toBe("debilitated");
    // Mars, the lord of Scorpio, is the Moon's natural friend.
    expect(later.condition!.jagradadi).toBe("svapna");
    expect(later.condition!.neechaBhanga).toBeNull();
  });

  it("counts a role held by the lagna from the lagna", () => {
    // DK the lagna (Aries): the 7th from it is Libra, ruled by Venus.
    const r = readDashaLord(facts({ charaKarakas: { DK: "lagna" } }), "venus");
    expect(r.agenda).toContainEqual({ house: 7, source: "from-karaka", via: "lagna", role: "DK" });
  });
});

describe("readDashaStart", () => {
  const transitSigns = { ...baseSigns } as Record<ReadoutBody, number>;
  const transitDegrees = Object.fromEntries(Object.keys(transitSigns).map((k) => [k, 15])) as Record<ReadoutBody, number>;

  it("weighs the lord's opening transit by BPHS 47.5-6 and names the focus", () => {
    // Saturn transiting Libra (its exaltation), the 7th from an Aries lagna; natal 7th cusp in Libra.
    const r = readDashaStart({ lord: "saturn", transitSigns: { ...transitSigns, saturn: 6 }, transitDegrees, natalLagnaSign: 0, natalCuspSigns: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] });
    expect(r.placement.house).toBe(7);
    expect(r.favourable).toEqual(expect.arrayContaining(["exalted", "angle"]));
    expect(r.unfavourable).toEqual([]);
    expect(r.focusHouses).toEqual([7]);
    expect(r.keySubLord).toBe("venus");
    // Capricorn is the 6th from a Leo lagna, and Jupiter's debilitation.
    const bad = readDashaStart({ lord: "jupiter", transitSigns: { ...transitSigns, jupiter: 9 }, transitDegrees, natalLagnaSign: 4 });
    expect(bad.unfavourable).toEqual(expect.arrayContaining(["dusthana", "debilitated"]));
    expect(readDashaStart({ lord: "rahu", transitSigns, transitDegrees, natalLagnaSign: 4 }).favourable).toContain("in-lagna");
  });

  it("classifies Mercury beside the Moon from the Sun's longitude though the Sun is spared", () => {
    // Jupiter, Mercury and the Moon in Leo. Sun in Sagittarius puts the Moon 120 degrees behind it: waning.
    const base = { ...transitSigns, jupiter: 4, mercury: 4, moon: 4, rahu: 2, ketu: 8 };
    const waning = readDashaStart({ lord: "jupiter", transitSigns: { ...base, sun: 8 }, transitDegrees, natalLagnaSign: 0 });
    expect(waning.joined).toEqual(expect.arrayContaining([{ body: "mercury", nature: "malefic" }]));
    // Sun in Aries: the Moon is waxing, so Mercury is benefic.
    const waxing = readDashaStart({ lord: "jupiter", transitSigns: { ...base, sun: 0 }, transitDegrees, natalLagnaSign: 0 });
    expect(waxing.joined).toEqual(expect.arrayContaining([{ body: "mercury", nature: "benefic" }]));
  });

  it("reads natural friendship, the key sub-lord's position, company, nodes through their lord and the mixed houses", () => {
    // Jupiter in Leo: the Sun is its natural friend whatever the temporary relation.
    const signs = { ...transitSigns, jupiter: 4, sun: 0, saturn: 4, venus: 6, moon: 0, rahu: 2, ketu: 8 };
    const j = readDashaStart({ lord: "jupiter", transitSigns: signs, transitDegrees, natalLagnaSign: 0, natalSigns: { jupiter: 4, moon: 4, venus: 1 } });
    expect(j.dignity).toBe("friend");
    expect(j.favourable).toContain("friend");
    // Saturn joins it: a malefic.
    expect(j.joined).toEqual([{ body: "saturn", nature: "malefic" }]);
    expect(j.unfavourable).toContain("with-malefic");
    // The key sub-lord is the Sun, exalted in Aries in the 1st.
    expect(j.keySub).toMatchObject({ body: "sun", signIndex: 0, dignity: "exalted" });
    expect(j.keySub.placement.house).toBe(1);
    expect(j.inNatalSign).toBe(true);
    expect(j.natalJoined).toEqual(["moon"]);
    expect(j.natalKeySubLord).toBe("sun");
    expect(j.prominent).toBe(false);
    // The 11th is a mixed start.
    expect(readDashaStart({ lord: "venus", transitSigns: { ...signs, venus: 10 }, transitDegrees, natalLagnaSign: 0 }).mixed).toEqual(["mixed-house"]);
    // Rahu in Scorpio takes Mars's dignity (Mars in Capricorn: exalted), and stands 11th from a Capricorn Moon.
    const r = readDashaStart({ lord: "rahu", transitSigns: { ...signs, rahu: 7, mars: 9 }, transitDegrees, natalLagnaSign: 1, natalSigns: { moon: 9 } });
    expect(r.dignityVia).toBe("mars");
    expect(r.dignity).toBe("exalted");
    expect(r.upachaya).toEqual({ fromLagna: false, fromMoon: true });
    expect(r.prominent).toBe(true);
  });

  it("maps the yoginis to their planets", () => {
    expect(Object.keys(YOGINI_PLANETS)).toHaveLength(8);
    expect(YOGINI_PLANETS.sankata).toBe("rahu");
  });
});

describe("readDashaChain", () => {
  it("reads each lord from the one above it", () => {
    const f = facts();
    const chain = readDashaChain(f, ["mars", "jupiter", "jupiter"]);
    expect(chain.lords.map((l) => l.lord)).toEqual(["mars", "jupiter", "jupiter"]);
    expect(chain.relations).toHaveLength(2);
    const [mj, jj] = chain.relations;
    // Jupiter in Cancer is the 7th from Mars in Capricorn and rules the 3rd and 12th from there.
    expect(mj.lowerFromUpper.house).toBe(7);
    expect(mj.lowerRulesFromUpper).toEqual([3, 12]);
    expect(mj.lowerOnUpper.influence).toBe("manifesting");
    expect(mj.sameLord).toBe(false);
    expect(jj).toMatchObject({ sameLord: true, lowerOnUpper: { relation: null }, upperOnLower: { relation: null } });
    for (const h of chain.sharedHouses) expect(chain.lords.every((l) => l.agendaHouses.includes(h))).toBe(true);
    for (const h of chain.sharedCoreHouses) expect(chain.lords.every((l) => l.coreHouses.includes(h))).toBe(true);
    expect(chain.method).toBe(DASHA_LORD_METHOD);
    expect(() => readDashaChain(f, [])).toThrow();
  });

  it("flags a trik lord joined with the other lord", () => {
    // Jupiter (lord of the 12th) and the Moon share Cancer.
    const f = facts();
    const r = relateDashaLords(f, readDashaLord(f, "moon"), readDashaLord(f, "jupiter"));
    expect(r).toMatchObject({ lowerTrikLordJoinsUpper: true, upperTrikLordJoinsLower: false });
  });
});

describe("dasha-lord ephemeris facts", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  const birth = new Date("1990-06-15T08:30:00Z");
  const place = { latitude: 40, longitude: -3.7 };

  it("binds swe_house_pos: the ascendant is Campanus position 1 and the MC position 10", () => {
    const jd = julianDayOf(birth);
    const h = calculateHousesAtJulianDay(jd, place.latitude, place.longitude, HouseSystem.CAMPANUS);
    const eps = trueObliquity(jd, "swiss");
    expect(calculateHousePosition(h.ascmc!.armc, place.latitude, eps, HouseSystem.CAMPANUS, h.ascendant, 0)).toBeCloseTo(1, 6);
    expect(calculateHousePosition(h.ascmc!.armc, place.latitude, eps, HouseSystem.CAMPANUS, h.mc, 0)).toBeCloseTo(10, 6);
  });

  it("gathers signs, cusps and prime-vertical facts", () => {
    const { facts: f, primeVertical } = getDashaLordFacts({ date: birth, ...place });
    expect(f.cuspSigns).toHaveLength(12);
    expect(f.cuspSigns![0]).toBe(f.signs.lagna);
    expect(f.signs.ketu).toBe((f.signs.rahu + 6) % 12);
    for (const g of GRAHAS) expect(primeVertical.primeVertical[g]).toBeGreaterThanOrEqual(0);
    expect(f.primeVertical).toBeDefined();
    expect(getDashaLordFacts({ date: birth, ...place, cusps: "none" }).facts.cuspSigns).toBeUndefined();
    const d9 = getDashaLordFacts({ date: birth, ...place, varga: 9 }).facts;
    expect(d9.primeVertical).toEqual(f.primeVertical);
    expect(() => getDashaLordFacts({ date: birth, ...place, frame: "dhruva" as "tropical" })).toThrow();
  });

  it("reads all nine lords and the chains running on a date", () => {
    const r = getDashaLordReadouts({ date: birth, ...place, on: [new Date("2026-12-09T12:00:00Z")], depth: 3, mudda: true, chain: ["saturn", "mercury"] });
    expect(Object.keys(r.lords).sort()).toEqual(["jupiter", "ketu", "mars", "mercury", "moon", "rahu", "saturn", "sun", "venus"]);
    expect(r.chain!.lords.map((l) => l.lord)).toEqual(["saturn", "mercury"]);
    const vim = r.chainsOn!.find((c) => c.system === "vimshottari")!;
    expect(vim.periods).toHaveLength(3);
    expect(vim.readout.lords.map((l) => l.lord)).toEqual(vim.periods.map((p) => p.lord));
    expect(r.chainsOn!.some((c) => c.system === "mudda")).toBe(true);
    expect(getDashaLordReadouts({ date: birth, ...place, chain: ["mangala" as ReadoutBody] }).chain!.lords[0].lord).toBe("moon");
    expect(() => getDashaLordReadouts({ date: birth, ...place, chain: ["pluto" as ReadoutBody] })).toThrow();
    const yogini = r.chainsOn!.find((c) => c.system === "yogini")!;
    expect(yogini.lords).toEqual(yogini.periods.map((p) => YOGINI_PLANETS[p.lord]));
    for (const c of r.chainsOn!) expect(c.starts.map((s) => s.lord)).toEqual(c.lords);
    expect(r.facts.charaKarakas.AK).toBeDefined();
    expect(Object.keys(r.facts.charaKarakas)).toHaveLength(7);
    const eight = getDashaLordFacts({ date: birth, ...place, karakaScheme: 8 }).charaKarakas;
    expect(Object.keys(eight).sort()).toEqual(["AK", "AmK", "BK", "DK", "GK", "MK", "PiK", "PuK"]);
    expect(Object.values(eight)).toContain("lagna");
  });

  it("casts the Mudda chain with the first-period rule asked for", () => {
    const on = [new Date("2026-12-09T12:00:00Z")];
    const mahaOn = (firstPeriod: MuddaFirstPeriod) => {
      const r = getDashaLordReadouts({ date: birth, ...place, on, depth: 1, mudda: true, yogini: false, muddaFirstPeriod: firstPeriod });
      expect(r.muddaFirstPeriod).toBe(firstPeriod);
      const mudda = r.chainsOn!.find((c) => c.system === "mudda")!;
      expect(mudda.starts[0].lord).toBe(mudda.lords[0]);
      return mudda.periods[0];
    };
    for (const firstPeriod of ["balance", "full"] as const) {
      const maha = mahaOn(firstPeriod);
      const year = getMuddaDasha({ birth, ...place, completedYears: 36, firstPeriod, depth: 1 });
      const same = year.periods.find((p) => p.start.getTime() <= on[0].getTime() && on[0].getTime() < p.end.getTime())!;
      expect(maha.lord).toBe(same.lord);
      expect(maha.start.getTime()).toBe(same.start.getTime());
    }
    expect(getDashaLordReadouts({ date: birth, ...place, on, depth: 1, mudda: true }).muddaFirstPeriod).toBe("balance");
    expect(getDashaLordReadouts({ date: birth, ...place, on, depth: 1 }).muddaFirstPeriod).toBeUndefined();
  });
});
