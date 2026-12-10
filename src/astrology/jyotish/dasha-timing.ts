/**
 * Timing tools on top of a Vimshottari or Yogini schedule: the age at each period start, the
 * period boundaries of a level, and an event matcher that measures how close known dates fall to
 * those boundaries against the chance that a random date falls as close.
 *
 * Pure arithmetic, no ephemeris.
 */

import {
  DASHA_LEVELS,
  activeDashaChain,
  dateToJulianDay,
  findActiveDasha,
  getDashaSubPeriods,
  julianDayToDate,
  type DashaDepth,
  type DashaLevel,
  type DashaPeriod,
  type DashaSchedule,
  type DashaSystem,
} from "./dasha";

/** Mean Gregorian year, the unit of the ages. */
export const AGE_YEAR_DAYS = 365.2425;

export const DASHA_TIMING_METHOD = Object.freeze({
  ages: "Age at a period start = (start - birth) in mean Gregorian years of 365.2425 days; the first maha's pre-birth start gives a negative age.",
  boundaries:
    "A boundary of a level is the start of any period of that level; a maha boundary is also an antar, pratyantar, sookshma and prana boundary.",
  distance: "Signed distance = event - nearest boundary, in days: positive when the event falls after the boundary.",
  chance:
    "The share of the range (birth to its end) lying at least as close to a boundary of the level as the event did: the chance that a date drawn uniformly from the range does as well. The distance is taken as at least `resolutionDays` (half a day for dates known to the day).",
  combined:
    "Fisher's method over the events of one level and system: X = -2 sum ln(chance), compared with a chi-square of 2n degrees of freedom. A small combined chance says the events sit closer to the boundaries than random dates would; levels and systems are not independent of each other.",
  multipleTests:
    "Reading only the smallest of several combined chances (levels times systems) overstates it. `summarizeEventMatches` reports that smallest one with a Bonferroni adjustment (times the number of combined chances read, capped at 1); the levels overlap, so the adjustment is conservative.",
  range:
    "The chance assumes an event could have fallen on any date of the range. When the events can only belong to part of the life (adult events, say), start the range there.",
  mudda:
    "Mudda: one schedule per solar-return year (maha, antar, pratyantar), laid end to end from the year holding the range start to the year after the range end. Each solar return is a boundary at every level (`yearStart`); with the balance first period the first lord's two fragments make two boundaries in the year (where the opening fragment ends and where the closing one starts), not one at the return. The two first-period rules (`MUDDA_METHOD.firstPeriod`) move every boundary of the year, so match against the rule the events are expected under (`balance` by default, `full` the other common reading).",
});

export interface DashaAgeRow {
  level: DashaLevel;
  lord: string;
  start: Date;
  startJd: number;
  /** Decimal age at the start, in mean Gregorian years. */
  ageYears: number;
  /** Whole years and months of that age (negative ages: both negative or zero). */
  age: { years: number; months: number };
  startsBeforeBirth: boolean;
}

function ageOf(startJd: number, birthJd: number): { ageYears: number; age: { years: number; months: number } } {
  const ageYears = (startJd - birthJd) / AGE_YEAR_DAYS;
  const sign = ageYears < 0 ? -1 : 1;
  const totalMonths = Math.floor(Math.abs(ageYears) * 12 + 1e-9);
  return { ageYears, age: { years: sign * Math.floor(totalMonths / 12), months: sign * (totalMonths % 12) || 0 } };
}

/**
 * The age at the start of every maha (and, with `depth: 2`, every antar) of the schedule.
 * Antars that ended before birth are left out, as the schedule leaves them out.
 */
export function getDashaAgeTable(schedule: DashaSchedule, options: { depth?: 1 | 2 } = {}): DashaAgeRow[] {
  const depth = options.depth ?? 1;
  if (depth !== 1 && depth !== 2) throw new Error("depth must be 1 or 2");
  const rows: DashaAgeRow[] = [];
  const push = (p: DashaPeriod) =>
    rows.push({ level: p.level, lord: p.lord, start: p.start, startJd: p.startJd, ...ageOf(p.startJd, schedule.birthJd), startsBeforeBirth: p.startsBeforeBirth });
  for (const maha of schedule.mahas) {
    push(maha);
    if (depth === 2) {
      for (const antar of maha.antars ?? getDashaSubPeriods(schedule, maha).filter((a) => a.endJd > schedule.birthJd)) {
        if (antar.startJd !== maha.startJd) push(antar);
      }
    }
  }
  return rows;
}

/** A boundary: the instant where `entering` starts and `leaving` ends, with the levels' lord paths. */
export interface DashaBoundary {
  jd: number;
  date: Date;
  /** Lords from the maha down to the level of the period that starts here; absent past the schedule's end. */
  entering?: string[];
  /** Same for the period that ends here; absent before the schedule's start. */
  leaving?: string[];
  /** Highest level that changes here (a maha change is also a change of every lower level). */
  changes: DashaLevel;
  /** Mudda only: a solar return, where a new year's periods begin. */
  yearStart?: boolean;
}

