/**
 * Jaimini rasi dashas: Caranavamsa dasha (the moving navamsa dasha of 2.4.1, the primary rasi dasha),
 * the lagna-started Chara dasha of the older reading, and Drig dasha (from Mars).
 *
 * Pure sign arithmetic on one chart: the caller picks the frame and supplies the nine longitudes.
 * Periods run in whole years from birth (no balance), split into twelve equal sub-periods per level,
 * down to three levels. Every result echoes its options, the method text and the evidence used
 * (the counted lords, peaks, directions and any choice between two signs).
 */

import { getVarga } from "./vargas";
import { getRasiDrishti } from "./jaimini";
import { DASHA_YEAR_KINDS } from "./dasha";
import { countToLord, getModality, type NineLongitudes } from "./jaimini-strength";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import { GRAHAS, isGraha, SIGN_LORDS, isDebilitationSign, isExaltationSign, type Graha } from "./relationships";

export type { NineLongitudes };
export type JaiminiDashaSign = number | SignName;
export type JaiminiDashaBody = Graha | "rahu" | "ketu";

/**
 * Chooses the stronger of two signs (sign indexes 0-11). Returns `a`, `b`, or `null` when they are
 * equal. Adapter for the First Strength module: `(a, b) => compareFirstStrength(a, b, longitudes).winner`.
 */
export type StrongerOfTwo = (a: number, b: number) => number | null;

export const CHARA_DIRECTIONS = ["lagna-sign", "ninth-pada"] as const;
export type CharaDirection = (typeof CHARA_DIRECTIONS)[number];
export const CHARA_YEAR_RULES = ["jaimini", "bphs"] as const;
export type CharaYearRule = (typeof CHARA_YEAR_RULES)[number];
export const DRIG_STARTS = ["mars", "ninth"] as const;
export type DrigStart = (typeof DRIG_STARTS)[number];
export const DRIG_PEAKS = ["first-peak", "direction", "quarter", "consecutive"] as const;
export type DrigPeaks = (typeof DRIG_PEAKS)[number];
export const DRIG_LISTINGS = ["first-peak", "own-peak", "bphs"] as const;
export type DrigListing = (typeof DRIG_LISTINGS)[number];
export const DRIG_YEAR_RULES = ["variable", "sthira"] as const;
export type DrigYearRule = (typeof DRIG_YEAR_RULES)[number];
export const RASI_ANTAR_ORDERS = ["same-rule", "bphs"] as const;
export type RasiAntarOrder = (typeof RASI_ANTAR_ORDERS)[number];
export type RasiDashaDepth = 1 | 2 | 3;
export type RasiDashaLevel = "maha" | "antar" | "bhukti";

/** Saura year (the library's Dhruva default, `DASHA_YEAR_KINDS.saura`). Used only when `birthJd` is given. */
export const RASI_DASHA_DEFAULT_YEAR_DAYS = DASHA_YEAR_KINDS.saura.days;

const SUB_PERIODS = Object.freeze({
  depth: "Maha only by default. Request depth 2 for antar or 3 for bhukti.",
  split: "Each level divides its parent into twelve equal intervals.",
  sameRule: "Inferred order. Restart the selected system at the parent sign.",
  bphs: "Compare the parent sign with its opposite. From the winner, go forward for odd signs and backward for even signs. Use consecutive signs for movable starts, every sixth for fixed starts, and angular groups from the start, fifth and ninth for dual starts. An undecided comparison leaves the order open.",
});

export const CHARA_DASHA_METHOD = Object.freeze({
  source: "The lagna-started Chara of the older reading, kept unchanged: odd lagna forward, even lagna backward (1.1.25-26), years by 1.1.28. It is not Caranavamsa, which starts at the navamsa lagna and always runs forward; for the dasha named in 2.4.1 use Caranavamsa.",
  order: "Begin at the lagna. Follow its parity (odd forward, even backward), or use the quarter of its ninth sign (first and third forward).",
  years: "Count forward steps to the ordinary lord, with 12 for the same sign. The BPHS option reverses quarters two and four, considers Scorpio and Aquarius co-lords and adjusts by the counted planet’s whole-sign exaltation (+1) or debilitation (-1). This can give 13 or 0 years. Zero-length periods are listed but never active.",
  subPeriods: Object.freeze({
    ...SUB_PERIODS,
    sameRule: "Inferred order: no source states a sub-period order for this Chara. Restart Chara at the parent sign with the parent's own direction (2.4.34 read as the same rule).",
  }),
  cycles: "One round of twelve signs by default; the rasi dashas are not run into a second round. `untilYears` repeats the sequence with unchanged lengths, an extension with no source.",
  yearDays: "Offsets start at birth without a balance. Julian days use the selected fixed year length.",
});

