/**
 * Shad Bala, the six-fold planetary strength of BPHS ch. 27, in virupas (60 virupas = 1 rupa).
 *
 * `calculateShadBala` is pure: it takes the chart facts (longitudes, angles, sunrise and sunset,
 * weekday) and computes every component. `getShadBala` gathers those facts from Swiss Ephemeris.
 * The conventions where translations differ are listed in `SHAD_BALA_METHOD`.
 */

import { TimelineError } from "../firdaria";
import { getPlanetaryHours } from "../planetary-hours";
import { calculateHousesAtJulianDay, HouseSystem } from "../swisseph";
import {
  EphemerisTracker,
  calculateGeocentricBodies,
  julianDayOf,
  trueObliquity,
  tropicalAscendant,
  type EphemerisCheckOptions,
  type EphemerisUsage,
  type JyotishEphemeris,
  type NodeConvention,
} from "./bodies";
import { getSputaDrishti } from "./drishti";
import { decidePlanetaryWar, type StarPlanet, type WarWinnerRule } from "./brightness";
import { getPrimeVerticalFacts } from "./prime-vertical";
import { DEFAULT_NODE_CONVENTION, JD_J2000, JULIAN_CENTURY_DAYS, normalizeDegrees, signedAngleBetween } from "./frames";
import { calculateLahiriAyanamsa } from "./lahiri";
import {
  GRAHAS,
  SIGN_LORDS,
  combineRelationships,
  getNaturalRelationship,
  getTemporalRelationship,
  isInMulatrikona,
  isNaturalBenefic,
  MERCURY_RULES,
  type MercuryRule,
  isOwnSign,
  type CompoundRelationship,
  type Graha,
} from "./relationships";
import { D2_VARIANTS, getVarga, type D2Variant, type VargaDivision } from "./vargas";
import { getYamakotiVara, varaBoundary, YAMAKOTI } from "./yamakoti";

const DEG = Math.PI / 180;
const signOf = (longitude: number) => Math.min(11, Math.floor(normalizeDegrees(longitude) / 30));
/** Shortest arc between two longitudes, 0..180. */
const arc = (a: number, b: number) => Math.abs(signedAngleBetween(a, b));

/** Minimum Shad Bala per planet in virupas (BPHS ch. 27). */
export const SHAD_BALA_REQUIRED: Readonly<Record<Graha, number>> = Object.freeze({
  sun: 390, moon: 360, mars: 300, mercury: 420, jupiter: 390, venus: 330, saturn: 300,
});

/** Naisargika (natural) strength: 60 x k / 7, Saturn 1 ... Sun 7, to two decimals. */
export const NAISARGIKA_BALA: Readonly<Record<Graha, number>> = Object.freeze({
  sun: 60, moon: 51.43, venus: 42.86, jupiter: 34.29, mercury: 25.71, mars: 17.14, saturn: 8.57,
});

/** Deepest debilitation point, tropical-style longitude in the chosen frame. */
const DEBILITATION_POINT: Readonly<Record<Graha, number>> = {
  sun: 190, moon: 213, mars: 118, mercury: 345, jupiter: 275, venus: 177, saturn: 20,
};

/** Saptavargaja vargas. */
export const SAPTAVARGA: readonly VargaDivision[] = [1, 2, 3, 7, 9, 12, 30];

/** Virupas for the sign a planet holds in a varga, by its compound relationship with the sign lord. */
const SAPTAVARGAJA_VALUES: Readonly<Record<"mulatrikona" | "own" | CompoundRelationship, number>> = {
  mulatrikona: 45, own: 30, "great-friend": 20, friend: 15, neutral: 10, enemy: 4, "great-enemy": 2,
};

/** Point of zero directional strength: Jupiter and Mercury lose it at the descendant, Sun and Mars at the IC, Saturn at the ascendant, Moon and Venus at the MC. */
type Angle = "ascendant" | "descendant" | "midheaven" | "imumCoeli";
const DIG_BALA_ZERO: Readonly<Record<Graha, Angle>> = {
  jupiter: "descendant", mercury: "descendant", sun: "imumCoeli", mars: "imumCoeli", saturn: "ascendant", moon: "midheaven", venus: "midheaven",
};
/** The same points on the prime vertical: ascendant 0, IC 90, descendant 180, MC 270. */
const PRIME_VERTICAL_ANGLE: Readonly<Record<Angle, number>> = { ascendant: 0, imumCoeli: 90, descendant: 180, midheaven: 270 };

/** Decanate (0, 1, 2) in which each kind of planet has drekkana bala. */
const DREKKANA_ORDERS: Readonly<Record<DrekkanaOrder, Readonly<Record<"male" | "neuter" | "female", number>>>> = {
  "male-neuter-female": { male: 0, neuter: 1, female: 2 },
  "male-female-neuter": { male: 0, female: 1, neuter: 2 },
};
const PLANET_GENDER: Readonly<Record<Graha, "male" | "neuter" | "female">> = {
  sun: "male", mars: "male", jupiter: "male", mercury: "neuter", saturn: "neuter", moon: "female", venus: "female",
};

/** Ayana khandas (BPHS 27.15): the gain of the first, second and third 30 degrees of bhuja. */
const AYANA_KHANDAS = [45, 33, 12] as const;

/**
 * Table for the sighrocca of Mercury and Venus: position at midnight in Ujjain opening 1 January 1900,
 * mean daily motion, and a correction with its yearly change. `SIGHROCCA_ZODIAC_OFFSET` carries the
 * table's zodiac to the tropical one; it is one constant for both planets and for every date.
 */
const SIGHROCCA_TABLE = {
  mercury: { start: 164, daily: 4.0923, correction: 6.67, yearly: -0.00133 },
  venus: { start: 328.51, daily: 1.60215, correction: -5, yearly: -0.0001 },
} as const;
/** Ujjain as the table rounds it. */
const UJJAIN_LONGITUDE = 76;
const SIGHROCCA_EPOCH_JD = 2415020.5 - UJJAIN_LONGITUDE / 360;
const SIGHROCCA_ZODIAC_OFFSET = 21 + 17 / 60;

