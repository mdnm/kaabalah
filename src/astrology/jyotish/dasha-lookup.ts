/**
 * Dasha periods on given dates: Vimshottari and Yogini (maha down to prana) and the Mudda dasa of
 * the solar-return year holding each date (maha, antar, pratyantar). Requires Swiss Ephemeris.
 */

import { activeDashaChain, dateToJulianDay, findActiveDasha, type DashaDepth, type DashaLevel, type DashaSchedule } from "./dasha";
import { getJyotishChart, type NakshatraFrame } from "./index";
import { getMuddaDasha, type ReturnTarget } from "./mudda-chart";
import { findActiveMudda, type MuddaFirstPeriod, type MuddaLevel } from "./mudda";
import type { NodeConvention } from "./bodies";

const TROPICAL_YEAR_DAYS = 365.2422;

export interface DashaLookupPeriod {
  level: DashaLevel | MuddaLevel;
  lord: string;
  start: Date;
  end: Date;
  /** Mudda only: the period is one of the two fragments of a lord cut by the year. */
  fragment?: "opening" | "closing";
}

export interface DashaLookupEntry {
  date: Date;
  vimshottari: DashaLookupPeriod[];
  yogini: DashaLookupPeriod[];
  /** Absent when `mudda` is false; null before birth. */
  mudda?: { completedYears: number; returnUtc: Date; nextReturnUtc: Date; periods: DashaLookupPeriod[] } | null;
}

export interface DashaLookupInput {
  /** UT instant of birth. */
  birth: Date;
  latitude: number;
  longitude: number;
  dates: readonly Date[];
  /** Frame of the birth Moon's nakshatra for every clock. Default "dhruva". */
  nakshatraFrame?: NakshatraFrame;
  node?: NodeConvention;
  /** Vimshottari/Yogini year length. Default as in `getJyotishChart`. */
  yearLengthDays?: number;
  /** Vimshottari/Yogini levels: 1 maha ... 5 prana. Default 3. */
  depth?: DashaDepth;
  /** Add the Mudda dasa of each date's solar-return year. Default true. */
  mudda?: boolean;
  muddaFirstPeriod?: MuddaFirstPeriod;
  returnTarget?: ReturnTarget;
  strictEphemeris?: boolean;
}

export interface DashaLookup {
  nakshatraFrame: NakshatraFrame;
  yearLengthDays: number;
  depth: DashaDepth;
  entries: DashaLookupEntry[];
  intervalConvention: "half-open [start, end)";
}

const brief = (p: { level: DashaLevel | MuddaLevel; lord: string; start: Date; end: Date; fragment?: "opening" | "closing" }): DashaLookupPeriod => ({
  level: p.level,
  lord: p.lord,
  start: p.start,
  end: p.end,
  ...(p.fragment ? { fragment: p.fragment } : {}),
});

/** The periods running on each date. Dates before birth get empty lists. */
export function getDashasOnDates(input: DashaLookupInput): DashaLookup {
  const depth = input.depth ?? 3;
  if (![1, 2, 3, 4, 5].includes(depth)) throw new Error("depth must be an integer 1..5");
  if (input.dates.length === 0) throw new Error("Give at least one date");
  const birthJd = dateToJulianDay(input.birth);
  const jds = input.dates.map((d) => dateToJulianDay(d));
  if (jds.some((jd) => !Number.isFinite(jd))) throw new Error("Invalid date");
  const latest = Math.max(...jds);
  const chart = getJyotishChart({
    date: input.birth,
    latitude: input.latitude,
    longitude: input.longitude,
    nakshatraFrame: input.nakshatraFrame,
    node: input.node,
    yearLengthDays: input.yearLengthDays,
    strictEphemeris: input.strictEphemeris,
    dashaDepth: 1,
    // One day past the latest date so a date on the last boundary is still covered.
    through: latest > birthJd ? new Date(input.birth.getTime() + (latest - birthJd + 1) * 86400000) : undefined,
  });
  if (!chart.vimshottari || !chart.yogini) throw new Error("The birth Moon is needed (timed chart)");
  const chain = (schedule: DashaSchedule, jd: number) => (jd < birthJd ? [] : activeDashaChain(findActiveDasha(schedule, jd, depth)).map(brief));

  const muddaYears = new Map<number, ReturnType<typeof getMuddaDasha>>();
  const muddaOf = (completedYears: number) => {
    let year = muddaYears.get(completedYears);
    if (!year) {
      year = getMuddaDasha({
        birth: input.birth,
        latitude: input.latitude,
        longitude: input.longitude,
        completedYears,
        nakshatraFrame: input.nakshatraFrame,
        node: input.node,
        firstPeriod: input.muddaFirstPeriod,
        returnTarget: input.returnTarget,
        strictEphemeris: input.strictEphemeris,
        depth: 3,
      });
      muddaYears.set(completedYears, year);
    }
    return year;
  };
  const muddaAt = (jd: number): DashaLookupEntry["mudda"] => {
    if (jd < birthJd) return null;
    let completed = Math.max(0, Math.floor((jd - birthJd) / TROPICAL_YEAR_DAYS));
    let year = muddaOf(completed);
    while (jd < year.returnJd && completed > 0) year = muddaOf(--completed);
    while (jd >= year.nextReturnJd) year = muddaOf(++completed);
    // The year of completed 0 opens at the solar return nearest birth, which can fall just after it.
    if (jd < year.returnJd) return null;
    const periods = findActiveMudda(year.periods, jd);
    return { completedYears: year.completedYears, returnUtc: year.returnUtc, nextReturnUtc: year.nextReturnUtc, periods: periods.map(brief) };
  };

  const entries = input.dates.map((date, i): DashaLookupEntry => {
    const jd = jds[i];
    return {
      date,
      vimshottari: chain(chart.vimshottari!, jd),
      yogini: chain(chart.yogini!, jd),
      ...(input.mudda === false ? {} : { mudda: muddaAt(jd) }),
    };
  });
  return { nakshatraFrame: chart.nakshatraFrame, yearLengthDays: chart.yearLengthDays, depth: depth as DashaDepth, entries, intervalConvention: "half-open [start, end)" };
}
