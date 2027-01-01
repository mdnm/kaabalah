/**
 * Tajika Varshaphala core: aspects, positional friendship, Hadda and Tajika drekkana lords,
 * Panchavargiya Bala, Harsha Bala, Muntha, the five office-bearers and the year lord.
 * Pure functions on longitudes in whatever frame the caller chose (the annual chart is tropical
 * by default in `varshaphala.ts`). Sign indices: 0 = Aries ... 11 = Pisces.
 */

import { normalizeDegrees } from "./frames";
import { getVarga } from "./vargas";
import { EXALTATION, GRAHAS, SIGN_LORDS, isExaltationSign, isOwnSign, type Graha } from "./relationships";

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const signOf = (longitude: number) => Math.min(11, Math.floor(normalizeDegrees(longitude) / 30));

// ---------------------------------------------------------------------------
// Aspects
// ---------------------------------------------------------------------------

/** Aspect value (virupas) at each 30-degree step of the aspected point from the aspecting one. */
export const TAJIKA_ASPECT_POINTS: readonly number[] = Object.freeze([60, 0, 40, 15, 45, 0, 60, 0, 45, 15, 10, 0, 60]);

/**
 * Tajika aspect in virupas (0-60) of a body at `from` on a point at `to`: the distance
 * `to - from` (0-360) interpolated linearly between the values at each 30 degrees. Not symmetric:
 * the 3rd (60 degrees) is worth 40 and the 11th (300 degrees) 10.
 */
export function getTajikaAspect(from: number, to: number): number {
  const d = normalizeDegrees(to - from);
  const k = Math.min(11, Math.floor(d / 30));
  const a = TAJIKA_ASPECT_POINTS[k];
  const b = TAJIKA_ASPECT_POINTS[k + 1];
  return a + ((b - a) * (d - k * 30)) / 30;
}

// ---------------------------------------------------------------------------
// Friendship
// ---------------------------------------------------------------------------

export type TajikaRelation = "friend" | "neutral" | "enemy";
export interface TajikaFriendship {
  relation: TajikaRelation;
  /** Open (5/9 friends, 1/7 enemies) or secret (3/11 friends, 4/10 enemies); null when neutral. */
  kind: "open" | "secret" | null;
  /** Sign of the second counted from the first, 1..12. */
  house: number;
}

/**
 * The only friendship in Tajika is by position in the chart being read: 5th/9th and 3rd/11th from
 * each other are friends, the same sign, 7th and 4th/10th enemies, 2nd/12th and 6th/8th neutral.
 */
export function getTajikaFriendship(signA: number, signB: number): TajikaFriendship {
  const house = mod12(signB - signA) + 1;
  if (house === 5 || house === 9) return { relation: "friend", kind: "open", house };
  if (house === 3 || house === 11) return { relation: "friend", kind: "secret", house };
  if (house === 1 || house === 7) return { relation: "enemy", kind: "open", house };
  if (house === 4 || house === 10) return { relation: "enemy", kind: "secret", house };
  return { relation: "neutral", kind: null, house };
}

// ---------------------------------------------------------------------------
// Hadda and Tajika drekkana
// ---------------------------------------------------------------------------

type HaddaLord = "mars" | "mercury" | "jupiter" | "venus" | "saturn";

