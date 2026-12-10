import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeSwissEph, getSwissEph } from "../swisseph";
import {
  DASHA_LEVELS,
  activeDashaChain,
  dateToJulianDay,
  findActiveDasha,
  generateVimshottariDasha,
  generateYoginiDasha,
  getDashaSubPeriods,
  type DashaPeriod,
  type DashaSchedule,
} from "./dasha";
import { AGE_YEAR_DAYS, boundaryCoverage, fisherCombinedChance, getDashaAgeTable, getDashaBoundaries, matchDashaEvents, summarizeEventMatches } from "./dasha-timing";
import { getDashasOnDates } from "./dasha-lookup";
import { findActiveMudda, generateMuddaPeriods } from "./mudda";
import { getMuddaBoundaries, matchMuddaEvents, type MuddaYear } from "./mudda-timing";
import { getMuddaDasha } from "./mudda-chart";

const birth = new Date("1990-06-15T12:30:00Z");
const birthJd = dateToJulianDay(birth);
const common = { birth, yearLengthDays: 365.2422, moonNakshatraIndex: 7, moonElapsedFraction: 0.37 };

/** Every stored period at every level, depth-first. */
function flatten(periods: readonly DashaPeriod[]): DashaPeriod[] {
  return periods.flatMap((p) => [p, ...flatten(p.antars ?? p.subPeriods ?? [])]);
}

describe("dasha sub-periods", () => {
  for (const [name, generate, count] of [
    ["vimshottari", generateVimshottariDasha, 9],
    ["yogini", generateYoginiDasha, 8],
  ] as const) {
    it(`${name}: each level divides its parent in proportion, from the parent's lord, ending on its end`, () => {
      const s = generate({ ...common, includePreBirthAntars: true, depth: 5, through: new Date(birth.getTime() + 3 * 365 * 86400000) });
      expect(s.depth).toBe(5);
      for (const p of flatten(s.mahas)) {
        const children = p.antars ?? p.subPeriods;
        if (p.level === "prana") {
          expect(children).toBeUndefined();
          continue;
        }
        expect(children).toHaveLength(count);
        expect(children![0].lord).toBe(p.lord);
        expect(children![0].startJd).toBe(p.startJd);
        expect(children![count - 1].endJd).toBe(p.endJd);
        expect(children!.every((c) => c.level === DASHA_LEVELS[DASHA_LEVELS.indexOf(p.level) + 1])).toBe(true);
        const span = p.endJd - p.startJd;
        for (const c of children!) {
          expect((c.endJd - c.startJd) / span).toBeCloseTo(c.years / p.years, 6);
        }
        for (let i = 1; i < count; i++) expect(children![i].startJd).toBe(children![i - 1].endJd);
      }
    });
  }

  it("depth 1 stores no antars; depth 3 stores pratyantars under antars", () => {
    expect(generateVimshottariDasha({ ...common, depth: 1 }).mahas.every((m) => m.antars === undefined)).toBe(true);
    const s = generateVimshottariDasha({ ...common, depth: 3 });
    expect(s.mahas[1].antars![0].subPeriods).toHaveLength(9);
    expect(s.mahas[1].antars![0].subPeriods![0].subPeriods).toBeUndefined();
    expect(() => generateVimshottariDasha({ ...common, depth: 6 as never })).toThrow();
  });

  it("drops sub-periods that ended before birth at every stored level", () => {
    const s = generateVimshottariDasha({ ...common, depth: 4 });
    const first = flatten([s.mahas[0]]).filter((p) => p.level !== "maha");
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((p) => p.endJd > birthJd)).toBe(true);
  });

  it("getDashaSubPeriods matches what the schedule stores", () => {
    const deep = generateYoginiDasha({ ...common, depth: 3 });
    const antar = deep.mahas[2].antars![3];
    const computed = getDashaSubPeriods(deep, antar);
    expect(computed.map((p) => [p.lord, p.startJd, p.endJd])).toEqual(antar.subPeriods!.map((p) => [p.lord, p.startJd, p.endJd]));
    const prana = flatten(generateYoginiDasha({ ...common, depth: 5 }).mahas).find((p) => p.level === "prana")!;
    expect(() => getDashaSubPeriods(deep, prana)).toThrow();
  });

  it("findActiveDasha computes the levels below the stored depth, half-open", () => {
    const shallow = generateVimshottariDasha({ ...common, depth: 1 });
    const deep = generateVimshottariDasha({ ...common, depth: 5 });
    for (const days of [100, 4000, 9000.3, 20000]) {
      const jd = birthJd + days;
      const a = activeDashaChain(findActiveDasha(shallow, jd, 5));
      const b = activeDashaChain(findActiveDasha(deep, jd, 5));
      expect(a.map((p) => p.level)).toEqual([...DASHA_LEVELS]);
      expect(a.map((p) => [p.lord, p.startJd, p.endJd])).toEqual(b.map((p) => [p.lord, p.startJd, p.endJd]));
      for (const p of a) {
        expect(jd >= p.startJd && jd < p.endJd).toBe(true);
      }
    }
    // A boundary belongs to the period that starts there.
    const pr = findActiveDasha(deep, birthJd + 4000, 3)!.pratyantar!;
    expect(findActiveDasha(deep, pr.endJd, 3)!.pratyantar!.startJd).toBe(pr.endJd);
    expect(findActiveDasha(deep, birthJd + 4000)!.pratyantar).toBeUndefined();
  });
});

