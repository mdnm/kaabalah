import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import { GRAHAS, type Graha } from "./relationships";
import { getHora } from "./hora";
import {
  NAISARGIKA_BALA,
  SHAD_BALA_REQUIRED,
  calculateIshtaKashta,
  calculateShadBala,
  getAbdaMasaLords,
  getCheshtaKendra,
  getInferiorSighrocca,
  getShadBala,
  meanLongitudes,
  type ShadBalaFacts,
} from "./shadbala";

const HOUR = 3_600_000;
const sunrise = new Date("2026-03-21T06:00:00Z");

/** Synthetic facts: a 12-hour day, sunrise 06:00 UTC on a Saturday at longitude 0. */
function facts(longitudes: Partial<Record<Graha, number>>, extra: Partial<ShadBalaFacts> = {}): ShadBalaFacts {
  const lons = { sun: 0, moon: 90, mars: 200, mercury: 20, jupiter: 120, venus: 330, saturn: 260, ...longitudes } as Record<Graha, number>;
  return {
    julianDayUt: 2461120.75,
    longitudes: lons,
    tropicalLongitudes: lons,
    // With the ascendant at 0 and the MC at 270 the prime vertical is taken equal to the longitudes.
    primeVertical: lons,
    ascendant: 0,
    midheaven: 270,
    obliquity: 23.44,
    sunrise,
    sunset: new Date(sunrise.getTime() + 12 * HOUR),
    nextSunrise: new Date(sunrise.getTime() + 24 * HOUR),
    weekday: 6,
    geoLongitude: 0,
    ...extra,
  };
}

/** The synthetic facts carry no Yamakoti vara, so these tests read the local day (the default needs the Yamakoti facts). */
const calcLocal: typeof calculateShadBala = (f, d, o = {}) => calculateShadBala(f, d, { varaBasis: "local", ...o });

