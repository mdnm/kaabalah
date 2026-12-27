/**
 * Dasha periods on given dates: Vimshottari and Yogini (maha down to prana) and the Mudda dasa of
 * the solar-return year holding each date (maha, antar, pratyantar). Requires Swiss Ephemeris.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import {
  activeDashaChain,
  dateToJulianDay,
  findActiveDasha,
  type DashaCastPoint,
  type DashaDepth,
  type DashaLevel,
  type DashaSchedule,
  type DashaYearKind,
} from "./dasha";
import { getJyotishChart, type NakshatraFrame } from "./index";
import { getMuddaDasha, type ReturnTarget } from "./mudda-chart";
import { findActiveMudda, type MuddaFirstPeriod, type MuddaLevel } from "./mudda";
import type { NodeConvention } from "./bodies";
import { findEclipses, type EclipseKind, type EclipseType } from "../eclipses";
import { calculateBodyAtJulianDay, CalcFlag, Planet } from "../swisseph";
import { normalizeDegrees } from "./frames";

const TROPICAL_YEAR_DAYS = 365.2422;

export interface DashaLookupPeriod {
  level: DashaLevel | MuddaLevel;
  lord: string;
  start: Date;
  end: Date;
  /** Mudda only: the period is one of the two fragments of a lord cut by the year. */
  fragment?: "opening" | "closing";
  /**
   * Vimshottari and Yogini: how many minutes of birth-time error move a boundary of this period
   * onto the date (the date's distance to the nearer boundary over `birthTime.daysPerMinute`).
   */
  marginMinutes?: number;
  /** With `eclipses`: the eclipses inside a Rahu or Ketu period of three years or less. */
  eclipses?: NodePeriodEclipse[];
}

export interface NodePeriodEclipse {
  kind: EclipseKind;
  type: EclipseType;
  instant: Date;
  /** Tropical longitude of the eclipsed body. */
  longitude: number;
  /** The node the eclipsed body stands nearer to. */
  nearNode: "rahu" | "ketu";
  /** The eclipse falls at the period's own node. */
  sameNode: boolean;
  /** Before or on the date read. */
  beforeDate: boolean;
}

export const DASHA_LOOKUP_METHOD = Object.freeze({
  birthTime:
    "A later birth moves the starting point forward in its nakshatra and every Vimshottari and Yogini boundary by the same amount: `birthTime.daysPerMinute` is that shift per minute of birth time (measured on the chart ten minutes later), and a period's `marginMinutes` is how far the birth time can be off before a boundary of that period reaches the date. A period whose margin is smaller than the birth time's uncertainty may not be the one running.",
  eclipses:
    "An eclipse during a Rahu or Ketu period, above all one at that node, makes the period harder than its texts alone suggest. `eclipses` lists the eclipses (global maximum) inside each Rahu or Ketu period of three years or less, with the node the eclipsed body stands nearer to (the chart's node convention).",
});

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
  /** Vimshottari/Yogini year length; overrides `dashaYear`. Default as in `getJyotishChart`. */
  yearLengthDays?: number;
  /** Named Vimshottari/Yogini year (`DASHA_YEAR_KINDS`). */
  dashaYear?: DashaYearKind;
  /** Point the Vimshottari and Yogini dashas are cast from. Default "moon"; Mudda always uses the Moon. */
  dashaFrom?: DashaCastPoint;
  /** Vimshottari/Yogini levels: 1 maha ... 5 prana. Default 3. */
  depth?: DashaDepth;
  /** Add the Mudda dasa of each date's solar-return year. Default true. */
  mudda?: boolean;
  muddaFirstPeriod?: MuddaFirstPeriod;
  returnTarget?: ReturnTarget;
  strictEphemeris?: boolean;
  /** List the eclipses inside the Rahu and Ketu periods (three years or shorter). Default false. */
  eclipses?: boolean;
}

