/**
 * Muhurta checks on the chart of a moment: fatal degrees (mrityu bhaga), the bandhana (bondage)
 * combination, the blemish removers, and the dignity of the five panchanga lords.
 *
 * The pure functions take longitudes in whatever frame the caller chose (tropical rasis by default
 * in this library; pass Lahiri longitudes for sidereal signs) and whole-sign houses from the lagna.
 * `getMuhurtaChecks` computes the chart and the panchanga for a moment and place; it requires an
 * initialised Swiss Ephemeris.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import { TimelineError } from "../firdaria";
import { mergeEphemerisUsage, type EphemerisCheckOptions, type EphemerisUsage, type JyotishEphemeris, type NodeConvention } from "./bodies";
import { calculateDhruvaChart } from "./dhruva";
import { normalizeDegrees } from "./frames";
import { calculateLahiriChart } from "./lahiri";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import { getPanchanga, PANCHANGA_LORDS_METHOD, type PanchangaOptions, type PanchangaYogaFrame } from "./panchanga";
import {
  GRAHAS,
  SIGN_LORDS,
  getCompoundRelationship,
  getSignDignity,
  isDebilitationSign,
  isExaltationSign,
  isGraha,
  isNaturalBenefic,
  isOwnSign,
  type CompoundRelationship,
  type Graha,
  type SignDignity,
} from "./relationships";
import { hasGrahaDrishti } from "./drishti";
import { getVarga, isVargottama } from "./vargas";
import { getYamakotiVara } from "./yamakoti";

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const signOf = (longitude: number) => Math.min(11, Math.floor(normalizeDegrees(longitude) / 30));
const houseFrom = (longitude: number, lagna: number) => mod12(signOf(longitude) - signOf(lagna)) + 1;

export type MuhurtaBody = Graha | "rahu" | "ketu";
export const MUHURTA_BODIES: readonly MuhurtaBody[] = Object.freeze([...GRAHAS, "rahu", "ketu"]);

function assertLongitude(name: string, value: unknown): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new TimelineError("INVALID_INPUT", `${name} longitude must be a finite number.`);
}

// ---------------------------------------------------------------------------
// Mrityu bhaga (fatal degrees)
// ---------------------------------------------------------------------------

export type MrityuBhagaPoint = MuhurtaBody | "lagna" | "mandi";
export const MRITYU_MOON_TABLES = ["phaladeepika-13.10", "phaladeepika-13.11"] as const;
export type MrityuMoonTable = (typeof MRITYU_MOON_TABLES)[number];
export const MRITYU_REFERENCES = ["point", "ordinal"] as const;
export type MrityuReference = (typeof MRITYU_REFERENCES)[number];

/** Fatal degree in each sign, Aries to Pisces, per point (the Moon has its own tables, below). */
export const MRITYU_BHAGA_TABLE: Readonly<Record<Exclude<MrityuBhagaPoint, "moon">, readonly number[]>> = Object.freeze({
  sun: [20, 9, 12, 6, 8, 24, 16, 17, 22, 2, 3, 23],
  mars: [19, 28, 25, 23, 29, 28, 14, 21, 2, 15, 11, 6],
  mercury: [15, 14, 13, 12, 8, 18, 20, 10, 21, 22, 7, 5],
  jupiter: [19, 29, 12, 27, 6, 4, 13, 10, 17, 11, 15, 28],
  venus: [28, 15, 11, 17, 10, 13, 4, 6, 27, 12, 29, 19],
  saturn: [10, 4, 7, 9, 12, 16, 3, 18, 28, 14, 13, 15],
  rahu: [14, 13, 12, 11, 24, 23, 22, 21, 10, 20, 18, 8],
  ketu: [8, 18, 20, 10, 21, 22, 23, 24, 11, 12, 13, 14],
  mandi: [23, 24, 11, 12, 13, 14, 8, 18, 20, 10, 21, 22],
  lagna: [1, 9, 22, 22, 25, 2, 4, 23, 18, 20, 24, 10],
});

