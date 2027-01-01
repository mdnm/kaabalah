/**
 * Tara, Chandra Ashtama and Chandra Avastha (Classical Muhurta ch. 10): how one
 * person relates to a moment, from their natal Moon and the Moon at that moment.
 */

import { TimelineError } from "../firdaria";
import { dateToJd } from "../root-solver";
import { CalcFlag, Planet } from "../swisseph";
import { EphemerisTracker, ephemerisFlags, type EphemerisCheckOptions, type EphemerisUsage, type JyotishEphemeris } from "./bodies";
import { dhruvaPlacementFromRightAscension, getDhruvaOrigin } from "./dhruva";
import { normalizeDegrees } from "./frames";
import type { NakshatraFrame } from "./index";
import { calculateSiderealPositions } from "./lahiri";
import { NAKSHATRA_IDS, TROPICAL_SIGNS, nakshatraFromPosition, type NakshatraId, type SignName } from "./nakshatra";

const NAKSHATRAS = 27;

export const TARA_NAMES = ["Janma", "Sampat", "Vipat", "Kshema", "Pratyak", "Sadhaka", "Vadha", "Maitra", "Parama Maitra"] as const;
export type TaraName = (typeof TARA_NAMES)[number];
const FAVORABLE_TARAS = new Set([2, 4, 6, 8, 9]);

/** Janma nakshatras for which Vainasika (the 22nd) is not a problem. */
const VAINASIKA_EXEMPT: readonly NakshatraId[] = [
  "Rohini", "Pushya", "Magha", "Uttara_Phalguni", "Hasta", "Chitra", "Anuradha", "Purva_Bhadrapada", "Uttara_Bhadrapada", "Revati",
];

export const CHANDRA_AVASTHA_NAMES = [
  "Pravasa", "Nasa", "Marana", "Jaya", "Hasya", "Rati", "Kriidita", "Supta", "Bhukta", "Jvara", "Kampa", "Sthirata",
] as const;
export type ChandraAvasthaName = (typeof CHANDRA_AVASTHA_NAMES)[number];

const CHANDRA_ASHTAMA_TYPES = ["Suddha", "Sobhana", "Kaivarta", "Amala", "Siddha"] as const;

export type ChandraAvasthaRule = "text" | "example";

export const TARA_METHOD = Object.freeze({
  source: "Classical Muhurta (2003), ch. 10 (pp. 89-96).",
  tara: "Count from the natal Moon's nakshatra (itself 1) to the Moon's; the count mod 9 (0 = 9) is the Tara; 2, 4, 6, 8 and 9 are favorable. Paryaya 1-3 by groups of nine.",
  special: "Janma, Anujanma, Trijanma (1st, 10th, 19th); the 27th; Vainasika (22nd, harmless for ten Janma nakshatras); the 88th pada from the natal Moon's pada.",
  chandraAshtama:
    "The Moon in the 8th rasi from the natal Moon's rasi. Type by nakshatra count: 14 Suddha, 15 Sobhana, 16 Kaivarta, 17 Amala, 18 Siddha, 19-27 Kshaya; other counts can occur when rasis and nakshatras use different frames and are left untyped.",
  chandraAvastha:
    "units = (nakshatras passed x 60 + current nadi, counted from 1) x 4 / 45. Rule 'text' (default): the remainder of units / 12 gives the avastha, which changes every 2.5 degrees. Rule 'example': the quotient, as in the book's worked example (Mula, 3 Sagittarius -> 9th). The book's text and example disagree; both are offered. Counted from the first avastha of the natal Moon's rasi (Aries Pravasa ... Pisces Sthirata), in sign order.",
  frames:
    "Nakshatras in the chosen frame (Dhruva by default); rasis in the chosen rasi frame (tropical by default).",
});

export interface MoonNakshatra {
  nakshatraIndex: number;
  /** 0..1 elapsed within the nakshatra. */
  elapsedFraction: number;
  pada: number;
}

export interface TaraResult {
  /** 1..27 from the natal nakshatra (itself 1). */
  count: number;
  paryaya: 1 | 2 | 3;
  tara: { number: number; name: TaraName; favorable: boolean };
  janma: "janma" | "anujanma" | "trijanma" | null;
  twentySeventh: boolean;
  vainasika: { present: boolean; exempt: boolean };
  /** 1..108 from the natal Moon's pada (itself 1). */
  padaCount: number;
  eightyEighthPada: boolean;
}

/** Tara of a Moon placement counted from the natal Moon (same nakshatra frame for both). */
export function getTara(natal: MoonNakshatra, moon: MoonNakshatra): TaraResult {
  const count = ((moon.nakshatraIndex - natal.nakshatraIndex + NAKSHATRAS) % NAKSHATRAS) + 1;
  const number = ((count - 1) % 9) + 1;
  const natalPada = natal.nakshatraIndex * 4 + natal.pada - 1;
  const moonPada = moon.nakshatraIndex * 4 + moon.pada - 1;
  const padaCount = ((moonPada - natalPada + NAKSHATRAS * 4) % (NAKSHATRAS * 4)) + 1;
  return {
    count,
    paryaya: Math.ceil(count / 9) as 1 | 2 | 3,
    tara: { number, name: TARA_NAMES[number - 1], favorable: FAVORABLE_TARAS.has(number) },
    janma: count === 1 ? "janma" : count === 10 ? "anujanma" : count === 19 ? "trijanma" : null,
    twentySeventh: count === 27,
    vainasika: { present: count === 22, exempt: VAINASIKA_EXEMPT.includes(NAKSHATRA_IDS[natal.nakshatraIndex]) },
    padaCount,
    eightyEighthPada: padaCount === 88,
  };
}