export const DRIG_DASHA_METHOD = Object.freeze({
  start: "Start at the sign Mars occupies; the planet is not read as a house number. The ninth from the lagna is an option.",
  peaks: "First peak (default): the sign of the first peak sets one direction for the whole sequence, forward for movable signs, backward for fixed signs, and by parity for dual signs (Gemini and Sagittarius forward, Virgo and Pisces backward). The second and third peaks are the next two signs in that direction. The other options are earlier reconstructions: direction goes backward from fixed starts and forward otherwise, quarter wraps forward within the start's group of three signs from Aries, and consecutive always goes forward and can repeat and omit signs.",
  listing: "Each peak is followed by the three signs it aspects by sign. First peak (default): nearest first in the first peak's direction, for every peak. Own peak uses each peak's own direction (fixed backward, movable and dual by parity). BPHS runs backward for movable, forward for fixed and by parity for dual signs.",
  years: "Variable (default): count forward from the sign to its ordinary lord, 12 for the same sign, as in the other variable rasi dashas; the count is never reversed. Sthira assigns 7, 8 and 9 years to movable, fixed and dual signs.",
  subPeriods: Object.freeze({
    ...SUB_PERIODS,
    sameRule: "Every period is read as a new first peak: the whole Drig sequence restarts at the parent sign with that sign's own direction, at every level.",
  }),
  cycles: CHARA_DASHA_METHOD.cycles,
  yearDays: CHARA_DASHA_METHOD.yearDays,
});

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const NINE: readonly JaiminiDashaBody[] = [...GRAHAS, "rahu", "ketu"];
/** Scorpio and Aquarius co-lords under the BPHS year rule. */
const BPHS_CO_LORDS: Readonly<Record<number, readonly [JaiminiDashaBody, JaiminiDashaBody]>> = Object.freeze({
  7: ["mars", "ketu"],
  10: ["saturn", "rahu"],
});

function toSignIndex(sign: JaiminiDashaSign): number {
  if (typeof sign === "number") {
    if (!Number.isInteger(sign) || sign < 0 || sign > 11) throw new RangeError(`Invalid sign index ${sign}`);
    return sign;
  }
  const i = TROPICAL_SIGNS.indexOf(sign);
  if (i < 0) throw new RangeError(`Unknown sign ${sign}`);
  return i;
}

function checkLongitudes(longitudes: NineLongitudes): void {
  for (const body of NINE) {
    const lon = longitudes?.[body];
    if (typeof lon !== "number" || !Number.isFinite(lon)) throw new RangeError(`Missing or invalid longitude for ${body}`);
  }
}

function checkOption<T extends string>(value: T, allowed: readonly T[], name: string): T {
  if (!allowed.includes(value)) throw new RangeError(`Unknown ${name} option ${String(value)}`);
  return value;
}

const parityDirection = (sign: number): 1 | -1 => (sign % 2 === 0 ? 1 : -1);
/** Forward for the first and third quarters (Aries-Gemini, Libra-Sagittarius). */
const quarterDirection = (sign: number): 1 | -1 => (Math.floor(sign / 3) % 2 === 0 ? 1 : -1);


/** Steps from `from` to `to` in `direction`, 12 when they are the same sign. */
function countSteps(from: number, to: number, direction: 1 | -1): number {
  const d = mod12(direction * (to - from));
  return d === 0 ? 12 : d;
}

function ref(sign: number): { signIndex: number; sign: SignName } {
  return { signIndex: sign, sign: TROPICAL_SIGNS[sign] };
}

// ---------------------------------------------------------------------------
// Years
// ---------------------------------------------------------------------------

export interface CoLordChoice {
  candidates: { lord: JaiminiDashaBody; signIndex: number; bodies: number; exalted: boolean; years: number }[];
  chosen: JaiminiDashaBody;
  /** Which BPHS 46.118-126 rule decided. */
  reason: "both-in-sign" | "other-than-own" | "same-sign" | "exalted" | "occupied" | "more-bodies" | "modality" | "more-years";
}

export interface RasiDashaYears {
  signIndex: number;
  sign: SignName;
  years: number;
  rule: CharaYearRule | "sthira";
  /** The lord counted to (null for sthira years). */
  lord: JaiminiDashaBody | null;
  lordSignIndex: number | null;
  /** Steps counted from the sign to the lord's sign, 1-12 (12 = same sign). */
  count: number | null;
  direction: 1 | -1 | null;
  /** BPHS: +1 for an exalted counted lord, -1 for a debilitated one. */
  adjustment: number;
  /** BPHS only: a 1-year count with a debilitated lord gives 0 years; kept as 0, never active. */
  zeroYears: boolean;
  coLord?: CoLordChoice;
}

/** Variable dasha years of one sign. */
export function getRasiDashaYears(
  sign: JaiminiDashaSign,
  longitudes: NineLongitudes,
  rule: CharaYearRule = "jaimini"
): RasiDashaYears {
  checkLongitudes(longitudes);
  checkOption(rule, CHARA_YEAR_RULES, "years");
  return yearsOf(toSignIndex(sign), signsOf(longitudes), rule);
}