/** The Moon's fatal degrees, Aries to Pisces. */
export const MRITYU_BHAGA_MOON: Readonly<Record<MrityuMoonTable, readonly number[]>> = Object.freeze({
  "phaladeepika-13.10": [26, 12, 13, 25, 24, 11, 26, 14, 13, 25, 5, 12],
  "phaladeepika-13.11": [8, 9, 22, 22, 25, 14, 4, 23, 18, 20, 21, 10],
});

export const MRITYU_BHAGA_METHOD = Object.freeze({
  moon:
    "Phaladeepika 13.10 (default): the Moon's fatal degrees 26, 12, 13, 25, 24, 11, 26, 14, 13, 25, 5, 12 from Aries. Phaladeepika 13.11 gives the list other authorities hold, 8, 9, 22, 22, 25, 14, 4, 23, 18, 20, 21, 10, offered as `moonTable: \"phaladeepika-13.11\"`. Both verses encode the numbers in katapayadi and were decoded from the Sanskrit as a check on the printed translation.",
  others:
    "Sun to Saturn, Rahu, Ketu, Mandi and the lagna (the column for the signs themselves): the table compiled in the notes to Jataka Parijata 1.57 from other works; Phaladeepika itself gives only the Moon. Jataka Parijata 1.57 has its own list for the Moon, which differs from both Phaladeepika verses and is not offered.",
  orb: "A point is in its fatal degree when it is within `orb` degrees (default 1) of it, measured inside the same sign.",
  reference:
    "`point` (default): the fatal degree N is the point N degrees 0 minutes of the sign. `ordinal`: N is the Nth degree, from N - 1 to N; the distance is 0 inside it and the orb is added on both sides.",
  frame: "Signs are those of the longitudes passed in (tropical unless the caller converts); the tables give no frame of their own.",
  mandi: "Mandi is checked only when its longitude is supplied; this library does not compute it.",
});

export interface MrityuBhagaOptions {
  /** Default 1 degree. */
  orb?: number;
  /** Default "phaladeepika-13.10". */
  moonTable?: MrityuMoonTable;
  /** Default "point". */
  reference?: MrityuReference;
}

export interface MrityuBhagaResult {
  point: MrityuBhagaPoint;
  sign: SignName;
  signIndex: number;
  /** Position inside the sign, degrees [0, 30). */
  degree: number;
  fatalDegree: number;
  /** Degrees from the fatal degree (0 inside it with `reference: "ordinal"`). */
  distance: number;
  within: boolean;
}

function mrityuOptions(options: MrityuBhagaOptions) {
  const orb = options.orb ?? 1;
  const moonTable = options.moonTable ?? "phaladeepika-13.10";
  const reference = options.reference ?? "point";
  if (!Number.isFinite(orb) || orb < 0 || orb > 15) throw new TimelineError("INVALID_INPUT", "orb must be a number from 0 to 15.");
  if (!MRITYU_MOON_TABLES.includes(moonTable)) throw new TimelineError("INVALID_INPUT", `moonTable must be one of ${MRITYU_MOON_TABLES.join(", ")}.`);
  if (!MRITYU_REFERENCES.includes(reference)) throw new TimelineError("INVALID_INPUT", 'reference must be "point" or "ordinal".');
  return { orb, moonTable, reference };
}

/** Fatal degree check for one point at a longitude. */
export function getMrityuBhaga(point: MrityuBhagaPoint, longitude: number, options: MrityuBhagaOptions = {}): MrityuBhagaResult {
  assertLongitude(point, longitude);
  const { orb, moonTable, reference } = mrityuOptions(options);
  const table = point === "moon" ? MRITYU_BHAGA_MOON[moonTable] : MRITYU_BHAGA_TABLE[point];
  if (!table) throw new TimelineError("INVALID_INPUT", `No fatal-degree table for "${point}".`);
  const lon = normalizeDegrees(longitude);
  const signIndex = signOf(lon);
  const degree = lon - signIndex * 30;
  const fatalDegree = table[signIndex];
  const distance =
    reference === "point" ? Math.abs(degree - fatalDegree) : degree >= fatalDegree - 1 && degree < fatalDegree ? 0 : Math.min(Math.abs(degree - (fatalDegree - 1)), Math.abs(degree - fatalDegree));
  return { point, sign: TROPICAL_SIGNS[signIndex], signIndex, degree, fatalDegree, distance, within: distance <= orb + 1e-12 };
}

