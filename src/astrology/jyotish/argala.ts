/** Whole-sign Jaimini argala (intervention) and virodha (obstruction). */

import { normalizeDegrees } from "./frames";
import { compareFirstStrength, type FirstStrengthComparison, type FirstStrengthOptions, type FirstStrengthRelation } from "./jaimini-strength";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import { GRAHAS, MERCURY_RULES, type MercuryRule, isNaturalBenefic, type Graha } from "./relationships";

export type ArgalaSign = number | SignName;
export type ArgalaBody = Graha | "rahu" | "ketu";
export type { FirstStrengthRelation } from "./jaimini-strength";

export const ARGALA_METHOD = {
  places: "Whole signs counted forward, or in reverse from a sign occupied by Ketu.",
  trine: "The ninth forms and the fifth obstructs by default. The BPHS trine option swaps these places.",
  obstruction: "Both nodes count. An occupied opposing place fails with fewer bodies and at most equal First Strength. The strict tie option requires weaker First Strength.",
  vipareeta: "A malefic majority in the third gives its malefics an independent argala. The entire third place can still oppose the eleventh.",
  nature: "The waning Moon is malefic. By default Mercury follows the majority of its embodied companions, with the nearest deciding a tie. The nodes are malefic.",
  grade: "One forming body gives minor argala, two give medium argala and three or more give major argala.",
} as const;

export interface ArgalaLongitudeOptions {
  /** Default: 9th forms and 5th obstructs. BPHS 31.6 reverses the trine pair. */
  trine?: "ninth" | "bphs";
  /** Whether argala survives a smaller opposition of equal First Strength. Default: survive. */
  strengthTie?: "obstruct" | "survive";
  firstStrength?: FirstStrengthOptions;
  mercury?: MercuryRule;
  /** Optional explicit classification for the third-place majority. */
  malefics?: readonly ArgalaBody[];
}

interface ArgalaPlace {
  house: number;
  signIndex: number;
  sign: SignName;
  bodies: ArgalaBody[];
  /** Nodes contribute to totalCount and are excluded from embodiedCount. */
  embodiedCount: number;
  totalCount: number;
}

export type ArgalaOutcome = "unopposed" | "blocked-by-count" | "blocked-by-strength" | "survives-opposition" | "vipareeta";

export type ArgalaLongitudeChannel = ArgalaPlace & (
  | {
    kind: "argala";
    grade: "minor" | "medium" | "major";
    unobstructed: boolean;
    outcome: ArgalaOutcome;
    pairedHouse: number | null;
    vipareeta?: true;
    /** First Strength compares the forming sign against its opposing sign when the opposition has fewer bodies. */
    firstStrength?: FirstStrengthComparison;
  }
  | { kind: "virodha"; pairedHouse: number }
);

export interface ArgalaLongitudeResult {
  method: typeof ARGALA_METHOD;
  mercury: MercuryRule;
  trine: NonNullable<ArgalaLongitudeOptions["trine"]>;
  strengthTie: NonNullable<ArgalaLongitudeOptions["strengthTie"]>;
  targetSignIndex: number;
  targetSign: SignName;
  countingDirection: "forward" | "reverse";
  channels: ArgalaLongitudeChannel[];
  thirdPlace: {
    malefics: ArgalaBody[];
    benefics: ArgalaBody[];
    nature: "natural" | "supplied";
    vipareeta: boolean;
  };
}

const EMBODIED: readonly ArgalaBody[] = GRAHAS;
const BODIES = [...GRAHAS, "rahu", "ketu"] as const;
const mod12 = (n: number) => ((n % 12) + 12) % 12;

function argalaPairs(trine: "ninth" | "bphs"): readonly (readonly [number, number])[] {
  return [[2, 12], [4, 10], [11, 3], trine === "ninth" ? [9, 5] : [5, 9]];
}

function signIndex(sign: ArgalaSign): number {
  if (typeof sign === "number") {
    if (!Number.isInteger(sign) || sign < 0 || sign > 11) throw new Error(`Invalid sign index ${sign}`);
    return sign;
  }
  const index = TROPICAL_SIGNS.indexOf(sign);
  if (index < 0) throw new Error(`Unknown sign ${sign}`);
  return index;
}