/**
 * Every boundary of `level` from the start of the period holding `fromJd` to the end of the period
 * holding `toJd`, sorted. The range must lie inside the schedule's generated range.
 */
export function getDashaBoundaries(schedule: DashaSchedule, level: DashaLevel, fromJd: number, toJd: number): DashaBoundary[] {
  const target = DASHA_LEVELS.indexOf(level);
  if (target < 0) throw new Error(`Unknown dasha level: ${String(level)}`);
  if (!(toJd > fromJd)) throw new Error("The range must end after it starts");
  const first = schedule.mahas[0];
  const last = schedule.mahas[schedule.mahas.length - 1];
  if (!first || fromJd < first.startJd || toJd > last.endJd) {
    throw new Error("The range must lie inside the schedule; generate it further with `through`");
  }
  const periods: { startJd: number; endJd: number; path: string[] }[] = [];
  const walk = (period: DashaPeriod, path: string[]) => {
    if (period.endJd <= fromJd || period.startJd > toJd) return;
    const lords = [...path, period.lord];
    if (DASHA_LEVELS.indexOf(period.level) === target) {
      periods.push({ startJd: period.startJd, endJd: period.endJd, path: lords });
      return;
    }
    for (const child of getDashaSubPeriods(schedule, period)) walk(child, lords);
  };
  for (const maha of schedule.mahas) walk(maha, []);

  const pathAt = (jd: number): string[] | undefined => {
    const chain = activeDashaChain(findActiveDasha(schedule, jd, (target + 1) as DashaDepth));
    return chain.length === target + 1 ? chain.map((p) => p.lord) : undefined;
  };
  const changeLevel = (entering: string[] | undefined, leaving: string[] | undefined): DashaLevel => {
    if (!entering || !leaving) return "maha";
    const i = entering.findIndex((lord, k) => lord !== leaving[k]);
    return DASHA_LEVELS[i < 0 ? target : i];
  };
  const make = (jd: number, entering: string[] | undefined, leaving: string[] | undefined): DashaBoundary => ({
    jd,
    date: julianDayToDate(jd),
    ...(entering ? { entering } : {}),
    ...(leaving ? { leaving } : {}),
    changes: changeLevel(entering, leaving),
  });
  const out = periods.map((p, i) => make(p.startJd, p.path, i > 0 ? periods[i - 1].path : pathAt(p.startJd - 1e-6)));
  const tail = periods[periods.length - 1];
  if (tail) out.push(make(tail.endJd, pathAt(tail.endJd), tail.path));
  return out;
}

/** Share of [fromJd, toJd] within `distance` days of a boundary. Boundaries sorted. */
export function boundaryCoverage(boundaryJds: readonly number[], distance: number, fromJd: number, toJd: number): number {
  const span = toJd - fromJd;
  if (!(span > 0)) throw new Error("The range must end after it starts");
  let covered = 0;
  let reach = fromJd;
  for (const b of boundaryJds) {
    const a = Math.max(b - distance, reach);
    const z = Math.min(b + distance, toJd);
    if (z > a) covered += z - a;
    reach = Math.max(reach, Math.min(b + distance, toJd));
  }
  return Math.min(1, covered / span);
}

/** Upper tail of a chi-square with an even number `2n` of degrees of freedom. */
function chiSquareEvenTail(x: number, n: number): number {
  const half = x / 2;
  let term = Math.exp(-half);
  let sum = term;
  for (let k = 1; k < n; k++) {
    term *= half / k;
    sum += term;
  }
  return Math.min(1, sum);
}

/** Fisher's combined chance for independent per-event chances. */
export interface EventMatchSummary {
  /** Number of combined chances read (levels over all systems). */
  tests: number;
  /** The smallest combined chance and where it is. */
  best: { system: string; level: DashaLevel; combinedChance: number };
  /** Bonferroni: best x tests, capped at 1. Conservative, since levels and systems overlap. */
  adjustedChance: number;
}

/** The smallest combined chance over several match results, adjusted for having looked at all of them. */
export function summarizeEventMatches(results: readonly { system: string; levels: readonly DashaLevelMatch[] }[]): EventMatchSummary {
  const rows = results.flatMap((r) => r.levels.map((l) => ({ system: r.system, level: l.level, combinedChance: l.combinedChance })));
  if (rows.length === 0) throw new Error("No match results to summarize");
  const best = rows.reduce((a, b) => (b.combinedChance < a.combinedChance ? b : a));
  return { tests: rows.length, best, adjustedChance: Math.min(1, best.combinedChance * rows.length) };
}

export function fisherCombinedChance(chances: readonly number[]): number {
  if (chances.length === 0) return 1;
  const x = -2 * chances.reduce((s, p) => s + Math.log(Math.max(p, Number.MIN_VALUE)), 0);
  return chiSquareEvenTail(x, chances.length);
}

export interface DashaEventMatch {
  event: Date;
  eventJd: number;
  /** Nearest boundary of the level. */
  boundary: DashaBoundary;
  /** Event - boundary, days. */
  distanceDays: number;
  /** Chance that a random date of the range falls at least as close to a boundary of this level. */
  chance: number;
  /** The periods running at the event, maha down to this level. */
  running: string[];
}

