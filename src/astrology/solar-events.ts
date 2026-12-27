import { jdToDate } from "./root-solver";
import { calculateRiseTransit, Planet, RiseTransitFlag } from "./swisseph";

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
const SUNRISE_LOOKBACK_HOURS = [30, 24, 18, 12, 6, 1];

/** Swiss SE_BIT_HINDU_RISING: disc centre, no refraction, geocentric without ecliptic latitude. */
export const HINDU_RISING_FLAGS = RiseTransitFlag.DISC_CENTER | RiseTransitFlag.NO_REFRACTION | 128;

/** Next local solar station. Swiss Ephemeris reports no rise or set for circumpolar dates. */
export function nextSunEvent(from: Date, latitude: number, longitude: number, event: RiseTransitFlag, extraFlags = 0): Date | null {
  const search = (start: Date) => jdToDate(calculateRiseTransit(start, Planet.SUN, latitude, longitude, (event | extraFlags) as RiseTransitFlag));
  try {
    const found = search(from);
    // With Hindu rising, a search that starts just after an event returns the next one inexactly (seconds
    // at 55 degrees near a solstice, minutes at 64); searching again from close to it gives the exact time.
    const isHindu = (extraFlags & HINDU_RISING_FLAGS) === HINDU_RISING_FLAGS;
    return isHindu && found.getTime() - from.getTime() > 12 * HOUR_MS ? search(new Date(found.getTime() - 2 * HOUR_MS)) : found;
  } catch (error) {
    if (error instanceof Error && error.name === "Error" && /rise or set not found/i.test(error.message)) return null;
    throw error;
  }
}

/** The last and next sunrise around an instant, with a bounded lookback near polar dates. */
export function getSunriseWindow(date: Date, latitude: number, longitude: number, extraFlags = 0) {
  const instant = date.getTime();
  const rise = (from: Date) => nextSunEvent(from, latitude, longitude, RiseTransitFlag.RISE, extraFlags);
  let sunrise: Date | null = null;
  let nextSunrise: Date | null = null;
  for (const hoursBack of SUNRISE_LOOKBACK_HOURS) {
    const found = rise(new Date(instant - hoursBack * HOUR_MS));
    if (!found) continue;
    if (found.getTime() <= instant) sunrise = found;
    break;
  }
  while (sunrise) {
    nextSunrise = rise(new Date(sunrise.getTime() + MINUTE_MS));
    if (!nextSunrise || nextSunrise.getTime() > instant) break;
    sunrise = nextSunrise;
  }
  return { sunrise, nextSunrise };
}

export async function resolveSolarTimeZone(latitude: number, longitude: number, timeZone?: string): Promise<string> {
  if (timeZone !== undefined) return timeZone;
  const mod = await import("tz-lookup");
  return (mod.default ?? mod)(latitude, longitude);
}