describe("Shad Bala components", () => {
  it("gives 60 uchcha bala at the exaltation point and 0 at debilitation", () => {
    expect(calcLocal(facts({ sun: 10 })).planets.sun.sthana.uchcha).toBeCloseTo(60, 9);
    expect(calcLocal(facts({ sun: 190 })).planets.sun.sthana.uchcha).toBeCloseTo(0, 9);
    expect(calcLocal(facts({ saturn: 110 })).planets.saturn.sthana.uchcha).toBeCloseTo(30, 9);
  });

  it("scores the seven vargas: mulatrikona 45 in each, by the degree inside the varga sign, own sign 30", () => {
    // Sun at 9 Leo: Leo 9 in the D1, Leo 18 in the D2 (both mulatrikona) and Leo 27 in the D3 (own sign).
    const sun = calcLocal(facts({ sun: 129 })).planets.sun.sthana;
    expect(sun.saptavargajaByVarga.D1).toBe(45);
    expect(sun.saptavargajaByVarga.D2).toBe(45);
    expect(sun.saptavargajaByVarga.D3).toBe(30);
    expect(Object.keys(sun.saptavargajaByVarga)).toEqual(["D1", "D2", "D3", "D7", "D9", "D12", "D30"]);
  });

  it("keeps the exceptions of the default saptavargaja table, and drops them with exceptions false", () => {
    const d1 = (planet: Graha, lons: Partial<Record<Graha, number>>, exceptions?: boolean) =>
      calcLocal(facts(lons), undefined, { exceptions }).planets[planet].sthana.saptavargajaByVarga.D1;
    // Moon at 1 Taurus: 45 by the table; otherwise the sign lord (Venus, neutral, in the 11th: friend).
    expect([d1("moon", { moon: 31 }), d1("moon", { moon: 31 }, false)]).toEqual([45, 15]);
    // Mercury in Virgo at 5, 17 and 25 degrees: the D1.
    expect([155, 167, 175].map((mercury) => d1("mercury", { mercury }))).toEqual([45, 0, 30]);
    expect([155, 167, 175].map((mercury) => d1("mercury", { mercury }, false))).toEqual([30, 45, 30]);
    // Mercury in Virgo past 20 degrees in another varga: 28.8 Virgo is Virgo 21.6 in the D7 (7 x 28.8 = 201.6).
    const d7 = (exceptions: boolean) => calcLocal(facts({ mercury: 178.8 }), undefined, { exceptions }).planets.mercury.sthana.saptavargajaByVarga.D7;
    expect([d7(true), d7(false)]).toEqual([0, 30]);
    // Venus in Pisces with Jupiter in the 5th (temporal enemy): great enemy instead of enemy.
    expect([d1("venus", { venus: 335 }), d1("venus", { venus: 335 }, false)]).toEqual([2, 4]);
    // The Sun in Sagittarius with Jupiter in the 2nd is with a great friend, but neutral while Venus is in Scorpio.
    expect([d1("sun", { sun: 250, jupiter: 280, venus: 235 }), d1("sun", { sun: 250, jupiter: 280, venus: 235 }, false)]).toEqual([10, 20]);
    expect(d1("sun", { sun: 250, jupiter: 280, venus: 205 })).toBe(20);
  });

  it("reads the D2 as the sign and its 7th by default and as Leo and Cancer with d2 parasari", () => {
    // Sun at 20 Leo, second half: Aquarius (Saturn, natural enemy, 7th from Leo: enemy) by default; Cancer (Moon, friend, 12th: friend) in the Parasari hora.
    const byDefault = calcLocal(facts({ sun: 140 })).planets.sun.sthana.saptavargajaByVarga;
    const parasari = calcLocal(facts({ sun: 140 }), undefined, { d2: "parasari" }).planets.sun.sthana.saptavargajaByVarga;
    expect(byDefault.D2).toBe(2);
    expect(parasari.D2).toBe(20);
    expect(byDefault.D3).toBe(parasari.D3);
    expect(() => calcLocal(facts({}), undefined, { d2: "bad" as never })).toThrow(/d2/);
  });

  it("echoes the resolved d2 and mercury rules and validates the mercury rule", () => {
    expect(calcLocal(facts({}))).toMatchObject({ d2: "opposite", mercury: "benefic", houses: "prime-vertical", drekkana: "male-neuter-female", exceptions: true });
    expect(calcLocal(facts({}), undefined, { d2: "parasari", mercury: "bphs" })).toMatchObject({ d2: "parasari", mercury: "bphs" });
    expect(() => calcLocal(facts({}), undefined, { mercury: "bad" as never })).toThrow(/mercury/);
  });

  it("validates the houses and drekkana options and needs the prime vertical by default", () => {
    expect(() => calcLocal(facts({}), undefined, { houses: "bad" as never })).toThrow(/houses/);
    expect(() => calcLocal(facts({}), undefined, { drekkana: "bad" as never })).toThrow(/drekkana/);
    expect(() => calcLocal(facts({}, { primeVertical: undefined }))).toThrow(/primeVertical/);
    expect(() => calcLocal(facts({}, { primeVertical: undefined }), undefined, { houses: "ecliptic" })).not.toThrow();
  });

  it("counts Mercury as a benefic in the paksha bala, or by the Mercury rule", () => {
    // Waxing Moon 120 degrees from the Sun (base 40); Mercury alone with Rahu: gentle by majority, cruel by bphs.
    const f = facts({ sun: 0, moon: 120, mercury: 200, mars: 20, jupiter: 100, venus: 330, saturn: 260 }, { nodes: { rahu: 205, ketu: 25 } });
    const cruelCompany = calcLocal(facts({ sun: 0, moon: 120, mercury: 200, mars: 205, saturn: 210 })).planets.mercury;
    expect(cruelCompany.kala.paksha).toBeCloseTo(40, 9);
    const majority = calcLocal(f, undefined, { mercury: "majority" }).planets.mercury;
    const bphs = calcLocal(f, undefined, { mercury: "bphs" }).planets.mercury;
    expect(majority.kala.paksha).toBeCloseTo(40, 9);
    expect(bphs.kala.paksha).toBeCloseTo(20, 9);
  });

  it("applies the odd/even, kendra and drekkana rules", () => {
    const r = calcLocal(facts({ sun: 1, moon: 31, mars: 95 })).planets;
    // Sun at 1 Aries: odd sign and odd navamsa (Aries), first decanate, 1st bhava (345 to 15 degrees).
    expect(r.sun.sthana.ojayugma).toBe(30);
    expect(r.sun.sthana.drekkana).toBe(15);
    expect(r.sun.sthana.kendradi).toBe(60);
    // Moon at 1 Taurus: even sign, navamsa Capricorn (even); 2nd bhava; first decanate (female wants the third).
    expect(r.moon.sthana.ojayugma).toBe(30);
    expect(r.moon.sthana.kendradi).toBe(30);
    expect(r.moon.sthana.drekkana).toBe(0);
    // Mars at 5 Cancer: 4th bhava.
    expect(r.mars.sthana.kendradi).toBe(60);
    // The cusp is in the middle: 20 Aries belongs to the 2nd bhava, but to the 1st house by sign.
    const off = facts({ sun: 20 });
    expect(calcLocal(off).planets.sun.sthana.kendradi).toBe(30);
    expect(calcLocal(off, undefined, { houses: "ecliptic" }).planets.sun.sthana.kendradi).toBe(60);
    // Neuter planets in the second decanate, female in the third; the other order swaps them.
    const lons = { moon: 55, venus: 45, mercury: 15, saturn: 295 };
    const drekkana = (options = {}) => {
      const p = calcLocal(facts(lons), undefined, options).planets;
      return [p.moon, p.venus, p.mercury, p.saturn].map((x) => x.sthana.drekkana);
    };
    expect(drekkana()).toEqual([15, 0, 15, 0]);
    expect(drekkana({ drekkana: "male-female-neuter" })).toEqual([0, 15, 0, 15]);
  });

  it("measures dig bala from each planet's zero point", () => {
    // Ascendant 0, MC 270: Sun and Mars zero at the IC (90), full at the MC.
    const r = calcLocal(facts({ sun: 270, mars: 90, jupiter: 0, saturn: 180 })).planets;
    expect(r.sun.dig).toBeCloseTo(60, 9);
    expect(r.mars.dig).toBeCloseTo(0, 9);
    expect(r.jupiter.dig).toBeCloseTo(60, 9);
    expect(r.saturn.dig).toBeCloseTo(60, 9);
    // The prime vertical decides, not the longitude, unless houses is "ecliptic".
    const f = facts({ sun: 270 });
    const moved = { ...f, primeVertical: { ...f.primeVertical!, sun: 240 } };
    expect(calcLocal(moved).planets.sun.dig).toBeCloseTo(50, 9);
    expect(calcLocal(moved, undefined, { houses: "ecliptic" }).planets.sun.dig).toBeCloseTo(60, 9);
  });

  it("assigns paksha, tribhaga, vara and hora bala", () => {
    // Full Moon at the first hour of the day: Moon and benefics 60, malefics 0.
    const noonish = calcLocal(facts({ sun: 0, moon: 180 }), new Date(sunrise.getTime() + 0.5 * HOUR)).planets;
    expect(noonish.moon.kala.paksha).toBeCloseTo(60, 9);
    expect(noonish.saturn.kala.paksha).toBeCloseTo(0, 9);
    expect(noonish.jupiter.kala.paksha).toBeCloseTo(60, 9);
    // First third of the day: Mercury; Jupiter always.
    expect(noonish.mercury.kala.tribhaga).toBe(60);
    expect(noonish.jupiter.kala.tribhaga).toBe(60);
    expect(noonish.sun.kala.tribhaga).toBe(0);
    // Saturday, first hora: Saturn takes both.
    expect(noonish.saturn.kala.vara).toBe(45);
    expect(noonish.saturn.kala.hora).toBe(60);
    // Second hora goes to Jupiter in Chaldean order.
    const second = calcLocal(facts({}), new Date(sunrise.getTime() + 1.5 * HOUR));
    expect(second.lords.hora).toBe("jupiter");
    // Night thirds: Moon, Venus, Mars.
    const lateNight = calcLocal(facts({}), new Date(sunrise.getTime() + 23 * HOUR)).planets;
    expect(lateNight.mars.kala.tribhaga).toBe(60);
  });

  it("gives diurnal planets full nathonnatha at noon and nocturnal ones at midnight", () => {
    const noon = calcLocal(facts({}), new Date(sunrise.getTime() + 6 * HOUR)).planets;
    expect(noon.sun.kala.nathonnatha).toBeCloseTo(60, 9);
    expect(noon.saturn.kala.nathonnatha).toBeCloseTo(0, 9);
    expect(noon.mercury.kala.nathonnatha).toBe(60);
    const midnight = calcLocal(facts({}), new Date(sunrise.getTime() + 18 * HOUR)).planets;
    expect(midnight.moon.kala.nathonnatha).toBeCloseTo(60, 9);
    expect(midnight.venus.kala.nathonnatha).toBeCloseTo(0, 9);
  });

  it("measures nathonnatha between true midnight and true noon", () => {
    // Previous sunset at 17:00, sunrise 06:00: midnight at 23:30, 12.5 hours before noon.
    const f = facts({}, { previousSunset: new Date(sunrise.getTime() - 13 * HOUR), nextSunset: new Date(sunrise.getTime() + 37 * HOUR) });
    expect(calcLocal(f, new Date(sunrise.getTime() + HOUR)).planets.sun.kala.nathonnatha).toBeCloseTo((60 * 7.5) / 12.5, 9);
    // After midnight (24:00) the next noon is at 12:30: 5 of 12.5 hours.
    expect(calcLocal(f, new Date(sunrise.getTime() + 23 * HOUR)).planets.sun.kala.nathonnatha).toBeCloseTo((60 * 5) / 12.5, 9);
  });

  it("gives one year lord and one month lord, counted from Creation", () => {
    const r = calcLocal(facts({}));
    expect(GRAHAS.filter((g) => r.planets[g].kala.abda === 15)).toEqual([r.lords.year]);
    expect(GRAHAS.filter((g) => r.planets[g].kala.masa === 30)).toEqual([r.lords.month]);
    // BPHS 27.13 worked example (translator's note): 1 June 1984 (JDN 2445853), a Friday; year lord Jupiter, month lord Venus.
    const example = getAbdaMasaLords(2445853);
    expect(example).toMatchObject({ year: "jupiter", month: "venus" });
    expect(example.ahargana % 7).toBe(6); // remainder 6 = Friday
    // The same through calculateShadBala, with the sunrise on that civil day at longitude 0.
    const day = calcLocal(facts({}, { sunrise: new Date(Date.UTC(1984, 5, 1, 6)) }));
    expect(day.lords).toMatchObject({ year: "jupiter", month: "venus" });
  });

  it("reads ayana bala from the khandas 45, 33 and 12", () => {
    const ayana = (planet: Graha, longitude: number) => calcLocal(facts({ [planet]: longitude })).planets[planet].kala.ayana;
    // Bhuja 0, 15, 30, 60 and 90 gain 0, 22.5, 45, 78 and 90, added to 90 and divided by 3.
    expect([0, 15, 30, 60, 90].map((x) => ayana("sun", x))).toEqual([30, 37.5, 45, 56, 60]);
    // The southern half takes away; the bhuja runs back to the equinox.
    expect([195, 270, 330].map((x) => ayana("sun", x))).toEqual([22.5, 0, 15]);
    // Moon and Saturn gain in the south, Mercury in both halves.
    expect([ayana("saturn", 270), ayana("moon", 90)]).toEqual([60, 0]);
    expect([ayana("mercury", 90), ayana("mercury", 270)]).toEqual([60, 60]);
    // The Sun's cheshta bala is the same number.
    const sun = calcLocal(facts({ sun: 45 })).planets.sun;
    expect(sun.cheshta).toBe(sun.kala.ayana);
  });

  it("takes the sighrocca of Mercury and Venus from the 1900 table", () => {
    // Midnight at Ujjain (76 E) opening 1 January 1900.
    const epoch = 2415020.5 - 76 / 360;
    expect(getInferiorSighrocca("mercury", epoch)).toBeCloseTo(164 + 6.67 + 21 + 17 / 60, 9);
    expect(getInferiorSighrocca("venus", epoch)).toBeCloseTo(328.51 - 5 + 21 + 17 / 60, 9);
    expect(getInferiorSighrocca("mercury", epoch + 10) - getInferiorSighrocca("mercury", epoch)).toBeCloseTo(40.923, 3);
  });

  it("corrects the cheshta average across 0 Aries only between Pisces and Aries, unless exceptions is false", () => {
    const day = 2461120.75; // the mean Sun is near 0 Aries
    const sun = meanLongitudes(day).sun;
    const venusCheshta = (venus: number, exceptions?: boolean) => calcLocal(facts({ venus }, { julianDayUt: day }), undefined, { exceptions }).planets.venus.cheshta;
    const uniform = (venus: number) => getCheshtaKendra(getInferiorSighrocca("venus", day), sun, venus) / 3;
    const across = sun < 180 ? { near: 340, far: 325 } : { near: 20, far: 35 };
    expect(venusCheshta(across.near)).toBeCloseTo(uniform(across.near), 9);
    expect(venusCheshta(across.far)).toBeCloseTo(60 - uniform(across.far), 9);
    expect(venusCheshta(across.far, false)).toBeCloseTo(uniform(across.far), 9);
  });

  it("measures the cheshta kendra from the sighrocca to the mean of mean and true longitudes", () => {
    // Superior planet at opposition (retrograde): true and mean near 180 from the mean Sun.
    expect(getCheshtaKendra(0, 175, 185)).toBeCloseTo(180, 9);
    expect(getCheshtaKendra(0, 10, 20)).toBeCloseTo(15, 9);
    // The average follows the shorter arc across 0 degrees.
    expect(getCheshtaKendra(180, 350, 10)).toBeCloseTo(180, 9);
    // Inferior planet at inferior conjunction: heliocentric mean opposite the mean Sun, true at the Sun.
    expect(getCheshtaKendra(270, 90, 90)).toBeCloseTo(180, 9);
    // Bala = kendra / 3, within 0..60 for every planet.
    const r = calcLocal(facts({})).planets;
    for (const g of ["mars", "mercury", "jupiter", "venus", "saturn"] as const) {
      expect(r[g].cheshta).toBeGreaterThanOrEqual(0);
      expect(r[g].cheshta).toBeLessThanOrEqual(60);
    }
  });

  it("sums the six components and compares with the required minimum", () => {
    const r = calcLocal(facts({}));
    for (const g of GRAHAS) {
      const p = r.planets[g];
      expect(p.naisargika).toBe(NAISARGIKA_BALA[g]);
      expect(p.total).toBeCloseTo(p.sthana.total + p.dig + p.kala.total + p.cheshta + p.naisargika + p.drik, 9);
      expect(p.required).toBe(SHAD_BALA_REQUIRED[g]);
      expect(p.meetsRequired).toBe(p.total >= p.required);
      expect(p.rupas).toBeCloseTo(p.total / 60, 12);
    }
  });

  it("decides a war by the magnitudes when they are given", () => {
    const declinations = { sun: 0, moon: 0, mars: 8, mercury: 0, jupiter: 0, venus: 0, saturn: -7 };
    const winner = (magnitudes: Partial<Record<Graha, number>>, yuddhaWinner?: "north" | "brighter") =>
      calcLocal(facts({ mars: 200, saturn: 200.5 }, { declinations, magnitudes }), undefined, { yuddhaWinner }).wars[0].winner;
    // Saturn, usually the dimmer, wins from the south while it is the fainter; Mars by the north when it is not.
    expect(winner({ mars: -1, saturn: 0.5 })).toBe("saturn");
    expect(winner({ mars: 1.5, saturn: 0.5 })).toBe("mars");
    expect(winner({ mars: -1, saturn: 0.5 }, "north")).toBe("mars");
    expect(winner({ mars: 1.5, saturn: 0.5 }, "brighter")).toBe("saturn");
  });

  it("gives a planetary war to the more northern planet without magnitudes, moving the difference of the two totals", () => {
    const declinations = { sun: 0, moon: 0, mars: -8, mercury: 0, jupiter: 0, venus: 0, saturn: -7 };
    const r = calcLocal(facts({ mars: 200, saturn: 200.5 }, { declinations }));
    expect(r.wars).toHaveLength(1);
    expect(r.wars[0]).toMatchObject({ winner: "saturn", loser: "mars" });
    const p = r.planets;
    expect(p.saturn.kala.yuddha).toBeCloseTo(r.wars[0].amount, 9);
    expect(p.mars.kala.yuddha).toBeCloseTo(-r.wars[0].amount, 9);
    // The amount is the difference of the two totals before the war.
    expect(r.wars[0].amount).toBeCloseTo(Math.abs((p.saturn.total - r.wars[0].amount) - (p.mars.total + r.wars[0].amount)), 9);
    expect(calcLocal(facts({})).wars).toEqual([]);
    expect(() => calcLocal(facts({ mars: 200, saturn: 200.5 }))).toThrow(/declinations/);
  });

  it("lets Venus win wherever it stands, and takes wars decided elsewhere", () => {
    const declinations = { sun: 0, moon: 0, mars: 10, mercury: 0, jupiter: 0, venus: -20, saturn: 0 };
    const venus = calcLocal(facts({ venus: 200, mars: 200.4 }, { declinations }));
    expect(venus.wars[0]).toMatchObject({ winner: "venus", loser: "mars" });
    // Venus wins without declinations too.
    expect(calcLocal(facts({ venus: 200, mars: 200.4 })).wars[0].winner).toBe("venus");
    // External wars replace the ecliptic detection: none here although Mars and Saturn are 0.5 degree apart.
    const outside = calcLocal(facts({ mars: 200, saturn: 200.5 }), undefined, { wars: [] });
    expect(outside.wars).toEqual([]);
    const given = calcLocal(facts({}), undefined, { wars: [{ winner: "jupiter", loser: "mercury" }] });
    expect(given.wars).toHaveLength(1);
    expect(given.planets.jupiter.kala.yuddha).toBeCloseTo(given.wars[0].amount, 9);
    expect(given.planets.mercury.kala.yuddha).toBeCloseTo(-given.wars[0].amount, 9);
    expect(() => calcLocal(facts({}), undefined, { wars: [{ winner: "sun", loser: "mars" }] })).toThrow();
  });

  it("adds a quarter of benefic and subtracts a quarter of malefic aspects, Mercury's and Jupiter's in full", () => {
    // Only Jupiter aspects the Sun (opposite it); everything else is out of aspect range.
    const lone = (lons: Partial<Record<string, number>>) => facts({ sun: 0, moon: 350, mars: 345, mercury: 340, jupiter: 180, venus: 335, saturn: 330, ...lons });
    expect(calcLocal(lone({})).planets.sun.drik).toBeCloseTo(60, 9);
    // Saturn opposite instead: a malefic, a quarter subtracted.
    expect(calcLocal(lone({ jupiter: 352, saturn: 180 })).planets.sun.drik).toBeCloseTo(-15, 9);
    // Venus opposite: a benefic, a quarter added.
    expect(calcLocal(lone({ jupiter: 352, venus: 180 })).planets.sun.drik).toBeCloseTo(15, 9);
  });
});