function signsOf(longitudes: NineLongitudes): Record<JaiminiDashaBody, number> {
  const out = {} as Record<JaiminiDashaBody, number>;
  for (const body of NINE) out[body] = getVarga(longitudes[body], 1).signIndex;
  return out;
}

function yearsOf(s: number, signs: Record<JaiminiDashaBody, number>, rule: CharaYearRule): RasiDashaYears {
  if (rule === "jaimini") {
    const lord = SIGN_LORDS[s];
    const count = countToLord(s, signs[lord]);
    return { ...base(s), years: count, rule, lord, lordSignIndex: signs[lord], count, direction: 1, adjustment: 0, zeroYears: false };
  }
  const direction = quarterDirection(s);
  const pair = BPHS_CO_LORDS[s];
  let lord: JaiminiDashaBody = SIGN_LORDS[s];
  let coLord: CoLordChoice | undefined;
  if (pair) {
    coLord = chooseCoLord(s, pair, signs, direction);
    lord = coLord.chosen;
  }
  const count = countSteps(s, signs[lord], direction);
  const adjustment = isGraha(lord) ? (isExaltationSign(lord, signs[lord]) ? 1 : isDebilitationSign(lord, signs[lord]) ? -1 : 0) : 0;
  return {
    ...base(s),
    years: count + adjustment,
    rule,
    lord,
    lordSignIndex: signs[lord],
    count,
    direction,
    adjustment,
    zeroYears: count + adjustment === 0,
    ...(coLord ? { coLord } : {}),
  };
}

function base(s: number) {
  return { signIndex: s, sign: TROPICAL_SIGNS[s] };
}

function chooseCoLord(
  s: number,
  pair: readonly [JaiminiDashaBody, JaiminiDashaBody],
  signs: Record<JaiminiDashaBody, number>,
  direction: 1 | -1
): CoLordChoice {
  const candidates = pair.map((lord) => {
    const signIndex = signs[lord];
    return {
      lord,
      signIndex,
      bodies: NINE.filter((b) => signs[b] === signIndex).length,
      exalted: isGraha(lord) && isExaltationSign(lord, signIndex),
      years: countSteps(s, signIndex, direction),
    };
  });
  const [a, b] = candidates;
  const pick = (c: (typeof candidates)[number], reason: CoLordChoice["reason"]): CoLordChoice => ({ candidates, chosen: c.lord, reason });
  const inA = a.signIndex === s;
  const inB = b.signIndex === s;
  if (inA && inB) return pick(a, "both-in-sign");
  if (inA !== inB) return pick(inA ? b : a, "other-than-own");
  if (a.signIndex === b.signIndex) return pick(a, "same-sign");
  if (a.exalted !== b.exalted) return pick(a.exalted ? a : b, "exalted");
  if ((a.bodies > 0) !== (b.bodies > 0)) return pick(a.bodies > 0 ? a : b, "occupied");
  if (a.bodies !== b.bodies) return pick(a.bodies > b.bodies ? a : b, "more-bodies");
  const rank = { movable: 0, fixed: 1, dual: 2 } as const;
  const ma = rank[getModality(a.signIndex)];
  const mb = rank[getModality(b.signIndex)];
  if (ma !== mb) return pick(ma > mb ? a : b, "modality");
  return pick(a.years >= b.years ? a : b, "more-years");
}

function sthiraYears(s: number): RasiDashaYears {
  return {
    ...base(s),
    years: [7, 8, 9][s % 3],
    rule: "sthira",
    lord: null,
    lordSignIndex: null,
    count: null,
    direction: null,
    adjustment: 0,
    zeroYears: false,
  };
}

// ---------------------------------------------------------------------------
// Periods
// ---------------------------------------------------------------------------

export interface RasiDashaPeriod {
  level: RasiDashaLevel;
  signIndex: number;
  sign: SignName;
  /** Length in dasha years. */
  years: number;
  /** Offsets from birth in dasha years. */
  startYears: number;
  endYears: number;
  /** Julian days (UT), only when `birthJd` was given. */
  startJd?: number;
  endJd?: number;
  /** A 0-year maha (BPHS years only): listed, never active, no sub-periods. */
  zeroYears?: true;
  /** Maha only: 1 for the first round of twelve, 2 for the repeat, and so on. */
  cycle?: number;
  /** Sub-periods (antars of a maha, bhuktis of an antar) down to `depth`. */
  subPeriods?: RasiDashaPeriod[];
  /** Order used for `subPeriods`. */
  subOrder?: SubOrderEvidence;
}

export interface SubOrderEvidence {
  rule: RasiAntarOrder;
  start: number | null;
  direction: 1 | -1 | null;
  /** BPHS 51.6: the two signs compared and the comparator's answer. */
  strongerOfTwo?: { a: number; b: number; winner: number | null };
  /** Set when no order could be fixed (comparator missing or equal). */
  unresolved?: "stronger-of-two";
  order: number[];
}

