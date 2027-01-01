/**
 * Parashari planetary relationships and dignities (BPHS ch. 3): natural (naisargika),
 * temporal (tatkalika) and compound (panchadha) relationships, exaltation, debilitation,
 * mulatrikona and own signs. Pure arithmetic on signs and longitudes; the caller picks the frame.
 *
 * Relationships are always read from the row of the planet whose view is asked for:
 * `getNaturalRelationship("venus", "moon")` is how Venus regards the Moon (an enemy), which is
 * what decides whether the Moon starves Venus, even though the Moon regards Venus as neutral.
 */

import { normalizeDegrees } from "./frames";

export const GRAHAS = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const;
export type Graha = (typeof GRAHAS)[number];

/** The Sun and Moon give light, Mars to Saturn are the star planets (the only ones that fight planetary wars), Rahu and Ketu are shadows without a body. */
export const GRAHA_CLASS: Readonly<Record<Graha | "rahu" | "ketu", "luminary" | "star" | "shadow">> = Object.freeze({
  sun: "luminary", moon: "luminary", mars: "star", mercury: "star", jupiter: "star", venus: "star", saturn: "star", rahu: "shadow", ketu: "shadow",
});

export type NaturalRelationship = "friend" | "neutral" | "enemy";
export type TemporalRelationship = "friend" | "enemy";
export type CompoundRelationship = "great-friend" | "friend" | "neutral" | "enemy" | "great-enemy";
/** Which relationship table a technique reads. */
export type RelationshipMode = "natural" | "compound";

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const signOf = (longitude: number) => Math.min(11, Math.floor(normalizeDegrees(longitude) / 30));

/** Natural relationships, BPHS ch. 3. */
export const NATURAL_RELATIONSHIPS: Readonly<Record<Graha, Readonly<{ friends: readonly Graha[]; neutrals: readonly Graha[]; enemies: readonly Graha[] }>>> =
  Object.freeze({
    sun: { friends: ["moon", "mars", "jupiter"], neutrals: ["mercury"], enemies: ["venus", "saturn"] },
    moon: { friends: ["sun", "mercury"], neutrals: ["mars", "jupiter", "venus", "saturn"], enemies: [] },
    mars: { friends: ["sun", "moon", "jupiter"], neutrals: ["venus", "saturn"], enemies: ["mercury"] },
    mercury: { friends: ["sun", "venus"], neutrals: ["mars", "jupiter", "saturn"], enemies: ["moon"] },
    jupiter: { friends: ["sun", "moon", "mars"], neutrals: ["saturn"], enemies: ["mercury", "venus"] },
    venus: { friends: ["mercury", "saturn"], neutrals: ["mars", "jupiter"], enemies: ["sun", "moon"] },
    saturn: { friends: ["mercury", "venus"], neutrals: ["jupiter"], enemies: ["sun", "moon", "mars"] },
  });

/** Traditional sign lords, Aries to Pisces. */
export const SIGN_LORDS: readonly Graha[] = Object.freeze([
  "mars", "venus", "mercury", "moon", "sun", "mercury", "venus", "mars", "jupiter", "saturn", "saturn", "jupiter",
]);

/** Exaltation sign index and degree of deepest exaltation (debilitation is the opposite point). */
export const EXALTATION: Readonly<Record<Graha, Readonly<{ signIndex: number; degree: number }>>> = Object.freeze({
  sun: { signIndex: 0, degree: 10 },
  moon: { signIndex: 1, degree: 3 },
  mars: { signIndex: 9, degree: 28 },
  mercury: { signIndex: 5, degree: 15 },
  jupiter: { signIndex: 3, degree: 5 },
  venus: { signIndex: 11, degree: 27 },
  saturn: { signIndex: 6, degree: 20 },
});

/** Mulatrikona sign index and degree range [from, to), BPHS ch. 3. */
export const MULATRIKONA: Readonly<Record<Graha, Readonly<{ signIndex: number; from: number; to: number }>>> = Object.freeze({
  sun: { signIndex: 4, from: 0, to: 20 },
  moon: { signIndex: 1, from: 3, to: 30 },
  mars: { signIndex: 0, from: 0, to: 12 },
  mercury: { signIndex: 5, from: 15, to: 20 },
  jupiter: { signIndex: 8, from: 0, to: 10 },
  venus: { signIndex: 6, from: 0, to: 15 },
  saturn: { signIndex: 10, from: 0, to: 20 },
});

export function isGraha(value: string): value is Graha {
  return (GRAHAS as readonly string[]).includes(value);
}

/** How `of` regards `toward` in the natural table (a planet is neutral to itself). */
export function getNaturalRelationship(of: Graha, toward: Graha): NaturalRelationship {
  const row = NATURAL_RELATIONSHIPS[of];
  if (row.friends.includes(toward)) return "friend";
  if (row.enemies.includes(toward)) return "enemy";
  return "neutral";
}

