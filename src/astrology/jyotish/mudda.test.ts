import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph, Planet } from "../swisseph";
import { sampleBodyAtJd } from "../returns";
import { signedAngleBetween } from "./frames";
import { dateToJulianDay } from "./dasha";
import { getVarga } from "./vargas";
import pairNotes from "./dasha-pair-notes.json";
import {
  MUDDA_LORDS,
  MUDDA_VARGAS,
  MUDDA_YEARS,
  findActiveMudda,
  generateMuddaPeriods,
  getDashaPairNote,
  getMuddaAntarRelation,
  getMuddaFirstLord,
  readMuddaLords,
  type MuddaLongitudes,
  type MuddaPeriod,
} from "./mudda";
import { getMuddaDasha } from "./mudda-chart";
import { GRAHAS, getCompoundRelationship, type Graha } from "./relationships";

const YEAR = 365.25;
const base = { returnJd: 2460000, nextReturnJd: 2460000 + YEAR, completedYears: 10, birthNakshatraNumber: 1 };
const total = (periods: readonly MuddaPeriod[]) => periods.reduce((s, p) => s + p.days, 0);

describe("getMuddaFirstLord", () => {
  it("counts (completed years + nakshatra - 2) mod 9 from the Sun", () => {
    // Purvashadha (20) in the 52nd year: 20 + 52 - 2 = 70, remainder 7, Mercury.
    expect(getMuddaFirstLord(52, 20)).toEqual({ lord: "mercury", remainder: 7 });
    expect(getMuddaFirstLord(1, 2).lord).toBe("sun"); // remainder 1
    expect(getMuddaFirstLord(0, 2)).toEqual({ lord: "venus", remainder: 0 });
  });

  it("moves one lord a year and repeats every nine years", () => {
    for (let y = 0; y < 30; y++) {
      const a = MUDDA_LORDS.indexOf(getMuddaFirstLord(y, 5).lord);
      const b = MUDDA_LORDS.indexOf(getMuddaFirstLord(y + 1, 5).lord);
      expect(b).toBe((a + 1) % 9);
      expect(getMuddaFirstLord(y + 9, 5).lord).toBe(getMuddaFirstLord(y, 5).lord);
    }
  });

  it("rejects bad input", () => {
    expect(() => getMuddaFirstLord(-1, 5)).toThrow();
    expect(() => getMuddaFirstLord(1.5, 5)).toThrow();
    expect(() => getMuddaFirstLord(1, 0)).toThrow();
    expect(() => getMuddaFirstLord(1, 28)).toThrow();
  });
});