function channel(house: number, index: number, bodies: ArgalaBody[]): ArgalaPlace {
  return {
    house,
    signIndex: index,
    sign: TROPICAL_SIGNS[index],
    bodies,
    embodiedCount: bodies.filter((body) => EMBODIED.includes(body)).length,
    totalCount: bodies.length,
  };
}

function argalaGrade(count: number): "minor" | "medium" | "major" {
  if (count === 1) return "minor";
  if (count === 2) return "medium";
  return "major";
}

/**
 * Computes argala to a sign, including to a point or planet in that sign.
 * Supply all nine ecliptic longitudes in degrees in the same frame as the target sign.
 */
export function getArgalaFromLongitudes(
  target: ArgalaSign,
  longitudes: Readonly<Record<Graha | "rahu" | "ketu", number>>,
  options: ArgalaLongitudeOptions = {},
): ArgalaLongitudeResult {
  const targetIndex = signIndex(target);
  const trine = options.trine ?? "ninth";
  if (trine !== "ninth" && trine !== "bphs") throw new RangeError("Invalid argala trine");

  const mercury = options.mercury ?? "majority";
  if (!MERCURY_RULES.includes(mercury)) throw new RangeError("Invalid Mercury rule");
  const strengthTie = options.strengthTie ?? "survive";
  if (strengthTie !== "obstruct" && strengthTie !== "survive") throw new RangeError("Invalid argala strength tie rule");

  const normalized = { ...longitudes };
  const occupants: ArgalaBody[][] = Array.from({ length: 12 }, () => []);
  for (const body of BODIES) {
    const longitude = longitudes[body];
    if (!Number.isFinite(longitude)) throw new RangeError(`Invalid or missing longitude for ${body}`);
    normalized[body] = normalizeDegrees(longitude);
    occupants[Math.min(11, Math.floor(normalized[body] / 30))].push(body);
  }

  const reverse = occupants[targetIndex].includes("ketu");
  const direction = reverse ? -1 : 1;
  const place = (house: number) => mod12(targetIndex + direction * (house - 1));
  const channels: ArgalaLongitudeChannel[] = [];
  for (const [formingHouse, opposingHouse] of argalaPairs(trine)) {
    const formingSign = place(formingHouse);
    const opposingSign = place(opposingHouse);
    const forming = channel(formingHouse, formingSign, occupants[formingSign]);
    const opposing = channel(opposingHouse, opposingSign, occupants[opposingSign]);

    if (forming.totalCount > 0) {
      let outcome: ArgalaOutcome = "unopposed";
      let firstStrength: FirstStrengthComparison | undefined;
      if (opposing.totalCount > 0) {
        if (opposing.totalCount >= forming.totalCount) {
          outcome = "blocked-by-count";
        } else {
          firstStrength = compareFirstStrength(formingSign, opposingSign, normalized, options.firstStrength);
          const survives = firstStrength.relation === "stronger"
            || (firstStrength.relation === "equal" && strengthTie === "survive");
          outcome = survives ? "survives-opposition" : "blocked-by-strength";
        }
      }
      channels.push({
        ...forming,
        kind: "argala",
        grade: argalaGrade(forming.totalCount),
        pairedHouse: opposingHouse,
        unobstructed: outcome === "unopposed" || outcome === "survives-opposition",
        outcome,
        ...(firstStrength && { firstStrength }),
      });
    }
    if (opposing.totalCount > 0) {
      channels.push({ ...opposing, kind: "virodha", pairedHouse: formingHouse });
    }
  }

  const thirdSign = place(3);
  const thirdPlace: ArgalaLongitudeResult["thirdPlace"] = {
    malefics: [],
    benefics: [],
    nature: options.malefics ? "supplied" : "natural",
    vipareeta: false,
  };
  for (const body of occupants[thirdSign]) {
    const malefic = options.malefics ? options.malefics.includes(body) : !isNaturalBenefic(body, { longitudes: normalized, mercury });
    (malefic ? thirdPlace.malefics : thirdPlace.benefics).push(body);
  }
  thirdPlace.vipareeta = thirdPlace.malefics.length > thirdPlace.benefics.length;
  if (thirdPlace.vipareeta) {
    channels.push({
      ...channel(3, thirdSign, thirdPlace.malefics),
      kind: "argala",
      grade: argalaGrade(thirdPlace.malefics.length),
      pairedHouse: null,
      unobstructed: true,
      outcome: "vipareeta",
      vipareeta: true,
    });
  }

  return {
    method: ARGALA_METHOD,
    mercury,
    trine,
    strengthTie,
    targetSignIndex: targetIndex,
    targetSign: TROPICAL_SIGNS[targetIndex],
    countingDirection: reverse ? "reverse" : "forward",
    channels,
    thirdPlace,
  };
}

