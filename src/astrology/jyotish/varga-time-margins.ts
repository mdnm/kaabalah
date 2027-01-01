/**
 * How far a birth time can be off before the lagna or another bhava cusp changes sign in each varga.
 * Higher vargas have smaller parts, so they need a more exact time. Requires Swiss Ephemeris.
 */

import { HouseSystem, calculateHousesAtJulianDay } from "../swisseph";
import { EphemerisTracker, julianDayOf, type JyotishEphemeris } from "./bodies";
import { normalizeDegrees } from "./frames";
import { calculateLahiriAyanamsa } from "./lahiri";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import { SUPPORTED_VARGAS, getVarga, isSupportedVarga, type VargaDivision, type VargaOptions } from "./vargas";

const STEP_SECONDS = 5;
const PRECISION_SECONDS = 0.1;

export const VARGA_TIME_MARGINS_METHOD = Object.freeze({
  margins:
    "`secondsBefore` and `secondsAfter`: how much earlier or later the birth can be before the cusp changes sign in that varga; null when it holds for the whole window. A varga's own pair is the smallest of its cusps', so inside it every cusp of that varga keeps its sign.",
  search:
    "The cusps are computed every 5 seconds outward from the birth time and each change is located by bisection to a tenth of a second. A change undone within 5 seconds can be missed; this needs cusps many times faster than usual, as near the polar circles.",
  reading: "A varga whose margin is smaller than the uncertainty of the birth time may have another lagna or other cusp lords. The planets' own varga signs change far more slowly and are not included.",
});

export interface VargaTimeMarginsInput extends VargaOptions {
  /** UT instant of birth. */
  date: Date;
  latitude: number;
  longitude: number;
  /** Default all sixteen. */
  divisions?: readonly number[];
  /** Sign frame: "tropical" (default) or "lahiri". */
  frame?: "tropical" | "lahiri";
  /** Bhava cusps: "campanus" (default) or "sripati" (Porphyry). */
  cusps?: "campanus" | "sripati";
  /** How far to search on each side, up to 180 minutes. Default 60. */
  windowMinutes?: number;
  ephemeris?: JyotishEphemeris;
}

export interface VargaCuspMargin {
  /** 1 is the lagna. */
  bhava: number;
  signIndex: number;
  sign: SignName;
  secondsBefore: number | null;
  secondsAfter: number | null;
}

export interface VargaTimeMargin {
  division: VargaDivision;
  secondsBefore: number | null;
  secondsAfter: number | null;
  cusps: VargaCuspMargin[];
}

export interface VargaTimeMargins {
  windowMinutes: number;
  frame: "tropical" | "lahiri";
  cusps: "campanus" | "sripati";
  vargas: VargaTimeMargin[];
  method: typeof VARGA_TIME_MARGINS_METHOD;
}

const smallest = (values: (number | null)[]) => values.reduce((a, b) => (a === null ? b : b === null ? a : Math.min(a, b)), null);

export function getVargaTimeMargins(input: VargaTimeMarginsInput): VargaTimeMargins {
  const { date, latitude, longitude, divisions = SUPPORTED_VARGAS, frame = "tropical", cusps = "campanus", windowMinutes = 60, ephemeris = "swiss", ...variants } = input;
  if (frame !== "tropical" && frame !== "lahiri") throw new Error('frame must be "tropical" or "lahiri"');
  if (cusps !== "campanus" && cusps !== "sripati") throw new Error('cusps must be "campanus" or "sripati"');
  if (!(windowMinutes > 0 && windowMinutes <= 180)) throw new Error("windowMinutes must be above 0 and at most 180");
  for (const d of divisions) if (!isSupportedVarga(d)) throw new Error(`Unsupported varga D${d}`);
  const jd = julianDayOf(date);
  // The ayanamsa moves far less than an arcsecond within the window.
  const shift = frame === "lahiri" ? calculateLahiriAyanamsa(jd, ephemeris, new EphemerisTracker(ephemeris)) : 0;
  const system = cusps === "campanus" ? HouseSystem.CAMPANUS : HouseSystem.PORPHYRIUS;
  const cuspsAt = (seconds: number): number[] => {
    const { houses } = calculateHousesAtJulianDay(jd + seconds / 86_400, latitude, longitude, system);
    return (houses.length >= 13 ? houses.slice(1, 13) : houses.slice(0, 12)).map((c) => normalizeDegrees(c - shift));
  };
  const signOf = (cusp: number, division: number) => getVarga(cusp, division, variants).signIndex;

  const birth = cuspsAt(0);
  const vargas = divisions.map((division) => ({
    division: division as VargaDivision,
    cusps: birth.map((cusp, i): VargaCuspMargin => {
      const signIndex = signOf(cusp, division);
      return { bhava: i + 1, signIndex, sign: TROPICAL_SIGNS[signIndex], secondsBefore: null, secondsAfter: null };
    }),
  }));

  for (const [side, field] of [[-1, "secondsBefore"], [1, "secondsAfter"]] as const) {
    let pending = vargas.flatMap((v) => v.cusps.map((cusp) => ({ division: v.division, cusp })));
    const limit = windowMinutes * 60;
    for (let last = 0; last < limit && pending.length > 0; last += STEP_SECONDS) {
      const next = Math.min(last + STEP_SECONDS, limit);
      const at = cuspsAt(side * next);
      pending = pending.filter(({ division, cusp }) => {
        const i = cusp.bhava - 1;
        if (signOf(at[i], division) === cusp.signIndex) return true;
        let held = last;
        let changed = next;
        while (changed - held > PRECISION_SECONDS) {
          const mid = (held + changed) / 2;
          if (signOf(cuspsAt(side * mid)[i], division) === cusp.signIndex) held = mid;
          else changed = mid;
        }
        cusp[field] = held;
        return false;
      });
    }
  }

  return {
    windowMinutes,
    frame,
    cusps,
    vargas: vargas.map((v) => ({
      division: v.division,
      secondsBefore: smallest(v.cusps.map((c) => c.secondsBefore)),
      secondsAfter: smallest(v.cusps.map((c) => c.secondsAfter)),
      cusps: v.cusps,
    })),
    method: VARGA_TIME_MARGINS_METHOD,
  };
}