/** Fatal degree check for every point given, in table order. */
export function getMrityuBhagas(longitudes: Readonly<Partial<Record<MrityuBhagaPoint, number>>>, options: MrityuBhagaOptions = {}) {
  const order: MrityuBhagaPoint[] = [...MUHURTA_BODIES, "lagna", "mandi"];
  const points = order.filter((p) => longitudes[p] !== undefined).map((p) => getMrityuBhaga(p, longitudes[p] as number, options));
  return { points, inFatalDegree: points.filter((p) => p.within).map((p) => p.point), method: MRITYU_BHAGA_METHOD };
}

// ---------------------------------------------------------------------------
// Bandhana (bondage) yoga
// ---------------------------------------------------------------------------

/** Jataka Tattva Q 36: 2nd/12th, 5th/9th, 6th/12th, 3rd/11th, 4th/10th. */
export const BANDHANA_PAIRS: readonly (readonly [number, number])[] = Object.freeze([[2, 12], [5, 9], [6, 12], [3, 11], [4, 10]] as const);
/** The 6th/8th pair of electional practice, added with `pairs: "with-6-8"`. */
export const BANDHANA_PAIR_6_8: readonly [number, number] = Object.freeze([6, 8] as const);
export const BANDHANA_BODY_SETS = ["nine", "seven"] as const;
export type BandhanaBodySet = (typeof BANDHANA_BODY_SETS)[number];
export const BANDHANA_PAIR_SETS = ["jataka-tattva", "with-6-8"] as const;
export type BandhanaPairSet = (typeof BANDHANA_PAIR_SETS)[number];
/** Kind of bond by the rising sign when malefics hold the 12th, 2nd, 5th and 9th (Jataka Tattva Q 37-40). */
export type BandhanaBond = "ropes" | "cellar" | "fetters" | "fortress";
const BOND_BY_SIGN: readonly (readonly BandhanaBond[])[] = [
  ["ropes", "fetters"], ["ropes"], ["fetters"], ["fortress"], [], ["fetters"],
  ["fetters"], ["cellar"], ["ropes"], ["fortress"], [], ["fortress"],
];
const MALEFIC_OWNED_SIGNS = [0, 4, 7, 9, 10];

export const BANDHANA_METHOD = Object.freeze({
  rule:
    "Bandhana (bondage): the same number of planets, at least one, in the two houses of any of the pairs 2nd/12th, 5th/9th, 6th/12th, 3rd/11th, 4th/10th counted from the lagna by whole signs (Jataka Tattva Q 36). The lagna itself is not counted. `pairs: \"with-6-8\"` adds the 6th/8th pair used in electional practice. Rahu alone in the 4th with Ketu alone in the 10th (or the reverse) is the 4th/10th case of the same count.",
  classical:
    "Also reported: malefics in each of the 12th, 2nd, 5th and 9th (Jataka Tattva Q 35; Prasna Marga 109 after Brihat Jataka), with the kind of bond by the rising sign (Q 37-40: ropes for Taurus, Aries, Sagittarius; a cellar for Scorpio; fetters for Gemini, Libra, Aries, Virgo; a fortress for Pisces, Cancer, Capricorn; Aries is in two lists and Leo and Aquarius in none, as printed); the lords of the 1st and 6th joined with Saturn in a kendra or trikona (Q 41); Saturn in the 4th, 5th, 7th, 8th or 9th in a sign owned by a malefic and aspected by a malefic, the term short, long or middling as Saturn's sign is movable, fixed or dual (Prasna Marga 112-113). The event comes in the dasha of the strongest planet of the yoga (Q 42). The drekkana rule (Sarpa, Nigala, Pasa) is not encoded.",
  bodies:
    "`nine` (default): the Sun to Saturn, Rahu and Ketu all count, as in electional practice where the nodes form the combination. `seven`: the seven planets only.",
  lagnaPapakartari:
    "Reported separately: natural malefics (Sun, Mars, Saturn, Rahu, Ketu) in both the 2nd and the 12th hem the lagna (papakartari), which is also read as bondage; it does not set `present`.",
  source: "Jataka Tattva, Dvadasa Viveka, Q 35-42; Prasna Marga 106-114. No Bandhana rule was found in BPHS.",
});

