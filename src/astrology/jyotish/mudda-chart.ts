/**
 * Ephemeris wrapper for the Mudda dasa: the solar returns that bound the year, the birth Moon's
 * nakshatra and the annual chart, with every period lord read in the D1, D60, D45 and D40.
 * Requires Swiss Ephemeris.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import { Planet } from "../swisseph";
import { findSolarReturns } from "../returns";
import { dateToJulianDay, julianDayToDate } from "./dasha";
import { calculateDhruvaChart } from "./dhruva";
import { calculateLahiriChart } from "./lahiri";
import { getFrameLongitudes, type VargaFrame } from "./index";
import { EphemerisTracker, ephemerisFlags, mergeEphemerisUsage, type EphemerisUsage, type NodeConvention } from "./bodies";
import { normalizeDegrees } from "./frames";
import {
  MUDDA_METHOD,
  generateMuddaPeriods,
  getDashaPairNote,
  getMuddaAntarRelation,
  readMuddaLords,
  type MuddaAntarRelation,
  type MuddaFirstPeriod,
  type MuddaLongitudes,
  type MuddaLord,
  type MuddaLordReading,
  type MuddaPairNote,
  type MuddaPeriod,
  type MuddaPeriods,
} from "./mudda";

const TROPICAL_YEAR_DAYS = 365.2422;
const RETURN_WINDOW_DAYS = 4;

export interface MuddaDashaInput {
  /** UT instant of birth. */
  birth: Date;
  latitude: number;
  longitude: number;
  /** Years completed at the solar return that opens the year (0 = the year from birth). */
  completedYears: number;
  /** Where the annual chart is cast. Default: the birthplace. */
  returnLatitude?: number;
  returnLongitude?: number;
  /** Frame of the birth Moon's nakshatra (and so of the balance). Default "dhruva". */
  nakshatraFrame?: "dhruva" | "lahiri";
  /** Frame of the annual chart's signs. Default "tropical". */
  signFrame?: Exclude<VargaFrame, "dhruva">;
  /** Default "balance". */
  firstPeriod?: MuddaFirstPeriod;
  /** 1 maha, 2 antar (default), 3 pratyantar. */
  depth?: 1 | 2 | 3;
  /**
   * The natal Sun the return is solved for: `exact` (default) as computed; `arcsecond` floors it to
   * the whole arcsecond (the return then comes up to 24 s earlier).
   */
  returnTarget?: ReturnTarget;
  node?: NodeConvention;
  strictEphemeris?: boolean;
}

export interface MuddaPeriodReading extends Omit<MuddaPeriod, "periods"> {
  /** Antar and pratyantar: how this lord stands to the maha lord in the D60. */
  fromMaha?: MuddaAntarRelation;
  /** Antar: a fixed note for the maha/antar pair. */
  note?: MuddaPairNote;
  periods?: MuddaPeriodReading[];
}

export interface MuddaDasha extends Omit<MuddaPeriods, "periods"> {
  returnUtc: Date;
  returnJd: number;
  nextReturnUtc: Date;
  nextReturnJd: number;
  birthNakshatra: { frame: "dhruva" | "lahiri"; number: number; id: string; elapsedFraction: number; remainingFraction: number };
  annualChart: { signFrame: "tropical" | "lahiri"; latitude: number; longitude: number; node: NodeConvention; longitudes: MuddaLongitudes };
  /** Every lord read in the annual D1, D60, D45 and D40. */
  lords: Record<MuddaLord, MuddaLordReading>;
  periods: MuddaPeriodReading[];
  method: typeof MUDDA_METHOD;
  ephemerisUsage: EphemerisUsage;
}

/**
 * @internal The Sun at `jd`, through a tracker so `strictEphemeris` and the provenance cover the
 * instants that bound the year (the root solver samples within a few days of them).
 */
export function trackedSun(tracker: EphemerisTracker, jd: number): number {
  return normalizeDegrees(tracker.calc(jd, Planet.SUN, ephemerisFlags("swiss")).longitude);
}

export const RETURN_TARGETS = ["exact", "arcsecond"] as const;
export type ReturnTarget = (typeof RETURN_TARGETS)[number];

/** @internal The natal Sun a Varshaphala return is solved for: exact or floored to the arcsecond. */
export function returnTargetLongitude(natalSun: number, target: ReturnTarget = "exact"): number {
  if (target === "exact") return natalSun;
  if (target !== "arcsecond") throw new Error(`Unknown returnTarget: ${String(target)}`);
  return Math.floor(natalSun * 3600 + 1e-9) / 3600;
}

