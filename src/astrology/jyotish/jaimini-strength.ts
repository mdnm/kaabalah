/**
 * Jaimini's First Source of Strength (Upadesa Sutras 2.3.6-11): which of two rasis is the stronger,
 * read in whole signs from one chart's longitudes, with every tier that ran kept as evidence.
 *
 * Tiers, in order, stopping at the first that decides:
 *  1. karaka-presence: a rasi holding one of the seven grahas beats an empty one (2.3.6).
 *  2. karaka-count: more of the seven grahas wins (2.3.7). Rahu and Ketu are never counted.
 *  3. dignity: the grahas in higher dignity win (2.3.8), compared best first.
 *  4. modality: dual beats fixed, fixed beats movable (2.3.9).
 *  5. lord: the signs the two lords occupy are compared by tiers 1-4 (2.3.10). Two lords in one
 *     sign are equally strong here. Option `lordReading: "lord"` weighs the lords themselves instead.
 *  6. lord-degrees (off by default, `lordDegrees: true`): the lord with more degrees within its sign wins.
 *  7. lord-count: the longer forward count from the rasi to its lord wins, counted as for dasha
 *     years (own sign 12) (2.3.11). It separates two rasis of one lord and two lords in one sign.
 *
 * The lord tier is read once and never recurses into the lords' lords, so no cycle can arise.
 */

import { JAIMINI_GOOD_POINTS } from "./jaimini-shares";
import { normalizeDegrees } from "./frames";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import {
  GRAHAS,
  SIGN_LORDS,
  combineRelationships,
  getDegreeDignity,
  getNaturalRelationship,
  getTemporalRelationship,
  type CompoundRelationship,
  type Graha,
  type SignDignity,
} from "./relationships";
export type FirstStrengthRelation = "stronger" | "weaker" | "equal";

/** Longitudes of the seven grahas and the nodes, in any one frame and chart. */
export type NineLongitudes = Readonly<Record<Graha | "rahu" | "ketu", number>>;
export type JaiminiSign = number | SignName;

export const FIRST_STRENGTH_TIERS = [
  "karaka-presence",
  "karaka-count",
  "dignity",
  "modality",
  "lord",
  "lord-degrees",
  "lord-count",
] as const;
export type FirstStrengthTier = (typeof FIRST_STRENGTH_TIERS)[number];

/** Sub-tiers used when two grahas (or two lords) are weighed against each other. */
export type GrahaStrengthTier = "karaka-count" | "dignity" | "modality" | "degrees";

export type JaiminiStrengthDignity = SignDignity | CompoundRelationship;

/** Dignity order, highest first. Values follow the desirable-effects scale (exaltation 60 ... debilitation 0). */
export const JAIMINI_STRENGTH_DIGNITY_VALUES = JAIMINI_GOOD_POINTS;

export type Modality = "movable" | "fixed" | "dual";
const MODALITY_RANK: Readonly<Record<Modality, number>> = Object.freeze({ movable: 0, fixed: 1, dual: 2 });

export interface FirstStrengthOptions {
  /**
   * How the dignity tier weighs several grahas. "sorted" (default): compare the best dignities first,
   * then the next best, and so on. "highest": only the single best dignity of each rasi.
   */
  dignityCompare?: "sorted" | "highest";
  /**
   * How the lord tier reads the lords. "sign" (default): the signs the lords occupy, compared by
   * tiers 1-4, so two lords in one sign tie. "lord" (the older reading): grahas in the lord's sign,
   * the lord's own dignity, the modality of its sign.
   */
  lordReading?: "lord" | "sign";
  /**
   * Run the lord-degrees tier between the lord tier and lord-count (default false). True restores the
   * older tier in which the lord with more degrees within its sign wins.
   */
  lordDegrees?: boolean;
}