export interface BandhanaOptions {
  /** Default "nine". */
  bodies?: BandhanaBodySet;
  /** Default "jataka-tattva" (the five pairs of Q 36); "with-6-8" adds the 6th/8th. */
  pairs?: BandhanaPairSet;
}

/** Bandhana yoga from D1 longitudes; `longitudes.lagna` is required. */
export function getBandhanaYoga(longitudes: Readonly<Partial<Record<MuhurtaBody | "lagna", number>>>, options: BandhanaOptions = {}) {
  const set = options.bodies ?? "nine";
  if (!BANDHANA_BODY_SETS.includes(set)) throw new TimelineError("INVALID_INPUT", 'bodies must be "nine" or "seven".');
  const pairSet = options.pairs ?? "jataka-tattva";
  if (!BANDHANA_PAIR_SETS.includes(pairSet)) throw new TimelineError("INVALID_INPUT", 'pairs must be "jataka-tattva" or "with-6-8".');
  const lagna = longitudes.lagna;
  assertLongitude("lagna", lagna);
  const counted = (set === "nine" ? MUHURTA_BODIES : GRAHAS).filter((b) => longitudes[b] !== undefined);
  const byHouse = new Map<number, MuhurtaBody[]>();
  for (const b of counted) {
    assertLongitude(b, longitudes[b]);
    const h = houseFrom(longitudes[b] as number, lagna);
    byHouse.set(h, [...(byHouse.get(h) ?? []), b]);
  }
  const at = (h: number) => byHouse.get(h) ?? [];
  const pairList = pairSet === "with-6-8" ? [...BANDHANA_PAIRS, BANDHANA_PAIR_6_8] : BANDHANA_PAIRS;
  const pairs = pairList.map(([a, b]) => ({
    houses: [a, b] as [number, number],
    bodies: [at(a), at(b)] as [MuhurtaBody[], MuhurtaBody[]],
    present: at(a).length > 0 && at(a).length === at(b).length,
  }));
  const malefic = (b: MuhurtaBody) => b === "sun" || b === "mars" || b === "saturn" || b === "rahu" || b === "ketu";
  const malefics = (h: number) => at(h).filter(malefic);

  // The classical combinations, read on all nine bodies whatever `bodies` says.
  const all = MUHURTA_BODIES.filter((b) => longitudes[b] !== undefined);
  const houseOf = (b: MuhurtaBody) => houseFrom(longitudes[b] as number, lagna);
  const signOfBody = (b: MuhurtaBody) => signOf(longitudes[b] as number);
  const maleficsIn = (h: number) => all.filter((b) => malefic(b) && houseOf(b) === h);
  const lagnaSign = signOf(lagna);
  const fourMalefics = [12, 2, 5, 9].every((h) => maleficsIn(h).length > 0);
  const lord = (h: number) => SIGN_LORDS[mod12(lagnaSign + h - 1)];
  const saturnIn = longitudes.saturn !== undefined;
  const kendraTrikona = [1, 4, 5, 7, 9, 10];
  const lordsWithSaturn =
    saturnIn &&
    [lord(1), lord(6)].every((l) => l !== "saturn" && longitudes[l] !== undefined && signOfBody(l) === signOfBody("saturn")) &&
    kendraTrikona.includes(houseOf("saturn"));
  const saturnSign = saturnIn ? signOfBody("saturn") : -1;
  const aspectedByMalefic = saturnIn && (["sun", "mars"] as const).some((m) => longitudes[m] !== undefined && hasGrahaDrishti(m, signOfBody(m), saturnSign));
  const saturnConfining = saturnIn && [4, 5, 7, 8, 9].includes(houseOf("saturn")) && MALEFIC_OWNED_SIGNS.includes(saturnSign) && aspectedByMalefic;
  const term = (saturnSign % 3 === 0 ? "short" : saturnSign % 3 === 1 ? "long" : "middling") as "short" | "long" | "middling";
  const classical = {
    maleficsIn12_2_5_9: { present: fourMalefics, bonds: fourMalefics ? BOND_BY_SIGN[lagnaSign] : [] },
    lagnaAndSixthLordsWithSaturn: { present: Boolean(lordsWithSaturn) },
    saturnInMaleficSign: { present: Boolean(saturnConfining), term: saturnConfining ? term : null },
  };
  return {
    present: pairs.some((p) => p.present),
    bodySet: set,
    pairSet,
    counted,
    pairs,
    classical,
    lagnaPapakartari: { present: malefics(2).length > 0 && malefics(12).length > 0, second: malefics(2), twelfth: malefics(12) },
    method: BANDHANA_METHOD,
  };
}