interface Timing {
  birthJd?: number;
  yearDays: number;
}

function stamp(period: RasiDashaPeriod, timing: Timing): RasiDashaPeriod {
  if (timing.birthJd === undefined) return period;
  return {
    ...period,
    startJd: timing.birthJd + period.startYears * timing.yearDays,
    endJd: timing.birthJd + period.endYears * timing.yearDays,
  };
}

function bphsSubOrder(parent: number, strongerOfTwo: StrongerOfTwo | undefined): SubOrderEvidence {
  const a = parent;
  const b = mod12(parent + 6);
  if (!strongerOfTwo) return { rule: "bphs", start: null, direction: null, unresolved: "stronger-of-two", order: [] };
  const winner = strongerOfTwo(a, b);
  if (winner !== a && winner !== b && winner !== null) {
    throw new RangeError(`strongerOfTwo must return ${a}, ${b} or null, got ${String(winner)}`);
  }
  if (winner === null) {
    return { rule: "bphs", start: null, direction: null, strongerOfTwo: { a, b, winner }, unresolved: "stronger-of-two", order: [] };
  }
  const d = parityDirection(winner);
  let order: number[];
  if (winner % 3 === 0) order = Array.from({ length: 12 }, (_, i) => mod12(winner + d * i));
  else if (winner % 3 === 1) order = Array.from({ length: 12 }, (_, i) => mod12(winner + d * 5 * i));
  else order = [0, 4, 8].flatMap((k) => [0, 3, 6, 9].map((j) => mod12(winner + d * (k + j))));
  return { rule: "bphs", start: winner, direction: d, strongerOfTwo: { a, b, winner }, order };
}

function buildSubPeriods(
  parent: RasiDashaPeriod,
  depth: RasiDashaDepth,
  sameRule: (sign: number) => { order: number[]; direction: 1 | -1 },
  antarOrder: RasiAntarOrder,
  strongerOfTwo: StrongerOfTwo | undefined,
  timing: Timing
): RasiDashaPeriod {
  const levelIndex = parent.level === "maha" ? 1 : parent.level === "antar" ? 2 : 3;
  if (parent.years === 0) return { ...parent, zeroYears: true };
  if (levelIndex >= depth) return parent;
  const evidence: SubOrderEvidence =
    antarOrder === "same-rule"
      ? (() => {
          const r = sameRule(parent.signIndex);
          // The first sub-period: the parent itself for Chara and Drig, its mirror for an even Caranavamsa parent.
          return { rule: "same-rule", start: r.order[0], direction: r.direction, order: r.order };
        })()
      : bphsSubOrder(parent.signIndex, strongerOfTwo);
  if (evidence.order.length === 0) return { ...parent, subOrder: evidence };
  const level: RasiDashaLevel = levelIndex === 1 ? "antar" : "bhukti";
  const part = parent.years / 12;
  const subPeriods = evidence.order.map((sign, i) => {
    const sub: RasiDashaPeriod = stamp(
      {
        level,
        ...ref(sign),
        years: part,
        startYears: parent.startYears + part * i,
        endYears: i === 11 ? parent.endYears : parent.startYears + part * (i + 1),
      },
      timing
    );
    return buildSubPeriods(sub, depth, sameRule, antarOrder, strongerOfTwo, timing);
  });
  return { ...parent, subOrder: evidence, subPeriods };
}

function buildMahas(
  order: readonly number[],
  yearsBySign: ReadonlyMap<number, number>,
  untilYears: number | undefined,
  depth: RasiDashaDepth,
  sameRule: (sign: number) => { order: number[]; direction: 1 | -1 },
  antarOrder: RasiAntarOrder,
  strongerOfTwo: StrongerOfTwo | undefined,
  timing: Timing
): RasiDashaPeriod[] {
  const roundYears = order.reduce((sum, s) => sum + (yearsBySign.get(s) ?? 0), 0);
  if (roundYears <= 0) throw new RangeError("The dasha years of one round sum to zero");
  const mahas: RasiDashaPeriod[] = [];
  // Default: one round, as the rule defines. Later rounds only when the caller asks for a span.
  const limit = untilYears ?? roundYears;
  let t = 0;
  for (let cycle = 1; t < limit; cycle++) {
    for (const sign of order) {
      if (t >= limit) break;
      const years = yearsBySign.get(sign) ?? 0;
      const maha = stamp({ level: "maha", ...ref(sign), years, startYears: t, endYears: t + years, cycle }, timing);
      mahas.push(buildSubPeriods(maha, depth, sameRule, antarOrder, strongerOfTwo, timing));
      t += years;
    }
  }
  return mahas;
}