export const JAIMINI_STRENGTH_METHOD = Object.freeze({
  source: "Jaimini Upadesa Sutras 2.3.6-11 (First Source of Strength)",
  chart: "Whole signs from one chart's longitudes; the caller picks the frame and chart.",
  karakas: "The seven grahas Sun to Saturn. Rahu and Ketu are not karakas and never add strength.",
  dignity:
    "Exaltation and debilitation (by degree for the Moon and Mercury), mulatrikona, own sign, else the five-fold (compound) relationship of the graha toward its sign lord, read from the graha's own row. Order: exalted > mulatrikona > own > great friend > friend > neutral > enemy > great enemy > debilitated.",
  modality: "Dual beats fixed, fixed beats movable.",
  lord:
    "The lords are read through their signs: the signs the two lords occupy are compared by the first four tiers, so two lords in one sign are equally strong here. Option lordReading 'lord' is the older reading that weighs the lords themselves (grahas with them, their own dignity, their sign's modality). The lords are read once, never their lords in turn, so the comparison cannot cycle.",
  lordDegrees:
    "Off by default. Option lordDegrees true adds an older tier before the count: the lord with more degrees within its sign wins.",
  lordCount:
    "Forward count from the rasi to its lord, as for dasha years: own sign 12, the next sign 1. The longer count wins. It separates two rasis of one lord and also decides two different lords in one sign.",
  equal: "Equal only when every tier ties: the same rasi, or two lords whose signs tie with equal counts (with lordDegrees, also at identical degrees).",
});

export interface PlacedDignity {
  graha: Graha;
  dignity: JaiminiStrengthDignity;
  value: number;
}

export interface SignStrengthFacts {
  signIndex: number;
  sign: SignName;
  modality: Modality;
  /** The seven grahas in the sign, in GRAHAS order. */
  karakas: Graha[];
  /** Nodes in the sign: reported, never counted. */
  nodes: Array<"rahu" | "ketu">;
  /** The karakas' dignities, best first. */
  dignities: PlacedDignity[];
  lord: Graha;
  lordSignIndex: number;
  lordSign: SignName;
  lordDegree: number;
  lordDignity: PlacedDignity;
  /** Grahas sharing the lord's sign, the lord included, and their dignities best first. */
  lordSignKarakas: Graha[];
  lordSignDignities: PlacedDignity[];
  lordModality: Modality;
  /** Forward count from the rasi to its lord, own sign 12. */
  countToLord: number;
}

export interface FirstStrengthStep<T extends string = FirstStrengthTier> {
  tier: T;
  a: unknown;
  b: unknown;
  /** A's standing against B at this tier. */
  result: FirstStrengthRelation;
  /** The lord tier's own sub-steps. */
  detail?: Array<FirstStrengthStep<string>>;
}

export interface FirstStrengthComparison {
  signA: number;
  signB: number;
  /** A's standing against B. */
  relation: FirstStrengthRelation;
  winner: number | null;
  decidedBy: FirstStrengthTier | null;
  /** Every tier that ran, in order, the deciding one last. */
  steps: FirstStrengthStep[];
  facts: { a: SignStrengthFacts; b: SignStrengthFacts };
  options: Required<FirstStrengthOptions>;
  method: typeof JAIMINI_STRENGTH_METHOD;
}

export interface GrahaStrengthComparison {
  a: Graha;
  b: Graha;
  relation: FirstStrengthRelation;
  winner: Graha | null;
  decidedBy: GrahaStrengthTier | null;
  steps: Array<FirstStrengthStep<GrahaStrengthTier>>;
  method: typeof JAIMINI_STRENGTH_METHOD;
}

const BODIES = [...GRAHAS, "rahu", "ketu"] as const;
const mod12 = (n: number) => ((n % 12) + 12) % 12;
const signOf = (longitude: number) => Math.min(11, Math.floor(normalizeDegrees(longitude) / 30));
const degreeIn = (longitude: number) => normalizeDegrees(longitude) - signOf(longitude) * 30;
const cmp = (a: number, b: number): FirstStrengthRelation => (a > b ? "stronger" : a < b ? "weaker" : "equal");

function toSignIndex(sign: JaiminiSign): number {
  if (typeof sign === "number") {
    if (!Number.isInteger(sign) || sign < 0 || sign > 11) throw new RangeError(`Invalid sign index ${sign}`);
    return sign;
  }
  const index = TROPICAL_SIGNS.indexOf(sign);
  if (index < 0) throw new RangeError(`Unknown sign ${sign}`);
  return index;
}

function checkLongitudes(longitudes: NineLongitudes): void {
  for (const body of BODIES) {
    const value = longitudes?.[body];
    if (typeof value !== "number" || !Number.isFinite(value)) throw new RangeError(`Missing or invalid longitude for ${body}`);
  }
}