describe("Shad Bala vara basis (pure)", () => {
  // Yamakoti sunrise at 18:57 UTC the same day: a Sunday there, while the local vara is Saturday.
  const yamakoti = { sunrise: new Date("2026-03-21T18:57:00Z"), nextSunrise: new Date("2026-03-22T18:57:00Z"), weekday: 0 };

  it("reads the Yamakoti day by default and the local day on request", () => {
    const at = new Date("2026-03-21T20:30:00Z");
    const local = calculateShadBala(facts({}, { yamakoti }), at, { varaBasis: "local" });
    expect(local.lords.weekday).toBe("saturn");
    const global = calculateShadBala(facts({}, { yamakoti }), at);
    expect(global.lords.weekday).toBe("sun");
    expect(global.planets.sun.kala.vara).toBe(45);
    // Second of 24 equal parts of the Yamakoti day: Venus follows the Sun in Chaldean order.
    expect(global.lords.hora).toBe("venus");
    expect(global.planets.venus.kala.hora).toBe(60);
  });

  it("counts the abda and masa lords from the Yamakoti civil day", () => {
    const at = new Date("2026-03-21T20:30:00Z");
    const global = calculateShadBala(facts({}, { yamakoti }), at, { varaBasis: "yamakoti" });
    // 18:57 UTC is 06:00 the next civil day at 165 46 E.
    const jdn = Math.floor(yamakoti.sunrise.getTime() / 86_400_000 + 2440588 + (165 + 46 / 60) / 360);
    expect(jdn).toBe(2461122);
    const { year, month } = getAbdaMasaLords(jdn);
    expect(global.lords).toMatchObject({ year, month });
  });

  it("needs the Yamakoti facts by default and not for the local basis", () => {
    expect(() => calculateShadBala(facts({}))).toThrow(/yamakoti/);
    expect(() => calculateShadBala(facts({}), undefined, { varaBasis: "yamakoti" })).toThrow(/yamakoti/);
    expect(() => calculateShadBala(facts({}), undefined, { varaBasis: "local" })).not.toThrow();
  });
});