/**
 * Temporal relationship by sign: a planet in the 2nd, 3rd, 4th, 10th, 11th or 12th sign from
 * another is its temporary friend; anything else (same sign, 5th to 9th) is a temporary enemy.
 */
export function getTemporalRelationship(ofSignIndex: number, towardSignIndex: number): TemporalRelationship {
  const house = mod12(towardSignIndex - ofSignIndex) + 1;
  return [2, 3, 4, 10, 11, 12].includes(house) ? "friend" : "enemy";
}

/** Panchadha (five-fold) combination of a natural and a temporal relationship. */
export function combineRelationships(natural: NaturalRelationship, temporal: TemporalRelationship): CompoundRelationship {
  if (natural === "friend") return temporal === "friend" ? "great-friend" : "neutral";
  if (natural === "enemy") return temporal === "friend" ? "neutral" : "great-enemy";
  return temporal === "friend" ? "friend" : "enemy";
}

/** Compound relationship of `of` toward `toward`, given each planet's (D1) sign index. */
export function getCompoundRelationship(
  of: Graha,
  toward: Graha,
  signIndices: Readonly<Partial<Record<Graha, number>>>
): CompoundRelationship {
  const a = signIndices[of];
  const b = signIndices[toward];
  if (a === undefined || b === undefined) throw new Error(`Missing sign for ${a === undefined ? of : toward}`);
  return combineRelationships(getNaturalRelationship(of, toward), getTemporalRelationship(a, b));
}

/** The compound relationship reduced to the three natural grades (for techniques that only test friend/enemy). */
export function simplifyRelationship(r: CompoundRelationship | NaturalRelationship): NaturalRelationship {
  if (r === "great-friend" || r === "friend") return "friend";
  if (r === "great-enemy" || r === "enemy") return "enemy";
  return "neutral";
}

/**
 * How `of` regards `toward` in the chosen mode, reduced to friend / neutral / enemy.
 * `signIndices` is required in compound mode.
 */
export function getRelationship(
  of: Graha,
  toward: Graha,
  mode: RelationshipMode,
  signIndices?: Readonly<Partial<Record<Graha, number>>>
): NaturalRelationship {
  if (mode === "natural") return getNaturalRelationship(of, toward);
  if (!signIndices) throw new Error("Compound relationships need the planets' signs");
  return simplifyRelationship(getCompoundRelationship(of, toward, signIndices));
}

export interface RelationshipEntry {
  natural: NaturalRelationship;
  temporal: TemporalRelationship;
  compound: CompoundRelationship;
}