function resolveOptions(options: FirstStrengthOptions): Required<FirstStrengthOptions> {
  const dignityCompare = options.dignityCompare ?? "sorted";
  const lordReading = options.lordReading ?? "sign";
  const lordDegrees = options.lordDegrees ?? false;
  if (dignityCompare !== "sorted" && dignityCompare !== "highest") throw new RangeError(`Invalid dignityCompare ${dignityCompare}`);
  if (lordReading !== "lord" && lordReading !== "sign") throw new RangeError(`Invalid lordReading ${lordReading}`);
  if (typeof lordDegrees !== "boolean") throw new RangeError("lordDegrees must be a boolean");
  return { dignityCompare, lordReading, lordDegrees };
}

export function getModality(signIndex: number): Modality {
  toSignIndex(signIndex);
  return (["movable", "fixed", "dual"] as const)[mod12(signIndex) % 3];
}

/** Forward count from a rasi to its lord's rasi, as for dasha years (own sign 12). */
export function countToLord(signIndex: number, lordSignIndex: number): number {
  return mod12(toSignIndex(lordSignIndex) - toSignIndex(signIndex)) || 12;
}

/** A graha's dignity for the First Source of Strength (see `JAIMINI_STRENGTH_METHOD.dignity`). */
export function getJaiminiStrengthDignity(graha: Graha, longitudes: NineLongitudes): PlacedDignity {
  checkLongitudes(longitudes);
  return placedDignity(graha, longitudes);
}

function placedDignity(graha: Graha, longitudes: NineLongitudes): PlacedDignity {
  const longitude = longitudes[graha];
  const sign = signOf(longitude);
  const lord = SIGN_LORDS[sign];
  const dignity: JaiminiStrengthDignity = getDegreeDignity(graha, longitude)
    ?? combineRelationships(getNaturalRelationship(graha, lord), getTemporalRelationship(sign, signOf(longitudes[lord])));
  return { graha, dignity, value: JAIMINI_STRENGTH_DIGNITY_VALUES[dignity] };
}

function grahasIn(signIndex: number, longitudes: NineLongitudes): Graha[] {
  return GRAHAS.filter((graha) => signOf(longitudes[graha]) === signIndex);
}

function factsFor(signIndex: number, longitudes: NineLongitudes): SignStrengthFacts {
  const karakas = grahasIn(signIndex, longitudes);
  const lord = SIGN_LORDS[signIndex];
  const lordSignIndex = signOf(longitudes[lord]);
  const lordSignKarakas = grahasIn(lordSignIndex, longitudes);
  return {
    signIndex,
    sign: TROPICAL_SIGNS[signIndex],
    modality: getModality(signIndex),
    karakas,
    nodes: (["rahu", "ketu"] as const).filter((node) => signOf(longitudes[node]) === signIndex),
    dignities: karakas.map((graha) => placedDignity(graha, longitudes)).sort((x, y) => y.value - x.value),
    lord,
    lordSignIndex,
    lordSign: TROPICAL_SIGNS[lordSignIndex],
    lordDegree: degreeIn(longitudes[lord]),
    lordDignity: placedDignity(lord, longitudes),
    lordSignKarakas,
    lordSignDignities: lordSignKarakas.map((graha) => placedDignity(graha, longitudes)).sort((x, y) => y.value - x.value),
    lordModality: getModality(lordSignIndex),
    countToLord: countToLord(signIndex, lordSignIndex),
  };
}

/** Facts the First Source of Strength reads for one rasi. */
export function getSignStrengthFacts(sign: JaiminiSign, longitudes: NineLongitudes): SignStrengthFacts {
  checkLongitudes(longitudes);
  return factsFor(toSignIndex(sign), longitudes);
}

function compareDignities(a: readonly PlacedDignity[], b: readonly PlacedDignity[], mode: "sorted" | "highest"): FirstStrengthRelation {
  const length = mode === "highest" ? Math.min(1, a.length, b.length) : Math.max(a.length, b.length);
  for (let i = 0; i < length; i++) {
    const r = cmp(a[i]?.value ?? -1, b[i]?.value ?? -1);
    if (r !== "equal") return r;
  }
  return "equal";
}

const dignityList = (list: readonly PlacedDignity[]) => list.map((d) => `${d.graha}:${d.dignity}`);