/** Chandra Ashtama: the Moon in the 8th rasi from the natal Moon, typed by the Tara count. */
export function getChandraAshtama(natalSignIndex: number, moonSignIndex: number, taraCount: number) {
  const present = ((moonSignIndex - natalSignIndex + 12) % 12) + 1 === 8;
  if (!present) return { present, type: null };
  const type = taraCount >= 14 && taraCount <= 18 ? CHANDRA_ASHTAMA_TYPES[taraCount - 14] : taraCount >= 19 ? "Kshaya" : null;
  return { present, type };
}

/**
 * Chandra Avastha of a Moon placement for a native whose natal Moon is in `natalSignIndex`.
 */
export function getChandraAvastha(natalSignIndex: number, moon: Pick<MoonNakshatra, "nakshatraIndex" | "elapsedFraction">, rule: ChandraAvasthaRule = "text") {
  if (rule !== "text" && rule !== "example") throw new Error('rule must be "text" or "example"');
  const nadi = Math.min(60, Math.floor(moon.elapsedFraction * 60) + 1);
  const units = ((moon.nakshatraIndex * 60 + nadi) * 4) / 45;
  const position = rule === "text" ? Math.floor(units % 12) : Math.min(11, Math.floor(units / 12));
  const index = (natalSignIndex + position) % 12;
  return { rule, units, nadi, number: position + 1, name: CHANDRA_AVASTHA_NAMES[index] };
}

// ---------------------------------------------------------------------------
// Ephemeris wrapper
// ---------------------------------------------------------------------------

export type RasiFrame = "tropical" | "lahiri";

export interface MoonPosition extends MoonNakshatra {
  nakshatraId: NakshatraId;
  signIndex: number;
  sign: SignName;
}

/** The Moon's nakshatra (chosen frame) and rasi (chosen rasi frame) at an instant. Requires Swiss Ephemeris. */
export function getMoonPosition(
  date: Date,
  { nakshatraFrame = "dhruva", rasiFrame = "tropical", ephemeris = "swiss", strictEphemeris }: { nakshatraFrame?: NakshatraFrame; rasiFrame?: RasiFrame; ephemeris?: JyotishEphemeris } & EphemerisCheckOptions = {},
  tracker = new EphemerisTracker(ephemeris, strictEphemeris)
): MoonPosition {
  const jd = dateToJd(date);
  const [sidereal] = calculateSiderealPositions(jd, [Planet.MOON], ephemeris, tracker);
  const tropical = normalizeDegrees(tracker.calc(jd, Planet.MOON, ephemerisFlags(ephemeris)).longitude);
  const nak =
    nakshatraFrame === "lahiri"
      ? nakshatraFromPosition(sidereal.longitude)
      : dhruvaPlacementFromRightAscension(tracker.calc(jd, Planet.MOON, ephemerisFlags(ephemeris) | CalcFlag.EQUATORIAL).longitude, getDhruvaOrigin(jd, { tracker }));
  const signIndex = Math.min(11, Math.floor((rasiFrame === "lahiri" ? sidereal.longitude : tropical) / 30));
  return {
    nakshatraIndex: nak.nakshatraIndex,
    nakshatraId: nak.nakshatraId,
    elapsedFraction: nak.elapsedFraction,
    pada: nak.pada,
    signIndex,
    sign: TROPICAL_SIGNS[signIndex],
  };
}

export interface TaraOptions extends EphemerisCheckOptions {
  /** Birth instant (UT). */
  natalDate: Date;
  /** The moment asked about (UT). */
  date: Date;
  nakshatraFrame?: NakshatraFrame;
  rasiFrame?: RasiFrame;
  chandraAvasthaRule?: ChandraAvasthaRule;
  ephemeris?: JyotishEphemeris;
}

/** Tara, Chandra Ashtama and Chandra Avastha of a moment for one native. Requires Swiss Ephemeris. */
export function getPersonalMoonCondition(options: TaraOptions) {
  const { nakshatraFrame = "dhruva", rasiFrame = "tropical", ephemeris = "swiss" } = options;
  if (nakshatraFrame !== "dhruva" && nakshatraFrame !== "lahiri") throw new TimelineError("INVALID_INPUT", 'nakshatraFrame must be "dhruva" or "lahiri".');
  if (rasiFrame !== "tropical" && rasiFrame !== "lahiri") throw new TimelineError("INVALID_INPUT", 'rasiFrame must be "tropical" or "lahiri".');
  const tracker = new EphemerisTracker(ephemeris, options.strictEphemeris);
  const opts = { nakshatraFrame, rasiFrame, ephemeris };
  const natalMoon = getMoonPosition(options.natalDate, opts, tracker);
  const moon = getMoonPosition(options.date, opts, tracker);
  const tara = getTara(natalMoon, moon);
  return {
    nakshatraFrame,
    rasiFrame,
    natalMoon,
    moon,
    tara,
    chandraAshtama: getChandraAshtama(natalMoon.signIndex, moon.signIndex, tara.count),
    chandraAvastha: getChandraAvastha(natalMoon.signIndex, moon, options.chandraAvasthaRule ?? "text"),
    method: TARA_METHOD,
    ephemerisUsage: tracker.usage() as EphemerisUsage,
  };
}
