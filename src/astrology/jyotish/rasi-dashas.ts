/**
 * The other predictive rasi dashas of Upadesa Sutras 2.4, beside Caranavamsa and Drig: Aya,
 * Svakendra, Chatushtaya, Manduka, Niryana, Yogardha, Trikona, Tara Arkamsa and Sva (Kalachakra is in
 * `kalachakra.ts`). Pure sign arithmetic on one chart, with the periods, years and sub-periods of
 * `jaimini-dasha.ts`: whole or half years from birth, no balance, twelfths at every level.
 */

import { compareFirstStrength } from "./jaimini-strength";
import {
  getCaranavamsaStart,
  rasiDashaInternals,
  type JaiminiDashaSign,
  type NineLongitudes,
  type RasiAntarOrder,
  type RasiDashaCommonOptions,
  type RasiDashaPeriod,
  type RasiDashaYears,
  type StrongerOfTwo,
} from "./jaimini-dasha";
import type { SignName } from "./nakshatra";

const { mod12, toSignIndex, checkLongitudes, checkOption, checkBirthJd, parityDirection, ref, signsOf, yearsOf, sthiraYears, buildMahas, resolveCommon } = rasiDashaInternals;

const shared = {
  years: "Count forward from each sign to its ordinary lord in the rasi, 12 for the same sign (1.1.28).",
  strength: "Compared by the First Source of Strength unless `strongerOfTwo` is given. A full tie leaves the dasha unresolved, with no periods.",
  subPeriods: "Twelve equal parts at every level, each dasha by its own rule with the parent sign in the place of the lagna (2.4.34). The BPHS Mandooka and Shoola take the order of BPHS 51.",
  round: "One round of twelve signs from birth, without a balance and without a second round.",
} as const;

export const RASI_DASHAS_METHOD = Object.freeze({
  shared: Object.freeze(shared),
  aya: "2.4.7-10. The stronger of the lagna and the 7th. Movable: begin there and follow its parity (odd forward, even backward). Fixed: begin at the sign before it, always the movable one, and follow the parity of that movable sign: forward from Aries and Libra, backward from Cancer and Capricorn (1.1.25-26, the direction of every rasi dasha unless its own sutra says otherwise). Dual: its angles in the direction of its parity, then the angles of the next sign forward, then of the one after. Sub-periods: the same rule from the stronger of the parent and its 7th.",
  svakendra: "2.4.11. Begin at the navamsa sign of the Atmakaraka: its four angles, then the four of the next sign, then of the one after, always forward. Sub-periods restart at the parent sign.",
  chatushtaya: "2.4.12. Of the lagna's four angles take the stronger of the two odd ones: the angles from it, then those of the next sign, then of the one after, forward. Sub-periods: the same rule from the stronger odd angle of the parent.",
  manduka: "2.4.15. Begin at the lagna, or at its mirror when it is even (as Caranavamsa): the six odd signs forward, then the six even ones from the next sign. Sub-periods: the same rule from the parent or its mirror. `rule: \"bphs\"` is the Mandooka dasha of BPHS 46: the stronger of the lagna and the 7th, 7, 8 and 9 years for movable, fixed and dual signs, by angles (`step: \"kendra\"`) or by trines (`\"trikona\"`), forward from an odd sign. From an even sign the text says backward without giving the order of the groups, and the one printed example starts elsewhere, so that case is left unresolved (`even-start`).",
  niryana: "2.4.16-17. Begin at the 7th from the lagna, forward when it is odd and backward when even; nine years each. Sub-periods: the same rule, so they begin at the 7th from the parent; the one of the 8th sign from the parent, counted forward, is the turning point (`eighths`). `rule: \"bphs\"` is the Shoola dasha of BPHS 46: the stronger of the 2nd and the 8th, by parity, 7, 8 and 9 years.",
  yogardha: "2.4.19-20. Begin at the lagna, or at its mirror when it is even, always forward. Years are half the sum of the variable years and the fixed 7, 8 or 9. Sub-periods: the same rule from the parent or its mirror.",
  trikona: "2.4.24. The strongest of the lagna, the 5th and the 9th; its trines in the direction of its parity, then the trines of the next sign in that direction, and so on. Sub-periods restart at the parent sign itself, not at the strongest of its trines.",
  taraArkamsa: "2.4.25-27. The twelfth of its nakshatra the Sun stands in, counted from Saturn's sign, gives the first sign; then one sign at a time, odd forward and even backward. The nakshatra is the chart's (Dhruva by default), the signs the rasi's. Sub-periods restart at the parent sign, by its parity.",
  sva: "2.4.31. Begin at the sign of the Atmakaraka (the highest of the seven planets), odd forward and even backward. Sub-periods restart at the parent sign, by its parity.",
});