// ---------------------------------------------------------------------------
// Blemish removers
// ---------------------------------------------------------------------------

export type BlemishRemoverId =
  | "moon-vargottama"
  | "lagna-vargottama"
  | "moon-eleventh"
  | "sun-eleventh"
  | "jupiter-kendra-trikona"
  | "benefic-kendra-trikona"
  | "lagna-lord-kendra-eleventh"
  | "navamsa-lord-kendra-eleventh"
  | "benefics-in-kendras"
  | "exalted-in-navamsa";

export interface BlemishRemover {
  id: BlemishRemoverId;
  present: boolean;
  /** Bodies that fulfil the condition (empty for the vargottama checks). */
  bodies: string[];
  /** What the source says it removes. */
  removes: string;
  source: string;
}

export const BLEMISH_REMOVERS_METHOD = Object.freeze({
  houses: "Whole-sign houses from the D1 lagna; kendras 1, 4, 7, 10; trikonas 1, 5, 9.",
  navamsaLord: "The navamsa lord is the lord of the sign the lagna occupies in the D9; its house is read in the D1.",
  benefics: "Natural benefics as in BPHS ch. 3: Jupiter, Venus, the waxing Moon, and Mercury unless it shares its sign with a malefic.",
  scope:
    "Muhurta Chintamani gives these removers in the marriage chapter (6.88-89, printed verse numbers; 6.90-91 in the vedicpupil reader) and the vargottama rule again for travel (11.43; 11.46 in the reader); electional practice applies them to any muhurta. Each item is reported on its own; none of them is weighed against the blemishes here.",
});

const KENDRAS = [1, 4, 7, 10];
const KENDRA_OR_ELEVENTH = [1, 4, 7, 10, 11];
const KENDRA_OR_TRIKONA = [1, 4, 5, 7, 9, 10];
const MC_6_88 = "Muhurta Chintamani 6.88";
const MC_6_89 = "Muhurta Chintamani 6.89";