describe("getDashaAgeTable", () => {
  it("gives the age at each maha start, negative for the pre-birth start", () => {
    const s = generateYoginiDasha(common);
    const rows = getDashaAgeTable(s);
    expect(rows).toHaveLength(s.mahas.length);
    expect(rows[0].ageYears).toBeLessThan(0);
    expect(rows[0].startsBeforeBirth).toBe(true);
    for (const [i, row] of rows.entries()) {
      expect(row.ageYears).toBeCloseTo((s.mahas[i].startJd - birthJd) / AGE_YEAR_DAYS, 12);
      expect(Math.abs(row.age.years) * 12 + Math.abs(row.age.months)).toBe(Math.floor(Math.abs(row.ageYears) * 12 + 1e-9));
    }
  });

  it("depth 2 adds every antar start after the maha's own", () => {
    const s = generateVimshottariDasha(common);
    const rows = getDashaAgeTable(s, { depth: 2 });
    expect(rows.filter((r) => r.level === "maha")).toHaveLength(s.mahas.length);
    expect(rows.filter((r) => r.level === "antar")).toHaveLength(s.mahas.reduce((n, m) => n + m.antars!.filter((a) => a.startJd !== m.startJd).length, 0));
    expect(rows.map((r) => r.startJd)).toEqual([...rows.map((r) => r.startJd)].sort((a, b) => a - b));
  });
});

