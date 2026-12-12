import { TimelineError } from "../firdaria";
import { WEEKDAY_RULERS } from "../planetary-hours";
import { HINDU_RISING_FLAGS, nextSunEvent } from "../solar-events";
import { RiseTransitFlag } from "../swisseph";

export const YAMAKOTI = Object.freeze({
  place: "Yamakoti",
  latitude: 0,
  longitude: 165 + 46 / 60,
  weekdayBasis: "local-mean-time",
  sunriseDefinition: "disc-centre-without-refraction",
} as const);

const DAY_MS = 86_400_000;
const YAMAKOTI_OFFSET_MS = Math.round(YAMAKOTI.longitude * 240_000);

export type YamakotiSunrise = "apparent" | "center-refracted" | "hindu";

const SUNRISE_FLAGS: Readonly<Record<YamakotiSunrise, number>> = {
  apparent: 0,
  "center-refracted": RiseTransitFlag.DISC_CENTER,
  hindu: HINDU_RISING_FLAGS,
};

function sunriseOn(localMidnight: number, flags: number): Date {
  const sunrise = nextSunEvent(new Date(localMidnight), YAMAKOTI.latitude, YAMAKOTI.longitude, RiseTransitFlag.RISE, flags);
  if (!sunrise || sunrise.getTime() >= localMidnight + DAY_MS) {
    throw new TimelineError("UNAVAILABLE_INPUT", "The ephemeris did not return a sunrise for this Yamakoti date.");
  }
  return sunrise;
}

/** The Yamakoti Vara containing an absolute instant. */
export function getYamakotiVara(date: Date, sunriseConvention: YamakotiSunrise = "hindu") {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new TimelineError("INVALID_INPUT", "date must be a valid Date instant.");
  }
  if (!Object.prototype.hasOwnProperty.call(SUNRISE_FLAGS, sunriseConvention)) {
    throw new TimelineError("INVALID_INPUT", 'sunrise must be "apparent", "center-refracted" or "hindu".');
  }
  const flags = SUNRISE_FLAGS[sunriseConvention];
  const instant = date.getTime();
  // Anchor each search to Yamakoti midnight so every query for a given sunrise uses the same seed.
  const midnight = Math.floor((instant + YAMAKOTI_OFFSET_MS) / DAY_MS) * DAY_MS - YAMAKOTI_OFFSET_MS;
  const todaySunrise = sunriseOn(midnight, flags);
  const beforeSunrise = instant < todaySunrise.getTime();
  const sunrise = beforeSunrise ? sunriseOn(midnight - DAY_MS, flags) : todaySunrise;
  const nextSunrise = beforeSunrise ? todaySunrise : sunriseOn(midnight + DAY_MS, flags);
  const weekday = new Date(sunrise.getTime() + YAMAKOTI_OFFSET_MS).getUTCDay();
  const varaRuler = WEEKDAY_RULERS[weekday];
  return { date, sunrise, nextSunrise, weekday, varaRuler };
}

/** A rounded UTC boundary in a sunrise-to-sunrise subdivision. */
export function varaBoundary(vara: Pick<ReturnType<typeof getYamakotiVara>, "sunrise" | "nextSunrise">, number: number, count: number): Date {
  const start = vara.sunrise.getTime();
  return new Date(start + Math.round((vara.nextSunrise.getTime() - start) * number / count));
}