/** Blemish removers from D1 longitudes; the lagna and all seven grahas are required. */
export function getBlemishRemovers(longitudes: Readonly<Partial<Record<MuhurtaBody | "lagna", number>>>) {
  const lagna = longitudes.lagna;
  assertLongitude("lagna", lagna);
  for (const g of GRAHAS) assertLongitude(g, longitudes[g]);
  const lons = longitudes as Record<Graha | "lagna", number> & Partial<Record<"rahu" | "ketu", number>>;
  const house = (b: Graha) => houseFrom(lons[b], lagna);
  const lagnaLord = SIGN_LORDS[signOf(lagna)];
  const navamsaLord = SIGN_LORDS[getVarga(lagna, 9).signIndex];
  const benefics = GRAHAS.filter((g) => isNaturalBenefic(g, { longitudes: lons }));
  const items: BlemishRemover[] = [
    { id: "moon-vargottama", present: isVargottama(lons.moon), bodies: [], removes: "all defects", source: MC_6_88 },
    { id: "lagna-vargottama", present: isVargottama(lagna), bodies: [], removes: "all defects", source: MC_6_88 },
    { id: "moon-eleventh", present: house("moon") === 11, bodies: house("moon") === 11 ? ["moon"] : [], removes: "the defects of a bad muhurta and a bad navamsa", source: MC_6_88 },
    { id: "sun-eleventh", present: house("sun") === 11, bodies: house("sun") === 11 ? ["sun"] : [], removes: "all defects", source: MC_6_88 },
    {
      id: "jupiter-kendra-trikona",
      present: KENDRA_OR_TRIKONA.includes(house("jupiter")),
      bodies: KENDRA_OR_TRIKONA.includes(house("jupiter")) ? ["jupiter"] : [],
      removes: "all defects",
      source: MC_6_88,
    },
    ...(() => {
      const found = (["mercury", "venus", "jupiter"] as const).filter((g) => [1, 4, 5, 9, 10].includes(house(g)));
      return [{
        id: "benefic-kendra-trikona" as const,
        present: found.length > 0,
        bodies: [...found],
        removes: "defects in proportion: Mercury a hundred, Venus two hundred, Jupiter a hundred thousand (a kendra other than the 7th, or a trikona)",
        source: MC_6_89,
      }];
    })(),
    {
      id: "lagna-lord-kendra-eleventh",
      present: KENDRA_OR_ELEVENTH.includes(house(lagnaLord)),
      bodies: KENDRA_OR_ELEVENTH.includes(house(lagnaLord)) ? [lagnaLord] : [],
      removes: "the whole mass of defects",
      source: MC_6_89,
    },
    {
      id: "navamsa-lord-kendra-eleventh",
      present: KENDRA_OR_ELEVENTH.includes(house(navamsaLord)),
      bodies: KENDRA_OR_ELEVENTH.includes(house(navamsaLord)) ? [navamsaLord] : [],
      removes: "the whole mass of defects",
      source: MC_6_89,
    },
    ...(() => {
      const found = benefics.filter((g) => KENDRAS.includes(house(g)));
      return [{
        id: "benefics-in-kendras" as const,
        present: found.length > 0,
        bodies: found,
        removes: "defects in general (Mercury, Jupiter and Venus in a kendra or trikona also remove the defects of the year, month, tithi, nakshatra and a blind, one-eyed or deaf lagna, Muhurta Chintamani 6.87)",
        source: "Muhurta Chintamani 6.87-89",
      }];
    })(),
    ...(() => {
      const found = GRAHAS.filter((g) => isExaltationSign(g, getVarga(lons[g], 9).signIndex));
      return [{
        id: "exalted-in-navamsa" as const,
        present: found.length > 0,
        bodies: found,
        removes: "strengthens the election",
        source: "Electional practice; no verse found in Muhurta Chintamani",
      }];
    })(),
  ];
  return { present: items.filter((i) => i.present).map((i) => i.id), items, lagnaLord, navamsaLord, method: BLEMISH_REMOVERS_METHOD };
}

// ---------------------------------------------------------------------------
// Panchanga lords' dignity
// ---------------------------------------------------------------------------

export type PanchangaLimb = "vara" | "tithi" | "nakshatra" | "yoga" | "karana";
export const PANCHANGA_LIMBS: readonly PanchangaLimb[] = Object.freeze(["vara", "tithi", "nakshatra", "yoga", "karana"]);

export interface LordPlacement {
  sign: SignName;
  signIndex: number;
  signLord: Graha;
  /** Sign dignity; in the D9 only exalted, own or debilitated by sign. Null for Rahu and Ketu. */
  dignity: SignDignity | null;
  /** How the lord regards the sign's lord (compound, temporal part from the D1 signs); null when it rules the sign or is a node. */
  relationshipToSignLord: CompoundRelationship | null;
}

export interface PanchangaLordDignity {
  limb: PanchangaLimb;
  lord: MuhurtaBody | null;
  rasi: LordPlacement | null;
  navamsa: LordPlacement | null;
}

