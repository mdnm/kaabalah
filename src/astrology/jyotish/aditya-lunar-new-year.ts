import { TimelineError } from "../firdaria";
import { dateToJd, findAngularRoots, jdToDate } from "../root-solver";
import { CalcFlag, Planet, SWISS_SIDM_LAHIRI, withSiderealMode } from "../swisseph";
import { EphemerisTracker, ephemerisFlags, type EphemerisCheckOptions, type JyotishEphemeris } from "./bodies";

export const LUNAR_NEW_YEAR_BASES = ["aditya", "hindu-tropical", "hindu-sidereal"] as const;
export type LunarNewYearBasis = (typeof LUNAR_NEW_YEAR_BASES)[number];

const INGRESS = {
  aditya: { degrees: 330, month: 1, sidereal: false },
  "hindu-tropical": { degrees: 0, month: 2, sidereal: false },
  "hindu-sidereal": { degrees: 0, month: 3, sidereal: true },
} as const;

/** The last geocentric Sun–Moon conjunction strictly before the selected solar ingress. */
export function getAdityaLunarNewYear(
  year: number,
  options: EphemerisCheckOptions & { basis?: LunarNewYearBasis; ephemeris?: JyotishEphemeris } = {}
) {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    throw new TimelineError("INVALID_INPUT", "Lunar new year must be an integer year from 1 to 9999");
  }
  const basis = options.basis ?? "aditya";
  if (!LUNAR_NEW_YEAR_BASES.includes(basis)) throw new Error("Unsupported lunar new year basis");
  const ingress = INGRESS[basis];
  const start = new Date(0);
  start.setUTCFullYear(year, ingress.month, 1);
  const ephemeris = options.ephemeris ?? "swiss";
  if (ephemeris !== "swiss" && ephemeris !== "moshier") {
    throw new TimelineError("INVALID_INPUT", 'ephemeris must be "swiss" or "moshier"');
  }
  const tracker = new EphemerisTracker(ephemeris, options.strictEphemeris);
  const flags = ephemerisFlags(ephemeris);
  const solve = () => {
    const startJd = dateToJd(start);
    const solarFlags = flags | (ingress.sidereal ? CalcFlag.SIDEREAL : 0);
    const crossing = findAngularRoots({
      longitude: (jd) => tracker.calc(jd, Planet.SUN, solarFlags).longitude,
      target: ingress.degrees,
      start: startJd - 40,
      end: startJd + 40,
      stepDays: 1,
    }).roots.find((root) => jdToDate(root.jd).getUTCFullYear() === year);
    if (!crossing) throw new Error("Solar ingress could not be resolved");
    const sun = (jd: number) => tracker.calc(jd, Planet.SUN, flags).longitude;
    const moon = (jd: number) => tracker.calc(jd, Planet.MOON, flags).longitude;
    const conjunction = findAngularRoots({
      longitude: (jd) => moon(jd) - sun(jd),
      target: 0,
      start: crossing.jd - 62,
      end: crossing.jd,
      stepDays: 0.5,
    }).roots.filter((root) => root.jd < crossing.jd).at(-1);
    if (!conjunction) throw new Error("Lunar conjunction could not be resolved");
    const solarIngressUtc = jdToDate(crossing.jd);
    return {
      basis,
      year,
      ephemerisUsage: tracker.usage(),
      conjunctionUtc: jdToDate(conjunction.jd),
      sunLongitude: sun(conjunction.jd),
      moonLongitude: moon(conjunction.jd),
      solarIngressUtc,
      ...(basis === "aditya" ? { sunEntersPiscesUtc: solarIngressUtc } : {}),
    };
  };
  return ingress.sidereal ? withSiderealMode(SWISS_SIDM_LAHIRI, solve) : solve();
}