describe("generateMuddaPeriods", () => {
  it("full: nine lords from the return, proportional, ending at the next return", () => {
    const r = generateMuddaPeriods({ ...base, birthElapsedFraction: 0.4, firstPeriod: "full" });
    expect(r.periods).toHaveLength(9);
    expect(r.periods[0]).toMatchObject({ lord: r.firstLord, startJd: base.returnJd });
    expect(r.periods.at(-1)!.endJd).toBe(base.nextReturnJd);
    expect(total(r.periods)).toBeCloseTo(YEAR, 9);
    for (const p of r.periods) {
      expect(p.days).toBeCloseTo((YEAR * MUDDA_YEARS[p.lord]) / 120, 9);
      expect(p.fragment).toBeUndefined();
    }
    for (let i = 1; i < 9; i++) expect(r.periods[i].startJd).toBe(r.periods[i - 1].endJd);
  });

  it("balance: the first lord opens with its remaining share and closes the year with the rest", () => {
    const elapsed = 0.25;
    const r = generateMuddaPeriods({ ...base, birthElapsedFraction: elapsed });
    expect(r.firstPeriod).toBe("balance");
    expect(r.openingFraction).toBeCloseTo(0.75, 12);
    expect(r.periods).toHaveLength(10);
    const [open, close] = [r.periods[0], r.periods[9]];
    const whole = (YEAR * MUDDA_YEARS[r.firstLord]) / 120;
    expect(open).toMatchObject({ lord: r.firstLord, fragment: "opening", startJd: base.returnJd });
    expect(close).toMatchObject({ lord: r.firstLord, fragment: "closing" });
    expect(open.days).toBeCloseTo((1 - elapsed) * whole, 9);
    expect(close.days).toBeCloseTo(elapsed * whole, 9);
    expect(close.endJd).toBeCloseTo(base.nextReturnJd, 9);
    expect(total(r.periods)).toBeCloseTo(YEAR, 9);
    expect(r.periods.slice(1, 9).every((p) => !p.fragment)).toBe(true);
  });

  it("balance with nothing elapsed equals full", () => {
    const a = generateMuddaPeriods({ ...base, birthElapsedFraction: 0 });
    const b = generateMuddaPeriods({ ...base, birthElapsedFraction: 0.7, firstPeriod: "full" });
    expect(a.periods.map((p) => [p.lord, p.startJd, p.endJd])).toEqual(b.periods.map((p) => [p.lord, p.startJd, p.endJd]));
  });

  it("splits each period from its own lord and clips sub-periods to the year", () => {
    const r = generateMuddaPeriods({ ...base, birthElapsedFraction: 0.5, depth: 3 });
    for (const maha of r.periods) {
      const antars = maha.periods!;
      expect(total(antars)).toBeCloseTo(maha.days, 9);
      expect(antars[0].startJd).toBe(maha.startJd);
      expect(antars.at(-1)!.endJd).toBeCloseTo(maha.endJd, 9);
      for (const a of antars) {
        expect(a.path).toEqual([maha.lord, a.lord]);
        expect(total(a.periods!)).toBeCloseTo(a.days, 9);
        if (a.fragment !== "opening") expect(a.periods![0].lord).toBe(a.lord);
      }
      if (!maha.fragment) expect(antars[0].lord).toBe(maha.lord);
    }
    // The opening fragment lost its first antars; the closing one keeps only them.
    const open = r.periods[0].periods!;
    const close = r.periods[9].periods!;
    expect(open[0].lord).not.toBe(r.firstLord);
    expect(close[0].lord).toBe(r.firstLord);
    expect(new Set([...close, ...open].map((a) => a.lord)).size).toBe(9);
  });

  it("honours depth and rejects bad input", () => {
    expect(generateMuddaPeriods({ ...base, birthElapsedFraction: 0, depth: 1 }).periods[0].periods).toBeUndefined();
    expect(() => generateMuddaPeriods({ ...base, nextReturnJd: base.returnJd, birthElapsedFraction: 0 })).toThrow();
    expect(() => generateMuddaPeriods({ ...base, birthElapsedFraction: 1 })).toThrow();
    expect(() => generateMuddaPeriods({ ...base, birthElapsedFraction: 0, depth: 4 as 3 })).toThrow();
    expect(() => generateMuddaPeriods({ ...base, birthElapsedFraction: 0, firstPeriod: "half" as "full" })).toThrow();
  });

  it("finds the active chain with half-open boundaries", () => {
    const r = generateMuddaPeriods({ ...base, birthElapsedFraction: 0, depth: 3 });
    const second = r.periods[1];
    const chain = findActiveMudda(r.periods, second.startJd);
    expect(chain.map((p) => p.level)).toEqual(["maha", "antar", "pratyantar"]);
    expect(chain.map((p) => p.lord)).toEqual([second.lord, second.lord, second.lord]);
    expect(findActiveMudda(r.periods, base.nextReturnJd)).toEqual([]);
  });
});