/** @internal JD of the solar return (Sun back on `natalSun`) nearest `approxJd`. */
export function solarReturnNear(natalSun: number, approxJd: number): number {
  const result = findSolarReturns({
    natalLongitude: natalSun,
    from: julianDayToDate(approxJd - RETURN_WINDOW_DAYS),
    to: julianDayToDate(approxJd + RETURN_WINDOW_DAYS),
    stepDays: 0.5,
  });
  if (result.crossings.length === 0) throw new Error("Failed to locate the solar return near the anniversary");
  return result.crossings.reduce((best, c) => (Math.abs(c.jd - approxJd) < Math.abs(best.jd - approxJd) ? c : best)).jd;
}

function annotate(period: MuddaPeriod, lords: Record<MuddaLord, MuddaLordReading>): MuddaPeriodReading {
  const { periods, ...rest } = period;
  const out: MuddaPeriodReading = { ...rest };
  if (period.level !== "maha") {
    const maha = period.path[0];
    out.fromMaha = getMuddaAntarRelation(lords[maha], lords[period.lord]);
    if (period.level === "antar") {
      const note = getDashaPairNote(maha, period.lord);
      if (note) out.note = note;
    }
  }
  if (periods) out.periods = periods.map((p) => annotate(p, lords));
  return out;
}

/** Mudda dasa of one solar-return year, with the period lords read in the annual chart. */
export function getMuddaDasha(input: MuddaDashaInput): MuddaDasha {
  const nakshatraFrame = input.nakshatraFrame ?? "dhruva";
  const signFrame = input.signFrame ?? "tropical";
  const node = input.node ?? DEFAULT_NODE_CONVENTION;
  if (!Number.isInteger(input.completedYears) || input.completedYears < 0) throw new Error("completedYears must be a non-negative integer");
  const birthJd = dateToJulianDay(input.birth);
  const natalBase = { date: input.birth, latitude: input.latitude, longitude: input.longitude, node, strictEphemeris: input.strictEphemeris };
  const natal = nakshatraFrame === "dhruva" ? calculateDhruvaChart(natalBase) : calculateLahiriChart(natalBase);
  const moon = natal.points.moon;
  if (!moon) throw new Error("The birth Moon is needed (timed chart)");

  const sunTracker = new EphemerisTracker("swiss", input.strictEphemeris);
  const natalSun = returnTargetLongitude(trackedSun(sunTracker, birthJd), input.returnTarget);
  const returnJd = solarReturnNear(natalSun, birthJd + input.completedYears * TROPICAL_YEAR_DAYS);
  const nextReturnJd = solarReturnNear(natalSun, returnJd + TROPICAL_YEAR_DAYS);
  trackedSun(sunTracker, returnJd);
  trackedSun(sunTracker, nextReturnJd);

  const latitude = input.returnLatitude ?? input.latitude;
  const longitude = input.returnLongitude ?? input.longitude;
  const annualBase = { date: julianDayToDate(returnJd), julianDayUt: returnJd, latitude, longitude, node, strictEphemeris: input.strictEphemeris };
  const dhruva = calculateDhruvaChart(annualBase);
  const lahiri = calculateLahiriChart(annualBase);
  const longitudes = getFrameLongitudes({ dhruva, lahiri }, signFrame) as MuddaLongitudes;
  const lords = readMuddaLords(longitudes);

  const schedule = generateMuddaPeriods({
    returnJd,
    nextReturnJd,
    completedYears: input.completedYears,
    birthNakshatraNumber: moon.nakshatraNumber,
    birthElapsedFraction: moon.elapsedFraction,
    firstPeriod: input.firstPeriod,
    depth: input.depth,
  });

  return {
    ...schedule,
    returnUtc: julianDayToDate(returnJd),
    returnJd,
    nextReturnUtc: julianDayToDate(nextReturnJd),
    nextReturnJd,
    birthNakshatra: {
      frame: nakshatraFrame,
      number: moon.nakshatraNumber,
      id: moon.nakshatraId,
      elapsedFraction: moon.elapsedFraction,
      remainingFraction: 1 - moon.elapsedFraction,
    },
    annualChart: { signFrame, latitude, longitude, node, longitudes },
    lords,
    periods: schedule.periods.map((p) => annotate(p, lords)),
    method: MUDDA_METHOD,
    ephemerisUsage: mergeEphemerisUsage(natal.ephemerisUsage, dhruva.ephemerisUsage, lahiri.ephemerisUsage, sunTracker.usage()),
  };
}
