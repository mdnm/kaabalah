/**
 * Jaimini arudha padas and Upapada. Pure sign arithmetic; callers choose the
 * chart/varga and provide its sign indices (0 = Aries ... 11 = Pisces).
 */

import {
  getNaturalRelationship,
  isDebilitationSign,
  SIGN_LORDS,
  type Graha,
  type NaturalRelationship,
} from "./relationships";

export const UPAPADA_BASES = ["tenth", "twelfth", "second", "odd-second-even-twelfth"] as const;
export type UpapadaBase = (typeof UPAPADA_BASES)[number];

export const PADAS_METHOD = Object.freeze({
  counting: "For padas, count forward from the source sign to its lord, then count the same distance forward from the lord. If that projected sign is the source sign, use the 10th from the source; if it is the 7th, use the 4th.",
  lordship: "Use the classical ruler of the source sign, including Mars for Scorpio and Saturn for Aquarius.",
  upapada: "Default: calculate the pada of the supplied 10th-cusp sign. Use the 12th or 2nd sign from the supplied lagna, or the 2nd for odd signs and 12th for even signs.",
  upapadaSun: "For BPHS 30.6, the Sun counts as malefic in its debilitation sign or a sign ruled by its natural enemy. Read the relationship from the Sun to its dispositor in the chart being evaluated.",
});

const mod12 = (n: number) => ((n % 12) + 12) % 12;

function assertSignIndex(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0 || value > 11) {
    throw new Error(`${label} must be an integer from 0 to 11`);
  }
}

export interface ArudhaPadaResult {
  sourceSignIndex: number;
  lordSignIndex: number;
  /** 1-based inclusive distance from source to its lord. */
  distance: number;
  countDirection: "forward";
  projectedSignIndex: number;
  signIndex: number;
  exception: "source-to-tenth" | "seventh-to-fourth" | null;
}

/** Calculate the arudha pada for a sign from that sign's lord placement. */
export function getArudhaPada(sourceSignIndex: number, lordSignIndex: number): ArudhaPadaResult {
  assertSignIndex(sourceSignIndex, "sourceSignIndex");
  assertSignIndex(lordSignIndex, "lordSignIndex");

  const distance = mod12(lordSignIndex - sourceSignIndex) + 1;
  const projectedSignIndex = mod12(lordSignIndex + distance - 1);
  const relative = mod12(projectedSignIndex - sourceSignIndex);

  if (relative === 0) {
    return { sourceSignIndex, lordSignIndex, distance, countDirection: "forward", projectedSignIndex, signIndex: mod12(sourceSignIndex + 9), exception: "source-to-tenth" };
  }
  if (relative === 6) {
    return { sourceSignIndex, lordSignIndex, distance, countDirection: "forward", projectedSignIndex, signIndex: mod12(sourceSignIndex + 3), exception: "seventh-to-fourth" };
  }
  return { sourceSignIndex, lordSignIndex, distance, countDirection: "forward", projectedSignIndex, signIndex: projectedSignIndex, exception: null };
}

export type UpapadaOptions =
  | { base?: "tenth"; tenthCuspSignIndex: number }
  | { base: "twelfth"; lagnaSignIndex: number }
  | { base: "odd-second-even-twelfth"; lagnaSignIndex: number }
  | { base: "second"; lagnaSignIndex: number };

export interface UpapadaResult extends ArudhaPadaResult {
  base: UpapadaBase;
  baseSignIndex: number;
  signLord: Graha;
  sunCondition: UpapadaSunCondition;
  method: typeof PADAS_METHOD;
}

export interface UpapadaSunCondition {
  signIndex: number;
  dispositor: Graha;
  naturalRelationship: NaturalRelationship;
  debilitated: boolean;
  /** Malefic classification for the Upapada rule in BPHS 30.6. */
  malefic: boolean;
}

/** Classify the Sun for the Upapada rule in BPHS 30.6 using its sign in the chart being read. */
export function getUpapadaSunCondition(sunSignIndex: number): UpapadaSunCondition {
  assertSignIndex(sunSignIndex, "sunSignIndex");
  const dispositor = SIGN_LORDS[sunSignIndex]!;
  const naturalRelationship = getNaturalRelationship("sun", dispositor);
  const debilitated = isDebilitationSign("sun", sunSignIndex);
  return {
    signIndex: sunSignIndex,
    dispositor,
    naturalRelationship,
    debilitated,
    malefic: debilitated || naturalRelationship === "enemy",
  };
}

/** Calculate the Upapada from the actual 10th-cusp sign, or an explicit alternate base. */
export function getUpapada(
  signLordSigns: Readonly<Record<Graha, number>>,
  options: UpapadaOptions,
): UpapadaResult {
  const base = options.base ?? "tenth";
  if (!(UPAPADA_BASES as readonly string[]).includes(base)) throw new Error('base must be "tenth", "twelfth", "second" or "odd-second-even-twelfth"');
  let baseSignIndex: number;
  if (options.base === "twelfth" || options.base === "second" || options.base === "odd-second-even-twelfth") {
    assertSignIndex(options.lagnaSignIndex, "lagnaSignIndex");
    const twelfth = base === "twelfth" || (base === "odd-second-even-twelfth" && options.lagnaSignIndex % 2 === 1);
    baseSignIndex = mod12(options.lagnaSignIndex + (twelfth ? 11 : 1));
  } else {
    assertSignIndex(options.tenthCuspSignIndex, "tenthCuspSignIndex");
    baseSignIndex = options.tenthCuspSignIndex;
  }
  return {
    ...getPadaForSign(baseSignIndex, signLordSigns),
    base,
    baseSignIndex,
    sunCondition: getUpapadaSunCondition(signLordSigns.sun),
    method: PADAS_METHOD,
  };
}

export type TwelveCuspSigns = readonly [number, number, number, number, number, number, number, number, number, number, number, number];

export interface RasiPadaResult extends ArudhaPadaResult {
  signLord: Graha;
}

function getPadaForSign(sourceSignIndex: number, signLordSigns: Readonly<Record<Graha, number>>): RasiPadaResult {
  const signLord = SIGN_LORDS[sourceSignIndex]!;
  return { ...getArudhaPada(sourceSignIndex, signLordSigns[signLord]), signLord };
}

/** Calculate the twelve sign padas in zodiac order, Aries through Pisces. */
export function getRasiPadas(signLordSigns: Readonly<Record<Graha, number>>): RasiPadaResult[] {
  return SIGN_LORDS.map((_, signIndex) => getPadaForSign(signIndex, signLordSigns));
}

export interface ArudhaPadasResult extends RasiPadaResult {
  /** 1-based cusp number corresponding to the supplied cusp sign. */
  house: number;
}

/** Look up the pada of the sign containing each of the twelve supplied cusps. */
export function getArudhaPadas(
  cuspSignIndices: readonly number[],
  signLordSigns: Readonly<Record<Graha, number>>,
): ArudhaPadasResult[] {
  if (!Array.isArray(cuspSignIndices) || cuspSignIndices.length !== 12) {
    throw new Error("cuspSignIndices must contain exactly 12 sign indices");
  }
  return Array.from(cuspSignIndices, (sourceSignIndex, index) => {
    assertSignIndex(sourceSignIndex, `cuspSignIndices[${index}]`);
    return { house: index + 1, ...getPadaForSign(sourceSignIndex, signLordSigns) };
  });
}