describe("boundaries and the event matcher", () => {
  const s: DashaSchedule = generateVimshottariDasha(common);
  const from = birthJd;
  const to = birthJd + 50 * 365.25;

  it("lists every start of the level, flags the highest level that changes, and closes after the range", () => {
    const antars = getDashaBoundaries(s, "antar", from, to);
    const stored = s.mahas.flatMap((m) => m.antars!).filter((a) => a.endJd > from && a.startJd <= to);
    expect(antars.slice(0, -1).map((b) => b.jd)).toEqual(stored.map((a) => a.startJd));
    expect(antars[antars.length - 1].jd).toBe(stored[stored.length - 1].endJd);
    for (const b of antars.slice(1)) {
      const isMahaStart = s.mahas.some((m) => m.startJd === b.jd);
      expect(b.changes).toBe(isMahaStart ? "maha" : "antar");
      expect(b.entering).toHaveLength(2);
      expect(b.leaving).toHaveLength(2);
    }
    expect(() => getDashaBoundaries(s, "antar", from, s.throughJd + 1e5)).toThrow();
  });

  it("boundaryCoverage measures the union of the windows inside the range", () => {
    expect(boundaryCoverage([0, 10], 1, 0, 10)).toBeCloseTo(0.2, 12);
    expect(boundaryCoverage([5], 1, 0, 10)).toBeCloseTo(0.2, 12);
    expect(boundaryCoverage([5, 6], 1, 0, 10)).toBeCloseTo(0.3, 12); // overlapping windows count once
    expect(boundaryCoverage([5], 100, 0, 10)).toBe(1);
  });

  it("Fisher's combined chance: one event gives its own chance, uniform chances stay unremarkable", () => {
    expect(fisherCombinedChance([0.3])).toBeCloseTo(0.3, 12);
    expect(fisherCombinedChance([])).toBe(1);
    expect(fisherCombinedChance([0.01, 0.02, 0.01])).toBeLessThan(0.001);
    expect(fisherCombinedChance([0.5, 0.5, 0.5, 0.5])).toBeGreaterThan(0.3);
  });

  it("summarizeEventMatches adjusts the smallest combined chance for the number read", () => {
    const events = [birthJd + 5000, birthJd + 9000];
    const a = matchDashaEvents({ schedule: s, events, depth: 3, range: { from, to } });
    const y = matchDashaEvents({ schedule: generateYoginiDasha({ ...common, through: new Date(birth.getTime() + 60 * 365.25 * 86400000) }), events, depth: 2, range: { from, to } });
    const summary = summarizeEventMatches([a, y]);
    const all = [...a.levels, ...y.levels].map((l) => l.combinedChance);
    expect(summary.tests).toBe(5);
    expect(summary.best.combinedChance).toBe(Math.min(...all));
    expect(summary.adjustedChance).toBe(Math.min(1, Math.min(...all) * 5));
    expect(() => summarizeEventMatches([])).toThrow();
  });

  it("an event on a boundary scores near zero; a midpoint scores near one", () => {
    const inRange = s.mahas.flatMap((m) => m.antars!.map((a) => ({ m, a }))).filter(({ a }) => a.startJd > from && a.endJd < to);
    // The longest antar: its midpoint is as far from a boundary as any date can be.
    const { m: maha, a: antar } = inRange.reduce((x, y) => (y.a.endJd - y.a.startJd > x.a.endJd - x.a.startJd ? y : x));
    const onBoundary = antar.startJd + 0.2;
    const mid = (antar.startJd + antar.endJd) / 2;
    const r = matchDashaEvents({ schedule: s, events: [onBoundary, mid], depth: 2, range: { from, to } });
    const level = r.levels.find((l) => l.level === "antar")!;
    expect(level.events[0].boundary.jd).toBe(antar.startJd);
    expect(level.events[0].distanceDays).toBeCloseTo(0.2, 9);
    expect(level.events[0].running).toEqual([maha.lord, antar.lord]);
    // The distance is raised to the resolution: chance = boundaries x 2 x 0.5 day / range.
    expect(level.events[0].chance).toBeCloseTo((level.boundaryCount * 1) / (to - from), 3);
    expect(level.events[1].chance).toBeGreaterThan(0.99);
    expect(r.levels.map((l) => l.level)).toEqual(["maha", "antar"]);
    expect(r.range.fromJd).toBe(from);
  });

  it("random dates give chances spread over (0, 1)", () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const events = Array.from({ length: 400 }, () => from + rand() * (to - from));
    const r = matchDashaEvents({ schedule: s, events, depth: 3, range: { from, to } });
    for (const level of r.levels) {
      const mean = level.events.reduce((n, e) => n + e.chance, 0) / events.length;
      expect(mean).toBeGreaterThan(0.42);
      expect(mean).toBeLessThan(0.58);
    }
  });

  it("defaults the range to birth .. one year after the last event and rejects events outside it", () => {
    const r = matchDashaEvents({ schedule: s, events: [new Date("2010-01-01T12:00:00Z")] });
    expect(r.range.fromJd).toBe(birthJd);
    expect(r.range.toJd).toBeCloseTo(dateToJulianDay(new Date("2010-01-01T12:00:00Z")) + AGE_YEAR_DAYS, 9);
    expect(r.levels).toHaveLength(3);
    expect(() => matchDashaEvents({ schedule: s, events: [birthJd - 10] })).toThrow();
    expect(() => matchDashaEvents({ schedule: s, events: [] })).toThrow();
  });
});