export interface DashaLevelMatch {
  level: DashaLevel;
  /** Boundaries of this level inside the range. */
  boundaryCount: number;
  /** Mean days between boundaries in the range. */
  meanSpacingDays: number;
  events: DashaEventMatch[];
  /** Fisher's method over the events' chances. */
  combinedChance: number;
}

export interface DashaEventMatchResult {
  system: DashaSystem;
  range: { from: Date; to: Date; fromJd: number; toJd: number };
  resolutionDays: number;
  levels: DashaLevelMatch[];
  method: typeof DASHA_TIMING_METHOD;
}

/** Events and range options shared by the Vimshottari/Yogini and Mudda matchers. */
export interface EventMatchOptions {
  events: readonly (Date | number)[];
  /** Range the chance is measured over. Default: birth to one mean year after the last event. */
  range?: { from: Date | number; to: Date | number };
  /** Smallest distance used for the chance (the precision of the dates). Default 0.5 day. */
  resolutionDays?: number;
}

export interface DashaEventMatchInput extends EventMatchOptions {
  schedule: DashaSchedule;
  /** Levels matched: 1 maha ... 5 prana. Default 3. */
  depth?: DashaDepth;
}

const toJd = (d: Date | number) => (typeof d === "number" ? d : dateToJulianDay(d));

/** @internal Validated event JDs and range (default: birth to one mean year after the last event). */
export function resolveEventRange(
  options: EventMatchOptions,
  birthJd: number
): { eventJds: number[]; fromJd: number; toJd: number; resolutionDays: number } {
  const resolutionDays = options.resolutionDays ?? 0.5;
  if (!(resolutionDays >= 0) || !Number.isFinite(resolutionDays)) throw new Error("resolutionDays must be a non-negative number");
  const eventJds = options.events.map(toJd);
  if (eventJds.length === 0) throw new Error("Give at least one event");
  if (eventJds.some((jd) => !Number.isFinite(jd))) throw new Error("Invalid event date");
  const fromJd = options.range ? toJd(options.range.from) : birthJd;
  const toJdValue = options.range ? toJd(options.range.to) : Math.max(...eventJds) + AGE_YEAR_DAYS;
  if (!(toJdValue > fromJd)) throw new Error("The range must end after it starts");
  if (eventJds.some((jd) => jd < fromJd || jd > toJdValue)) throw new Error("Every event must fall inside the range (by default from birth)");
  return { eventJds, fromJd, toJd: toJdValue, resolutionDays };
}

/**
 * @internal One level's match: each event's nearest boundary and its chance. `boundaries` sorted, from
 * the start of the period holding `fromJd` to the end of the period holding `toJd`.
 */
export function matchLevelEvents(
  level: DashaLevel,
  boundaries: readonly DashaBoundary[],
  eventJds: readonly number[],
  fromJd: number,
  toJd: number,
  resolutionDays: number
): DashaLevelMatch {
  if (boundaries.length === 0) throw new Error("No boundaries in the range");
  const jds = boundaries.map((b) => b.jd);
  const inside = jds.filter((jd) => jd >= fromJd && jd <= toJd).length;
  const events = eventJds.map((jd): DashaEventMatch => {
    let lo = 0;
    let hi = jds.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (jds[mid] <= jd) lo = mid;
      else hi = mid;
    }
    const nearest = Math.abs(jd - jds[lo]) <= Math.abs(jds[hi] - jd) ? lo : hi;
    const boundary = boundaries[nearest];
    const distanceDays = jd - boundary.jd;
    const running = (jd >= boundary.jd ? boundary.entering : boundary.leaving) ?? [];
    return {
      event: julianDayToDate(jd),
      eventJd: jd,
      boundary,
      distanceDays,
      chance: boundaryCoverage(jds, Math.max(Math.abs(distanceDays), resolutionDays), fromJd, toJd),
      running,
    };
  });
  return {
    level,
    boundaryCount: inside,
    meanSpacingDays: (toJd - fromJd) / Math.max(1, inside),
    events,
    combinedChance: fisherCombinedChance(events.map((e) => e.chance)),
  };
}

/** Nearest boundary at each level for each event, with the chance of doing as well at random. */
export function matchDashaEvents(input: DashaEventMatchInput): DashaEventMatchResult {
  const { schedule } = input;
  const depth = input.depth ?? 3;
  if (![1, 2, 3, 4, 5].includes(depth)) throw new Error("depth must be an integer 1..5");
  const { eventJds, fromJd, toJd: toJdValue, resolutionDays } = resolveEventRange(input, schedule.birthJd);
  const levels: DashaLevelMatch[] = [];
  for (let l = 0; l < depth; l++) {
    const level = DASHA_LEVELS[l];
    levels.push(matchLevelEvents(level, getDashaBoundaries(schedule, level, fromJd, toJdValue), eventJds, fromJd, toJdValue, resolutionDays));
  }
  return {
    system: schedule.system,
    range: { from: julianDayToDate(fromJd), to: julianDayToDate(toJdValue), fromJd, toJd: toJdValue },
    resolutionDays,
    levels,
    method: DASHA_TIMING_METHOD,
  };
}