export const PANCHANGA_LORD_DIGNITY_METHOD = Object.freeze({
  lords: PANCHANGA_LORDS_METHOD,
  rasi: "D1 sign dignity from `getSignDignity` (BPHS ch. 3; exaltation by whole sign, mulatrikona by its degree range).",
  navamsa: "D9 sign dignity by sign only: exalted, own or debilitated.",
  relationship:
    "Compound (panchadha) relationship of the lord toward the lord of the sign it occupies, natural plus temporal, the temporal part from the D1 signs in both charts (BPHS ch. 3). A lord in a great enemy's navamsa is weak however well it is placed in the rasi.",
  nodes: "Rahu and Ketu (nakshatra and yoga lords) get their signs but no dignity or relationship.",
});

function lordPlacement(lord: MuhurtaBody, signIndex: number, dignity: SignDignity | null, d1Signs: Record<Graha, number>): LordPlacement {
  const signLord = SIGN_LORDS[signIndex];
  const graha = isGraha(lord) ? lord : null;
  return {
    sign: TROPICAL_SIGNS[signIndex],
    signIndex,
    signLord,
    dignity: graha ? dignity : null,
    relationshipToSignLord: graha && graha !== signLord ? getCompoundRelationship(graha, signLord, d1Signs) : null,
  };
}

function navamsaDignity(planet: Graha, signIndex: number): SignDignity | null {
  if (isDebilitationSign(planet, signIndex)) return "debilitated";
  if (isExaltationSign(planet, signIndex)) return "exalted";
  if (isOwnSign(planet, signIndex)) return "own";
  return null;
}

/**
 * Rasi and navamsa dignity of the five panchanga lords. `longitudes` needs the seven grahas, and
 * Rahu and Ketu when a node is a lord; a null lord (a fixed karana) gives null placements.
 */
export function getPanchangaLordsDignity(
  lords: Readonly<Record<PanchangaLimb, MuhurtaBody | null>>,
  longitudes: Readonly<Partial<Record<MuhurtaBody, number>>>
): PanchangaLordDignity[] {
  for (const g of GRAHAS) assertLongitude(g, longitudes[g]);
  const d1Signs = Object.fromEntries(GRAHAS.map((g) => [g, signOf(longitudes[g] as number)])) as Record<Graha, number>;
  return PANCHANGA_LIMBS.map((limb) => {
    const lord = lords[limb];
    if (lord === null) return { limb, lord, rasi: null, navamsa: null };
    if (!MUHURTA_BODIES.includes(lord)) throw new TimelineError("INVALID_INPUT", `Unknown ${limb} lord "${lord}".`);
    const lon = longitudes[lord];
    assertLongitude(lord, lon);
    const d1 = signOf(lon);
    const d9 = getVarga(lon, 9).signIndex;
    return {
      limb,
      lord,
      rasi: lordPlacement(lord, d1, isGraha(lord) ? getSignDignity(lord, lon) : null, d1Signs),
      navamsa: lordPlacement(lord, d9, isGraha(lord) ? navamsaDignity(lord, d9) : null, d1Signs),
    };
  });
}

// ---------------------------------------------------------------------------
// Ephemeris wrapper
// ---------------------------------------------------------------------------

export type MuhurtaChecksFrame = "tropical" | "lahiri";

export interface MuhurtaChecksOptions extends EphemerisCheckOptions {
  date: Date;
  latitude: number;
  longitude: number;
  /** Sign frame for every check. Default "tropical" (the library's rasis); "lahiri" for sidereal signs. */
  frame?: MuhurtaChecksFrame;
  /** Default "true". */
  node?: NodeConvention;
  ephemeris?: JyotishEphemeris;
  /** Weekday reading for the panchanga (see `PanchangaOptions.timeZoneSettings`). */
  timeZoneSettings?: PanchangaOptions["timeZoneSettings"];
  /** Nitya yoga frame for the yoga lord. Default "dhruva", as in `getPanchanga`. */
  yogaFrame?: PanchangaYogaFrame;
  /** Vara lord from the local sunrise (default) or Yamakoti. */
  varaBasis?: "local" | "yamakoti";
  mrityuBhaga?: MrityuBhagaOptions;
  bandhana?: BandhanaOptions;
}