/** Hadda (term) of each sign: [upper bound in degrees, lord], Aries to Pisces. */
export const HADDA_TABLE: ReadonlyArray<ReadonlyArray<readonly [number, HaddaLord]>> = Object.freeze([
  [[6, "jupiter"], [12, "venus"], [20, "mercury"], [25, "mars"], [30, "saturn"]],
  [[8, "venus"], [14, "mercury"], [22, "jupiter"], [27, "saturn"], [30, "mars"]],
  [[6, "mercury"], [12, "venus"], [17, "jupiter"], [24, "mars"], [30, "saturn"]],
  [[7, "mars"], [13, "venus"], [19, "mercury"], [26, "jupiter"], [30, "saturn"]],
  [[6, "jupiter"], [11, "venus"], [18, "saturn"], [24, "mercury"], [30, "mars"]],
  [[7, "mercury"], [17, "venus"], [21, "jupiter"], [28, "mars"], [30, "saturn"]],
  [[6, "saturn"], [14, "mercury"], [21, "jupiter"], [28, "venus"], [30, "mars"]],
  [[7, "mars"], [11, "venus"], [19, "mercury"], [24, "jupiter"], [30, "saturn"]],
  [[12, "jupiter"], [17, "venus"], [21, "mercury"], [26, "mars"], [30, "saturn"]],
  [[7, "mercury"], [14, "jupiter"], [22, "venus"], [26, "saturn"], [30, "mars"]],
  [[7, "venus"], [13, "mercury"], [20, "jupiter"], [25, "mars"], [30, "saturn"]],
  [[12, "venus"], [16, "jupiter"], [19, "mercury"], [28, "mars"], [30, "saturn"]],
] as const);

export function getHaddaLord(longitude: number): HaddaLord {
  const lon = normalizeDegrees(longitude);
  const s = signOf(lon);
  const degree = lon - s * 30;
  const row = HADDA_TABLE[s];
  return (row.find(([upper]) => degree < upper) ?? row[row.length - 1])[1];
}

/** Chaldean order from Mars at 0 Aries: each drekkana's lord is the next in Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon. */
const CHALDEAN: readonly Graha[] = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"];

/** Tajika drekkana lord: the faces in Chaldean order, Mars first at 0 Aries. */
export function getTajikaDrekkanaLord(longitude: number): Graha {
  const index = Math.min(35, Math.floor(normalizeDegrees(longitude) / 10));
  return CHALDEAN[(index + 2) % 7];
}

// ---------------------------------------------------------------------------
// Panchavargiya Bala
// ---------------------------------------------------------------------------

export type PanchavargiyaComponent = "rasi" | "hadda" | "drekkana" | "navamsa";

/** Points for own, friend, neutral and enemy lord. */
export const PANCHAVARGIYA_POINTS: Readonly<Record<PanchavargiyaComponent, Readonly<Record<"own" | TajikaRelation, number>>>> = Object.freeze({
  rasi: { own: 30, friend: 22.5, neutral: 15, enemy: 7.5 },
  hadda: { own: 15, friend: 11.25, neutral: 7.5, enemy: 3.75 },
  drekkana: { own: 10, friend: 7.5, neutral: 5, enemy: 2.5 },
  navamsa: { own: 5, friend: 3.75, neutral: 2.5, enemy: 1.25 },
});

export interface PanchavargiyaPart {
  lord: Graha;
  relation: "own" | TajikaRelation;
  points: number;
}

export interface PanchavargiyaBala {
  planet: Graha;
  rasi: PanchavargiyaPart;
  hadda: PanchavargiyaPart;
  drekkana: PanchavargiyaPart;
  navamsa: PanchavargiyaPart;
  /** Distance from the deep debilitation point / 9, 0..20. */
  uccha: number;
  /** Sum / 4, 0..20. */
  total: number;
  /** <= 5 weak, <= 10 average, above 10 strong. */
  grade: "weak" | "average" | "strong";
}

/** Panchavargiya Bala of every graha from the annual chart's longitudes (one frame). */
/** Points of a navamsa lord that is an enemy: 1.25 (default, a quarter of 5 as in the other parts) or the 1.5 of some later tables. */
export type NavamsaEnemyPoints = 1.5 | 1.25;

