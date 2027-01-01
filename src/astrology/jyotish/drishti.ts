/**
 * Parashari graha drishti: degree-graded sputa drishti on the 0-60 virupa scale and the
 * whole-sign graha drishti. Pure arithmetic on longitudes in whatever frame the caller chose.
 */

import { normalizeDegrees } from "./frames";
import type { Graha } from "./relationships";

export type DrishtiBody = Graha | "rahu" | "ketu";

/**
 * How Mars, Jupiter and Saturn's special aspects are computed:
 *  - "curve" (default): the verses' own piecewise curves (BPHS ch. 26, 10-12), continuous and
 *    never above 60, with Jupiter's 8th-sign verse read as 15 + 1.5 x (270 - d) so it ends at 300
 *    like every other aspect (the verse as transmitted ends it at 270).
 *  - "additive": the translator's summary, constants added over one sign each (+15, +30, +45);
 *    steps at the sign edges and values up to 90.
 */
export type SpecialAspectModel = "curve" | "additive";

/** Additive model: constants added to the base curve over one sign-width range each. */
export const SPUTA_DRISHTI_SPECIAL: Readonly<Partial<Record<Graha, Readonly<{ ranges: readonly (readonly [number, number])[]; add: number }>>>> =
  Object.freeze({
    mars: { ranges: [[90, 120], [210, 240]], add: 15 },
    jupiter: { ranges: [[120, 150], [240, 270]], add: 30 },
    saturn: { ranges: [[60, 90], [270, 300]], add: 45 },
  });

/** Whole-sign graha drishti: houses (counted from the aspecting planet's sign, itself = 1) each planet aspects in full. Rahu and Ketu receive aspects but cast none. */
export const GRAHA_DRISHTI_HOUSES: Readonly<Record<DrishtiBody, readonly number[]>> = Object.freeze({
  sun: [7],
  moon: [7],
  mercury: [7],
  venus: [7],
  mars: [4, 7, 8],
  jupiter: [5, 7, 9],
  saturn: [3, 7, 10],
  rahu: [],
  ketu: [],
});

export interface GrahaQualities {
  temperature: "heating" | "cooling" | null;
  /** "between": neither dry nor moist to excess. */
  moisture: "drying" | "moistening" | "between";
  manner: readonly ("intensifying" | "soothing" | "distancing")[];
}

/**
 * The qualities each graha passes on to what it aspects or joins. Moisture: the Sun, Mars and Saturn
 * dry, the Moon and Venus moist, Mercury and Jupiter between (Jataka Tattva 1.65). Temperature is
 * null where no heating or cooling is given. Rahu and Ketu cast no graha drishti and have no entry.
 */
export const GRAHA_QUALITIES: Readonly<Record<Graha, Readonly<GrahaQualities>>> = Object.freeze({
  sun: { temperature: "heating", moisture: "drying", manner: [] },
  moon: { temperature: null, moisture: "moistening", manner: [] },
  mars: { temperature: "heating", moisture: "drying", manner: ["intensifying"] },
  mercury: { temperature: null, moisture: "between", manner: [] },
  jupiter: { temperature: null, moisture: "between", manner: [] },
  venus: { temperature: "cooling", moisture: "moistening", manner: ["soothing"] },
  saturn: { temperature: "cooling", moisture: "drying", manner: ["distancing"] },
});

export const SPUTA_DRISHTI_METHOD = Object.freeze({
  scale: "Virupas, 60 = full aspect, from the angle d = (aspected - aspecting) mod 360.",
  base: "0 below 30 and above 300; (d-30)/2 to 60; d-45 to 90; (120-d)/2+30 to 120; 150-d to 150; (d-150)*2 to 180; (300-d)/2 to 300 (BPHS ch. 26).",
  special:
    "Default 'curve', BPHS ch. 26 verses 10-12: Saturn (d-30)x2 on 30-60, 60-(d-60)/2 on 60-90, 30+(d-240) on 240-270, (300-d)x2 on 270-300; Mars 15+1.5(d-60) on 60-90, 60-(d-90) on 90-120, 60 on 180-210, 60-(d-210) on 210-240; Jupiter 45+(d-90)/2 on 90-120, 60-2(d-120) on 120-150, 45+(d-210)/2 on 210-240, 15+1.5(270-d) on 240-270 (the transmitted verse ends Jupiter's aspect at 270; this reading ends it at 300). 'additive': Mars +15 on 90-120 and 210-240, Jupiter +30 on 120-150 and 240-270, Saturn +45 on 60-90 and 270-300 (translator's summary), values up to 90.",
  nodes: "Rahu and Ketu cast no aspect unless asked; when asked they use the base curve only.",
  wholeSign: "Graha drishti by sign: every planet aspects the 7th sign; Mars also the 4th and 8th, Jupiter the 5th and 9th, Saturn the 3rd and 10th. Rahu and Ketu cast none.",
});

/** Base sputa drishti (virupas) for an angle in degrees, BPHS ch. 26. */
export function getBaseSputaDrishti(angle: number): number {
  if (!Number.isFinite(angle)) throw new Error("angle must be finite");
  const d = normalizeDegrees(angle);
  if (d < 30) return 0;
  if (d < 60) return (d - 30) / 2;
  if (d < 90) return d - 45;
  if (d < 120) return (120 - d) / 2 + 30;
  if (d < 150) return 150 - d;
  if (d < 180) return (d - 150) * 2;
  if (d < 300) return (300 - d) / 2;
  return 0;
}