describe("Ishta and Kashta phala", () => {
  it("averages uchcha and cheshta (BPHS 28.6), Kashta the rest of 60", () => {
    expect(calculateIshtaKashta(60, 30)).toEqual({ ishta: 45, kashta: 15 });
    expect(calculateIshtaKashta(0, 0)).toEqual({ ishta: 0, kashta: 60 });
    expect(calculateIshtaKashta(42, 18)).toEqual({ ishta: 30, kashta: 30 });
  });

  it("offers the geometric form", () => {
    const r = calculateIshtaKashta(40, 10, "geometric");
    expect(r.ishta).toBeCloseTo(20, 12);
    expect(r.kashta).toBeCloseTo(Math.sqrt(20 * 50), 12);
    expect(calculateIshtaKashta(60, 30, "geometric").kashta).toBe(0);
  });

  it("uses the Shad Bala cheshta, or the BPHS 28.3 cheshta kendra for the Sun", () => {
    // Sun at 10 Cancer: uchcha arc 90 from 190 -> 30; cheshta kendra 100 + 90 = 190 -> 170 -> 56.67.
    // Moon 120 degrees from the Sun: cheshta 40; Moon at 220: uchcha arc 7 from 213 -> 2.33.
    const r = calcLocal(facts({ sun: 100, moon: 220 }), undefined, { ishtaKashtaSunMoon: "kendra" });
    expect(r.planets.sun.ishtaKashtaInputs.cheshta).toBeCloseTo(170 / 3, 9);
    expect(r.planets.sun.ishta).toBeCloseTo((30 + 170 / 3) / 2, 9);
    expect(r.planets.sun.kashta).toBeCloseTo(60 - (30 + 170 / 3) / 2, 9);
    expect(r.planets.moon.ishta).toBeCloseTo((7 / 3 + 40) / 2, 9);
    // By default the Sun's is its Shad Bala cheshta, the ayana bala.
    const byDefault = calcLocal(facts({ sun: 100, moon: 220 }));
    expect(byDefault.planets.sun.ishtaKashtaInputs.cheshta).toBe(byDefault.planets.sun.kala.ayana);
    expect(byDefault.planets.moon.ishta).toBeCloseTo(r.planets.moon.ishta, 12);
    expect(byDefault.ishtaKashta).toEqual({ formula: "average", sunMoon: "shad-bala" });
    // Mars to Saturn use their Shad Bala cheshta either way.
    for (const g of ["mars", "mercury", "jupiter", "venus", "saturn"] as const) {
      const p = r.planets[g];
      expect(p.ishtaKashtaInputs).toEqual({ uchcha: p.sthana.uchcha, cheshta: p.cheshta });
      expect(p.ishta + p.kashta).toBeCloseTo(60, 9);
    }
    expect(r.ishtaKashta).toEqual({ formula: "average", sunMoon: "kendra" });
  });
});

