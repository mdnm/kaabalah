/**
 * The Second Source of Strength of a sign (Upadesa Sutras 2.3.14): its lord, Jupiter or Mercury
 * joining it or aspecting it by sign. Pure; read in the rasi or in any varga.
 */

import { getRasiDrishti } from "./jaimini";
import type { NineLongitudes } from "./jaimini-strength";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import type { NashtaFact } from "./prime-vertical";
import { SIGN_LORDS, getDignity, type Dignity, type Graha } from "./relationships";
import { getVarga, type VargaDivision, type VargaOptions } from "./vargas";

export const SECOND_STRENGTH_METHOD = Object.freeze({
  factors: "The sign's lord, Jupiter and Mercury, each joining the sign or aspecting it by rasi drishti (2.3.14). They count by role: Mercury over Gemini counts as Mercury and as the lord.",
  varga: "In a varga both the signs and the aspects are those of the varga.",
  debilitated: "A debilitated factor gives nothing: it is listed with `helps: false` and not counted. Mercury is debilitated in the first half of Pisces only.",
  combust: "A combust factor still counts, but helps less the nearer it is to the Sun. It is marked `combust`, with its distance (`sunSeparation`), and no distance is set at which its help ends. Combustion is that of the birth (`COMBUSTION_METHOD`), the same in every varga.",
  strong: "A factor in its own sign, mulatrikona or exaltation is strong.",
  grade: "One factor is slight, or average when strong. Two are average, or above average when one is strong. Three are above average, or high when one is strong.",
});

export type SecondStrengthRole = "lord" | "jupiter" | "mercury";
export type SecondStrengthGrade = "none" | "slight" | "average" | "above-average" | "high";

export interface SecondStrengthFactor {
  role: SecondStrengthRole;
  body: Graha;
  by: "join" | "aspect";
  /** In the varga read, by degree for the Moon and Mercury. */
  dignity: Dignity;
  /** Own sign, mulatrikona or exaltation. */
  strong: boolean;
  /** False when debilitated. */
  helps: boolean;
  /** Combust at birth: it helps less. Only with `combustion`. */
  combust?: boolean;
  /** Degrees from the Sun, by the combustion rule used. Only with `combustion`. */
  sunSeparation?: number;
}

/** Combustion of the Moon to Saturn (`getPrimeVerticalFacts(...).conditions.nashta`). */
export type CombustionFacts = Readonly<Partial<Record<Exclude<Graha, "sun">, NashtaFact>>>;

export interface SecondStrength {
  division: VargaDivision;
  signIndex: number;
  sign: SignName;
  /** Lord, Jupiter and Mercury when they join or aspect the sign. */
  factors: SecondStrengthFactor[];
  /** Factors that help, 0 to 3. */
  count: number;
  /** One of the counted factors is strong. */
  strong: boolean;
  grade: SecondStrengthGrade;
}

export interface SecondStrengthOptions extends VargaOptions {
  /** Varga to read. Default 1, the rasi. */
  division?: VargaDivision;
  /** Marks the combust factors. */
  combustion?: CombustionFacts;
}

const GRADES: readonly (readonly [SecondStrengthGrade, SecondStrengthGrade])[] = [
  ["none", "none"], ["slight", "average"], ["average", "above-average"], ["above-average", "high"],
];

/** How a body in `from` reaches `sign`: standing in it, aspecting it by sign, or not at all. */
export function reachesSign(from: number, sign: number): "join" | "aspect" | null {
  return from === sign ? "join" : getRasiDrishti(from).some((t) => t.signIndex === sign) ? "aspect" : null;
}

export const isStrongDignity = (dignity: Dignity): boolean => dignity === "exalted" || dignity === "mulatrikona" || dignity === "own";

/** Sign and dignity of a graha in a varga; the temporary friendship comes from the rasi. */
export function placeInVarga(body: Graha, longitudes: NineLongitudes, division: VargaDivision, variants: VargaOptions): { signIndex: number; dignity: Dignity } {
  const { signIndex, degree } = getVarga(longitudes[body], division, variants);
  const rasi = Object.fromEntries(SIGN_LORDS.map((g) => [g, getVarga(longitudes[g], 1).signIndex]));
  return { signIndex, dignity: getDignity(body, signIndex * 30 + degree, rasi) };
}

/** `combust` and `sunSeparation` of a body, when its combustion is known. */
export function combustMark(body: Graha | "rahu" | "ketu", combustion: CombustionFacts | undefined): { combust?: boolean; sunSeparation?: number } {
  const fact = body === "sun" || body === "rahu" || body === "ketu" ? undefined : combustion?.[body];
  return fact ? { combust: fact.nashta, sunSeparation: fact.separation } : {};
}

/** The Second Source of Strength of one sign (0 Aries to 11 Pisces). */
export function getSecondStrength(sign: number, longitudes: NineLongitudes, options: SecondStrengthOptions = {}): SecondStrength {
  if (!Number.isInteger(sign) || sign < 0 || sign > 11) throw new RangeError(`Invalid sign index ${sign}`);
  const { division = 1, combustion, ...variants } = options;
  const roles: [SecondStrengthRole, Graha][] = [["lord", SIGN_LORDS[sign]], ["jupiter", "jupiter"], ["mercury", "mercury"]];
  const factors = roles.flatMap(([role, body]): SecondStrengthFactor[] => {
    const { signIndex, dignity } = placeInVarga(body, longitudes, division, variants);
    const by = reachesSign(signIndex, sign);
    return by ? [{ role, body, by, dignity, strong: isStrongDignity(dignity), helps: dignity !== "debilitated", ...combustMark(body, combustion) }] : [];
  });
  const count = factors.filter((f) => f.helps).length;
  const strong = factors.some((f) => f.strong);
  return { division, signIndex: sign, sign: TROPICAL_SIGNS[sign], factors, count, strong, grade: GRADES[count][strong ? 1 : 0] };
}
