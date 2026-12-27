/**
 * The Mudda dasa over a life: one schedule per solar-return year laid end to end, its period
 * boundaries, and the event matcher of `dasha-timing.ts` run on them.
 *
 * `getMuddaBoundaries` is pure; `getMuddaYears` and `matchMuddaEvents` need Swiss Ephemeris.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import { dateToJulianDay, julianDayToDate, type DashaLevel } from "./dasha";
import {
  DASHA_TIMING_METHOD,
  matchLevelEvents,
  resolveEventRange,
  type DashaBoundary,
  type DashaEventMatchResult,
  type DashaLevelMatch,
  type EventMatchOptions,
} from "./dasha-timing";
import { calculateDhruvaChart } from "./dhruva";
import { calculateLahiriChart } from "./lahiri";
import { EphemerisTracker, mergeEphemerisUsage, type EphemerisUsage, type NodeConvention } from "./bodies";
import { generateMuddaPeriods, type MuddaFirstPeriod, type MuddaLevel, type MuddaPeriod, type MuddaPeriods } from "./mudda";
import { returnTargetLongitude, solarReturnNear, trackedSun, type ReturnTarget } from "./mudda-chart";

const TROPICAL_YEAR_DAYS = 365.2422;
const MUDDA_LEVELS: readonly MuddaLevel[] = ["maha", "antar", "pratyantar"];

/** One solar-return year of the Mudda dasa. */
export interface MuddaYear extends MuddaPeriods {
  returnJd: number;
  nextReturnJd: number;
}

function periodsAt(periods: readonly MuddaPeriod[], level: number, depth = 0): MuddaPeriod[] {
  if (depth === level) return [...periods];
  return periods.flatMap((p) => {
    if (!p.periods) throw new Error("The Mudda years must be generated down to the matched level");
    return periodsAt(p.periods, level, depth + 1);
  });
}

/**
 * Every boundary of `level` in consecutive Mudda years, from the start of the period holding
 * `fromJd` to the end of the period holding `toJd`. A solar return is a boundary at every level
 * (`yearStart`). The years must be consecutive (each opens where the previous one closes).
 */
export function getMuddaBoundaries(years: readonly MuddaYear[], level: MuddaLevel, fromJd: number, toJd: number): DashaBoundary[] {
  const target = MUDDA_LEVELS.indexOf(level);
  if (target < 0) throw new Error(`Unknown Mudda level: ${String(level)}`);
  if (!(toJd > fromJd)) throw new Error("The range must end after it starts");
  if (years.length === 0) throw new Error("Give at least one Mudda year");
  for (let i = 1; i < years.length; i++) {
    if (years[i].returnJd !== years[i - 1].nextReturnJd) throw new Error("The Mudda years must be consecutive");
  }
  if (fromJd < years[0].returnJd || toJd > years[years.length - 1].nextReturnJd) {
    throw new Error("The range must lie inside the Mudda years");
  }
  const all = years.flatMap((year) => periodsAt(year.periods, target).map((p, i) => ({ p, yearStart: i === 0 })));
  const changes = (entering: string[] | undefined, leaving: string[] | undefined, yearStart: boolean): DashaLevel => {
    if (yearStart || !entering || !leaving) return "maha";
    const i = entering.findIndex((lord, k) => lord !== leaving[k]);
    return MUDDA_LEVELS[i < 0 ? target : i];
  };
  const make = (jd: number, entering: string[] | undefined, leaving: string[] | undefined, yearStart: boolean): DashaBoundary => ({
    jd,
    date: julianDayToDate(jd),
    ...(entering ? { entering } : {}),
    ...(leaving ? { leaving } : {}),
    changes: changes(entering, leaving, yearStart),
    ...(yearStart ? { yearStart: true } : {}),
  });
  const out: DashaBoundary[] = [];
  let last = -1;
  all.forEach(({ p, yearStart }, i) => {
    if (p.endJd <= fromJd || p.startJd > toJd) return;
    out.push(make(p.startJd, p.path, i > 0 ? all[i - 1].p.path : undefined, yearStart));
    last = i;
  });
  if (last >= 0) {
    const next = all[last + 1];
    out.push(make(all[last].p.endJd, next?.p.path, all[last].p.path, next ? next.yearStart : false));
  }
  return out;
}

export interface MuddaYearsInput {
  /** UT instant of birth. */
  birth: Date;
  latitude: number;
  longitude: number;
  /** Years laid end to end: the year holding `from` up to the year after the one holding `to`. */
  from: Date | number;
  to: Date | number;
  /** Frame of the birth Moon's nakshatra. Default "dhruva". */
  nakshatraFrame?: "dhruva" | "lahiri";
  /** Default "balance". */
  firstPeriod?: MuddaFirstPeriod;
  /** 1 maha, 2 antar, 3 pratyantar (default). */
  depth?: 1 | 2 | 3;
  returnTarget?: ReturnTarget;
  node?: NodeConvention;
  strictEphemeris?: boolean;
}

/**
 * Consecutive Mudda years covering a range, each closing on the solar return that opens the next.
 * The range must start at birth or later.
 */