describe("getDashasOnDates", () => {
  beforeAll(async () => {
    await getSwissEph({ ephePath: EPHE_PATH, wasmPath: WASM_PATH });
  });
  afterAll(() => closeSwissEph());

  const input = { birth, latitude: 48.856, longitude: 2.352 };

  it("gives each period's birth-time margin and the eclipses inside the Rahu and Ketu periods", () => {
    const dates = Array.from({ length: 120 }, (_, i) => new Date(Date.UTC(2020, i, 15, 12)));
    const r = getDashasOnDates({ ...input, dates, depth: 3, mudda: false, eclipses: true });
    expect(r.birthTime.daysPerMinute).toBeGreaterThan(0);
    let seen = 0;
    for (const entry of r.entries) {
      const jd = dateToJulianDay(entry.date);
      for (const p of [...entry.vimshottari, ...entry.yogini]) {
        const near = Math.min(jd - dateToJulianDay(p.start), dateToJulianDay(p.end) - jd);
        expect(p.marginMinutes).toBeCloseTo(near / r.birthTime.daysPerMinute, 6);
        const node = p.lord === "rahu" || p.lord === "sankata" ? "rahu" : p.lord === "ketu" ? "ketu" : null;
        if (!node || p.end.getTime() - p.start.getTime() > 3 * 365.25 * 86400000) {
          expect(p.eclipses).toBeUndefined();
          continue;
        }
        for (const e of p.eclipses!) {
          seen++;
          expect(e.instant >= p.start && e.instant < p.end).toBe(true);
          expect(e.sameNode).toBe(e.nearNode === node);
          expect(e.beforeDate).toBe(e.instant <= entry.date);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("gives each clock's running periods on each date", () => {
    const dates = [new Date("2025-12-15T12:00:00Z"), new Date("2026-02-26T12:00:00Z")];
    const r = getDashasOnDates({ ...input, dates, depth: 4 });
    expect(r.entries).toHaveLength(2);
    for (const entry of r.entries) {
      const jd = dateToJulianDay(entry.date);
      expect(entry.vimshottari.map((p) => p.level)).toEqual(["maha", "antar", "pratyantar", "sookshma"]);
      expect(entry.yogini).toHaveLength(4);
      for (const p of [...entry.vimshottari, ...entry.yogini, ...entry.mudda!.periods]) {
        expect(jd >= dateToJulianDay(p.start) && jd < dateToJulianDay(p.end)).toBe(true);
      }
      const year = getMuddaDasha({ ...input, completedYears: entry.mudda!.completedYears, depth: 3 });
      expect(entry.mudda!.periods.map((p) => p.lord)).toEqual(findActiveMudda(year.periods, jd).map((p) => p.lord));
      expect(entry.mudda!.periods).toHaveLength(3);
    }
    // The 2025 date falls before the 2026 solar return, so it is in the year of 35 completed years.
    expect(r.entries[0].mudda!.completedYears).toBe(35);
    expect(r.entries[1].mudda!.completedYears).toBe(35);
  });

  it("dates before birth get no periods; mudda: false leaves Mudda out", () => {
    const r = getDashasOnDates({ ...input, dates: [new Date("1980-01-01T12:00:00Z")], mudda: false, depth: 2 });
    expect(r.entries[0].vimshottari).toEqual([]);
    expect(r.entries[0].mudda).toBeUndefined();
  });

  it("matchMuddaEvents lays the solar-return years end to end and matches each level", () => {
    const events = [new Date("2012-03-01T12:00:00Z"), new Date("2026-02-26T12:00:00Z")];
    const r = matchMuddaEvents({ ...input, events });
    expect(r.system).toBe("mudda");
    expect(r.levels.map((l) => l.level)).toEqual(["maha", "antar", "pratyantar"]);
    for (let i = 1; i < r.years.length; i++) {
      expect(r.years[i].returnUtc).toEqual(r.years[i - 1].nextReturnUtc);
      expect(r.years[i].completedYears).toBe(r.years[i - 1].completedYears + 1);
    }
    expect(r.years[0].completedYears).toBe(0);
    expect(r.years.at(-1)!.returnUtc.getTime()).toBeGreaterThan(r.range.to.getTime());
    // Same running periods as the date lookup.
    const lookup = getDashasOnDates({ ...input, dates: events, depth: 1 });
    for (const [i, entry] of lookup.entries.entries()) {
      expect(r.levels[2].events[i].running).toEqual(entry.mudda!.periods.map((p) => p.lord));
      expect(r.levels[2].events[i].chance).toBeGreaterThan(0);
    }
    // An event a few hours after a Mudda antar boundary gets the half-day floor: one day per boundary
    // over the range, less where windows overlap (antars are about 4.5 days long on average).
    const antarStart = r.levels[1].events[1].boundary;
    const near = matchMuddaEvents({ ...input, events: [new Date(antarStart.date.getTime() + 3 * 3600000)], depth: 2 });
    const hit = near.levels[1];
    expect(hit.events[0].boundary.jd).toBeCloseTo(antarStart.jd, 9);
    const ceiling = hit.boundaryCount / (near.range.toJd - near.range.fromJd);
    expect(hit.events[0].chance).toBeLessThanOrEqual(ceiling + 1e-9);
    expect(hit.events[0].chance).toBeGreaterThan(0.8 * ceiling);
    expect(() => matchMuddaEvents({ ...input, events, depth: 4 as never })).toThrow();
  });
});

describe("getMuddaBoundaries", () => {
  const YEAR = 365.25;
  const years: MuddaYear[] = [0, 1, 2].map((k) => {
    const returnJd = 2460000 + k * YEAR;
    const periods = generateMuddaPeriods({ returnJd, nextReturnJd: returnJd + YEAR, completedYears: 20 + k, birthNakshatraNumber: 5, birthElapsedFraction: 0.3, depth: 2 });
    return { ...periods, returnJd, nextReturnJd: returnJd + YEAR };
  });

  it("lists every period start, flags the solar returns, and closes on the next period", () => {
    const from = years[0].returnJd;
    const to = years[1].nextReturnJd - 1;
    const mahas = getMuddaBoundaries(years, "maha", from, to);
    const starts = years.slice(0, 2).flatMap((y) => y.periods.map((p) => p.startJd));
    expect(mahas.slice(0, -1).map((b) => b.jd)).toEqual(starts);
    expect(mahas.filter((b) => b.yearStart).map((b) => b.jd)).toEqual([years[0].returnJd, years[1].returnJd, years[2].returnJd]);
    expect(mahas.filter((b) => b.yearStart).every((b) => b.changes === "maha")).toBe(true);
    // The balance first lord comes in two fragments: its closing fragment start is a boundary too.
    const closing = years[0].periods.at(-1)!;
    expect(closing.fragment).toBe("closing");
    expect(mahas.some((b) => b.jd === closing.startJd && b.entering![0] === closing.lord)).toBe(true);
    // The closing boundary carries what starts next (the next year's first period).
    expect(mahas.at(-1)!.entering).toEqual([years[2].periods[0].lord]);

    const antars = getMuddaBoundaries(years, "antar", from, to);
    expect(antars.length).toBeGreaterThan(mahas.length * 5);
    for (const b of antars.slice(1)) {
      expect(b.entering).toHaveLength(2);
      const isMaha = mahas.some((m) => m.jd === b.jd);
      expect(b.changes).toBe(isMaha ? "maha" : "antar");
    }
    expect(() => getMuddaBoundaries(years, "pratyantar", from, to)).toThrow();
    expect(() => getMuddaBoundaries([years[0], years[2]], "maha", from, to)).toThrow();
    expect(() => getMuddaBoundaries(years, "maha", from - 10, to)).toThrow();
  });
});
