import { TimelineError } from "../firdaria";
import { normalizeDegrees } from "./frames";

export const TIME_LAGNA_IDS = Object.freeze(["bhava", "hora", "ghatika"] as const);
export type TimeLagnaId = (typeof TIME_LAGNA_IDS)[number];
export type TimeLagnaLongitudes = Readonly<Record<TimeLagnaId, number>>;
export const TIME_LAGNA_BASES = ["clock", "sunrise-day"] as const;
export type TimeLagnaBasis = (typeof TIME_LAGNA_BASES)[number];
export type TimeLagnaSunOrigin = "birth" | "sunrise";
/** The lagnas advance from the Sun at the birth moment, not from the Sun at sunrise. */
export const DEFAULT_TIME_LAGNA_SUN_ORIGIN = "birth" satisfies TimeLagnaSunOrigin;

export const TIME_LAGNA_METHOD = Object.freeze({
  source: "BPHS 5.2–8",
  direction: "forward",
  ghatiMinutes: 24,
  minutesPerSign: Object.freeze({ bhava: 120, hora: 60, ghatika: 24 }),
} as const);

export type TimeLagnaInput = {
  /** Elapsed clock minutes since the reference sunrise, including fractional minutes. */
  elapsedMinutes: number;
} & (
  | { timeBasis?: "clock" }
  | { timeBasis: "sunrise-day"; sunriseDayMinutes: number }
) & (
  | { sunOrigin: "sunrise"; sunriseSunLongitude: number }
  | { /** Default. */ sunOrigin?: "birth"; birthSunLongitude: number }
);

export function calculateTimeLagnas(input: TimeLagnaInput) {
  const { elapsedMinutes } = input;
  const sunOrigin = input.sunOrigin ?? DEFAULT_TIME_LAGNA_SUN_ORIGIN;
  if (sunOrigin !== "birth" && sunOrigin !== "sunrise") {
    throw new TimelineError("INVALID_INPUT", 'sunOrigin must be "birth" or "sunrise".');
  }
  const sunLongitude = input.sunOrigin === "sunrise" ? input.sunriseSunLongitude : input.birthSunLongitude;
  if (!Number.isFinite(elapsedMinutes) || elapsedMinutes < 0 || !Number.isFinite(sunLongitude)) {
    throw new TimelineError("INVALID_INPUT", "Time lagnas require finite non-negative elapsed minutes and a finite solar longitude.");
  }
  const timeBasis = input.timeBasis ?? "clock";
  if (!TIME_LAGNA_BASES.includes(timeBasis)) {
    throw new TimelineError("INVALID_INPUT", "Invalid time lagna basis.");
  }
  const dayMinutes = input.timeBasis === "sunrise-day" ? input.sunriseDayMinutes : 1440;
  if (!Number.isFinite(dayMinutes) || dayMinutes <= 0 ||
      (timeBasis === "sunrise-day" && elapsedMinutes >= dayMinutes)) {
    throw new TimelineError("INVALID_INPUT", "Elapsed time must fall within a positive sunrise day.");
  }
  const rateMinutes = timeBasis === "clock" ? elapsedMinutes : 1440 * (elapsedMinutes / dayMinutes);
  const originSunLongitude = normalizeDegrees(sunLongitude);
  const { minutesPerSign, ghatiMinutes } = TIME_LAGNA_METHOD;
  const advanceDegrees = {
    bhava: rateMinutes / minutesPerSign.bhava * 30,
    hora: rateMinutes / minutesPerSign.hora * 30,
    ghatika: rateMinutes / minutesPerSign.ghatika * 30,
  };
  if (!Number.isFinite(advanceDegrees.ghatika)) {
    throw new TimelineError("INVALID_INPUT", "Elapsed time is too large to calculate time lagnas.");
  }
  return {
    elapsedMinutes,
    rateMinutes,
    minutesPerGhati: dayMinutes / 60,
    elapsedGhatis: rateMinutes / ghatiMinutes,
    originSunLongitude,
    advanceDegrees,
    longitudes: {
      bhava: normalizeDegrees(originSunLongitude + advanceDegrees.bhava),
      hora: normalizeDegrees(originSunLongitude + advanceDegrees.hora),
      ghatika: normalizeDegrees(originSunLongitude + advanceDegrees.ghatika),
    },
    method: {
      ...TIME_LAGNA_METHOD,
      source: sunOrigin === "sunrise" ? TIME_LAGNA_METHOD.source : "BPHS 5.2–8 rates with birth Sun origin",
      sunOrigin, timeBasis,
      ghatiMinutes: dayMinutes / 60,
      minutesPerSign: { bhava: dayMinutes / 12, hora: dayMinutes / 24, ghatika: dayMinutes / 60 },
      elapsedTime: timeBasis === "clock" ? "Fixed clock minutes" : "Inferred convention, 60 equal ghatis per sunrise day",
    },
  };
}