export function getPanchavargiyaBala(
  longitudes: Readonly<Record<Graha, number>>,
  options: { navamsaEnemy?: NavamsaEnemyPoints } = {}
): Record<Graha, PanchavargiyaBala> {
  const navamsaEnemy = options.navamsaEnemy ?? PANCHAVARGIYA_POINTS.navamsa.enemy;
  if (navamsaEnemy !== 1.5 && navamsaEnemy !== 1.25) throw new Error("navamsaEnemy must be 1.5 or 1.25");
  const signs = Object.fromEntries(GRAHAS.map((g) => [g, signOf(longitudes[g])])) as Record<Graha, number>;
  const part = (planet: Graha, component: PanchavargiyaComponent, lord: Graha): PanchavargiyaPart => {
    const relation = lord === planet ? "own" : getTajikaFriendship(signs[planet], signs[lord]).relation;
    const points = component === "navamsa" && relation === "enemy" ? navamsaEnemy : PANCHAVARGIYA_POINTS[component][relation];
    return { lord, relation, points };
  };
  const out = {} as Record<Graha, PanchavargiyaBala>;
  for (const planet of GRAHAS) {
    const lon = normalizeDegrees(longitudes[planet]);
    const rasi = part(planet, "rasi", SIGN_LORDS[signs[planet]]);
    const hadda = part(planet, "hadda", getHaddaLord(lon));
    const drekkana = part(planet, "drekkana", getTajikaDrekkanaLord(lon));
    const navamsa = part(planet, "navamsa", SIGN_LORDS[getVarga(lon, 9).signIndex]);
    const ex = EXALTATION[planet];
    const debilitation = normalizeDegrees(ex.signIndex * 30 + ex.degree + 180);
    const distance = Math.abs(((lon - debilitation + 540) % 360) - 180);
    const uccha = distance / 9;
    const total = (rasi.points + hadda.points + drekkana.points + navamsa.points + uccha) / 4;
    out[planet] = { planet, rasi, hadda, drekkana, navamsa, uccha, total, grade: total <= 5 ? "weak" : total <= 10 ? "average" : "strong" };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Harsha Bala
// ---------------------------------------------------------------------------

/** House of each graha's special Harsha place. */
export const HARSHA_HOUSES: Readonly<Record<Graha, number>> = Object.freeze({
  sun: 9, moon: 3, mars: 6, mercury: 1, jupiter: 11, venus: 5, saturn: 12,
});
const MALE: readonly Graha[] = ["sun", "mars", "jupiter"];

export interface HarshaBala {
  planet: Graha;
  ownOrExalted: boolean;
  specialHouse: boolean;
  dayNight: boolean;
  quadrant: boolean;
  /** 5 points per place, 0..20. */
  total: number;
}

/**
 * Harsha Bala: 5 points each for own or exaltation sign, the graha's special house, a male graha
 * by day or a female one by night (Mercury and Saturn count as female), and a female graha in the
 * 1st or 3rd quadrant (houses 1-3, 7-9) or a male one in the 2nd or 4th (houses 4-6, 10-12).
 * Whole-sign houses from the annual lagna.
 */
export function getHarshaBala(longitudes: Readonly<Record<Graha, number>>, lagna: number, day: boolean): Record<Graha, HarshaBala> {
  const lagnaSign = signOf(lagna);
  const out = {} as Record<Graha, HarshaBala>;
  for (const planet of GRAHAS) {
    const s = signOf(longitudes[planet]);
    const house = mod12(s - lagnaSign) + 1;
    const male = MALE.includes(planet);
    const quadrant = Math.floor((house - 1) / 3) + 1;
    const flags = {
      ownOrExalted: isOwnSign(planet, s) || isExaltationSign(planet, s),
      specialHouse: house === HARSHA_HOUSES[planet],
      dayNight: male === day,
      quadrant: male ? quadrant % 2 === 0 : quadrant % 2 === 1,
    };
    out[planet] = { planet, ...flags, total: 5 * Object.values(flags).filter(Boolean).length };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Muntha, day or night, office-bearers and year lord
// ---------------------------------------------------------------------------

/** Muntha: the natal lagna advanced one sign per completed year, at the natal lagna's degree. */
export function getMuntha(natalLagna: number, completedYears: number): { longitude: number; signIndex: number; lord: Graha } {
  const longitude = normalizeDegrees(natalLagna + 30 * completedYears);
  const signIndex = signOf(longitude);
  return { longitude, signIndex, lord: SIGN_LORDS[signIndex] };
}

/** Day when the Sun is above the horizon: between the descendant and the ascendant through the MC (houses 7-12). */
export function isTajikaDay(sun: number, ascendant: number): boolean {
  return normalizeDegrees(sun - ascendant) >= 180;
}

/** Trirasi lords by annual lagna sign, Aries to Pisces. */
export const TRIRASI_LORDS: Readonly<Record<"day" | "night", readonly Graha[]>> = Object.freeze({
  day: ["sun", "venus", "saturn", "venus", "jupiter", "moon", "mercury", "mars", "saturn", "mars", "jupiter", "moon"],
  night: ["jupiter", "moon", "mercury", "mars", "sun", "venus", "saturn", "venus", "saturn", "mars", "jupiter", "moon"],
});

export type OfficeBearerRole = "muntha-lord" | "natal-lagna-lord" | "annual-lagna-lord" | "trirasi-lord" | "dina-ratri-lord";

export interface OfficeBearer {
  role: OfficeBearerRole;
  planet: Graha;
  panchavargiya: number;
  /** Tajika aspect of the planet on the annual lagna degree, 0-60. */
  aspectToLagna: number;
  /** panchavargiya x aspectToLagna / 60. */
  score: number;
}

export interface YearLordInput {
  longitudes: Readonly<Record<Graha, number>>;
  /** Annual lagna longitude. */
  lagna: number;
  /** Natal lagna longitude (same frame). */
  natalLagna: number;
  completedYears: number;
  /** Default: from the Sun's position (`isTajikaDay`). */
  day?: boolean;
  /** Panchavargiya Bala, computed when absent. */
  panchavargiya?: Record<Graha, PanchavargiyaBala>;
  /** Navamsa enemy points when the Panchavargiya Bala is computed here. Default 1.5. */
  navamsaEnemy?: NavamsaEnemyPoints;
  /**
   * When the Muntha lord takes the year: `winner` (default) on any tie for the top score or a winner
   * with Panchavargiya Bala 5 or less; `all` only when all five scores are equal or all five are weak.
   */
  munthaFallback?: "winner" | "all";
}

export interface YearLord {
  day: boolean;
  muntha: ReturnType<typeof getMuntha>;
  officeBearers: OfficeBearer[];
  yearLord: Graha;
  /** Highest score, a tie or a weak winner (the Muntha lord takes the year), or all five weak (`munthaFallback: "all"`). */
  reason: "highest-score" | "tie" | "weak-winner" | "all-weak";
  munthaFallback: "winner" | "all";
  /** The candidate with the highest score, before the weak-winner and tie rules. */
  strongest: Graha;
}

/**
 * The five office-bearers (Muntha lord, natal and annual lagna lords, Trirasi lord, and the lord of
 * the Sun's sign by day or the Moon's by night) and the year lord: the one with the highest
 * Panchavargiya Bala x aspect on the annual lagna / 60. A tie goes to the Muntha lord, and so does a
 * winner whose Panchavargiya Bala is 5 or less. The Moon can be year lord.
 */
export function getTajikaYearLord(input: YearLordInput): YearLord {
  const day = input.day ?? isTajikaDay(input.longitudes.sun, input.lagna);
  const pvb = input.panchavargiya ?? getPanchavargiyaBala(input.longitudes, { navamsaEnemy: input.navamsaEnemy });
  const muntha = getMuntha(input.natalLagna, input.completedYears);
  const lagnaSign = signOf(input.lagna);
  const roles: Array<[OfficeBearerRole, Graha]> = [
    ["muntha-lord", muntha.lord],
    ["natal-lagna-lord", SIGN_LORDS[signOf(input.natalLagna)]],
    ["annual-lagna-lord", SIGN_LORDS[lagnaSign]],
    ["trirasi-lord", TRIRASI_LORDS[day ? "day" : "night"][lagnaSign]],
    ["dina-ratri-lord", SIGN_LORDS[signOf(day ? input.longitudes.sun : input.longitudes.moon)]],
  ];
  const officeBearers = roles.map(([role, planet]) => {
    const aspectToLagna = getTajikaAspect(input.longitudes[planet], input.lagna);
    const panchavargiya = pvb[planet].total;
    return { role, planet, panchavargiya, aspectToLagna, score: (panchavargiya * aspectToLagna) / 60 };
  });
  const best = Math.max(...officeBearers.map((o) => o.score));
  const leaders = [...new Set(officeBearers.filter((o) => Math.abs(o.score - best) < 1e-9).map((o) => o.planet))];
  const strongest = leaders[0];
  const munthaFallback = input.munthaFallback ?? "winner";
  let yearLord = strongest;
  let reason: YearLord["reason"] = "highest-score";
  if (munthaFallback === "winner") {
    if (leaders.length > 1) {
      yearLord = muntha.lord;
      reason = "tie";
    } else if (pvb[strongest].total <= 5) {
      yearLord = muntha.lord;
      reason = "weak-winner";
    }
  } else if (officeBearers.every((o) => Math.abs(o.score - best) < 1e-9)) {
    yearLord = muntha.lord;
    reason = "tie";
  } else if (officeBearers.every((o) => o.panchavargiya <= 5)) {
    yearLord = muntha.lord;
    reason = "all-weak";
  }
  return { day, muntha, officeBearers, yearLord, reason, strongest, munthaFallback };
}

export const TAJIKA_METHOD = Object.freeze({
  aspects:
    "Virupas by the distance of the aspected point from the aspecting body, interpolated linearly: 0 60, 30 0, 60 40, 90 15, 120 45, 150 0, 180 60, 210 0, 240 45, 270 15, 300 10, 330 0.",
  friendship:
    "Positional only, in the chart read: 5/9 (open) and 3/11 (secret) friends; same sign, 7th (open) and 4/10 (secret) enemies; 2/12 and 6/8 neutral. Used for the Panchavargiya lords too.",
  panchavargiya:
    "Rasi 30, Hadda 15, Tajika drekkana 10, navamsa 5 points for own; friend 3/4, neutral 1/2, enemy 1/4 (`navamsaEnemy: 1.5` takes the value some later tables print for a navamsa enemy); plus Uccha Bala (distance from deep debilitation / 9); total / 4, at most 20. The friendship is the position of the division's lord in the annual chart.",
  hadda: "Egyptian terms (Hadda) as tabulated for Varshaphala, Scorpio Mars, Venus, Mercury, Jupiter, Saturn.",
  drekkana: "Tajika drekkanas: faces in Chaldean order beginning with Mars at 0 Aries.",
  uccha: "Deep exaltation points of BPHS (Saturn 20 Libra, so deep debilitation 20 Aries).",
  harsha: "Own or exaltation sign, special house (Sun 9, Moon 3, Mars 6, Mercury 1, Jupiter 11, Venus 5, Saturn 12), male by day or female by night, female in quadrants 1 and 3 or male in 2 and 4; Mercury and Saturn female; whole-sign houses; 5 points each.",
  muntha: "Natal lagna sign plus the completed years, at the natal lagna's degree.",
  day: "Day when the Sun lies between the descendant and the ascendant through the MC (houses 7-12).",
  trirasi: "Day: Sun, Venus, Saturn, Venus, Jupiter, Moon, Mercury, Mars, Saturn, Mars, Jupiter, Moon; night: Jupiter, Moon, Mercury, Mars, Sun, Venus, Saturn, Venus, Saturn, Mars, Jupiter, Moon (Aries to Pisces lagna).",
  yearLord:
    "Highest Panchavargiya Bala x aspect on the annual lagna / 60 among the five office-bearers. Default (`munthaFallback: \"winner\"`, the stricter reading): any tie for the top score, or a winner with Panchavargiya Bala of 5 or less, gives the year to the Muntha lord. `\"all\"` follows the looser reading: the Muntha lord only when all five scores are equal or all five are weak. The Moon can be year lord in both.",
});