interface CommonOptions {
  /** Sub-period order (default `same-rule`). */
  antarOrder?: RasiAntarOrder;
  /** Levels to build: 1 maha (default), 2 antar, 3 bhukti. The sub-period order is an inferred reading (see `method.subPeriods`). */
  depth?: RasiDashaDepth;
  /** Needed only by `antarOrder: "bphs"`. */
  strongerOfTwo?: StrongerOfTwo;
  /**
   * Build mahas until this many years from birth are covered, repeating the round with unchanged lengths
   * (an extension with no source). Default: one round of twelve signs only.
   */
  untilYears?: number;
  /** Days per dasha year for `startJd`/`endJd` (default the saura year). */
  yearDays?: number;
}

function resolveCommon(options: CommonOptions) {
  const antarOrder = checkOption(options.antarOrder ?? "same-rule", RASI_ANTAR_ORDERS, "antarOrder");
  const depth = options.depth ?? 1;
  if (![1, 2, 3].includes(depth)) throw new RangeError(`Invalid depth ${String(depth)}`);
  const untilYears = options.untilYears;
  if (untilYears !== undefined && (!Number.isFinite(untilYears) || untilYears <= 0 || untilYears > 1000)) {
    throw new RangeError("untilYears must be in (0, 1000]");
  }
  const yearDays = options.yearDays ?? RASI_DASHA_DEFAULT_YEAR_DAYS;
  if (!Number.isFinite(yearDays) || yearDays <= 0) throw new RangeError("yearDays must be positive");
  if (options.strongerOfTwo !== undefined && typeof options.strongerOfTwo !== "function") {
    throw new RangeError("strongerOfTwo must be a function");
  }
  return { antarOrder, depth: depth as RasiDashaDepth, untilYears, yearDays };
}

function checkBirthJd(birthJd: number | undefined): void {
  if (birthJd !== undefined && !Number.isFinite(birthJd)) throw new RangeError("birthJd must be finite");
}

// ---------------------------------------------------------------------------
// Caranavamsa dasha
// ---------------------------------------------------------------------------

/**
 * Why an even sign starts at its mirror. `same-lord`: the odd sign of the same lord, which the even sign
 * aspects by sign. `aspected-odd-sign`: Cancer and Capricorn do not aspect an odd sign of their own lord
 * (the Moon has one sign; Capricorn and Aquarius are adjacent), so they take the one odd sign they aspect.
 * The second case is an interpretation of the bare word "mirror" (2.3.2a); a plain reflection would give
 * Leo for Cancer and Aquarius for Capricorn.
 */
export type CaranavamsaMirrorBasis = "same-lord" | "aspected-odd-sign";

/** Mirror of each even sign (sign indexes): the odd sign that starts the sequence in its place. */
export const CARANAVAMSA_MIRRORS: Readonly<Record<number, { signIndex: number; basis: CaranavamsaMirrorBasis }>> = Object.freeze({
  1: Object.freeze({ signIndex: 6, basis: "same-lord" }), // Taurus -> Libra
  3: Object.freeze({ signIndex: 10, basis: "aspected-odd-sign" }), // Cancer -> Aquarius
  5: Object.freeze({ signIndex: 2, basis: "same-lord" }), // Virgo -> Gemini
  7: Object.freeze({ signIndex: 0, basis: "same-lord" }), // Scorpio -> Aries
  9: Object.freeze({ signIndex: 4, basis: "aspected-odd-sign" }), // Capricorn -> Leo
  11: Object.freeze({ signIndex: 8, basis: "same-lord" }), // Pisces -> Sagittarius
});

export const CARANAVAMSA_DASHA_METHOD = Object.freeze({
  source: "The navamsa dasha of 2.3.1-2a given the variable (cara) years of 1.1.28; 2.4.1 names it first among the predictive rasi dashas. This is the primary rasi dasha; the lagna-started Chara is a separate, older reading.",
  start: "Begin at the navamsa lagna when it is odd (2.3.1). When it is even, begin at its mirror (2.3.2a): Taurus to Libra, Virgo to Gemini, Scorpio to Aries and Pisces to Sagittarius (the odd sign of the same lord, which it aspects by sign); Cancer to Aquarius and Capricorn to Leo (no odd sign of the same lord is aspected, so the one odd sign aspected by sign is taken; an interpretation of \"mirror\").",
  order: "Always forward through the zodiac, whatever the parity of the start.",
  years: "Count forward steps from each sign to its ordinary lord on the rasi (D1) placements, with 12 for the same sign; no co-lords and no adjustment for dignity (1.1.28).",
  subPeriods: Object.freeze({
    ...SUB_PERIODS,
    sameRule: "Stated order (2.4.34, the same rule at every level): an odd parent starts its sub-periods at itself, an even parent at its mirror, always forward.",
    bphs: `${SUB_PERIODS.bphs} The Caranavamsa rule does not use this order; it is kept only for comparison.`,
  }),
  cycles: "One round of twelve signs by default, as the rule defines. `untilYears` adds later rounds (cycle 2 and up) with unchanged lengths, an extension with no source.",
  vargas: "One schedule for every varga: the same signs are read in each divisional chart.",
  yearDays: CHARA_DASHA_METHOD.yearDays,
});