describe("readMuddaLords", () => {
  // Synthetic chart, every point in a chosen sign and degree.
  const lon = (sign: number, degree: number) => sign * 30 + degree;
  const longitudes: MuddaLongitudes = {
    lagna: lon(1, 10),
    sun: lon(0, 10.2), // Aries: exalted
    moon: lon(7, 3.1), // Scorpio: debilitated
    mars: lon(0, 29.9), // Aries: own; last degrees of an odd sign
    mercury: lon(4, 1.1), // Leo
    jupiter: lon(9, 20.3), // Capricorn: debilitated
    venus: lon(2, 12.4), // Gemini
    saturn: lon(10, 2.2), // Aquarius: own
    rahu: lon(5, 14.7), // Virgo
    ketu: lon(11, 14.7),
  };
  const lords = readMuddaLords(longitudes);

  it("reads every lord in the D1, D60, D45 and D40 with houses from each varga lagna", () => {
    for (const lord of MUDDA_LORDS) {
      for (const division of [1, 60, 45, 40] as const) {
        const v = lords[lord].vargas[division];
        const expected = getVarga(longitudes[lord], division);
        expect(v.signIndex).toBe(expected.signIndex);
        expect(v.degree).toBeCloseTo(expected.degree, 9);
        const lagna = getVarga(longitudes.lagna, division).signIndex;
        expect(v.house).toBe(((v.signIndex - lagna + 12) % 12) + 1);
      }
    }
  });

  it("gives sign dignities first and the compound relationship otherwise", () => {
    expect(lords.sun.vargas[1].dignity).toBe("exalted");
    expect(lords.moon.vargas[1].dignity).toBe("debilitated");
    expect(lords.saturn.vargas[1].dignity).toBe("own");
    // Venus in Gemini: Mercury is Venus's natural friend; Mercury in Leo is the 3rd from Gemini (temporary friend).
    expect(lords.venus.vargas[1].dignity).toBe("great-friend");
    // Mercury in Leo: the Sun is a natural friend, but in Aries it is the 9th from Leo (temporary enemy).
    expect(lords.mercury.vargas[1].dignity).toBe("neutral");
  });

  it("takes the temporary friendship from the annual rasi in every varga", () => {
    const rasi = Object.fromEntries(GRAHAS.map((g) => [g, Math.floor(longitudes[g] / 30)])) as Record<Graha, number>;
    for (const g of GRAHAS) for (const division of MUDDA_VARGAS) {
      const v = lords[g].vargas[division];
      if (["exalted", "debilitated", "own"].includes(v.dignity!)) continue;
      expect(v.dignity).toBe(getCompoundRelationship(g, v.dispositor, rasi));
    }
  });

  it("marks the dead degrees inside the varga sign", () => {
    expect(lords.mars.vargas[1].dead).toBe(true); // 29.9 of an odd sign
    expect(lords.saturn.vargas[1].dead).toBe(false); // 2.2 of an odd sign (Aquarius)
    expect(lords.moon.vargas[1].dead).toBe(true); // 3.1 of an even sign
    for (const lord of MUDDA_LORDS) {
      const v = lords[lord].vargas[60];
      const odd = v.signIndex % 2 === 0;
      expect(v.dead).toBe(odd ? v.degree >= 24 : v.degree < 6);
    }
  });

  it("lets the nodes act for their dispositor, Rahu also for Saturn and Ketu for Mars", () => {
    expect(lords.rahu.vargas[1].dignity).toBeUndefined();
    expect(lords.rahu.vargas[1].actsFor!.map((a) => a.planet)).toEqual(["mercury", "saturn"]);
    expect(lords.ketu.vargas[1].actsFor!.map((a) => a.planet)).toEqual(["jupiter", "mars"]);
    expect(lords.ketu.vargas[1].actsFor![1].dignity).toBe(lords.mars.vargas[1].dignity);
    expect(lords.rahu.housesRuled).toEqual([]);
  });

  it("lists the houses each graha rules from the annual lagna", () => {
    // Taurus lagna: Venus rules 1 and 6, Saturn 9 and 10, the Sun 4.
    expect(lords.venus.housesRuled).toEqual([1, 6]);
    expect(lords.saturn.housesRuled).toEqual([9, 10]);
    expect(lords.sun.housesRuled).toEqual([4]);
  });

  it("relates an antar lord to the maha lord in the D60", () => {
    for (const maha of MUDDA_LORDS) {
      for (const antar of MUDDA_LORDS) {
        const rel = getMuddaAntarRelation(lords[maha], lords[antar]);
        const h = ((lords[antar].vargas[60].signIndex - lords[maha].vargas[60].signIndex + 12) % 12) + 1;
        expect(rel.d60HouseFromMaha).toBe(h);
        expect(rel.comfort).toBe([6, 8, 12].includes(h) ? "uncomfortable" : [1, 4, 5, 7, 9, 10].includes(h) ? "comfortable" : "neutral");
        expect(rel.disposesMaha).toBe(lords[maha].vargas[60].dispositor === antar);
      }
    }
  });
});