/** Additive model: the special-aspect constant for a planet at an angle (0 when none applies). */
export function getSpecialDrishtiAddition(planet: DrishtiBody, angle: number): number {
  const rule = SPUTA_DRISHTI_SPECIAL[planet as Graha];
  if (!rule) return 0;
  const d = normalizeDegrees(angle);
  return rule.ranges.some(([from, to]) => d >= from && d < to) ? rule.add : 0;
}

/**
 * Sputa drishti of Mars, Jupiter or Saturn under the "curve" model (BPHS ch. 26, 10-12); other
 * planets and angles outside the special ranges follow the base curve.
 */
export function getCurveDrishti(planet: DrishtiBody, angle: number): number {
  const d = normalizeDegrees(angle);
  if (planet === "saturn") {
    if (d >= 30 && d < 60) return (d - 30) * 2;
    if (d >= 60 && d < 90) return 60 - (d - 60) / 2;
    if (d >= 240 && d < 270) return 30 + (d - 240);
    if (d >= 270 && d < 300) return (300 - d) * 2;
  } else if (planet === "mars") {
    if (d >= 60 && d < 90) return 15 + 1.5 * (d - 60);
    if (d >= 90 && d < 120) return 60 - (d - 90);
    if (d >= 180 && d < 210) return 60;
    if (d >= 210 && d < 240) return 60 - (d - 210);
  } else if (planet === "jupiter") {
    if (d >= 90 && d < 120) return 45 + (d - 90) / 2;
    if (d >= 120 && d < 150) return 60 - 2 * (d - 120);
    if (d >= 210 && d < 240) return 45 + (d - 210) / 2;
    if (d >= 240 && d < 270) return 15 + 1.5 * (270 - d);
  }
  return getBaseSputaDrishti(d);
}

export interface SputaDrishtiOptions {
  /** Special aspects of Mars, Jupiter and Saturn: "curve" (default, also `true`), "additive", or `false` for none. */
  special?: boolean | SpecialAspectModel;
  /** Let Rahu and Ketu cast (base) aspects. Default false. */
  nodes?: boolean;
}

export interface SputaDrishti {
  /** (aspected - aspecting) mod 360. */
  angle: number;
  base: number;
  /** value - base: what the special aspect changes (negative or positive with the curve model). */
  special: number;
  /** Aspect in virupas. */
  value: number;
}

/**
 * Sputa drishti cast by `planet` at `fromLongitude` on a point at `toLongitude`.
 *
 * ```ts
 * getSputaDrishti(14, 209.65, "moon").value; // 52.175: (300 - 195.65) / 2
 * getSputaDrishti(0, 60, "saturn").value;     // 60: Saturn's full 3rd-sign aspect
 * ```
 */
export function getSputaDrishti(
  fromLongitude: number,
  toLongitude: number,
  planet: DrishtiBody,
  options: SputaDrishtiOptions = {}
): SputaDrishti {
  if (!Number.isFinite(fromLongitude) || !Number.isFinite(toLongitude)) throw new Error("longitudes must be finite");
  const angle = normalizeDegrees(toLongitude - fromLongitude);
  if ((planet === "rahu" || planet === "ketu") && !options.nodes) return { angle, base: 0, special: 0, value: 0 };
  const base = getBaseSputaDrishti(angle);
  const model = options.special === false ? null : options.special === "additive" ? "additive" : "curve";
  const value = model === null ? base : model === "additive" ? base + getSpecialDrishtiAddition(planet, angle) : getCurveDrishti(planet, angle);
  return { angle, base, special: value - base, value };
}

export interface SputaDrishtiMatrixEntry extends SputaDrishti {
  from: DrishtiBody;
  to: string;
}

/**
 * Every aspect among the supplied points: each supplied planet (and node, when `nodes`)
 * aspecting every other supplied key (planets, nodes, lagna or any named point).
 */
export function getSputaDrishtiMatrix(
  longitudes: Readonly<Record<string, number | undefined>>,
  options: SputaDrishtiOptions = {}
): { entries: SputaDrishtiMatrixEntry[]; matrix: Record<string, Record<string, number>> } {
  const aspecting: DrishtiBody[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];
  if (options.nodes) aspecting.push("rahu", "ketu");
  const entries: SputaDrishtiMatrixEntry[] = [];
  const matrix: Record<string, Record<string, number>> = {};
  for (const from of aspecting) {
    const a = longitudes[from];
    if (a === undefined) continue;
    matrix[from] = {};
    for (const [to, b] of Object.entries(longitudes)) {
      if (to === from || b === undefined) continue;
      const d = getSputaDrishti(a, b, from, options);
      entries.push({ from, to, ...d });
      matrix[from][to] = d.value;
    }
  }
  return { entries, matrix };
}

/** Whole-sign graha drishti: does `planet` in `fromSignIndex` aspect `toSignIndex`? */
export function hasGrahaDrishti(planet: DrishtiBody, fromSignIndex: number, toSignIndex: number): boolean {
  const house = ((((toSignIndex - fromSignIndex) % 12) + 12) % 12) + 1;
  return GRAHA_DRISHTI_HOUSES[planet].includes(house);
}