/** Tiers 1-4 on two rasis; returns the steps that ran (the last decides unless all are equal). */
function signTiers(
  a: SignStrengthFacts,
  b: SignStrengthFacts,
  mode: "sorted" | "highest"
): Array<FirstStrengthStep<"karaka-presence" | "karaka-count" | "dignity" | "modality">> {
  const steps: Array<FirstStrengthStep<"karaka-presence" | "karaka-count" | "dignity" | "modality">> = [];
  const push = (step: (typeof steps)[number]) => (steps.push(step), step.result !== "equal");
  if (push({ tier: "karaka-presence", a: a.karakas.length > 0, b: b.karakas.length > 0, result: cmp(+(a.karakas.length > 0), +(b.karakas.length > 0)) })) return steps;
  if (push({ tier: "karaka-count", a: a.karakas.length, b: b.karakas.length, result: cmp(a.karakas.length, b.karakas.length) })) return steps;
  if (push({ tier: "dignity", a: dignityList(a.dignities), b: dignityList(b.dignities), result: compareDignities(a.dignities, b.dignities, mode) })) return steps;
  push({ tier: "modality", a: a.modality, b: b.modality, result: cmp(MODALITY_RANK[a.modality], MODALITY_RANK[b.modality]) });
  return steps;
}

/** The lord-as-graha sub-tiers: grahas in its sign, its own dignity, its sign's modality. */
function grahaTiers(
  a: { graha: Graha; karakas: number; dignity: PlacedDignity; modality: Modality },
  b: { graha: Graha; karakas: number; dignity: PlacedDignity; modality: Modality }
): Array<FirstStrengthStep<"karaka-count" | "dignity" | "modality">> {
  const steps: Array<FirstStrengthStep<"karaka-count" | "dignity" | "modality">> = [];
  const push = (step: (typeof steps)[number]) => (steps.push(step), step.result !== "equal");
  if (push({ tier: "karaka-count", a: a.karakas, b: b.karakas, result: cmp(a.karakas, b.karakas) })) return steps;
  if (push({ tier: "dignity", a: `${a.graha}:${a.dignity.dignity}`, b: `${b.graha}:${b.dignity.dignity}`, result: cmp(a.dignity.value, b.dignity.value) })) return steps;
  push({ tier: "modality", a: a.modality, b: b.modality, result: cmp(MODALITY_RANK[a.modality], MODALITY_RANK[b.modality]) });
  return steps;
}

const last = <T extends { result: FirstStrengthRelation }>(steps: readonly T[]) => steps[steps.length - 1]?.result ?? "equal";

function compareFacts(a: SignStrengthFacts, b: SignStrengthFacts, options: Required<FirstStrengthOptions>): FirstStrengthStep[] {
  const steps: FirstStrengthStep[] = [...signTiers(a, b, options.dignityCompare)];
  if (last(steps) !== "equal") return steps;

  // "sign": the lords' signs read as rasis from facts already gathered (no further lords are read).
  const lordSignView = (f: SignStrengthFacts): SignStrengthFacts =>
    ({ ...f, karakas: f.lordSignKarakas, dignities: f.lordSignDignities, modality: f.lordModality });
  const detail = options.lordReading === "sign"
    ? signTiers(lordSignView(a), lordSignView(b), options.dignityCompare)
    : a.lord === b.lord
      ? []
      : grahaTiers(
          { graha: a.lord, karakas: a.lordSignKarakas.length, dignity: a.lordDignity, modality: a.lordModality },
          { graha: b.lord, karakas: b.lordSignKarakas.length, dignity: b.lordDignity, modality: b.lordModality }
        );
  steps.push({
    tier: "lord",
    a: { lord: a.lord, sign: a.lordSign },
    b: { lord: b.lord, sign: b.lordSign },
    result: last(detail),
    detail,
  });
  if (last(steps) !== "equal") return steps;

  if (options.lordDegrees) {
    steps.push({ tier: "lord-degrees", a: a.lordDegree, b: b.lordDegree, result: cmp(a.lordDegree, b.lordDegree) });
    if (last(steps) !== "equal") return steps;
  }
  steps.push({ tier: "lord-count", a: a.countToLord, b: b.countToLord, result: cmp(a.countToLord, b.countToLord) });
  return steps;
}