export interface RasiDashaOptions extends RasiDashaCommonOptions {
  antarOrder?: RasiAntarOrder;
}

export interface RasiDashaInput {
  longitudes: NineLongitudes;
  /** Birth instant (Julian day UT); adds `startJd`/`endJd`. */
  birthJd?: number;
  options?: RasiDashaOptions;
}
export interface LagnaRasiDashaInput extends RasiDashaInput {
  lagnaSign: JaiminiDashaSign;
}

export type RasiDashaSystem = "aya" | "svakendra" | "chatushtaya" | "manduka" | "niryana" | "yogardha" | "trikona" | "tara-arkamsa" | "sva";

export interface RasiDashaResult<S extends RasiDashaSystem = RasiDashaSystem> {
  system: S;
  /** The sign the order was built from, and the signs compared to choose it. Null when they tie. */
  start: { signIndex: number; sign: SignName; fromSignIndex: number; compared?: { signs: number[]; winner: number } } | null;
  direction: 1 | -1 | null;
  /** One round of the twelve signs. Empty when unresolved. */
  order: number[];
  /** Years per sign, in dasha order. */
  years: RasiDashaYears[];
  roundYears: number;
  periods: RasiDashaPeriod[];
  /** Why there are no periods: the signs compared tie on every tier (`stronger-of-two`), or no source gives the order from an even sign (`even-start`, the BPHS Mandooka). */
  unresolved?: "stronger-of-two" | "even-start";
  options: Record<string, unknown>;
  method: string;
}

interface Order { order: number[]; direction: 1 | -1 }
interface Main extends Order { from: number; compared?: { signs: number[]; winner: number } }
const NO_ORDER: Order = { order: [], direction: 1 };

const twelve = (f: (i: number) => number) => Array.from({ length: 12 }, (_, i) => mod12(f(i)));
const consecutive = (s: number): Order => { const d = parityDirection(s); return { order: twelve((i) => s + d * i), direction: d }; };
/** Groups of signs `step` apart: the group of `s`, then that of the next sign by `next`, and so on. */
const grouped = (s: number, step: 3 | 4, direction: 1 | -1, next: 1 | -1): Order => {
  const size = 12 / step;
  return { order: twelve((i) => s + next * Math.floor(i / size) + direction * step * (i % size)), direction };
};
const fromMirror = (s: number) => getCaranavamsaStart(s).signIndex;

function build<S extends RasiDashaSystem>(
  system: S,
  input: RasiDashaInput,
  main: Main | null,
  sameRule: (sign: number) => Order,
  yearsFor: (sign: number) => RasiDashaYears,
  method: string,
  extra: Record<string, unknown> = {},
  defaultAntars: RasiAntarOrder = "same-rule"
): RasiDashaResult<S> {
  const options = input.options ?? {};
  const common = resolveCommon({ ...options, antarOrder: options.antarOrder ?? defaultAntars });
  checkBirthJd(input.birthJd);
  const { strongerOfTwo: _comparator, ...echoed } = { ...options, ...common };
  const base = { system, options: { ...echoed, ...extra }, method };
  if (!main) return { ...base, start: null, direction: null, order: [], years: [], roundYears: 0, periods: [], unresolved: "stronger-of-two" };
  const compared = main.compared ? { compared: main.compared } : {};
  if (main.order.length === 0) return { ...base, start: { ...ref(main.compared!.winner), fromSignIndex: main.from, ...compared }, direction: null, order: [], years: [], roundYears: 0, periods: [], unresolved: "even-start" };
  const years = main.order.map(yearsFor);
  return {
    ...base,
    start: { ...ref(main.order[0]), fromSignIndex: main.from, ...compared },
    direction: main.direction,
    order: main.order,
    years,
    roundYears: years.reduce((sum, y) => sum + y.years, 0),
    periods: buildMahas(main.order, new Map(years.map((y) => [y.signIndex, y.years])), common.depth, sameRule, common.antarOrder, comparator(input), {
      birthJd: input.birthJd,
      yearDays: common.yearDays,
    }),
  };
}

/** The BPHS dashas divide by BPHS 51 only: 2.4.34 speaks of the Upadesa Sutras' own dashas. */
function bphsAntars(input: RasiDashaInput): void {
  if (input.options?.antarOrder === "same-rule") throw new RangeError('rule "bphs" takes antarOrder "bphs" only');
}