export interface CaranavamsaStart {
  /** The sign the sequence (or sub-sequence) starts at. */
  signIndex: number;
  sign: SignName;
  /** The navamsa lagna, or the parent sign for sub-periods. */
  fromSignIndex: number;
  /** Set when the start is the mirror of an even sign. */
  mirror: CaranavamsaMirrorBasis | null;
}

/** First sign of a Caranavamsa sequence from `sign` (the navamsa lagna, or a parent period's sign). */
export function getCaranavamsaStart(sign: JaiminiDashaSign): CaranavamsaStart {
  const from = toSignIndex(sign);
  const mirror = CARANAVAMSA_MIRRORS[from];
  const start = mirror?.signIndex ?? from;
  return { ...ref(start), fromSignIndex: from, mirror: mirror?.basis ?? null };
}

function caranavamsaOrder(sign: number): { order: number[]; direction: 1 } {
  const start = getCaranavamsaStart(sign).signIndex;
  return { order: Array.from({ length: 12 }, (_, i) => mod12(start + i)), direction: 1 };
}

export type CaranavamsaDashaOptions = CommonOptions;

export interface CaranavamsaDashaInput {
  /** The navamsa (D9) sign of the ascendant. */
  navamsaLagnaSign: JaiminiDashaSign;
  longitudes: NineLongitudes;
  /** Birth instant (Julian day UT); adds `startJd`/`endJd`. */
  birthJd?: number;
  options?: CaranavamsaDashaOptions;
}

export interface CaranavamsaDashaResult {
  system: "caranavamsa";
  navamsaLagnaSignIndex: number;
  start: CaranavamsaStart;
  direction: 1;
  /** One round of the twelve signs, in dasha order. */
  order: number[];
  /** Years per sign, in dasha order, with the counted lord (always the `jaimini` rule on D1 placements). */
  years: RasiDashaYears[];
  roundYears: number;
  periods: RasiDashaPeriod[];
  options: Required<Omit<CaranavamsaDashaOptions, "strongerOfTwo" | "untilYears">> & { strongerOfTwo: boolean; untilYears?: number };
  method: typeof CARANAVAMSA_DASHA_METHOD;
}

/** Caranavamsa dasha: from the navamsa lagna (or its mirror), always forward, 1.1.28 years, twelfths. */
export function getCaranavamsaDasha(input: CaranavamsaDashaInput): CaranavamsaDashaResult {
  const options = input.options ?? {};
  const common = resolveCommon(options);
  checkLongitudes(input.longitudes);
  checkBirthJd(input.birthJd);
  const navamsaLagna = toSignIndex(input.navamsaLagnaSign);
  const main = caranavamsaOrder(navamsaLagna);
  const signs = signsOf(input.longitudes);
  const years = main.order.map((s) => yearsOf(s, signs, "jaimini"));
  const yearsBySign = new Map(years.map((y) => [y.signIndex, y.years]));
  const periods = buildMahas(main.order, yearsBySign, common.untilYears, common.depth, caranavamsaOrder, common.antarOrder, options.strongerOfTwo, {
    birthJd: input.birthJd,
    yearDays: common.yearDays,
  });
  return {
    system: "caranavamsa",
    navamsaLagnaSignIndex: navamsaLagna,
    start: getCaranavamsaStart(navamsaLagna),
    direction: 1,
    order: main.order,
    years,
    roundYears: years.reduce((sum, y) => sum + y.years, 0),
    periods,
    options: { ...common, strongerOfTwo: options.strongerOfTwo !== undefined },
    method: CARANAVAMSA_DASHA_METHOD,
  };
}

// ---------------------------------------------------------------------------
// Chara dasha
// ---------------------------------------------------------------------------

export interface CharaDashaOptions extends CommonOptions {
  /** Default `lagna-sign`. */
  direction?: CharaDirection;
  /** Default `jaimini`. */
  years?: CharaYearRule;
}

export interface CharaDashaInput {
  lagnaSign: JaiminiDashaSign;
  longitudes: NineLongitudes;
  /** Birth instant (Julian day UT); adds `startJd`/`endJd`. */
  birthJd?: number;
  options?: CharaDashaOptions;
}

export interface CharaDashaResult {
  system: "chara";
  lagnaSignIndex: number;
  /** The sign whose parity or quarter set the direction (the lagna, or its 9th). */
  directionSignIndex: number;
  direction: 1 | -1;
  /** One round of the twelve signs, in dasha order. */
  order: number[];
  /** Years per sign, in dasha order, with the counted lord. */
  years: RasiDashaYears[];
  roundYears: number;
  periods: RasiDashaPeriod[];
  options: Required<Omit<CharaDashaOptions, "strongerOfTwo" | "untilYears">> & { strongerOfTwo: boolean; untilYears?: number };
  method: typeof CHARA_DASHA_METHOD;
}