describe("dasha pair notes", () => {
  it("are keyed by valid lord pairs and carry both languages", () => {
    for (const [pair, note] of Object.entries(pairNotes)) {
      const [maha, antar] = pair.split("/");
      expect(MUDDA_LORDS).toContain(maha);
      expect(MUDDA_LORDS).toContain(antar);
      expect(["rule", "anecdote"]).toContain(note.basis);
      expect(note.text.en.length).toBeGreaterThan(0);
      expect(note.text.pt.length).toBeGreaterThan(0);
      expect(getDashaPairNote(maha as "sun", antar as "sun")?.pair).toBe(pair);
    }
    expect(getDashaPairNote("moon", "moon")).toBeUndefined();
  });
});

describe("getMuddaDasha", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  const input = { birth: new Date("1990-06-15T12:30:00Z"), latitude: 48.856, longitude: 2.352, completedYears: 36 };

  it("bounds the year by two solar returns and reads the annual chart", () => {
    const r = getMuddaDasha({ ...input, depth: 1 });
    const natalSun = sampleBodyAtJd(Planet.SUN, dateToJulianDay(input.birth)).longitude;
    for (const jd of [r.returnJd, r.nextReturnJd]) {
      expect(Math.abs(signedAngleBetween(sampleBodyAtJd(Planet.SUN, jd).longitude, natalSun))).toBeLessThan(1e-5);
    }
    expect(r.returnUtc.getUTCFullYear()).toBe(2026);
    expect(r.yearLengthDays).toBeGreaterThan(365.1);
    expect(r.yearLengthDays).toBeLessThan(365.4);
    expect(r.firstLord).toBe(getMuddaFirstLord(36, r.birthNakshatra.number).lord);
    expect(r.periods[0].startJd).toBe(r.returnJd);
    expect(r.periods.at(-1)!.endJd).toBeCloseTo(r.nextReturnJd, 9);
    expect(r.annualChart).toMatchObject({ signFrame: "tropical", latitude: 48.856, longitude: 2.352 });
    expect(Object.keys(r.lords)).toEqual([...MUDDA_LORDS]);
  });

  it("changes the balance, not the year, with the nakshatra frame", () => {
    const dhruva = getMuddaDasha(input);
    const lahiri = getMuddaDasha({ ...input, nakshatraFrame: "lahiri" });
    expect(lahiri.returnJd).toBe(dhruva.returnJd);
    expect(lahiri.annualChart.longitudes).toEqual(dhruva.annualChart.longitudes);
    expect(lahiri.birthNakshatra.frame).toBe("lahiri");
    expect(lahiri.birthNakshatra.elapsedFraction).not.toBeCloseTo(dhruva.birthNakshatra.elapsedFraction, 3);
    expect(dhruva.openingFraction).toBeCloseTo(dhruva.birthNakshatra.remainingFraction, 12);
  });

  it("annotates antars with their relation to the maha lord", () => {
    const r = getMuddaDasha({ ...input, firstPeriod: "full" });
    for (const maha of r.periods) {
      for (const antar of maha.periods!) {
        expect(antar.fromMaha).toEqual(getMuddaAntarRelation(r.lords[maha.lord], r.lords[antar.lord]));
        expect(antar.note?.pair).toBe(getDashaPairNote(maha.lord, antar.lord)?.pair);
      }
    }
  });

  it("casts the annual chart where asked", () => {
    const here = getMuddaDasha(input);
    const there = getMuddaDasha({ ...input, returnLatitude: -23.55, returnLongitude: -46.64 });
    expect(there.returnJd).toBe(here.returnJd);
    expect(there.annualChart.longitudes.sun).toBeCloseTo(here.annualChart.longitudes.sun, 9);
    expect(there.annualChart.longitudes.lagna).not.toBeCloseTo(here.annualChart.longitudes.lagna, 1);
  });
});