export function getMuddaYears(input: MuddaYearsInput): { years: MuddaYear[]; ephemerisUsage: EphemerisUsage } {
  const birthJd = dateToJulianDay(input.birth);
  const fromJd = typeof input.from === "number" ? input.from : dateToJulianDay(input.from);
  const toJd = typeof input.to === "number" ? input.to : dateToJulianDay(input.to);
  if (!(toJd > fromJd)) throw new Error("The range must end after it starts");
  if (fromJd < birthJd - 1) throw new Error("The Mudda range must start at birth or later");
  const node = input.node ?? DEFAULT_NODE_CONVENTION;
  const base = { date: input.birth, latitude: input.latitude, longitude: input.longitude, node, strictEphemeris: input.strictEphemeris };
  const natal = (input.nakshatraFrame ?? "dhruva") === "dhruva" ? calculateDhruvaChart(base) : calculateLahiriChart(base);
  const moon = natal.points.moon;
  if (!moon) throw new Error("The birth Moon is needed (timed chart)");
  const tracker = new EphemerisTracker("swiss", input.strictEphemeris);
  const natalSun = returnTargetLongitude(trackedSun(tracker, birthJd), input.returnTarget);

  let completed = Math.max(0, Math.floor((fromJd - birthJd) / TROPICAL_YEAR_DAYS) - 1);
  let returnJd = solarReturnNear(natalSun, birthJd + completed * TROPICAL_YEAR_DAYS);
  const years: MuddaYear[] = [];
  // The year after the one holding `to` supplies what starts at the last boundary.
  while (years.length === 0 || years[years.length - 1].returnJd <= toJd) {
    const nextReturnJd = solarReturnNear(natalSun, returnJd + TROPICAL_YEAR_DAYS);
    trackedSun(tracker, returnJd);
    const periods = generateMuddaPeriods({
      returnJd,
      nextReturnJd,
      completedYears: completed,
      birthNakshatraNumber: moon.nakshatraNumber,
      birthElapsedFraction: moon.elapsedFraction,
      firstPeriod: input.firstPeriod,
      depth: input.depth ?? 3,
    });
    years.push({ ...periods, returnJd, nextReturnJd });
    returnJd = nextReturnJd;
    completed++;
  }
  // Drop leading years that end before the range (the first guess starts a year early).
  while (years.length > 1 && years[1].returnJd <= fromJd) years.shift();
  return { years, ephemerisUsage: mergeEphemerisUsage(natal.ephemerisUsage, tracker.usage()) };
}

export interface MuddaEventMatchInput extends EventMatchOptions {
  birth: Date;
  latitude: number;
  longitude: number;
  /** Levels matched: 1 maha, 2 antar, 3 pratyantar (default). */
  depth?: 1 | 2 | 3;
  nakshatraFrame?: "dhruva" | "lahiri";
  firstPeriod?: MuddaFirstPeriod;
  returnTarget?: ReturnTarget;
  node?: NodeConvention;
  strictEphemeris?: boolean;
}

export interface MuddaEventMatchResult extends Omit<DashaEventMatchResult, "system"> {
  system: "mudda";
  nakshatraFrame: "dhruva" | "lahiri";
  firstPeriod: MuddaFirstPeriod;
  returnTarget: ReturnTarget;
  /** The solar-return years laid end to end. */
  years: { completedYears: number; firstLord: string; returnUtc: Date; nextReturnUtc: Date }[];
  ephemerisUsage: EphemerisUsage;
}

/** `matchDashaEvents` for the Mudda dasa: nearest boundary per level and its chance, over the solar-return years. */
export function matchMuddaEvents(input: MuddaEventMatchInput): MuddaEventMatchResult {
  const depth = input.depth ?? 3;
  if (![1, 2, 3].includes(depth)) throw new Error("depth must be 1, 2 or 3");
  const birthJd = dateToJulianDay(input.birth);
  const { eventJds, fromJd, toJd, resolutionDays } = resolveEventRange(input, birthJd);
  const nakshatraFrame = input.nakshatraFrame ?? "dhruva";
  const firstPeriod = input.firstPeriod ?? "balance";
  const returnTarget = input.returnTarget ?? "exact";
  const { years, ephemerisUsage } = getMuddaYears({ ...input, from: fromJd, to: toJd, depth, nakshatraFrame, firstPeriod, returnTarget });
  // The year of 0 completed years opens at the return nearest birth, which can fall a moment after it.
  const start = Math.max(fromJd, years[0].returnJd);
  if (eventJds.some((jd) => jd < start)) throw new Error("Every event must fall inside the Mudda years");
  const levels: DashaLevelMatch[] = MUDDA_LEVELS.slice(0, depth).map((level) =>
    matchLevelEvents(level, getMuddaBoundaries(years, level, start, toJd), eventJds, start, toJd, resolutionDays)
  );
  return {
    system: "mudda",
    nakshatraFrame,
    firstPeriod,
    returnTarget,
    range: { from: julianDayToDate(start), to: julianDayToDate(toJd), fromJd: start, toJd },
    resolutionDays,
    levels,
    years: years.map((y) => ({ completedYears: y.completedYears, firstLord: y.firstLord, returnUtc: julianDayToDate(y.returnJd), nextReturnUtc: julianDayToDate(y.nextReturnJd) })),
    ephemerisUsage,
    method: DASHA_TIMING_METHOD,
  };
}