function charaOrder(start: number, rule: CharaDirection): { order: number[]; direction: 1 | -1; directionSign: number } {
  const directionSign = rule === "lagna-sign" ? start : mod12(start + 8);
  const direction = rule === "lagna-sign" ? parityDirection(start) : quarterDirection(directionSign);
  return { order: Array.from({ length: 12 }, (_, i) => mod12(start + direction * i)), direction, directionSign };
}

/**
 * The lagna-started Chara dasha of the older reading (defaults unchanged): odd lagna forward, even backward,
 * 1.1.28 years, twelfths. Its `same-rule` sub-period order is an inference (no source states one). Not
 * Caranavamsa: for the dasha of 2.4.1 use `getCaranavamsaDasha`.
 */
export function getCharaDasha(input: CharaDashaInput): CharaDashaResult {
  const options = input.options ?? {};
  const common = resolveCommon(options);
  const direction = checkOption(options.direction ?? "lagna-sign", CHARA_DIRECTIONS, "direction");
  const yearRule = checkOption(options.years ?? "jaimini", CHARA_YEAR_RULES, "years");
  checkLongitudes(input.longitudes);
  checkBirthJd(input.birthJd);
  const lagna = toSignIndex(input.lagnaSign);
  const main = charaOrder(lagna, direction);
  const signs = signsOf(input.longitudes);
  const years = main.order.map((s) => yearsOf(s, signs, yearRule));
  const yearsBySign = new Map(years.map((y) => [y.signIndex, y.years]));
  const sameRule = (sign: number) => {
    const r = charaOrder(sign, direction);
    return { order: r.order, direction: r.direction };
  };
  const periods = buildMahas(main.order, yearsBySign, common.untilYears, common.depth, sameRule, common.antarOrder, options.strongerOfTwo, {
    birthJd: input.birthJd,
    yearDays: common.yearDays,
  });
  return {
    system: "chara",
    lagnaSignIndex: lagna,
    directionSignIndex: main.directionSign,
    direction: main.direction,
    order: main.order,
    years,
    roundYears: years.reduce((sum, y) => sum + y.years, 0),
    periods,
    options: { ...common, direction, years: yearRule, strongerOfTwo: options.strongerOfTwo !== undefined },
    method: CHARA_DASHA_METHOD,
  };
}

// ---------------------------------------------------------------------------
// Drig dasha
// ---------------------------------------------------------------------------

export interface DrigDashaOptions extends CommonOptions {
  /** Default `mars`. */
  start?: DrigStart;
  /** Default `first-peak`. */
  peaks?: DrigPeaks;
  /** Default `first-peak`. */
  listing?: DrigListing;
  /** Default `variable`. */
  years?: DrigYearRule;
}

export interface DrigDashaInput {
  /** Needed for `start: "ninth"`; otherwise only echoed. */
  lagnaSign?: JaiminiDashaSign;
  longitudes: NineLongitudes;
  birthJd?: number;
  options?: DrigDashaOptions;
}

export interface DrigPeak {
  signIndex: number;
  sign: SignName;
  /** Direction used to list the aspected signs. */
  direction: 1 | -1;
  /** The three aspected signs, nearest first in `direction`. */
  aspected: number[];
}

export interface DrigOrder {
  start: number;
  /** The first peak's direction: forward for movable, backward for fixed, by parity for dual signs. */
  firstPeakDirection: 1 | -1;
  peaks: DrigPeak[];
  /** Peak, its aspected signs, next peak, ... (twelve entries). */
  order: number[];
  /** True when every sign occurs exactly once. */
  complete: boolean;
  repeated: number[];
  missing: number[];
}

/** Drig dasha order from a start sign (Mars's sign by default). Defaults follow the first-peak rule. */
export function getDrigOrder(start: JaiminiDashaSign, peaks: DrigPeaks = "first-peak", listing: DrigListing = "first-peak"): DrigOrder {
  const s = toSignIndex(start);
  checkOption(peaks, DRIG_PEAKS, "peaks");
  checkOption(listing, DRIG_LISTINGS, "listing");
  const firstPeakDirection = drigDirection(s);
  const quarter = s - (s % 3);
  const step = peaks === "first-peak" ? firstPeakDirection : peaks === "direction" && getModality(s) === "fixed" ? -1 : 1;
  const peakSigns = [0, 1, 2].map(i =>
    peaks === "quarter" ? quarter + ((s - quarter + i) % 3) : mod12(s + step * i));
  const peakList: DrigPeak[] = peakSigns.map((p) => {
    const direction = listing === "first-peak" ? firstPeakDirection : listingDirection(p, listing);
    const aspected = getRasiDrishti(p)
      .map((t) => t.signIndex)
      .sort((x, y) => mod12(direction * (x - p)) - mod12(direction * (y - p)));
    return { ...ref(p), direction, aspected };
  });
  const order = peakList.flatMap((p) => [p.signIndex, ...p.aspected]);
  const counts = new Map<number, number>();
  for (const sign of order) counts.set(sign, (counts.get(sign) ?? 0) + 1);
  const repeated = [...counts].filter(([, n]) => n > 1).map(([sign]) => sign).sort((x, y) => x - y);
  const missing = Array.from({ length: 12 }, (_, i) => i).filter((i) => !counts.has(i));
  return { start: s, firstPeakDirection, peaks: peakList, order, complete: repeated.length === 0 && missing.length === 0, repeated, missing };
}