function comparator(input: RasiDashaInput): StrongerOfTwo {
  return input.options?.strongerOfTwo ?? ((a, b) => compareFirstStrength(a, b, input.longitudes).winner);
}

/** The sign that beats all the others, or null. */
function strongest(signs: readonly number[], stronger: StrongerOfTwo): number | null {
  return signs.find((a) => signs.every((b) => a === b || stronger(a, b) === a)) ?? null;
}

function chosen(signs: number[], input: RasiDashaInput, order: (winner: number) => Order, from: number): Main | null {
  const winner = strongest(signs, comparator(input));
  return winner === null ? null : { ...order(winner), from, compared: { signs, winner } };
}

/** Checks the placements and gives the variable years of each sign. */
function variableYears(input: RasiDashaInput): (sign: number) => RasiDashaYears {
  checkLongitudes(input.longitudes);
  const signs = signsOf(input.longitudes);
  return (s) => yearsOf(s, signs, "jaimini");
}

/** Aya dasha: means and responsibilities, the 2nd bhava. */
export function getAyaDasha(input: LagnaRasiDashaInput): RasiDashaResult<"aya"> {
  const years = variableYears(input);
  const order = (w: number): Order => {
    if (w % 3 === 0) return consecutive(w);
    if (w % 3 === 1) return consecutive(mod12(w - 1));
    return grouped(w, 3, parityDirection(w), 1);
  };
  const pick = (s: number) => chosen([s, mod12(s + 6)], input, order, s);
  return build("aya", input, pick(toSignIndex(input.lagnaSign)), (s) => pick(s) ?? NO_ORDER, years, RASI_DASHAS_METHOD.aya);
}

/** Svakendra dasha: effort and discipline, the 3rd bhava. */
export function getSvakendraDasha(input: RasiDashaInput & { /** Navamsa (D9) sign of the Atmakaraka. */ atmakarakaNavamsaSign: JaiminiDashaSign }): RasiDashaResult<"svakendra"> {
  const years = variableYears(input);
  const order = (s: number) => grouped(s, 3, 1, 1);
  const s = toSignIndex(input.atmakarakaNavamsaSign);
  return build("svakendra", input, { ...order(s), from: s }, order, years, RASI_DASHAS_METHOD.svakendra);
}

/** Chatushtaya dasha: happiness, property and vehicles, the 4th bhava. */
export function getChatushtayaDasha(input: LagnaRasiDashaInput): RasiDashaResult<"chatushtaya"> {
  const years = variableYears(input);
  const pick = (s: number) => chosen([0, 3, 6, 9].map((k) => mod12(s + k)).filter((x) => x % 2 === 0), input, (w) => grouped(w, 3, 1, 1), s);
  return build("chatushtaya", input, pick(toSignIndex(input.lagnaSign)), (s) => pick(s) ?? NO_ORDER, years, RASI_DASHAS_METHOD.chatushtaya);
}

export const RASI_DASHA_RULES = ["jaimini", "bphs"] as const;
/** The Upadesa Sutras dasha (default), or the BPHS dasha of the same name. */
export type RasiDashaRule = (typeof RASI_DASHA_RULES)[number];
export const MANDUKA_STEPS = ["kendra", "trikona"] as const;
export type MandukaStep = (typeof MANDUKA_STEPS)[number];

/** Manduka dasha: consistency, the 5th bhava. */
export function getMandukaDasha(input: LagnaRasiDashaInput & { rule?: RasiDashaRule; /** BPHS only. Default "kendra". */ step?: MandukaStep }): RasiDashaResult<"manduka"> {
  const years = variableYears(input);
  const rule = checkOption(input.rule ?? "jaimini", RASI_DASHA_RULES, "rule");
  const step = checkOption(input.step ?? "kendra", MANDUKA_STEPS, "step");
  const lagna = toSignIndex(input.lagnaSign);
  if (rule === "bphs") {
    bphsAntars(input);
    const order = (s: number): Order => (s % 2 === 0 ? grouped(s, step === "kendra" ? 3 : 4, 1, 1) : NO_ORDER);
    return build("manduka", input, chosen([lagna, mod12(lagna + 6)], input, order, lagna), order, sthiraYears, RASI_DASHAS_METHOD.manduka, { rule, step }, "bphs");
  }
  const order = (from: number): Order => { const s = fromMirror(from); return { order: twelve((i) => s + 2 * i + (i > 5 ? 1 : 0)), direction: 1 }; };
  return build("manduka", input, { ...order(lagna), from: lagna }, order, years, RASI_DASHAS_METHOD.manduka, { rule });
}