export interface DashaLookup {
  nakshatraFrame: NakshatraFrame;
  yearLengthDays: number;
  dashaYear: DashaYearKind | "custom";
  dashaFrom: DashaCastPoint;
  depth: DashaDepth;
  /** Shift of every Vimshottari and Yogini boundary per minute of birth time, in days. */
  birthTime: { daysPerMinute: number };
  entries: DashaLookupEntry[];
  method: typeof DASHA_LOOKUP_METHOD;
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
    dashaYear: input.dashaYear,
    dashaFrom: input.dashaFrom,
    strictEphemeris: input.strictEphemeris,
    dashaDepth: 1,
    // One day past the latest date so a date on the last boundary is still covered.
    through: latest > birthJd ? new Date(input.birth.getTime() + (latest - birthJd + 1) * 86400000) : undefined,
  });
  if (!chart.vimshottari || !chart.yogini) throw new Error("A timed chart is needed (the starting point of the dashas)");
  // Ten minutes later: every boundary moves by the same amount.
  const later = getJyotishChart({
    date: new Date(input.birth.getTime() + 10 * 60000),
    latitude: input.latitude,
    longitude: input.longitude,
    nakshatraFrame: input.nakshatraFrame,
    node: input.node,
    yearLengthDays: input.yearLengthDays,
    dashaYear: input.dashaYear,
    dashaFrom: input.dashaFrom,
    strictEphemeris: input.strictEphemeris,
    dashaDepth: 1,
  });
  const daysPerMinute = Math.abs(later.vimshottari!.mahas[0].startJd - chart.vimshottari.mahas[0].startJd) / 10;
  const eclipseCache = new Map<string, NodePeriodEclipse[]>();
  const nodeEclipses = (p: { lord: string; start: Date; end: Date }, jd: number): NodePeriodEclipse[] | undefined => {
    const node = p.lord === "rahu" || p.lord === "sankata" ? "rahu" : p.lord === "ketu" ? "ketu" : null;
    if (!input.eclipses || !node || p.end.getTime() - p.start.getTime() > 3 * 365.25 * 86400000) return undefined;
    const key = `${p.start.getTime()}-${p.end.getTime()}`;
    let found = eclipseCache.get(key);
    if (!found) {
      found = findEclipses({ start: p.start, end: p.end }).eclipses.map((e) => {
        const rahu = calculateBodyAtJulianDay(e.jd, (input.node ?? DEFAULT_NODE_CONVENTION) === "true" ? Planet.TRUE_NODE : Planet.MEAN_NODE, CalcFlag.SWISS_EPH).longitude;
        const d = Math.abs(normalizeDegrees(e.longitude - rahu + 180) - 180);
        const nearNode = d <= 90 ? "rahu" : "ketu";
        return { kind: e.kind, type: e.type, instant: e.instant, longitude: e.longitude, nearNode, sameNode: false, beforeDate: false } as NodePeriodEclipse;
      });
      eclipseCache.set(key, found);
    }
    return found.map((e) => ({ ...e, sameNode: e.nearNode === node, beforeDate: dateToJulianDay(e.instant) <= jd }));
  };
  const chain = (schedule: DashaSchedule, jd: number) =>
    jd < birthJd
      ? []
      : activeDashaChain(findActiveDasha(schedule, jd, depth)).map((p) => {
          const eclipses = nodeEclipses(p, jd);
          return {
            ...brief(p),
            marginMinutes: daysPerMinute > 0 ? Math.min(jd - p.startJd, p.endJd - jd) / daysPerMinute : Infinity,
            ...(eclipses ? { eclipses } : {}),
          };
        });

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
    return {
      completedYears: year.completedYears,
      returnUtc: year.returnUtc,
      nextReturnUtc: year.nextReturnUtc,
      periods: periods.map((p) => {
        const eclipses = nodeEclipses(p, jd);
        return { ...brief(p), ...(eclipses ? { eclipses } : {}) };
      }),
    };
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
  return { nakshatraFrame: chart.nakshatraFrame, yearLengthDays: chart.yearLengthDays, dashaYear: chart.dashaYear, dashaFrom: chart.dashaFrom, depth: depth as DashaDepth, birthTime: { daysPerMinute }, entries, intervalConvention: "half-open [start, end)", method: DASHA_LOOKUP_METHOD };
}