describe("Shad Bala from the ephemeris", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  it("computes a chart in both frames", () => {
    // Friday 1990-06-15, 14:30 in Paris.
    const options = { date: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352 };
    const tropical = getShadBala({ ...options, varaBasis: "local" });
    const lahiri = getShadBala({ ...options, varaBasis: "local", frame: "lahiri" });
    expect(tropical.lords.weekday).toBe("venus");
    for (const g of GRAHAS) {
      expect(Number.isFinite(tropical.planets[g].total)).toBe(true);
      // Ayana and cheshta read tropical longitudes in both frames.
      expect(lahiri.planets[g].kala.ayana).toBeCloseTo(tropical.planets[g].kala.ayana, 9);
      expect(lahiri.planets[g].cheshta).toBeCloseTo(tropical.planets[g].cheshta, 9);
    }
    expect(lahiri.facts.longitudes.sun).toBeCloseTo(tropical.facts.longitudes.sun - 23.72, 1);
  });

  it("reads vara and hora bala from the Yamakoti day by default and the local day when asked", () => {
    // Monday 2026-03-23, 20:00 UTC in London: the local vara is still Monday, but the Yamakoti
    // sunrise (about 18:57 UTC) has already opened Tuesday.
    const options = { date: new Date("2026-03-23T20:00:00Z"), latitude: 51.5, longitude: 0 };
    const local = getShadBala({ ...options, varaBasis: "local" });
    const global = getShadBala(options);
    expect(local.lords.weekday).toBe("moon");
    expect(local.vara.basis).toBe("local");
    expect(global.lords.weekday).toBe("mars");
    expect(global.vara).toMatchObject({ basis: "yamakoti", weekday: 2 });
    expect(global.planets.mars.kala.vara).toBe(45);
    expect(global.planets.moon.kala.vara).toBe(0);
    expect(local.planets.moon.kala.vara).toBe(45);
    // The hora lord is the hora module's Yamakoti hora.
    const hora = getHora({ date: options.date }).current.ruler.toLowerCase();
    expect(global.lords.hora).toBe(hora);
    expect(global.planets[global.lords.hora].kala.hora).toBe(60);
    // Nathonnatha and tribhaga stay local.
    for (const g of GRAHAS) {
      expect(global.planets[g].kala.nathonnatha).toBeCloseTo(local.planets[g].kala.nathonnatha, 9);
      expect(global.planets[g].kala.tribhaga).toBe(local.planets[g].kala.tribhaga);
    }
  });

  it("refuses a place without sunrise", () => {
    expect(() => getShadBala({ date: new Date("2026-06-21T12:00:00Z"), latitude: 80, longitude: 0 })).toThrow(/sunrise/);
  });
});