/** Niryana dasha: wear, illness and accidents, the 6th bhava. */
export function getNiryanaDasha(
  input: LagnaRasiDashaInput & {
    rule?: RasiDashaRule;
    /** BPHS only: the 8th counted forward (default) or backward from an even sign. */
    eighthCounting?: "forward" | "odd-even";
  }
): RasiDashaResult<"niryana"> & { /** For each sign, the 8th from it, counted forward: its sub-period is the turning point of the sign's period. Not given for the BPHS rule. */ eighths?: Record<number, number> } {
  checkLongitudes(input.longitudes);
  const rule = checkOption(input.rule ?? "jaimini", RASI_DASHA_RULES, "rule");
  const eighthCounting = checkOption(input.eighthCounting ?? "forward", ["forward", "odd-even"] as const, "eighthCounting");
  const lagna = toSignIndex(input.lagnaSign);
  if (rule === "bphs") {
    bphsAntars(input);
    const pair = (s: number) => (eighthCounting === "odd-even" && s % 2 === 1 ? [mod12(s - 1), mod12(s - 7)] : [mod12(s + 1), mod12(s + 7)]);
    const pick = (s: number) => chosen(pair(s), input, consecutive, s);
    return build("niryana", input, pick(lagna), (s) => pick(s) ?? NO_ORDER, sthiraYears, RASI_DASHAS_METHOD.niryana, { rule, eighthCounting }, "bphs");
  }
  const order = (s: number) => consecutive(mod12(s + 6));
  const eighths = Object.fromEntries(twelve((i) => i).map((s) => [s, mod12(s + 7)]));
  const nine = (s: number): RasiDashaYears => ({ ...sthiraYears(s), years: 9, rule: "nine" });
  return { ...build("niryana", input, { ...order(lagna), from: lagna }, order, nine, RASI_DASHAS_METHOD.niryana, { rule }), eighths };
}

/** Yogardha dasha: weak points that come to light, the 8th bhava. */
export function getYogardhaDasha(input: LagnaRasiDashaInput): RasiDashaResult<"yogardha"> {
  const variable = variableYears(input);
  const years = (s: number): RasiDashaYears => { const y = variable(s); return { ...y, years: (y.years + sthiraYears(s).years) / 2, rule: "yogardha" }; };
  const order = (from: number): Order => { const s = fromMirror(from); return { order: twelve((i) => s + i), direction: 1 }; };
  const lagna = toSignIndex(input.lagnaSign);
  return build("yogardha", input, { ...order(lagna), from: lagna }, order, years, RASI_DASHAS_METHOD.yogardha);
}

/** Trikona dasha: great deeds and obligations, the 10th bhava. */
export function getTrikonaDasha(input: LagnaRasiDashaInput): RasiDashaResult<"trikona"> {
  const years = variableYears(input);
  const order = (s: number) => { const d = parityDirection(s); return grouped(s, 4, d, d); };
  const lagna = toSignIndex(input.lagnaSign);
  return build("trikona", input, chosen([0, 4, 8].map((k) => mod12(lagna + k)), input, order, lagna), order, years, RASI_DASHAS_METHOD.trikona);
}

/** Tara Arkamsa dasha: gains, the 11th bhava. */
export function getTaraArkamsaDasha(
  input: RasiDashaInput & { /** Elapsed fraction of its nakshatra at the Sun, [0, 1). */ sunNakshatraFraction: number }
): RasiDashaResult<"tara-arkamsa"> & { /** The twelfth of its nakshatra the Sun stands in, 1 to 12. */ twelfth: number } {
  const years = variableYears(input);
  const fraction = input.sunNakshatraFraction;
  if (!(fraction >= 0 && fraction < 1)) throw new RangeError("sunNakshatraFraction must be in [0, 1)");
  const twelfth = Math.floor(fraction * 12) + 1;
  const saturn = signsOf(input.longitudes).saturn;
  const main = { ...consecutive(mod12(saturn + twelfth - 1)), from: saturn };
  return { ...build("tara-arkamsa", input, main, consecutive, years, RASI_DASHAS_METHOD.taraArkamsa), twelfth };
}

/** Sva dasha: acceptance, parents and outcomes, the 12th bhava. */
export function getSvaDasha(input: RasiDashaInput & { /** Rasi sign of the Atmakaraka. */ atmakarakaSign: JaiminiDashaSign }): RasiDashaResult<"sva"> {
  const years = variableYears(input);
  const s = toSignIndex(input.atmakarakaSign);
  return build("sva", input, { ...consecutive(s), from: s }, consecutive, years, RASI_DASHAS_METHOD.sva);
}