export interface MuhurtaChecks {
  date: Date;
  latitude: number;
  longitude: number;
  frame: MuhurtaChecksFrame;
  node: NodeConvention;
  /** D1 longitudes used, in `frame`. */
  longitudes: Record<MuhurtaBody | "lagna", number>;
  mrityuBhaga: ReturnType<typeof getMrityuBhagas>;
  bandhana: ReturnType<typeof getBandhanaYoga>;
  blemishRemovers: ReturnType<typeof getBlemishRemovers>;
  /** Null when the place has no sunrise-to-sunrise day (polar day or night). */
  panchangaLords: { varaBasis: "local" | "yamakoti"; lords: PanchangaLordDignity[]; method: typeof PANCHANGA_LORD_DIGNITY_METHOD } | null;
  ephemerisUsage: EphemerisUsage;
}

/** All the muhurta checks for a moment and place. Requires Swiss Ephemeris. */
export function getMuhurtaChecks(options: MuhurtaChecksOptions): MuhurtaChecks {
  const frame = options.frame ?? "tropical";
  const node = options.node ?? DEFAULT_NODE_CONVENTION;
  const varaBasis = options.varaBasis ?? "local";
  if (frame !== "tropical" && frame !== "lahiri") throw new TimelineError("INVALID_INPUT", 'frame must be "tropical" or "lahiri".');
  if (varaBasis !== "local" && varaBasis !== "yamakoti") throw new TimelineError("INVALID_INPUT", 'varaBasis must be "local" or "yamakoti".');
  const base = {
    date: options.date,
    latitude: options.latitude,
    longitude: options.longitude,
    node,
    ephemeris: options.ephemeris,
    strictEphemeris: options.strictEphemeris,
  };
  const longitudes = {} as Record<MuhurtaBody | "lagna", number>;
  let chartUsage: EphemerisUsage;
  if (frame === "lahiri") {
    const chart = calculateLahiriChart(base);
    for (const b of MUHURTA_BODIES) longitudes[b] = chart.points[b]!.longitude;
    longitudes.lagna = chart.ascendant!.longitude;
    chartUsage = chart.ephemerisUsage;
  } else {
    const chart = calculateDhruvaChart(base);
    for (const b of [...MUHURTA_BODIES, "lagna"] as const) longitudes[b] = chart.points[b]!.longitude;
    chartUsage = chart.ephemerisUsage;
  }

  const panchanga = getPanchanga({
    date: options.date,
    latitude: options.latitude,
    longitude: options.longitude,
    timeZoneSettings: options.timeZoneSettings,
    frame: options.yogaFrame,
    ephemeris: options.ephemeris,
    strictEphemeris: options.strictEphemeris,
  });
  let panchangaLords: MuhurtaChecks["panchangaLords"] = null;
  let usage = chartUsage;
  if (panchanga.available) {
    usage = mergeEphemerisUsage(chartUsage, panchanga.ephemerisUsage);
    const varaLord = (varaBasis === "yamakoti" ? getYamakotiVara(options.date).varaRuler : panchanga.vara.lord).toLowerCase() as Graha;
    const lords = getPanchangaLordsDignity(
      {
        vara: varaLord,
        tithi: panchanga.tithi.atDate.lord,
        nakshatra: panchanga.nakshatra.atDate.lord,
        yoga: panchanga.yoga.atDate.lord,
        karana: panchanga.karana.atDate.lord,
      },
      longitudes
    );
    panchangaLords = { varaBasis, lords, method: PANCHANGA_LORD_DIGNITY_METHOD };
  }

  return {
    date: options.date,
    latitude: options.latitude,
    longitude: options.longitude,
    frame,
    node,
    longitudes,
    mrityuBhaga: getMrityuBhagas(longitudes, options.mrityuBhaga),
    bandhana: getBandhanaYoga(longitudes, options.bandhana),
    blemishRemovers: getBlemishRemovers(longitudes),
    panchangaLords,
    ephemerisUsage: usage,
  };
}