const CHALDEAN: readonly Graha[] = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"];
const WEEKDAY_LORDS: readonly Graha[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

/** Days past from Creation on 1 January 1860 (Surya Siddhanta count), and that day's JDN. */
const CREATION_AHARGANA_1860 = 714_404_108_573;
const JDN_1860_01_01 = 2400411;

export const SHAD_BALA_METHOD = Object.freeze({
  units: "Virupas; rupas = virupas / 60. Required minimums: Sun 390, Moon 360, Mars 300, Mercury 420, Jupiter 390, Venus 330, Saturn 300.",
  frame: "Signs, vargas and houses use the longitudes of the chosen frame (tropical by default). Ayana and cheshta use tropical longitudes, where the frame cancels.",
  sthana: {
    uchcha: "Arc from the deepest debilitation point / 3 (60 at exaltation).",
    saptavargaja:
      "D1, D2, D3, D7, D9, D12, D30 (D2: the sign and its 7th by default, option d2 'parasari' for Leo and Cancer): mulatrikona 45 (in every varga, by the degree inside the varga sign), own sign 30, otherwise the compound relationship with the varga sign lord (great friend 20, friend 15, neutral 10, enemy 4, great enemy 2); temporal relationships from D1 signs. Exaltation has no separate value. Four cells differ, see exceptions.",
    ojayugma: "15 for an odd rasi and 15 for an odd navamsa (Moon and Venus: even).",
    kendradi: "Bhavas of 30 degrees on the prime vertical (Campanus) with the cusp in the middle: kendra 60, panaphara 30, apoklima 15. Option houses 'ecliptic': whole-sign houses from the lagna.",
    drekkana: "15 for male planets (Sun, Mars, Jupiter) in the first decanate, neuter (Mercury, Saturn) in the second, female (Moon, Venus) in the third. Option drekkana 'male-female-neuter': the order of BPHS 27.6, female in the second and neuter in the third.",
  },
  dig: "Arc from the zero point / 3, on the prime vertical: Jupiter and Mercury from the descendant, Sun and Mars from the IC, Saturn from the ascendant, Moon and Venus from the MC. Option houses 'ecliptic': the arc of longitude from the same angles.",
  kala: {
    nathonnatha:
      "Mercury 60 always. Sun, Jupiter, Venus: 0 at true midnight and 60 at true noon, in proportion to the time between the two; Moon, Mars, Saturn: 60 minus that. Noon is the midpoint of sunrise and sunset, midnight the midpoint of sunset and the next sunrise.",
    paksha: "Arc between Moon and Sun / 3 for benefics, 60 minus it for malefics; the Moon, waxing or waning, takes the benefic value and it is not doubled. Benefics: Jupiter, Venus and Mercury. Option mercury reads Mercury by its company: 'majority', the greater side in its sign, the waning Moon counting as cruel and the nodes not; 'bphs' makes it cruel with any of the Sun, Mars, Saturn, the waning Moon, Rahu or Ketu). Mercury moves only the paksha bala of Mercury itself and the drik bala is unaffected (its aspect is always added).",
    tribhaga: "Jupiter 60 always; day thirds Mercury, Sun, Saturn; night thirds Moon, Venus, Mars (60 to the lord of the third).",
    abda: "15 to the year lord: with A the days past from Creation (714,404,108,573 on 1 January 1860, Surya Siddhanta count) to the civil day of the vara's sunrise (local mean time of the place, or of Yamakoti with varaBasis 'yamakoti'), (floor(A / 360) x 3 + 1) mod 7, 1 = Sunday (BPHS 27.13, the translator's note and worked example).",
    masa: "30 to the month lord: (floor(A / 30) x 2 + 1) mod 7, 1 = Sunday.",
    vara: "45 to the lord of the weekday that began at the vara's sunrise: the Yamakoti sunrise by default (varaBasis 'yamakoti': 0 N, 165 46 E, disc centre without refraction, weekday by Yamakoti local mean time), one vara for the whole Earth, or the local sunrise with varaBasis 'local'.",
    hora: "60 to the lord of the hora, in Chaldean order from the vara lord: one of 24 equal parts of the Yamakoti sunrise-to-sunrise day by default (about 60 minutes at the equator); with varaBasis 'local', the equal 60-minute hora since local sunrise. Nathonnatha and tribhaga always use the local day and night.",
    varaBasis:
      "Option varaBasis: 'yamakoti' (default) or 'local'. It moves vara and hora bala, and the abda and masa lords only when the Yamakoti civil day of the sunrise differs from the local one and that day crosses a 30- or 360-day boundary of the Creation count.",
    ayana: "Khandas 45, 33 and 12 (BPHS 27.15-17): the bhuja (arc of the tropical longitude from the nearest equinox) gains 45, 33 and 12 over its first, second and third 30 degrees, in proportion inside each; the sum is added to or taken from 90 and divided by 3. It is added in the northern half for Sun, Mars, Jupiter and Venus, in the southern half for Moon and Saturn, always for Mercury. The Sun's is not doubled.",
    yuddha:
      "Two of Mars to Saturn within 1 degree of apparent longitude, measured on the prime vertical from the place (the Campanus house position; `getShadBala` default `yuddha: 'prime-vertical'`), or of ecliptic longitude with `yuddha: 'ecliptic'` (the only choice for `calculateShadBala` without `wars`, which has no place). Venus always wins, otherwise the usually dimmer planet (in the order Saturn, Mars, Mercury, Jupiter) while it is in fact the fainter one by magnitude, and the more northern declination when it is not. Option yuddhaWinner 'north': the more northern declination in every war without Venus (BPHS, Pravrajya yogas 9); 'brighter': the usually dimmer planet when it is in fact the brighter one, otherwise the northern. The difference of the two Shad Bala totals (the other five balas) is added to the winner and taken from the loser (BPHS 27.20).",
  },
  cheshta:
    "Mars to Saturn: cheshta kendra = sighrocca - (mean + true) / 2, reduced to 0..180, / 3. Mars, Jupiter, Saturn: sighrocca is the mean Sun and mean the planet's mean heliocentric longitude (Meeus, Astronomical Algorithms, table 31.A, mean equinox of date). Mercury, Venus: mean is the mean Sun and sighrocca comes from an almanac table counted from midnight at Ujjain (76 E) opening 1 January 1900: Mercury 164 + 4.0923 a day + 6.67 - 0.00133 a year, Venus 328.51 + 1.60215 a day - 5 - 0.0001 a year, plus 21 17' to reach the tropical zodiac. The table is approximate: Mercury stands 8 to 13 degrees and Venus about 1 degree ahead of the modern mean longitude in 1900-2050. The Sun's cheshta is its ayana bala, the Moon's its paksha bala.",
  exceptions:
    "Kept by default because the default tables have them, although no verse gives them (option exceptions false reads every planet by the same rule). Saptavargaja: the Moon has 45 in the whole of Taurus; Mercury in Virgo has 45 up to 15 degrees, then from 15 to 20 nothing in the D1 and 45 in the other vargas, and from 20 to 30 own sign 30 in the D1 and nothing in the others; Venus in Pisces reads Jupiter as a natural enemy; the Sun's D1 is neutral (10) while Venus is in Scorpio, Sagittarius or Capricorn. Cheshta: when the mean and true longitudes stand on either side of 0 Aries, their half-sum is corrected only with one in Pisces and the other in Aries; elsewhere the kendra is 180 degrees off.",
  naisargika: "60 x k / 7 to two decimals: Sun 60, Moon 51.43, Venus 42.86, Jupiter 34.29, Mercury 25.71, Mars 17.14, Saturn 8.57.",
  drik:
    "A quarter of each benefic's sputa drishti is added and a quarter of each malefic's subtracted, except Mercury and Jupiter, whose full aspect is added (BPHS 27.19). Benefic: Venus, the waxing Moon. Special aspects use the default curve model.",
  ishtaKashta: {
    formula:
      "Default 'average' (BPHS 28.2-6): each ray (rasmi) is 1 + the arc in signs (the degrees doubled as sixtieths of a sign), so (rasmi - 1) x 10 is the arc / 3 in virupas; Ishta = (uchcha + cheshta) / 2 and Kashta = 60 - Ishta. Option 'geometric': Ishta = sqrt(uchcha x cheshta), Kashta = sqrt((60 - uchcha) x (60 - cheshta)), a later form not found in BPHS ch. 28.",
    uchcha: "The uchcha bala: arc from the deepest debilitation point / 3 (BPHS 28.2).",
    cheshta:
      "The Shad Bala cheshta of every planet, so the Sun's is its ayana bala. Option ishtaKashtaSunMoon 'kendra': the Sun's is (tropical Sun + 90 degrees), reduced to 0..180, / 3 (BPHS 28.3); the Moon's is the arc between the Moon and the Sun / 3 in both.",
  },
  validation:
    "Formulas follow BPHS ch. 27 as listed; the conventions above are choices where texts differ. Every component and total was compared, to the one or two decimals printed, with an independent calculation of synthetic charts from 1805 to 2390 in both hemispheres.",
});

export interface ShadBalaFacts {
  /** UT Julian day of the moment. */
  julianDayUt: number;
  /** Sun..Saturn in the frame used for signs, vargas and houses. */
  longitudes: Readonly<Record<Graha, number>>;
  /** Sun..Saturn tropical longitudes (ayana and cheshta). */
  tropicalLongitudes: Readonly<Record<Graha, number>>;
  /** Declinations of Sun..Saturn, degrees north positive: decide planetary war (needed only when one occurs). */
  declinations?: Readonly<Record<Graha, number>>;
  /** Apparent magnitudes of Mars..Saturn: with the declinations, they decide planetary war. */
  magnitudes?: Readonly<Partial<Record<Graha, number>>>;
  /** Rahu and Ketu in the same frame as `longitudes` (only used to classify Mercury). */
  nodes?: Readonly<{ rahu: number; ketu: number }>;
  /** Ascendant and MC in the same frame as `longitudes`. */
  ascendant: number;
  midheaven: number;
  /** True obliquity of date, degrees. */
  obliquity: number;
  /** Local sunrise that began the vara, its sunset, and the next sunrise. */
  sunrise: Date;
  sunset: Date;
  nextSunrise: Date;
  /**
   * The sunset before `sunrise` and the one after `nextSunrise`: they set the midnight before and the
   * noon after (nathonnatha). Without them each is taken 12 hours from the nearest one known.
   */
  previousSunset?: Date;
  nextSunset?: Date;
  /** Sun..Saturn on the prime vertical, degrees from the ascendant towards the IC (needed with `houses: "prime-vertical"`). */
  primeVertical?: Readonly<Record<Graha, number>>;
  /** Weekday of `sunrise`, 0 = Sunday. */
  weekday: number;
  /** Geographic longitude, east positive (for the local civil day of the sunrise). */
  geoLongitude: number;
  /** The Yamakoti vara holding the moment (needed only with `varaBasis: "yamakoti"`). */
  yamakoti?: Readonly<{ sunrise: Date; nextSunrise: Date; weekday: number }>;
}

/** Day whose sunrise gives the vara and hora lords (and the civil day of the abda and masa count). */
export type ShadBalaVaraBasis = "local" | "yamakoti";
/** Ishta/Kashta formula: BPHS 28.6 average (default) or the later geometric mean. */
export type IshtaKashtaFormula = "average" | "geometric";

/** Where dig and kendradi bala read the houses: the prime vertical (default) or the ecliptic. */
export type ShadBalaHouses = "prime-vertical" | "ecliptic";
/** Order of the three kinds of planet over the three decanates. */
export type DrekkanaOrder = "male-neuter-female" | "male-female-neuter";
/** Mercury's side for the paksha bala: always a benefic (default), or by its company (`MercuryRule`). */
export type ShadBalaMercuryRule = "benefic" | MercuryRule;

export interface ShadBalaCalculationOptions {
  /**
   * "prime-vertical" (default, needs `facts.primeVertical`): dig bala is the arc on the prime vertical and
   * kendradi reads the Campanus bhava with the cusp in its middle. "ecliptic": the arc of longitude from
   * the angles, and whole-sign houses.
   */
  houses?: ShadBalaHouses;
  /** Default "male-neuter-female"; "male-female-neuter" is the order of BPHS 27.6. */
  drekkana?: DrekkanaOrder;
  /**
   * Keep the exceptions of the default tables (`SHAD_BALA_METHOD.exceptions`: four saptavargaja cells and
   * the cheshta average across 0 Aries). Default true; false reads every planet by the same rule.
   */
  exceptions?: boolean;
  /** Default "yamakoti", which needs `facts.yamakoti` ("local" does not). */
  varaBasis?: ShadBalaVaraBasis;
  /** D2 of the saptavargaja: "opposite" (default, the sign and its 7th) or "parasari" (Leo and Cancer). */
  d2?: D2Variant;
  /** Mercury's side for its paksha bala: "benefic" (default), "majority" or "bphs" (see `MercuryRule`). Needs `facts.nodes` for the nodes to count under "bphs". */
  mercury?: ShadBalaMercuryRule;
  /** Default "average". */
  ishtaKashta?: IshtaKashtaFormula;
  /** Cheshta of the Sun for Ishta/Kashta: "shad-bala" (default, its ayana bala) or "kendra" (BPHS 28.3). The Moon's is the same in both. */
  ishtaKashtaSunMoon?: "kendra" | "shad-bala";
  /**
   * Planetary wars decided elsewhere (for example on the prime vertical, `getPrimeVerticalConditions`):
   * when given they replace the ecliptic detection. Each moves the difference of the two Shad Bala
   * totals (the other five balas) from the loser to the winner.
   */
  wars?: readonly { winner: Graha; loser: Graha }[];
  /** Winner of a war without Venus: "dimmer" (default, needs `facts.magnitudes`), "brighter" or "north" (see `WAR_WINNER_RULES`). Without magnitudes the northern declination decides. */
  yuddhaWinner?: WarWinnerRule;
}

/**
 * Ishta and Kashta phala from uchcha and cheshta bala (virupas, 0..60).
 * "average" (BPHS 28.6): Ishta = (u + c) / 2, Kashta = 60 - Ishta.
 * "geometric": Ishta = sqrt(u x c), Kashta = sqrt((60 - u)(60 - c)).
 */
export function calculateIshtaKashta(uchcha: number, cheshta: number, formula: IshtaKashtaFormula = "average"): { ishta: number; kashta: number } {
  if (!Number.isFinite(uchcha) || !Number.isFinite(cheshta)) throw new Error("uchcha and cheshta must be finite");
  const u = Math.min(60, Math.max(0, uchcha));
  const c = Math.min(60, Math.max(0, cheshta));
  if (formula === "geometric") return { ishta: Math.sqrt(u * c), kashta: Math.sqrt((60 - u) * (60 - c)) };
  if (formula !== "average") throw new Error('ishtaKashta must be "average" or "geometric"');
  const ishta = (u + c) / 2;
  return { ishta, kashta: 60 - ishta };
}

export interface SthanaBala {
  uchcha: number;
  saptavargaja: number;
  /** Virupas from each of the seven vargas. */
  saptavargajaByVarga: Record<string, number>;
  ojayugma: number;
  kendradi: number;
  drekkana: number;
  total: number;
}

export interface KalaBala {
  nathonnatha: number;
  paksha: number;
  tribhaga: number;
  abda: number;
  masa: number;
  vara: number;
  hora: number;
  ayana: number;
  yuddha: number;
  total: number;
}

export interface PlanetShadBala {
  planet: Graha;
  sthana: SthanaBala;
  dig: number;
  kala: KalaBala;
  cheshta: number;
  naisargika: number;
  drik: number;
  /** Sum of the six, virupas. */
  total: number;
  rupas: number;
  required: number;
  /** total / required. */
  ratio: number;
  meetsRequired: boolean;
  /** Ishta (benefic) phala, virupas 0..60 (BPHS ch. 28). */
  ishta: number;
  /** Kashta (malefic) phala, virupas 0..60. */
  kashta: number;
  /** The uchcha and cheshta values Ishta and Kashta were computed from. */
  ishtaKashtaInputs: { uchcha: number; cheshta: number };
}

export interface ShadBalaResult {
  planets: Record<Graha, PlanetShadBala>;
  /** Planetary wars: winner, loser, and the strength moved. */
  wars: { winner: Graha; loser: Graha; amount: number }[];
  /** The lords that received abda, masa, vara and hora bala. */
  lords: { year: Graha; month: Graha; weekday: Graha; hora: Graha };
  /** The day the vara and hora lords were read from, and its opening sunrise. */
  vara: { basis: ShadBalaVaraBasis; sunrise: Date; weekday: number };
  /** The D2 rule and the Mercury rule that were applied (defaults resolved). */
  d2: D2Variant;
  mercury: ShadBalaMercuryRule;
  houses: ShadBalaHouses;
  drekkana: DrekkanaOrder;
  exceptions: boolean;
  ishtaKashta: { formula: IshtaKashtaFormula; sunMoon: "kendra" | "shad-bala" };
  method: typeof SHAD_BALA_METHOD;
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

type SthanaRules = Pick<ShadBalaResult, "d2" | "houses" | "drekkana" | "exceptions">;

/** Prime vertical position; `calculateShadBala` checks that `facts.primeVertical` is there. */
const onPrimeVertical = (planet: Graha, facts: ShadBalaFacts) => normalizeDegrees(facts.primeVertical![planet]);

const TAURUS = 1;
const VIRGO = 5;
const PISCES = 11;

/**
 * The cells of the default saptavargaja table that differ from the uniform rule (`undefined` elsewhere).
 * They are taken as the table has them: no verse gives them, so `exceptions: false` drops them all.
 */
function saptavargajaException(planet: Graha, division: VargaDivision, sign: number, degree: number, d1Signs: Record<Graha, number>): number | undefined {
  const { mulatrikona, own, neutral } = SAPTAVARGAJA_VALUES;
  // The Moon in Taurus: the whole sign counts as mulatrikona, not only from 3 degrees.
  if (planet === "moon" && sign === TAURUS) return mulatrikona;
  // Mercury in Virgo: 45 up to 15 degrees; 15 to 20 is empty in the D1, 20 to 30 in the other six vargas.
  if (planet === "mercury" && sign === VIRGO) {
    if (degree < 15) return mulatrikona;
    if (degree < 20) return division === 1 ? 0 : mulatrikona;
    return division === 1 ? own : 0;
  }
  // Venus in Pisces: Jupiter is read as a natural enemy.
  if (planet === "venus" && sign === PISCES) return SAPTAVARGAJA_VALUES[combineRelationships("enemy", getTemporalRelationship(d1Signs.venus, d1Signs.jupiter))];
  // The Sun in the D1 is neutral while Venus is in Scorpio, Sagittarius or Capricorn.
  if (planet === "sun" && division === 1 && d1Signs.venus >= 7 && d1Signs.venus <= 9) return neutral;
  return undefined;
}

function saptavargajaValue(planet: Graha, division: VargaDivision, sign: number, degree: number, d1Signs: Record<Graha, number>, exceptions: boolean): number {
  const exception = exceptions ? saptavargajaException(planet, division, sign, degree, d1Signs) : undefined;
  if (exception !== undefined) return exception;
  if (isInMulatrikona(planet, sign * 30 + degree)) return SAPTAVARGAJA_VALUES.mulatrikona;
  if (isOwnSign(planet, sign)) return SAPTAVARGAJA_VALUES.own;
  const lord = SIGN_LORDS[sign];
  return SAPTAVARGAJA_VALUES[combineRelationships(getNaturalRelationship(planet, lord), getTemporalRelationship(d1Signs[planet], d1Signs[lord]))];
}

function sthanaBala(planet: Graha, facts: ShadBalaFacts, d1Signs: Record<Graha, number>, rules: SthanaRules): SthanaBala {
  const lon = normalizeDegrees(facts.longitudes[planet]);
  const uchcha = arc(lon, DEBILITATION_POINT[planet]) / 3;

  const saptavargajaByVarga: Record<string, number> = {};
  for (const division of SAPTAVARGA) {
    const sign = getVarga(lon, division, { d2: rules.d2 }).signIndex;
    const value = saptavargajaValue(planet, division, sign, (lon * division) % 30, d1Signs, rules.exceptions);
    saptavargajaByVarga[`D${division}`] = value;
  }
  const saptavargaja = Object.values(saptavargajaByVarga).reduce((a, b) => a + b, 0);

  const prefersEven = planet === "moon" || planet === "venus";
  const isOdd = (signIndex: number) => signIndex % 2 === 0;
  const ojayugma =
    (isOdd(signOf(lon)) !== prefersEven ? 15 : 0) + (isOdd(getVarga(lon, 9).signIndex) !== prefersEven ? 15 : 0);

  const house =
    rules.houses === "prime-vertical"
      ? (Math.floor(onPrimeVertical(planet, facts) / 30 + 0.5) % 12) + 1
      : ((signOf(lon) - signOf(facts.ascendant) + 12) % 12) + 1;
  const kendradi = [1, 4, 7, 10].includes(house) ? 60 : [2, 5, 8, 11].includes(house) ? 30 : 15;

  const decanate = Math.min(2, Math.floor((lon - signOf(lon) * 30) / 10));
  const drekkana = decanate === DREKKANA_ORDERS[rules.drekkana][PLANET_GENDER[planet]] ? 15 : 0;

  return { uchcha, saptavargaja, saptavargajaByVarga, ojayugma, kendradi, drekkana, total: uchcha + saptavargaja + ojayugma + kendradi + drekkana };
}

function digBala(planet: Graha, facts: ShadBalaFacts, houses: ShadBalaHouses): number {
  if (houses === "prime-vertical") return arc(onPrimeVertical(planet, facts), PRIME_VERTICAL_ANGLE[DIG_BALA_ZERO[planet]]) / 3;
  const angles: Record<Angle, number> = {
    ascendant: facts.ascendant,
    descendant: facts.ascendant + 180,
    midheaven: facts.midheaven,
    imumCoeli: facts.midheaven + 180,
  };
  return arc(facts.longitudes[planet], angles[DIG_BALA_ZERO[planet]]) / 3;
}

/** Mean heliocentric longitudes (Earth's + 180 for the Sun), Meeus table 31.A, mean equinox of date. */
export function meanLongitudes(julianDayUt: number): Record<"sun" | "mercury" | "venus" | "mars" | "jupiter" | "saturn", number> {
  const t = (julianDayUt - JD_J2000) / JULIAN_CENTURY_DAYS;
  const m = (a: number, b: number, c: number) => normalizeDegrees(a + b * t + c * t * t);
  return {
    mercury: m(252.250906, 149474.0722491, 0.0003035),
    venus: m(181.979801, 58519.2130302, 0.00031014),
    sun: m(100.466457 + 180, 36000.7698278, 0.00030322),
    mars: m(355.433, 19141.6964471, 0.00031052),
    jupiter: m(34.351519, 3036.3027748, 0.0002233),
    saturn: m(50.077444, 1223.5110686, 0.00051908),
  };
}

/**
 * Cheshta kendra (0..180): sighrocca - (madhya + sphuta) / 2, the average taken along the
 * shorter arc between the mean and true longitudes (never more than about 50 degrees apart).
 */
export function getCheshtaKendra(sighrocca: number, madhya: number, sphuta: number): number {
  return arc(sighrocca, madhya + signedAngleBetween(sphuta, madhya) / 2);
}

/** Tropical sighrocca of Mercury or Venus from the 1900 table (see `SHAD_BALA_METHOD.cheshta`). */
export function getInferiorSighrocca(planet: "mercury" | "venus", julianDayUt: number): number {
  const { start, daily, correction, yearly } = SIGHROCCA_TABLE[planet];
  const days = julianDayUt - SIGHROCCA_EPOCH_JD;
  return normalizeDegrees(start + daily * days + correction + (yearly * days) / 365.25 + SIGHROCCA_ZODIAC_OFFSET);
}

/**
 * Cheshta kendra from half the sum of the mean and true longitudes. The plain half-sum is 180 degrees off
 * when the two stand on either side of 0 Aries; the default corrects it only with one in Pisces and the
 * other in Aries.
 */
function kendraOf(sighrocca: number, madhya: number, sphuta: number, exceptions: boolean): number {
  const kendra = getCheshtaKendra(sighrocca, madhya, sphuta);
  const [low, high] = [signOf(madhya), signOf(sphuta)].sort((a, b) => a - b);
  const acrossAries = Math.abs(normalizeDegrees(madhya) - normalizeDegrees(sphuta)) > 180;
  return exceptions && acrossAries && !(low === 0 && high === PISCES) ? 180 - kendra : kendra;
}

function cheshtaKendra(planet: "mars" | "mercury" | "jupiter" | "venus" | "saturn", facts: ShadBalaFacts, exceptions: boolean): number {
  const mean = meanLongitudes(facts.julianDayUt);
  const trueLongitude = facts.tropicalLongitudes[planet];
  if (planet === "mercury" || planet === "venus") return kendraOf(getInferiorSighrocca(planet, facts.julianDayUt), mean.sun, trueLongitude, exceptions);
  return kendraOf(mean.sun, mean[planet], trueLongitude, exceptions);
}

const isBenefic = (planet: Graha, facts: ShadBalaFacts, mercury: ShadBalaMercuryRule) =>
  mercury === "benefic"
    ? planet === "mercury" || isNaturalBenefic(planet, { longitudes: facts.longitudes })
    : isNaturalBenefic(planet, { longitudes: { ...facts.longitudes, ...(facts.nodes ?? {}) }, mercury });

function ayanaBala(planet: Graha, facts: ShadBalaFacts): number {
  const longitude = normalizeDegrees(facts.tropicalLongitudes[planet]);
  const half = longitude % 180;
  const bhuja = half > 90 ? 180 - half : half;
  const gain = AYANA_KHANDAS.reduce((sum, khanda, i) => sum + (khanda * Math.min(30, Math.max(0, bhuja - 30 * i))) / 30, 0);
  const north = longitude < 180;
  const adds = planet === "mercury" || (planet === "moon" || planet === "saturn" ? !north : north);
  return (90 + (adds ? gain : -gain)) / 3;
}

function pakshaBase(facts: ShadBalaFacts): number {
  return arc(facts.longitudes.moon, facts.longitudes.sun) / 3;
}

/** Weekday code 1 = Sunday ... 0 = Saturday. */
const lordOfCode = (code: number): Graha => WEEKDAY_LORDS[(((code - 1) % 7) + 7) % 7];

/** Year and month lords from the days past since Creation on a civil day (JDN). */
export function getAbdaMasaLords(jdn: number): { year: Graha; month: Graha; ahargana: number } {
  const ahargana = CREATION_AHARGANA_1860 + (jdn - JDN_1860_01_01);
  return {
    year: lordOfCode(Math.floor(ahargana / 360) * 3 + 1),
    month: lordOfCode(Math.floor(ahargana / 30) * 2 + 1),
    ahargana,
  };
}

function kalaLords(facts: ShadBalaFacts, date: Date, basis: ShadBalaVaraBasis) {
  const yamakoti = basis === "yamakoti" ? facts.yamakoti : undefined;
  if (basis === "yamakoti" && !yamakoti) throw new Error('varaBasis "yamakoti" needs facts.yamakoti (the Yamakoti vara of the moment)');
  const sunrise = yamakoti ? yamakoti.sunrise : facts.sunrise;
  const geoLongitude = yamakoti ? YAMAKOTI.longitude : facts.geoLongitude;
  // Civil day of the vara's sunrise, by local mean time of the place (or of Yamakoti).
  const jdn = Math.floor(sunrise.getTime() / 86_400_000 + 2440587.5 + 0.5 + geoLongitude / 360);
  const { year, month } = getAbdaMasaLords(jdn);
  const weekdayIndex = yamakoti ? yamakoti.weekday : facts.weekday;
  const weekday = WEEKDAY_LORDS[weekdayIndex];
  let horaIndex: number;
  if (yamakoti) {
    // 24 equal parts of the Yamakoti day, with the boundaries the hora module uses.
    const t = date.getTime();
    horaIndex = 0;
    while (horaIndex < 23 && varaBoundary(yamakoti, horaIndex + 1, 24).getTime() <= t) horaIndex++;
  } else {
    horaIndex = Math.max(0, Math.floor((date.getTime() - sunrise.getTime()) / 3_600_000));
  }
  const hora = CHALDEAN[(CHALDEAN.indexOf(weekday) + horaIndex) % 7];
  return { lords: { year, month, weekday, hora }, vara: { basis, sunrise, weekday: weekdayIndex } };
}

/** 0 at true midnight, 60 at true noon, in proportion to the time between the two that hold the moment. */
function nathonnathaOfDay(facts: ShadBalaFacts, t: number): number {
  const HALF_DAY = 43_200_000;
  const middle = (a: Date, b: Date) => (a.getTime() + b.getTime()) / 2;
  const share = (from: number, to: number) => (60 * (t - from)) / (to - from);
  const noon = middle(facts.sunrise, facts.sunset);
  const midnight = middle(facts.sunset, facts.nextSunrise);
  if (t < noon) return share(facts.previousSunset ? middle(facts.previousSunset, facts.sunrise) : noon - HALF_DAY, noon);
  if (t < midnight) return 60 - share(noon, midnight);
  return share(midnight, facts.nextSunset ? middle(facts.nextSunrise, facts.nextSunset) : midnight + HALF_DAY);
}

function kalaBala(planet: Graha, facts: ShadBalaFacts, date: Date, lords: ReturnType<typeof kalaLords>["lords"], mercury: ShadBalaMercuryRule): Omit<KalaBala, "yuddha" | "total"> {
  const t = date.getTime();
  const sunrise = facts.sunrise.getTime();
  const sunset = facts.sunset.getTime();
  const next = facts.nextSunrise.getTime();
  const day = nathonnathaOfDay(facts, t);
  const nathonnatha = planet === "mercury" ? 60 : planet === "sun" || planet === "jupiter" || planet === "venus" ? day : 60 - day;

  const base = pakshaBase(facts);
  const paksha = planet === "moon" || isBenefic(planet, facts, mercury) ? base : 60 - base;

  const isDay = t < sunset;
  const third = isDay
    ? Math.min(2, Math.floor((3 * (t - sunrise)) / (sunset - sunrise)))
    : Math.min(2, Math.floor((3 * (t - sunset)) / (next - sunset)));
  const tribhagaLord: Graha = isDay ? (["mercury", "sun", "saturn"] as const)[third] : (["moon", "venus", "mars"] as const)[third];
  const tribhaga = planet === "jupiter" || planet === tribhagaLord ? 60 : 0;

  const ayana = ayanaBala(planet, facts);
  return {
    nathonnatha,
    paksha,
    tribhaga,
    abda: lords.year === planet ? 15 : 0,
    masa: lords.month === planet ? 30 : 0,
    vara: lords.weekday === planet ? 45 : 0,
    hora: lords.hora === planet ? 60 : 0,
    ayana,
  };
}

/**
 * Shad Bala of the seven planets from chart facts (no ephemeris call).
 */
export function calculateShadBala(
  facts: ShadBalaFacts,
  date: Date = jdToDateLocal(facts.julianDayUt),
  options: ShadBalaCalculationOptions = {}
): ShadBalaResult {
  for (const g of GRAHAS) {
    if (!Number.isFinite(facts.longitudes[g]) || !Number.isFinite(facts.tropicalLongitudes[g])) {
      throw new Error(`Missing longitude for ${g}`);
    }
  }
  const varaBasis = options.varaBasis ?? "yamakoti";
  const d2 = options.d2 ?? "opposite";
  if (!D2_VARIANTS.includes(d2)) throw new Error("d2 must be opposite or parasari");
  const mercury = options.mercury ?? "benefic";
  if (mercury !== "benefic" && !MERCURY_RULES.includes(mercury)) throw new Error('mercury must be "benefic", "majority" or "bphs"');
  const houses = options.houses ?? "prime-vertical";
  if (houses !== "prime-vertical" && houses !== "ecliptic") throw new Error('houses must be "prime-vertical" or "ecliptic"');
  if (houses === "prime-vertical" && !facts.primeVertical) throw new Error('houses "prime-vertical" needs facts.primeVertical (the planets on the prime vertical)');
  const drekkana = options.drekkana ?? "male-neuter-female";
  if (drekkana !== "male-neuter-female" && drekkana !== "male-female-neuter") throw new Error('drekkana must be "male-neuter-female" or "male-female-neuter"');
  const exceptions = options.exceptions ?? true;
  if (varaBasis !== "local" && varaBasis !== "yamakoti") throw new Error('varaBasis must be "local" or "yamakoti"');
  const formula = options.ishtaKashta ?? "average";
  if (formula !== "average" && formula !== "geometric") throw new Error('ishtaKashta must be "average" or "geometric"');
  const sunMoon = options.ishtaKashtaSunMoon ?? "shad-bala";
  if (sunMoon !== "kendra" && sunMoon !== "shad-bala") throw new Error('ishtaKashtaSunMoon must be "kendra" or "shad-bala"');
  const d1Signs = Object.fromEntries(GRAHAS.map((g) => [g, signOf(facts.longitudes[g])])) as Record<Graha, number>;
  const { lords, vara } = kalaLords(facts, date, varaBasis);

  const partial = {} as Record<Graha, { sthana: SthanaBala; dig: number; kala: Omit<KalaBala, "yuddha" | "total"> }>;
  for (const g of GRAHAS) partial[g] = { sthana: sthanaBala(g, facts, d1Signs, { d2, houses, drekkana, exceptions }), dig: digBala(g, facts, houses), kala: kalaBala(g, facts, date, lords, mercury) };
  const kalaSum = (k: Omit<KalaBala, "yuddha" | "total">) => k.nathonnatha + k.paksha + k.tribhaga + k.abda + k.masa + k.vara + k.hora + k.ayana;

  // The five balas other than yuddha.
  const rest = {} as Record<Graha, { cheshta: number; naisargika: number; drik: number }>;
  for (const g of GRAHAS) {
    let cheshta: number;
    if (g === "sun") cheshta = ayanaBala("sun", facts);
    else if (g === "moon") cheshta = pakshaBase(facts);
    else cheshta = cheshtaKendra(g, facts, exceptions) / 3;

    let drik = 0;
    for (const other of GRAHAS) {
      if (other === g) continue;
      const value = getSputaDrishti(facts.longitudes[other], facts.longitudes[g], other).value;
      if (other === "mercury" || other === "jupiter") drik += value;
      else drik += (isBenefic(other, facts, mercury) ? value : -value) / 4;
    }
    rest[g] = { cheshta, naisargika: NAISARGIKA_BALA[g], drik };
  }
  const subtotal = (g: Graha) =>
    partial[g].sthana.total + partial[g].dig + kalaSum(partial[g].kala) + rest[g].cheshta + rest[g].naisargika + rest[g].drik;

  // Yuddha: planetary war among Mars..Saturn within one degree (winner by `decidePlanetaryWar`).
  const yuddha = Object.fromEntries(GRAHAS.map((g) => [g, 0])) as Record<Graha, number>;
  const wars: ShadBalaResult["wars"] = [];
  const warriors: Graha[] = ["mars", "mercury", "jupiter", "venus", "saturn"];
  const pairs: { winner: Graha; loser: Graha }[] = [];
  if (options.wars) {
    for (const w of options.wars) {
      if (!warriors.includes(w.winner) || !warriors.includes(w.loser) || w.winner === w.loser) {
        throw new Error("A planetary war is fought by two different planets among Mars, Mercury, Jupiter, Venus and Saturn");
      }
      pairs.push({ winner: w.winner, loser: w.loser });
    }
  } else {
    for (let i = 0; i < warriors.length; i++) {
      for (let j = i + 1; j < warriors.length; j++) {
        const a = warriors[i] as StarPlanet;
        const b = warriors[j] as StarPlanet;
        if (arc(facts.longitudes[a], facts.longitudes[b]) >= 1) continue;
        if (!facts.declinations && a !== "venus" && b !== "venus") throw new Error(`Planetary war between ${a} and ${b} needs the planets' declinations`);
        const { winner, loser } = decidePlanetaryWar(a, b, facts.declinations ?? {}, facts.magnitudes, options.yuddhaWinner);
        pairs.push({ winner, loser });
      }
    }
  }
  for (const { winner, loser } of pairs) {
    const amount = Math.abs(subtotal(winner) - subtotal(loser));
    yuddha[winner] += amount;
    yuddha[loser] -= amount;
    wars.push({ winner, loser, amount });
  }

  const planets = {} as Record<Graha, PlanetShadBala>;
  for (const g of GRAHAS) {
    const { sthana, dig, kala: k } = partial[g];
    const kala: KalaBala = { ...k, yuddha: yuddha[g], total: kalaSum(k) + yuddha[g] };
    const { cheshta, naisargika, drik } = rest[g];
    const total = sthana.total + dig + kala.total + cheshta + naisargika + drik;
    const required = SHAD_BALA_REQUIRED[g];
    // "kendra" (BPHS 28.3): the Sun's cheshta kendra is the tropical Sun + 3 signs.
    const ishtaCheshta = sunMoon === "kendra" && g === "sun" ? arc(facts.tropicalLongitudes.sun + 90, 0) / 3 : cheshta;
    const { ishta, kashta } = calculateIshtaKashta(sthana.uchcha, ishtaCheshta, formula);
    planets[g] = {
      planet: g, sthana, dig, kala, cheshta, naisargika, drik,
      total, rupas: total / 60, required, ratio: total / required, meetsRequired: total >= required,
      ishta, kashta, ishtaKashtaInputs: { uchcha: sthana.uchcha, cheshta: ishtaCheshta },
    };
  }
  return { planets, wars, lords, vara, d2, mercury, houses, drekkana, exceptions, ishtaKashta: { formula, sunMoon }, method: SHAD_BALA_METHOD };
}

function jdToDateLocal(jd: number): Date {
  return new Date((jd - 2440587.5) * 86_400_000);
}

// ---------------------------------------------------------------------------
// Ephemeris wrapper
// ---------------------------------------------------------------------------

export type ShadBalaFrame = "tropical" | "lahiri";

export interface ShadBalaOptions extends EphemerisCheckOptions {
  /** UT instant. */
  date: Date;
  latitude: number;
  longitude: number;
  /** Frame for signs, vargas and houses. Default "tropical". */
  frame?: ShadBalaFrame;
  node?: NodeConvention;
  ephemeris?: JyotishEphemeris;
  /** Sunrise used for the vara, hora and tribhaga. Default Hindu rising (disc centre, no refraction). */
  sunriseDefinition?: "upper-limb-with-refraction" | "disc-centre-without-refraction";
  /** Day for vara and hora bala: "yamakoti" (default, one sunrise for the whole Earth) or "local". */
  varaBasis?: ShadBalaVaraBasis;
  /** D2 of the saptavargaja: "opposite" (default) or "parasari". */
  d2?: D2Variant;
  /** Mercury's side for its paksha bala: "benefic" (default), "majority" or "bphs". */
  mercury?: ShadBalaMercuryRule;
  /** Houses of dig and kendradi bala: "prime-vertical" (default) or "ecliptic". */
  houses?: ShadBalaHouses;
  /** Decanates of the drekkana bala: "male-neuter-female" (default) or "male-female-neuter". */
  drekkana?: DrekkanaOrder;
  /** Keep the exceptions of the default tables (default true); false reads every planet by the same rule. */
  exceptions?: boolean;
  /** Ishta/Kashta formula. Default "average" (BPHS 28.6). */
  ishtaKashta?: IshtaKashtaFormula;
  /** The Sun's cheshta for Ishta/Kashta: "shad-bala" (default) or "kendra" (BPHS 28.3). */
  ishtaKashtaSunMoon?: "kendra" | "shad-bala";
  /**
   * Planetary war: "prime-vertical" (default: within 1 degree of apparent longitude from the place, the
   * Campanus house position) or "ecliptic" (within 1 degree of longitude).
   */
  yuddha?: "ecliptic" | "prime-vertical";
  /** Winner of a war without Venus: "dimmer" (default), "brighter" or "north" (see `WAR_WINNER_RULES`). */
  yuddhaWinner?: WarWinnerRule;
  /** With yuddha "prime-vertical": the same as `yuddhaWinner: "brighter"`. Default false. */
  yuddhaBrightness?: boolean;
}

export interface ShadBalaChart extends ShadBalaResult {
  frame: ShadBalaFrame;
  facts: ShadBalaFacts;
  ephemerisUsage: EphemerisUsage;
}

/** The pure-calculation options carried by `ShadBalaOptions`. */
export function shadBalaCalculationOptions(options: ShadBalaOptions): ShadBalaCalculationOptions {
  const yuddha = options.yuddha ?? "prime-vertical";
  if (yuddha !== "ecliptic" && yuddha !== "prime-vertical") throw new TimelineError("INVALID_INPUT", 'yuddha must be "ecliptic" or "prime-vertical".');
  const wars =
    yuddha === "prime-vertical"
      ? getPrimeVerticalFacts(julianDayOf(options.date), options.latitude, options.longitude, options.ephemeris ?? "swiss", undefined, { brightness: options.yuddhaBrightness, warWinner: options.yuddhaWinner }).conditions.wars
      : undefined;
  return {
    varaBasis: options.varaBasis,
    d2: options.d2,
    mercury: options.mercury,
    houses: options.houses,
    drekkana: options.drekkana,
    exceptions: options.exceptions,
    ishtaKashta: options.ishtaKashta,
    ishtaKashtaSunMoon: options.ishtaKashtaSunMoon,
    yuddhaWinner: options.yuddhaWinner,
    ...(wars ? { wars: wars.map((w) => ({ winner: w.winner, loser: w.loser })) } : {}),
  };
}

/** Chart facts for Shad Bala at a moment and place. Requires Swiss Ephemeris. */
export function getShadBalaFacts(options: ShadBalaOptions): { facts: ShadBalaFacts; ephemerisUsage: EphemerisUsage } {
  const frame = options.frame ?? "tropical";
  if (frame !== "tropical" && frame !== "lahiri") throw new TimelineError("INVALID_INPUT", 'frame must be "tropical" or "lahiri".');
  const ephemeris = options.ephemeris ?? "swiss";
  const jd = julianDayOf(options.date);
  const tracker = new EphemerisTracker(ephemeris, options.strictEphemeris);
  const bodies = calculateGeocentricBodies(jd, ephemeris, tracker);
  const shift = frame === "lahiri" ? calculateLahiriAyanamsa(jd, ephemeris, tracker) : 0;
  const tropicalLongitudes = Object.fromEntries(GRAHAS.map((g) => [g, bodies.planets[g].longitude])) as Record<Graha, number>;
  const longitudes = Object.fromEntries(GRAHAS.map((g) => [g, normalizeDegrees(tropicalLongitudes[g] - shift)])) as Record<Graha, number>;
  const rahu = normalizeDegrees(((options.node ?? DEFAULT_NODE_CONVENTION) === "true" ? bodies.trueNode : bodies.meanNode).longitude - shift);
  const houses = calculateHousesAtJulianDay(jd, options.latitude, options.longitude, HouseSystem.EQUAL);
  const hoursAt = (time: number) =>
    getPlanetaryHours({
      date: new Date(time),
      latitude: options.latitude,
      longitude: options.longitude,
      sunriseDefinition: options.sunriseDefinition ?? "disc-centre-without-refraction",
    });
  const hours = hoursAt(options.date.getTime());
  if (!hours.available) {
    throw new TimelineError("INVALID_INPUT", "Shad Bala needs a sunrise and a sunset; the Sun does not rise or set at this place around this date.");
  }
  const place = getPrimeVerticalFacts(jd, options.latitude, options.longitude, ephemeris);
  const before = hoursAt(hours.sunrise.getTime() - 60_000);
  const after = hoursAt(hours.nextSunrise.getTime() + 60_000);
  const varaBasis = options.varaBasis ?? "yamakoti";
  if (varaBasis !== "local" && varaBasis !== "yamakoti") throw new TimelineError("INVALID_INPUT", 'varaBasis must be "local" or "yamakoti".');
  let yamakoti: ShadBalaFacts["yamakoti"];
  if (varaBasis === "yamakoti") {
    const v = getYamakotiVara(options.date);
    yamakoti = { sunrise: v.sunrise, nextSunrise: v.nextSunrise, weekday: v.weekday };
  }
  return {
    facts: {
      julianDayUt: jd,
      longitudes,
      tropicalLongitudes,
      declinations: Object.fromEntries(GRAHAS.map((g) => [g, bodies.planets[g].declination])) as Record<Graha, number>,
      nodes: { rahu, ketu: normalizeDegrees(rahu + 180) },
      ascendant: normalizeDegrees(tropicalAscendant(jd, options.latitude, options.longitude) - shift),
      midheaven: normalizeDegrees(houses.mc - shift),
      obliquity: trueObliquity(jd, ephemeris, tracker),
      sunrise: hours.sunrise,
      sunset: hours.sunset,
      nextSunrise: hours.nextSunrise,
      ...(before.available ? { previousSunset: before.sunset } : {}),
      ...(after.available ? { nextSunset: after.sunset } : {}),
      primeVertical: place.primeVertical,
      magnitudes: place.magnitudes,
      weekday: hours.weekday,
      geoLongitude: options.longitude,
      ...(yamakoti ? { yamakoti } : {}),
    },
    ephemerisUsage: tracker.usage(),
  };
}

/**
 * Shad Bala at a moment and place. Requires Swiss Ephemeris.
 *
 * ```ts
 * const sb = getShadBala({ date, latitude: 48.856, longitude: 2.352 });
 * sb.planets.sun.total; // virupas
 * ```
 */
export function getShadBala(options: ShadBalaOptions): ShadBalaChart {
  const { facts, ephemerisUsage } = getShadBalaFacts(options);
  return { ...calculateShadBala(facts, options.date, shadBalaCalculationOptions(options)), frame: options.frame ?? "tropical", facts, ephemerisUsage };
}
