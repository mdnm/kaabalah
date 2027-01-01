import { DEFAULT_NODE_CONVENTION } from "./frames";
import { TimelineError } from "../firdaria";
import { getJulianDayExact, Planet } from "../swisseph";
import {
  assertFiniteGeo,
  EphemerisTracker,
  ephemerisFlags,
  planetIdFor,
  tropicalAscendant,
  type EphemerisCheckOptions,
  type JyotishEphemeris,
  type NodeConvention,
} from "./bodies";
import { normalizeDegrees } from "./frames";
import { calculateLahiriAyanamsa, calculateSiderealPositions } from "./lahiri";
import { GRAHAS, type Graha } from "./relationships";
import { calculateTimeLagnas, DEFAULT_TIME_LAGNA_SUN_ORIGIN, type TimeLagnaBasis, type TimeLagnaSunOrigin } from "./time-lagnas";
import { getYamakotiVara, YAMAKOTI, type YamakotiSunrise } from "./yamakoti";
export type { YamakotiSunrise } from "./yamakoti";
import { calculateYogada } from "./yogada";

export const YAMAKOTI_TIME_LAGNA_METHOD = Object.freeze({
  ...YAMAKOTI,
  sunrise: "hindu",
  sunriseDefinition: YAMAKOTI.sunriseDefinition,
  timeBasis: "sunrise-day",
  sunOrigin: DEFAULT_TIME_LAGNA_SUN_ORIGIN,
  interval: "From the preceding or coincident Yamakoti sunrise up to the next sunrise",
  sunPosition: "Apparent geocentric ecliptic longitude in the selected zodiac",
} as const);

const SUNRISE_DEFINITIONS: Readonly<Record<YamakotiSunrise, string>> = {
  apparent: "upper-limb-with-standard-refraction",
  "center-refracted": "disc-centre-with-standard-refraction",
  hindu: YAMAKOTI.sunriseDefinition,
};

export interface TimeLagnaChartOptions extends EphemerisCheckOptions {
  date: Date;
  frame?: "tropical" | "lahiri";
  ephemeris?: JyotishEphemeris;
  /** Default "hindu": the disc centre on the horizon, without refraction. */
  sunrise?: YamakotiSunrise;
  /** Default "sunrise-day": 60 equal ghatis from one sunrise to the next. */
  timeBasis?: TimeLagnaBasis;
  /** Default "birth": the Sun at the birth moment. "sunrise" starts from the Sun at the preceding sunrise. */
  sunOrigin?: TimeLagnaSunOrigin;
}

export interface YogadaChartOptions extends TimeLagnaChartOptions {
  latitude: number;
  longitude: number;
  node?: NodeConvention;
}

function readTimeLagnas(options: TimeLagnaChartOptions, tracker: EphemerisTracker) {
  const frame = options.frame ?? "tropical";
  if (frame !== "tropical" && frame !== "lahiri") {
    throw new TimelineError("INVALID_INPUT", 'frame must be "tropical" or "lahiri".');
  }
  const sunriseConvention = options.sunrise ?? YAMAKOTI_TIME_LAGNA_METHOD.sunrise;
  const sunOrigin = options.sunOrigin ?? YAMAKOTI_TIME_LAGNA_METHOD.sunOrigin;
  if (sunOrigin !== "birth" && sunOrigin !== "sunrise") {
    throw new TimelineError("INVALID_INPUT", 'sunOrigin must be "birth" or "sunrise".');
  }
  const { date, sunrise, nextSunrise } = getYamakotiVara(options.date, sunriseConvention);
  const sunriseJulianDayUt = getJulianDayExact(sunrise);
  const originJulianDayUt = sunOrigin === "birth" ? getJulianDayExact(date) : sunriseJulianDayUt;
  const { requested: ephemeris } = tracker;
  const sunLongitude = frame === "lahiri"
    ? calculateSiderealPositions(originJulianDayUt, [Planet.SUN], ephemeris, tracker)[0].longitude
    : tracker.calc(originJulianDayUt, Planet.SUN, ephemerisFlags(ephemeris)).longitude;
  const elapsedMinutes = (date.getTime() - sunrise.getTime()) / 60_000;
  const sunriseDayMinutes = (nextSunrise.getTime() - sunrise.getTime()) / 60_000;
  const timeBasis = options.timeBasis ?? YAMAKOTI_TIME_LAGNA_METHOD.timeBasis;
  const lagnas = calculateTimeLagnas({
    elapsedMinutes,
    ...(timeBasis === "sunrise-day" ? { timeBasis, sunriseDayMinutes } : { timeBasis }),
    ...(sunOrigin === "birth" ? { sunOrigin, birthSunLongitude: sunLongitude } : { sunOrigin, sunriseSunLongitude: sunLongitude }),
  });
  return {
    ...lagnas,
    date, sunrise, nextSunrise, sunriseDayMinutes, sunriseJulianDayUt, originJulianDayUt, frame,
    sunriseMethod: {
      ...YAMAKOTI_TIME_LAGNA_METHOD,
      sunrise: sunriseConvention,
      sunriseDefinition: SUNRISE_DEFINITIONS[sunriseConvention],
      timeBasis,
      sunOrigin,
    },
  };
}

/** Time lagnas for a UTC instant. Requires initialized Swiss Ephemeris. */
export function getTimeLagnas(options: TimeLagnaChartOptions) {
  const tracker = new EphemerisTracker(options.ephemeris ?? "swiss", options.strictEphemeris);
  return { ...readTimeLagnas(options, tracker), ephemerisUsage: tracker.usage() };
}

/** Yogada worksheet with the natal Ascendant and grahas calculated in the same zodiac as the time lagnas. */
export function getYogadaChart(options: YogadaChartOptions) {
  const node = options.node ?? DEFAULT_NODE_CONVENTION;
  if (node !== "mean" && node !== "true") {
    throw new TimelineError("INVALID_INPUT", 'node must be "mean" or "true".');
  }
  const ephemeris = options.ephemeris ?? "swiss";
  const tracker = new EphemerisTracker(ephemeris, options.strictEphemeris);
  const timeLagnas = readTimeLagnas(options, tracker);
  const { date, latitude, longitude } = options;
  const julianDayUt = getJulianDayExact(date);
  assertFiniteGeo(julianDayUt, latitude, longitude);
  const shift = timeLagnas.frame === "lahiri" ? calculateLahiriAyanamsa(julianDayUt, ephemeris, tracker) : 0;
  const flags = ephemerisFlags(ephemeris);
  const planets = Object.fromEntries(GRAHAS.map((body) => [
    body, normalizeDegrees(tracker.calc(julianDayUt, planetIdFor(body), flags).longitude - shift),
  ])) as Record<Graha, number>;
  const rahu = normalizeDegrees(tracker.calc(julianDayUt, node === "mean" ? Planet.MEAN_NODE : Planet.TRUE_NODE, flags).longitude - shift);
  const longitudes: Readonly<Record<Graha | "rahu" | "ketu", number>> = {
    ...planets, rahu, ketu: normalizeDegrees(rahu + 180),
  };
  const ascendant = normalizeDegrees(tropicalAscendant(julianDayUt, latitude, longitude) - shift);
  return {
    ...calculateYogada({ ascendant, longitudes, timeLagnas: timeLagnas.longitudes }),
    timeLagnas,
    natal: { julianDayUt, latitude, longitude, ascendant, longitudes, node, frame: timeLagnas.frame },
    ephemerisUsage: tracker.usage(),
  };
}