/**
 * Compares two rasis by the First Source of Strength. `relation` is A's standing against B.
 * The seven tiers run in order and stop at the first that decides; `steps` keeps every one that ran.
 */
export function compareFirstStrength(
  signA: JaiminiSign,
  signB: JaiminiSign,
  longitudes: NineLongitudes,
  options: FirstStrengthOptions = {}
): FirstStrengthComparison {
  checkLongitudes(longitudes);
  const resolved = resolveOptions(options);
  const a = factsFor(toSignIndex(signA), longitudes);
  const b = factsFor(toSignIndex(signB), longitudes);
  const steps = a.signIndex === b.signIndex ? [] : compareFacts(a, b, resolved);
  const relation = last(steps);
  return {
    signA: a.signIndex,
    signB: b.signIndex,
    relation,
    winner: relation === "stronger" ? a.signIndex : relation === "weaker" ? b.signIndex : null,
    decidedBy: relation === "equal" ? null : steps[steps.length - 1].tier,
    steps,
    facts: { a, b },
    options: resolved,
    method: JAIMINI_STRENGTH_METHOD,
  };
}

/**
 * Compares two grahas the way the lord tier's "lord" reading does: grahas in their signs, their own dignity, their
 * signs' modality, then degrees within the sign. Used for questions such as whether the Sun is
 * stronger than the atmakaraka.
 */
export function compareGrahaStrength(a: Graha, b: Graha, longitudes: NineLongitudes): GrahaStrengthComparison {
  checkLongitudes(longitudes);
  for (const g of [a, b]) if (!(GRAHAS as readonly string[]).includes(g)) throw new RangeError(`Not one of the seven grahas: ${g}`);
  const view = (g: Graha) => ({
    graha: g,
    karakas: grahasIn(signOf(longitudes[g]), longitudes).length,
    dignity: placedDignity(g, longitudes),
    modality: getModality(signOf(longitudes[g])),
  });
  const steps: Array<FirstStrengthStep<GrahaStrengthTier>> = a === b ? [] : [...grahaTiers(view(a), view(b))];
  if (a !== b && last(steps) === "equal") {
    const da = degreeIn(longitudes[a]);
    const db = degreeIn(longitudes[b]);
    steps.push({ tier: "degrees", a: da, b: db, result: cmp(da, db) });
  }
  const relation = last(steps);
  return {
    a,
    b,
    relation,
    winner: relation === "stronger" ? a : relation === "weaker" ? b : null,
    decidedBy: relation === "equal" ? null : steps[steps.length - 1].tier,
    steps,
    method: JAIMINI_STRENGTH_METHOD,
  };
}

/** A comparator for `getArgala`'s `compareFirstStrength` option (argala sign first, virodha sign second). */
export function firstStrengthComparator(
  longitudes: NineLongitudes,
  options: FirstStrengthOptions = {}
): (argalaSign: number, virodhaSign: number) => FirstStrengthRelation {
  checkLongitudes(longitudes);
  resolveOptions(options);
  return (argalaSign, virodhaSign) => compareFirstStrength(argalaSign, virodhaSign, longitudes, options).relation;
}

export interface FirstStrengthRanking {
  /** Rasis from strongest to weakest; rasis in one group tie on every tier. */
  groups: number[][];
  options: Required<FirstStrengthOptions>;
  method: typeof JAIMINI_STRENGTH_METHOD;
}

/** Orders rasis (default all twelve) by the First Source of Strength. */
export function rankSignsByFirstStrength(
  longitudes: NineLongitudes,
  signs: readonly JaiminiSign[] = TROPICAL_SIGNS.map((_, i) => i),
  options: FirstStrengthOptions = {}
): FirstStrengthRanking {
  checkLongitudes(longitudes);
  const resolved = resolveOptions(options);
  const indices = [...new Set(signs.map(toSignIndex))];
  const sorted = [...indices].sort((x, y) => {
    const r = compareFirstStrength(x, y, longitudes, resolved).relation;
    return r === "stronger" ? -1 : r === "weaker" ? 1 : x - y;
  });
  const groups: number[][] = [];
  for (const s of sorted) {
    const group = groups[groups.length - 1];
    if (group && compareFirstStrength(group[0], s, longitudes, resolved).relation === "equal") group.push(s);
    else groups.push([s]);
  }
  return { groups, options: resolved, method: JAIMINI_STRENGTH_METHOD };
}