/** Full table: row planet's view of each other planet, from D1 longitudes in any one frame. */
export function getRelationshipTable(
  longitudes: Readonly<Record<Graha, number>>
): Record<Graha, Record<Graha, RelationshipEntry>> {
  const signs = Object.fromEntries(GRAHAS.map((g) => [g, signOf(longitudes[g])])) as Record<Graha, number>;
  const out = {} as Record<Graha, Record<Graha, RelationshipEntry>>;
  for (const of of GRAHAS) {
    out[of] = {} as Record<Graha, RelationshipEntry>;
    for (const toward of GRAHAS) {
      if (toward === of) continue;
      const natural = getNaturalRelationship(of, toward);
      const temporal = getTemporalRelationship(signs[of], signs[toward]);
      out[of][toward] = { natural, temporal, compound: combineRelationships(natural, temporal) };
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Dignity
// ---------------------------------------------------------------------------

export type SignDignity = "exalted" | "mulatrikona" | "own" | "debilitated";

export function isExaltationSign(planet: Graha, signIndex: number): boolean {
  return EXALTATION[planet].signIndex === mod12(signIndex);
}

export function isDebilitationSign(planet: Graha, signIndex: number): boolean {
  return mod12(EXALTATION[planet].signIndex + 6) === mod12(signIndex);
}

export function isOwnSign(planet: Graha, signIndex: number): boolean {
  return SIGN_LORDS[mod12(signIndex)] === planet;
}

export function isInMulatrikona(planet: Graha, longitude: number): boolean {
  const lon = normalizeDegrees(longitude);
  const m = MULATRIKONA[planet];
  const degree = lon - signOf(lon) * 30;
  return signOf(lon) === m.signIndex && degree >= m.from && degree < m.to;
}

/**
 * Sign dignity of a planet at a longitude. Exaltation counts the whole sign; where the
 * mulatrikona range lies in the exaltation sign (Moon in Taurus, Mercury in Virgo) the range is
 * reported as mulatrikona. `null` when none applies.
 */
export function getSignDignity(planet: Graha, longitude: number): SignDignity | null {
  const s = signOf(longitude);
  if (isDebilitationSign(planet, s)) return "debilitated";
  if (isInMulatrikona(planet, longitude)) return "mulatrikona";
  if (isExaltationSign(planet, s)) return "exalted";
  if (isOwnSign(planet, s)) return "own";
  return null;
}

/**
 * Degree ranges where exaltation and debilitation are not the whole sign: the Moon and Mercury share
 * their exaltation sign with their mulatrikona, so the Moon is exalted only in 0-3 Taurus and
 * debilitated only in 0-3 Scorpio, and Mercury exalted only in 0-15 Virgo and debilitated only in
 * 0-15 Pisces. The rest of those signs takes the ordinary dignity (mulatrikona, own, or the
 * relationship to the sign lord).
 */
export const PARTIAL_EXALTATION: Readonly<Partial<Record<Graha, Readonly<{ to: number }>>>> = Object.freeze({
  moon: { to: 3 },
  mercury: { to: 15 },
});

/**
 * Sign dignity with exaltation and debilitation by degree for the Moon and Mercury
 * (`PARTIAL_EXALTATION`); the other planets as in `getSignDignity`. `null` when none applies.
 */
export function getDegreeDignity(planet: Graha, longitude: number): SignDignity | null {
  const lon = normalizeDegrees(longitude);
  const s = signOf(lon);
  const degree = lon - s * 30;
  const partial = PARTIAL_EXALTATION[planet];
  if (isDebilitationSign(planet, s) && (!partial || degree < partial.to)) return "debilitated";
  if (isExaltationSign(planet, s) && (!partial || degree < partial.to)) return "exalted";
  if (isInMulatrikona(planet, lon)) return "mulatrikona";
  if (isOwnSign(planet, s)) return "own";
  return null;
}

/** The nine-step dignity: exalted, mulatrikona, own, great friend, friend, neutral, enemy, great enemy, debilitated. */
export type Dignity = SignDignity | CompoundRelationship;

/**
 * Nine-step dignity of a planet at a longitude: `getDegreeDignity` first, otherwise the compound
 * relationship of the planet toward its sign lord, read from the planet's own row. `signIndices`
 * holds the rasi (D1) signs for the temporary part.
 */
export function getDignity(planet: Graha, longitude: number, signIndices: Readonly<Partial<Record<Graha, number>>>): Dignity {
  const special = getDegreeDignity(planet, longitude);
  if (special) return special;
  return getCompoundRelationship(planet, SIGN_LORDS[signOf(longitude)], signIndices);
}

/** What a graha does, by its dignity, to the bhavas and sensitive points it influences. */
export type DignityEffect = "supports" | "maintains" | "disrupts";

/**
 * Signed value of each dignity in the rasi: the good done in the five auspicious dignities, the harm
 * (negative) in the three inauspicious ones, nothing in a neutral's sign. Half in the other vargas.
 */
export const DIGNITY_VALUES: Readonly<Record<Dignity, number>> = Object.freeze({
  exalted: 60, mulatrikona: 45, own: 30, "great-friend": 22, friend: 15, neutral: 0, enemy: -56, "great-enemy": -58, debilitated: -60,
});

export const DIGNITY_VALUE_METHOD = Object.freeze({
  effect:
    "From exaltation to a friend's sign a graha supports the bhavas and points (lagna, cusps, Rahu, Ketu) it influences, in a neutral's sign it maintains them, in an enemy's sign, a great enemy's or debilitation it disrupts them. What one graha does to another is read from their natural relationship and the avasthas, not from dignity.",
  value:
    "60, 45, 30, 22 and 15 for the good dignities, 0 for neutral, -56, -58 and -60 for the bad ones (the auspicious values of BPHS ch. 28, and 60 less them). One badly placed graha can undo several well placed ones. Half of this in every varga but the rasi. Whether the experience is gentle or cruel is a separate question.",
});

/** Effect and signed value of a dignity; the value is halved outside the rasi (`division` other than 1). */
export function getDignityValue(dignity: Dignity, division: number = 1): { effect: DignityEffect; value: number } {
  const full = DIGNITY_VALUES[dignity];
  if (full === undefined) throw new Error(`Unknown dignity: ${String(dignity)}`);
  return { effect: full > 0 ? "supports" : full < 0 ? "disrupts" : "maintains", value: division === 1 ? full : full / 2 };
}

// ---------------------------------------------------------------------------
// Natural benefics and malefics
// ---------------------------------------------------------------------------

/** Sun, Mars and Saturn: the krura (cruel) planets. */
export const KRURA_GRAHAS: readonly Graha[] = Object.freeze(["sun", "mars", "saturn"]);

/**
 * How Mercury's nature is read. "majority" (default): it takes the side of the greater part of its
 * company in the sign (cruel: the waning Moon, Saturn, Mars, the Sun; gentle: Jupiter, Venus, the
 * waxing Moon), the nearest companion deciding a tie; the nodes do not make it cruel. "bphs": cruel
 * when it shares its sign with any of the Sun, Mars, Saturn, the waning Moon, Rahu or Ketu.
 */
export type MercuryRule = "majority" | "bphs";
export const MERCURY_RULES: readonly MercuryRule[] = Object.freeze(["majority", "bphs"]);

export interface BeneficInput {
  /** Longitudes in any one frame; Sun and Moon are needed for the Moon, all are used for Mercury. */
  longitudes: Readonly<Partial<Record<Graha | "rahu" | "ketu", number>>>;
  /** How Mercury is judged. Default "majority". */
  mercury?: MercuryRule;
  /** The Sun counts as one of Mercury's company (default true). False keeps its longitude (the Moon's phase) but takes it out as a voter. */
  sunVotes?: boolean;
  /** The Moon's phase when the caller already holds it; otherwise read from the Sun and Moon longitudes. */
  moonWaxing?: boolean;
}

export interface MercuryNature {
  benefic: boolean;
  /** Cruel companions over all companions that decide (the nodes excluded); null when Mercury is alone. */
  kruraShare: number | null;
  /** Companions counted on each side. */
  cruel: Graha[];
  gentle: Graha[];
  /** "alone", "majority", "nearest" (a tie settled by the nearest companion) or "bphs". */
  rule: "alone" | "majority" | "nearest" | "bphs";
}

const isWaning = (moon: number, sun: number) => normalizeDegrees(moon - sun) > 180;

/** Mercury's company in its sign and the side it takes (see `MercuryRule`). */
export function getMercuryNature(
  longitudes: BeneficInput["longitudes"],
  rule: MercuryRule = "majority",
  options: Pick<BeneficInput, "sunVotes" | "moonWaxing"> = {}
): MercuryNature {
  if (!MERCURY_RULES.includes(rule)) throw new Error('mercury must be "majority" or "bphs"');
  const mercury = longitudes.mercury;
  if (mercury === undefined) throw new Error("Mercury longitude is needed to classify Mercury");
  const sign = signOf(mercury);
  const together = (b: Graha | "rahu" | "ketu") => longitudes[b] !== undefined && signOf(longitudes[b] as number) === sign;
  const cruel: Graha[] = [];
  const gentle: Graha[] = [];
  for (const g of ["sun", "mars", "saturn"] as const) if (together(g) && (g !== "sun" || options.sunVotes !== false)) cruel.push(g);
  for (const g of ["jupiter", "venus"] as const) if (together(g)) gentle.push(g);
  if (together("moon")) {
    const sun = longitudes.sun;
    if (options.moonWaxing === undefined && sun === undefined) throw new Error("Sun and Moon longitudes are needed to classify the Moon");
    const waning = options.moonWaxing !== undefined ? !options.moonWaxing : isWaning(longitudes.moon as number, sun as number);
    (waning ? cruel : gentle).push("moon");
  }
  const decisive = cruel.length + gentle.length;
  const kruraShare = decisive ? cruel.length / decisive : null;
  if (rule === "bphs") {
    const nodes = (["rahu", "ketu"] as const).some(together);
    const benefic = !(cruel.length || nodes);
    return { benefic, kruraShare, cruel, gentle, rule: "bphs" };
  }
  if (!decisive) return { benefic: true, kruraShare, cruel, gentle, rule: "alone" };
  if (cruel.length !== gentle.length) return { benefic: gentle.length > cruel.length, kruraShare, cruel, gentle, rule: "majority" };
  const gap = (b: Graha) => Math.abs(((longitudes[b] as number) - mercury + 540) % 360 - 180);
  const nearest = [...cruel, ...gentle].reduce((best, b) => (gap(b) < gap(best) ? b : best));
  return { benefic: gentle.includes(nearest), kruraShare, cruel, gentle, rule: "nearest" };
}

/**
 * Natural benefic test (BPHS ch. 3): Jupiter and Venus always; the Moon while waxing (Moon minus
 * Sun from 0 up to 180 degrees); Mercury by its company (`MercuryRule`, majority by default). Sun,
 * Mars, Saturn, Rahu and Ketu are malefic.
 */
export function isNaturalBenefic(body: Graha | "rahu" | "ketu", { longitudes, mercury, sunVotes, moonWaxing }: BeneficInput): boolean {
  if (body === "jupiter" || body === "venus") return true;
  if (body === "moon") {
    const sun = longitudes.sun;
    const moon = longitudes.moon;
    if (sun === undefined || moon === undefined) throw new Error("Sun and Moon longitudes are needed to classify the Moon");
    return normalizeDegrees(moon - sun) <= 180;
  }
  if (body === "mercury") return getMercuryNature(longitudes, mercury, { sunVotes, moonWaxing }).benefic;
  return false;
}
