/**
 * Dvara and bahya (Upadesa Sutras 2.4.2-6): the door is the sign of a rasi dasha period, the outside
 * the sign as far from it as it is from the lagna. The sub-period of the outside is the transition
 * of the period. Pure; `getRasiDashaChart` gives the dates.
 */

import type { NineLongitudes } from "./jaimini-strength";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import type { RasiDashaId } from "./rasi-dasha-subjects";
import { GRAHAS, isNaturalBenefic, type Dignity, type Graha, type MercuryRule } from "./relationships";
import { combustMark, isStrongDignity, placeInVarga, reachesSign, type CombustionFacts } from "./second-strength";
import { getVarga, type VargaDivision, type VargaOptions } from "./vargas";

/** The dashas with years of variable length, the only ones read with a door and an outside. */
export const DVARA_BAHYA_DASHAS = ["caranavamsa", "aya", "svakendra", "chatushtaya", "manduka", "yogardha", "drig", "trikona", "sva"] as const satisfies readonly RasiDashaId[];

export const DVARA_BAHYA_METHOD = Object.freeze({
  dvara: "The sign of the period (2.4.2).",
  bahya: "Count from the lagna to the door, and the same count again from the door (2.4.3), always forward. For a sub-period count from the sign of its parent period instead of the lagna. In a varga the lagna is the varga's own.",
  byZodiac: "A second, lesser outside, found in practice and not in the sutras: the count is the door's number in the zodiac (Aries 1).",
  harmful: "A cruel graha in the door or in the outside brings trouble (2.4.4), unless it is in its own sign, mulatrikona or exaltation (2.4.5). Where no graha stands in the sign, those that aspect it by sign are read the same way. Gentle or cruel is read in the rasi.",
  protected: "Jupiter joining the sign or aspecting it by sign protects it (2.4.5), unless debilitated. A combust Jupiter protects less: see `combust` in `influences`.",
  dashas: "Only the nine dashas with years of variable length: not Niryana, Kalachakra or Tara Arkamsa.",
});

export interface DvaraBahya {
  /** Sign index of the period. */
  dvara: number;
  /** Places from the lagna, or from the parent period's sign, to the door, counted inclusively: 1 to 12. */
  count: number;
  bahya: number;
  /** The second outside, by the door's number in the zodiac. */
  bahyaByZodiac: number;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** The door and the outside of a period. `from` is the lagna for a maha and the maha's sign for an antar. */
export function getDvaraBahya(dvara: number, from: number): DvaraBahya {
  for (const s of [dvara, from]) if (!Number.isInteger(s) || s < 0 || s > 11) throw new RangeError(`Invalid sign index ${s}`);
  const steps = mod12(dvara - from);
  return { dvara, count: steps + 1, bahya: mod12(dvara + steps), bahyaByZodiac: mod12(2 * dvara) };
}

export type DvaraBody = Graha | "rahu" | "ketu";

export interface DvaraInfluence {
  body: DvaraBody;
  by: "join" | "aspect";
  nature: "gentle" | "cruel";
  /** Null for Rahu and Ketu, which have none. */
  dignity: Dignity | null;
  /** Combust at birth, so weaker in what it gives. Only with `combustion`, and never for the Sun and the nodes. */
  combust?: boolean;
  /** Degrees from the Sun, by the combustion rule used. */
  sunSeparation?: number;
}

export interface DvaraSignReading {
  signIndex: number;
  sign: SignName;
  /** Every body that joins the sign or aspects it by sign. */
  influences: DvaraInfluence[];
  /** Whether the grahas standing in the sign decide, or, in an empty one, those aspecting it. */
  basis: "join" | "aspect";
  /** The cruel grahas of `basis` that are not in their own sign or better. */
  harmful: DvaraBody[];
  /** Jupiter joins or aspects the sign and is not debilitated. */
  protected: boolean;
}

export interface DvaraReadingOptions extends VargaOptions {
  /** Varga to read. Default 1, the rasi. */
  division?: VargaDivision;
  /** How Mercury's nature is read. Default "majority". */
  mercury?: MercuryRule;
  /** Marks the combust grahas. */
  combustion?: CombustionFacts;
}

/** What stands in a door or an outside sign and aspects it, as facts. */
export function readDvaraSign(sign: number, longitudes: NineLongitudes, options: DvaraReadingOptions = {}): DvaraSignReading {
  if (!Number.isInteger(sign) || sign < 0 || sign > 11) throw new RangeError(`Invalid sign index ${sign}`);
  const { division = 1, mercury, combustion, ...variants } = options;
  const influences = [...GRAHAS, "rahu" as const, "ketu" as const].flatMap((body): DvaraInfluence[] => {
    const node = body === "rahu" || body === "ketu";
    const placed = node ? { signIndex: getVarga(longitudes[body], division, variants).signIndex, dignity: null } : placeInVarga(body, longitudes, division, variants);
    const by = reachesSign(placed.signIndex, sign);
    return by ? [{ body, by, nature: isNaturalBenefic(body, { longitudes, mercury }) ? "gentle" : "cruel", dignity: placed.dignity, ...combustMark(body, combustion) }] : [];
  });
  const basis = influences.some((i) => i.by === "join") ? "join" : "aspect";
  const harmful = influences.filter((i) => i.by === basis && i.nature === "cruel" && !(i.dignity && isStrongDignity(i.dignity))).map((i) => i.body);
  const jupiter = influences.find((i) => i.body === "jupiter");
  return { signIndex: sign, sign: TROPICAL_SIGNS[sign], influences, basis, harmful, protected: jupiter !== undefined && jupiter.dignity !== "debilitated" };
}