/** Drig direction of a sign as first peak: movable forward, fixed backward, dual by parity. */
function drigDirection(sign: number): 1 | -1 {
  const modality = getModality(sign);
  return modality === "movable" ? 1 : modality === "fixed" ? -1 : parityDirection(sign);
}

function listingDirection(sign: number, listing: Exclude<DrigListing, "first-peak">): 1 | -1 {
  const modality = getModality(sign);
  if (listing === "own-peak") return modality === "fixed" ? -1 : parityDirection(sign);
  if (modality === "movable") return -1;
  if (modality === "fixed") return 1;
  return parityDirection(sign);
}

export interface DrigDashaResult {
  system: "drig";
  start: number;
  /** Where the start came from: Mars's sign, or the 9th from the lagna. */
  startBasis: { rule: DrigStart; marsSignIndex: number; lagnaSignIndex: number | null };
  firstPeakDirection: 1 | -1;
  peaks: DrigPeak[];
  order: number[];
  complete: boolean;
  repeated: number[];
  missing: number[];
  /** Years per entry of `order` (a repeated sign appears twice). */
  years: RasiDashaYears[];
  roundYears: number;
  periods: RasiDashaPeriod[];
  options: Required<Omit<DrigDashaOptions, "strongerOfTwo" | "untilYears">> & { strongerOfTwo: boolean; untilYears?: number };
  method: typeof DRIG_DASHA_METHOD;
}

export function getDrigDasha(input: DrigDashaInput): DrigDashaResult {
  const options = input.options ?? {};
  const common = resolveCommon(options);
  const startRule = checkOption(options.start ?? "mars", DRIG_STARTS, "start");
  const peaks = checkOption(options.peaks ?? "first-peak", DRIG_PEAKS, "peaks");
  const listing = checkOption(options.listing ?? "first-peak", DRIG_LISTINGS, "listing");
  const yearRule = checkOption(options.years ?? "variable", DRIG_YEAR_RULES, "years");
  checkLongitudes(input.longitudes);
  checkBirthJd(input.birthJd);
  const lagna = input.lagnaSign === undefined ? null : toSignIndex(input.lagnaSign);
  if (startRule === "ninth" && lagna === null) throw new RangeError("start: ninth needs lagnaSign");
  const signs = signsOf(input.longitudes);
  const marsSign = signs.mars;
  const start = startRule === "mars" ? marsSign : mod12((lagna as number) + 8);
  const main = getDrigOrder(start, peaks, listing);
  const years = main.order.map((s) => (yearRule === "sthira" ? sthiraYears(s) : yearsOf(s, signs, "jaimini")));
  const yearsBySign = new Map(years.map((y) => [y.signIndex, y.years]));
  const sameRule = (sign: number) => {
    const r = getDrigOrder(sign, peaks, listing);
    return { order: r.order, direction: r.peaks[0].direction };
  };
  const periods = buildMahas(main.order, yearsBySign, common.untilYears, common.depth, sameRule, common.antarOrder, options.strongerOfTwo, {
    birthJd: input.birthJd,
    yearDays: common.yearDays,
  });
  return {
    system: "drig",
    start,
    firstPeakDirection: main.firstPeakDirection,
    startBasis: { rule: startRule, marsSignIndex: marsSign, lagnaSignIndex: lagna },
    peaks: main.peaks,
    order: main.order,
    complete: main.complete,
    repeated: main.repeated,
    missing: main.missing,
    years,
    roundYears: years.reduce((sum, y) => sum + y.years, 0),
    periods,
    options: { ...common, start: startRule, peaks, listing, years: yearRule, strongerOfTwo: options.strongerOfTwo !== undefined },
    method: DRIG_DASHA_METHOD,
  };
}

/** The active maha, antar and bhukti at `yearsFromBirth` (half-open intervals). */
export function findActiveRasiDasha(periods: readonly RasiDashaPeriod[], yearsFromBirth: number): RasiDashaPeriod[] {
  if (!Number.isFinite(yearsFromBirth)) throw new RangeError("yearsFromBirth must be finite");
  const chain: RasiDashaPeriod[] = [];
  let level: readonly RasiDashaPeriod[] | undefined = periods;
  while (level) {
    const hit: RasiDashaPeriod | undefined = level.find((p) => p.startYears <= yearsFromBirth && yearsFromBirth < p.endYears);
    if (!hit) break;
    chain.push(hit);
    level = hit.subPeriods;
  }
  return chain;
}