export interface ArgalaOptions {
  /** Default: 9th forms and 5th obstructs. BPHS 31.6 reverses those two. */
  trine?: "ninth" | "bphs";
  /** Compare the first sign (argala) against the second (virodha). */
  compareFirstStrength?: (argalaSign: number, virodhaSign: number) => FirstStrengthRelation;
  /** Planets treated as malefic for the 3rd-place vipareeta argala rule. */
  malefics?: readonly ArgalaBody[];
}

export interface ArgalaChannel extends ArgalaPlace {
  kind: "argala" | "virodha";
  /** True when the obstruction does not defeat this argala. Undefined if the source comparator is absent. */
  unobstructed?: boolean;
  vipareeta?: boolean;
}

export interface ArgalaResult {
  trine: "ninth" | "bphs";
  targetSignIndex: number;
  targetSign: SignName;
  countingDirection: "forward" | "reverse";
  channels: ArgalaChannel[];
}

const DEFAULT_MALEFICS: readonly ArgalaBody[] = ["sun", "mars", "saturn", "rahu", "ketu"];

/**
 * @deprecated Use getArgalaFromLongitudes for resolved obstruction, both third-place roles and conditional malefics.
 * Calculates the Jaimini argala places for a target sign. Positions are whole-sign houses.
 * A sign containing Ketu is read in reverse, per 1.1.9. Obstruction is defeated only when
 * its planets are both fewer and weaker; a First Strength comparator is therefore needed
 * to return `unobstructed` values. Without one, the result reports the channels without
 * claiming a strength outcome.
 */
export function getArgala(
  target: ArgalaSign,
  placements: Partial<Record<ArgalaBody, ArgalaSign>>,
  options: ArgalaOptions = {}
): ArgalaResult {
  const targetIndex = signIndex(target);
  const reverse = placements.ketu !== undefined && signIndex(placements.ketu) === targetIndex;
  const direction = reverse ? -1 : 1;
  const trine = options.trine ?? "ninth";
  if (trine !== "ninth" && trine !== "bphs") throw new RangeError("Invalid argala trine");
  const malefics = new Set(options.malefics ?? DEFAULT_MALEFICS);
  const houses = new Map<number, number>();
  for (const [forming, blocking] of argalaPairs(trine)) {
    houses.set(forming, 0);
    houses.set(blocking, forming);
  }
  const grouped = new Map<number, ArgalaBody[]>();
  for (const [body, sign] of Object.entries(placements) as Array<[ArgalaBody, ArgalaSign | undefined]>) {
    if (sign === undefined) continue;
    const distance = mod12((signIndex(sign) - targetIndex) * direction);
    const list = grouped.get(distance + 1) ?? [];
    list.push(body);
    grouped.set(distance + 1, list);
  }
  const channels: ArgalaChannel[] = [];
  for (const [house, paired] of houses) {
    const kind = paired ? "virodha" : "argala";
    const bodies = grouped.get(house) ?? [];
    const vipareeta = house === 3 && kind === "virodha"
      && bodies.filter((body) => malefics.has(body)).length > bodies.filter((body) => !malefics.has(body)).length;
    if (bodies.length === 0 && !vipareeta) continue;
    const place = mod12(targetIndex + direction * (house - 1));
    channels.push({
      house,
      kind: vipareeta ? "argala" : kind,
      signIndex: place,
      sign: TROPICAL_SIGNS[place],
      bodies,
      embodiedCount: bodies.filter((body) => EMBODIED.includes(body)).length,
      totalCount: bodies.length,
      ...(paired && grouped.has(paired) && !vipareeta && options.compareFirstStrength
        ? { unobstructed: bodies.length < grouped.get(paired)!.length
            && options.compareFirstStrength(mod12(targetIndex + direction * (paired - 1)), place) === "stronger" }
        : {}),
      ...(vipareeta ? { vipareeta: true } : {}),
    });
  }
  return { trine, targetSignIndex: targetIndex, targetSign: TROPICAL_SIGNS[targetIndex], countingDirection: reverse ? "reverse" : "forward", channels };
}
