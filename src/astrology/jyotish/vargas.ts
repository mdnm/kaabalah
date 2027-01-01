/**
 * Parashari divisional charts (vargas), rules of Brihat Parashara Hora Shastra.
 *
 * Pure arithmetic on an ecliptic longitude in whatever frame the caller chose
 * (tropical by default in the helpers that take a chart; this module never
 * converts frames and calls no ephemeris). Sign indices: 0 = Aries ... 11 = Pisces.
 * "Odd" sign means Aries, Gemini, ... (even index); "even" sign means Taurus, Cancer, ...
 */

import { normalizeDegrees } from "./frames";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import { GRAHAS, type Graha } from "./relationships";

export const SUPPORTED_VARGAS = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60] as const;
export type VargaDivision = (typeof SUPPORTED_VARGAS)[number];

export const VARGA_NAMES: Readonly<Record<VargaDivision, string>> = {
  1: "Rasi",
  2: "Hora",
  3: "Drekkana",
  4: "Chaturthamsa",
  7: "Saptamsa",
  9: "Navamsa",
  10: "Dasamsa",
  12: "Dwadasamsa",
  16: "Shodasamsa",
  20: "Vimsamsa",
  24: "Chaturvimsamsa",
  27: "Bhamsa",
  30: "Trimsamsa",
  40: "Khavedamsa",
  45: "Akshavedamsa",
  60: "Shashtiamsa",
};

export interface VargaPlacement {
  division: VargaDivision;
  sign: SignName;
  /** 0 = Aries ... 11 = Pisces. */
  signIndex: number;
  /** Position inside the varga sign, scaled back to [0, 30). */
  degree: number;
}

export interface VargaHousePlacement extends VargaPlacement {
  /** Whole-sign house 1..12 counted from the varga lagna; only when a lagna was given. */
  house?: number;
  /** D9 only: the point holds the same sign in the D1 and the D9 (see `isVargottama`). */
  vargottama?: boolean;
}

const EPS = 1e-9;
const mod12 = (n: number) => ((n % 12) + 12) % 12;
const isOddSign = (s: number) => s % 2 === 0;
/** 0 movable (Aries, Cancer, Libra, Capricorn), 1 fixed, 2 dual. */
const modality = (s: number) => s % 3;
/** 0 fire, 1 earth, 2 air, 3 water. */
const element = (s: number) => s % 4;

// Start sign (index) of the count, per rule. Aries 0, Cancer 3, Leo 4, Libra 6, Scorpio 7, Sagittarius 8, Capricorn 9.
/** D9: fire signs start from Aries, earth from Capricorn, air from Libra, water from Cancer. */
const NAVAMSA_START_BY_ELEMENT = [0, 9, 6, 3] as const;
/** D27: fire from Aries, earth from Cancer, air from Libra, water from Capricorn. */
const BHAMSA_START_BY_ELEMENT = [0, 3, 6, 9] as const;
/** D16: movable from Aries, fixed from Leo, dual from Sagittarius. */
const SHODASAMSA_START_BY_MODALITY = [0, 4, 8] as const;
/** D20: movable from Aries, fixed from Sagittarius, dual from Leo. */
const VIMSAMSA_START_BY_MODALITY = [0, 8, 4] as const;
/** D45: movable from Aries, fixed from Leo, dual from Sagittarius. */
const AKSHAVEDAMSA_START_BY_MODALITY = [0, 4, 8] as const;

/**
 * D30 Trimsamsa (unequal): [upper bound in degrees, sign index]. Odd signs: Mars (Aries) 5,
 * Saturn (Aquarius) 5, Jupiter (Sagittarius) 8, Mercury (Gemini) 7, Venus (Libra) 5.
 * Even signs, reversed: Venus (Taurus) 5, Mercury (Virgo) 7, Jupiter (Pisces) 8, Saturn (Capricorn) 5, Mars (Scorpio) 5.
 */
const TRIMSAMSA_ODD: ReadonlyArray<readonly [number, number]> = [[5, 0], [10, 10], [18, 8], [25, 2], [30, 6]];
const TRIMSAMSA_EVEN: ReadonlyArray<readonly [number, number]> = [[5, 1], [12, 5], [20, 11], [25, 9], [30, 7]];

/** D2 variants. `opposite` (the sign itself, then its 7th) is the default; `parasari` is the Sun's and Moon's hora signs. */
export const D2_VARIANTS = ["opposite", "parasari"] as const;
export type D2Variant = (typeof D2_VARIANTS)[number];
/** D10 variants. `reverse-even` is the default; `standard` counts forward in every sign. */
export const D10_VARIANTS = ["standard", "reverse-even", "parivritti"] as const;
export type D10Variant = (typeof D10_VARIANTS)[number];
/** D24 variants. `reverse-even` is the default; `standard` counts forward in every sign. */
export const D24_VARIANTS = ["standard", "reverse-even"] as const;
export type D24Variant = (typeof D24_VARIANTS)[number];
/** D30 variants. `equal` (30 equal parts) is the default; `parasari` is the unequal trimsamsa of the five planets. */
export const D30_VARIANTS = ["parasari", "equal"] as const;
export type D30Variant = (typeof D30_VARIANTS)[number];

/** The variant used for each division when none is given. */
export const DEFAULT_VARGA_VARIANTS = Object.freeze({
  d2: "opposite", d10: "reverse-even", d24: "reverse-even", d30: "equal",
} as const);

/** Variant rules for the divisions where texts or traditions differ. The defaults are `DEFAULT_VARGA_VARIANTS`. */
export interface VargaOptions {
  /** Default "opposite" (1st half the sign itself, 2nd half its 7th). "parasari" gives Leo and Cancer. */
  d2?: D2Variant;
  /** Default "reverse-even". */
  d10?: D10Variant;
  /** Default "reverse-even". */
  d24?: D24Variant;
  /** Default "equal". */
  d30?: D30Variant;
}

/** The rule behind each variant, with its source. */
export const VARGA_VARIANT_METHOD = Object.freeze({
  d2: Object.freeze({
    opposite:
      "Default: the first half of a sign falls in the sign itself, the second half in its 7th sign (Aries 0-15 Aries, 15-30 Libra), the same for odd and even signs. This follows the parivrtti reading of the hora (the drekkana of BPHS 6.7-8 is also a cyclic count of the sign, its 5th and 9th). Shad Bala's D2 dignity follows it.",
    parasari:
      "Option: odd signs give Leo (Sun's hora) for the first half and Cancer (Moon's hora) for the second, even signs the reverse, the Parasari hora of BPHS 6.6. The Sun and Moon remain the hora lords either way (`getHoraDeity`).",
  }),
  d10: Object.freeze({
    standard:
      "Option: BPHS 6.13-14 (Santhanam): odd signs count ten signs forward from the sign itself, even signs ten signs forward from its 9th. The verse reverses only the order of the presiding deities in even signs.",
    "reverse-even":
      "Default: odd signs as in the standard rule; even signs start from the 9th sign and count backwards (Capricorn: Virgo, Leo, Cancer, Gemini ...). This reads the closing reversal of BPHS 6.13-14 as applying to the signs as well as to the deities.",
    parivritti:
      "Tajika parivritti (cyclic) division: the 120 dasamsas of the zodiac run continuously through the signs from Aries, so part k of sign s falls in sign (10s + k) mod 12 (Aries from Aries, Taurus from Aquarius). No Tajika text was on disk to check it against.",
  }),
  d24: Object.freeze({
    standard:
      "Option: BPHS 6.22-23 (Santhanam): odd signs count forward from Leo, even signs forward from Cancer; only the deities are reversed in even signs. Saravali 3 (Santhanam's notes) counts the same way.",
    "reverse-even":
      "Default: odd signs as in the standard rule; even signs start from Cancer and count backwards (Cancer, Gemini, Taurus ...), reading the reversal of the deities as applying to the signs.",
  }),
  d30: Object.freeze({
    parasari:
      "Option, and the rule wherever the five planetary trimsamsas are meant (their deities, the trimsamsa lord of a woman's chart, the classical Kuja count): BPHS 6.27-28 and Saravali 3.15: unequal portions; odd signs Mars 5, Saturn 5, Jupiter 8, Mercury 7, Venus 5 degrees (signs Aries, Aquarius, Sagittarius, Gemini, Libra), even signs reversed (Taurus, Virgo, Pisces, Capricorn, Scorpio).",
    equal:
      "Default: equal 30-fold division counted continuously from Aries, one sign per degree: sign = floor(longitude) mod 12, so any sign can occur. Saravali 3.15 (Santhanam) gives only the unequal Parasari table, so no classical verse on disk supports this variant; it is the same rule as the modern Kuja D30 in the compatibility module.",
  }),
});

function assertVariant<T extends string>(value: T | undefined, allowed: readonly T[], name: string): void {
  if (value !== undefined && !allowed.includes(value)) {
    throw new Error(`${name} must be one of ${allowed.join(", ")}`);
  }
}

function assertVargaOptions(options: VargaOptions): void {
  assertVariant(options.d2, D2_VARIANTS, "d2");
  assertVariant(options.d10, D10_VARIANTS, "d10");
  assertVariant(options.d24, D24_VARIANTS, "d24");
  assertVariant(options.d30, D30_VARIANTS, "d30");
}

/** Resulting sign index for equal-division varga `n` at part `k` (0-based) of sign `s`. */
function equalVargaSign(division: VargaDivision, s: number, k: number, options: VargaOptions = {}): number {
  const d10 = options.d10 ?? DEFAULT_VARGA_VARIANTS.d10;
  const d24 = options.d24 ?? DEFAULT_VARGA_VARIANTS.d24;
  switch (division) {
    case 1:
      return s; // D1: the sign itself.
    case 2:
      // D2 default: the sign itself, then its 7th. "parasari": odd sign 1st half Leo, 2nd Cancer; even sign reversed.
      if (options.d2 === "parasari") return (k === 0) === isOddSign(s) ? 4 : 3;
      return s + 6 * k;
    case 3:
      return s + 4 * k; // D3: the sign itself, its 5th and its 9th.
    case 4:
      return s + 3 * k; // D4: the sign itself, then its 4th, 7th, 10th.
    case 7:
      return (isOddSign(s) ? s : s + 6) + k; // D7: odd signs from the sign itself, even from its 7th.
    case 9:
      return NAVAMSA_START_BY_ELEMENT[element(s)] + k; // D9: see NAVAMSA_START_BY_ELEMENT.
    case 10:
      if (d10 === "parivritti") return 10 * s + k; // continuous from Aries
      if (d10 === "reverse-even" && !isOddSign(s)) return s + 8 - k; // even: from its 9th, backwards
      return (isOddSign(s) ? s : s + 8) + k; // D10: odd signs from the sign itself, even from its 9th.
    case 12:
      return s + k; // D12: from the sign itself.
    case 16:
      return SHODASAMSA_START_BY_MODALITY[modality(s)] + k;
    case 20:
      return VIMSAMSA_START_BY_MODALITY[modality(s)] + k;
    case 24:
      if (d24 === "reverse-even" && !isOddSign(s)) return 3 - k; // even: from Cancer, backwards
      return (isOddSign(s) ? 4 : 3) + k; // D24: odd signs from Leo, even from Cancer.
    case 30:
      return 6 * s + k; // equal D30 only: 30 parts per sign continue from Aries, so floor(longitude) mod 12.
    case 27:
      return BHAMSA_START_BY_ELEMENT[element(s)] + k;
    case 40:
      return (isOddSign(s) ? 0 : 6) + k; // D40: odd signs from Aries, even from Libra.
    case 45:
      return AKSHAVEDAMSA_START_BY_MODALITY[modality(s)] + k;
    case 60:
      return s + k; // D60: from the sign itself, 0.5 degree each, same count for odd and even signs.
    default:
      throw new Error(`Unreachable division ${division}`);
  }
}

export function isSupportedVarga(division: number): division is VargaDivision {
  return (SUPPORTED_VARGAS as readonly number[]).includes(division);
}

/**
 * Varga placement of an ecliptic longitude (degrees, any frame, any real number). `options`
 * selects the D2, D10, D24 and D30 variants (see `VARGA_VARIANT_METHOD`); without it
 * `DEFAULT_VARGA_VARIANTS` apply.
 */
export function getVarga(longitude: number, division: number, options: VargaOptions = {}): VargaPlacement {
  const { part: _part, ...placement } = getVargaPortion(longitude, division, options);
  return placement;
}

/** @internal Shared geometry for sign and deity lookups. */
export function getVargaPortion(longitude: number, division: number, options: VargaOptions): VargaPlacement & { part: number } {
  if (!Number.isFinite(longitude)) throw new Error("longitude must be finite");
  if (!isSupportedVarga(division)) throw new Error(`Unsupported varga D${division}`);
  assertVargaOptions(options);
  const lon = normalizeDegrees(longitude);
  const s = Math.min(11, Math.floor(lon / 30));
  const d = Math.min(lon - s * 30, 30 - 1e-12);

  let part: number;
  let signIndex: number;
  let degree: number;
  if (division === 30 && (options.d30 ?? DEFAULT_VARGA_VARIANTS.d30) !== "equal") {
    const table = isOddSign(s) ? TRIMSAMSA_ODD : TRIMSAMSA_EVEN;
    let lower = 0;
    let row = table[table.length - 1];
    for (const r of table) {
      if (r === table[table.length - 1] || d < r[0] - EPS) {
        row = r;
        break;
      }
      lower = r[0];
    }
    part = table.indexOf(row) + 1;
    signIndex = row[1];
    degree = ((d - lower) / (row[0] - lower)) * 30; // scaled across the unequal part
  } else {
    const width = 30 / (division === 2 ? 2 : division);
    const parts = division === 2 ? 2 : division;
    const k = Math.min(parts - 1, Math.floor(d / width + EPS));
    part = k + 1;
    signIndex = mod12(equalVargaSign(division, s, k, options));
    degree = ((d - k * width) / width) * 30;
  }
  degree = Math.min(Math.max(degree, 0), 30 - 1e-12);
  return { division, sign: TROPICAL_SIGNS[signIndex], signIndex, degree, part };
}

/**
 * Vargottama: the longitude falls in the same sign in the D1 (rasi) and in the varga, the
 * navamsa (D9) unless another `division` is given. In the D9 this is the first navamsa
 * (0 to 3 deg 20) of a movable sign, the fifth (13 deg 20 to 16 deg 40) of a fixed sign and
 * the ninth (26 deg 40 to 30) of a dual sign.
 *
 * Both signs are read from the one longitude passed in, so the D1 sign is the sign of that
 * longitude in the caller's frame (tropical throughout this library unless the caller
 * converts first); a sidereal longitude gives the sidereal answer.
 */
export function isVargottama(longitude: number, division: number = 9, options: VargaOptions = {}): boolean {
  return getVarga(longitude, 1).signIndex === getVarga(longitude, division, options).signIndex;
}

export interface VargaChart<K extends string = string> {
  division: VargaDivision;
  /** Key of the lagna point used for houses, if one was present. */
  lagnaKey?: string;
  placements: Record<K, VargaHousePlacement>;
}

export interface VargaChartOptions extends VargaOptions {
  /** Key of the lagna in `points`. Default "lagna". */
  lagnaKey?: string;
}

/**
 * Varga placements of a record of longitudes (planets, nodes, lagna). When the lagna key is
 * present, every placement carries its whole-sign house counted from the varga lagna's sign.
 * D9 placements also carry `vargottama`.
 */
export function getVargaChart<K extends string>(
  points: Record<K, number>,
  division: number,
  options: VargaChartOptions = {}
): VargaChart<K> {
  const { lagnaKey: lagnaKeyOption, ...variants } = options;
  const lagnaKey = lagnaKeyOption ?? "lagna";
  const hasLagna = Object.prototype.hasOwnProperty.call(points, lagnaKey);
  const lagnaSign = hasLagna ? getVarga(points[lagnaKey as K], division, variants).signIndex : undefined;
  const placements = {} as Record<K, VargaHousePlacement>;
  for (const key of Object.keys(points) as K[]) {
    const v = getVarga(points[key], division, variants);
    placements[key] = {
      ...v,
      ...(lagnaSign === undefined ? {} : { house: mod12(v.signIndex - lagnaSign) + 1 }),
      ...(v.division === 9 ? { vargottama: isVargottama(points[key]) } : {}),
    };
  }
  return { division: getVarga(0, division).division, ...(hasLagna ? { lagnaKey } : {}), placements };
}

export interface VargaAngularity {
  division: VargaDivision;
  /** How many of the seven grahas stand in an angle of this varga. */
  count: number;
  grahas: Graha[];
}

/**
 * The grahas (Sun to Saturn, never Rahu or Ketu) in the 1st, 4th, 7th or 10th whole-sign house from
 * each varga's own lagna. A varga with many marks a prominent area of life; there is no cut-off, and
 * the count says nothing about quality. Needs every graha and the lagna.
 */
export function getVargaAngularity(
  points: Readonly<Record<Graha | "lagna", number>>,
  divisions: readonly number[] = SUPPORTED_VARGAS,
  options: VargaOptions = {}
): VargaAngularity[] {
  for (const key of [...GRAHAS, "lagna"] as const) if (!Number.isFinite(points[key])) throw new Error(`Missing longitude for ${key}`);
  return divisions.map((division) => {
    const { division: d, placements } = getVargaChart(points, division, options);
    const grahas = GRAHAS.filter((g) => [1, 4, 7, 10].includes(placements[g].house as number));
    return { division: d, count: grahas.length, grahas };
  });
}

/** Least common multiple of the sixteen divisions: every varga boundary is a whole number of these units. */
const PORTION_UNITS = 15120;
/** Boundaries of all sixteen vargas inside a sign, in units of 30 / 15120 degrees. The unequal D30 adds none (its edges are whole degrees). */
const PORTION_EDGES: readonly number[] = Object.freeze(
  [...new Set(SUPPORTED_VARGAS.flatMap((n) => Array.from({ length: n }, (_, k) => (k * PORTION_UNITS) / n)))].sort((a, b) => a - b)
);

/** How many portions the boundaries of the sixteen vargas cut a sign into: 150, unequal, 12 minutes on average. */
export const COMBINED_VARGA_PORTIONS = PORTION_EDGES.length;

export interface CombinedVargaPortion {
  signIndex: number;
  /** 1 to 150 within the sign. */
  portion: number;
  /** Degrees inside the sign, [from, to). */
  from: number;
  to: number;
}

/**
 * The portion of its sign a longitude falls in when the boundaries of all sixteen vargas are laid
 * over each other. Inside one portion no varga placement changes, so two bodies in the same portion
 * share all sixteen signs.
 */
export function getCombinedVargaPortion(longitude: number): CombinedVargaPortion {
  const { signIndex, degree } = getVarga(longitude, 1);
  const unit = (degree * PORTION_UNITS) / 30 + 1e-6;
  let i = PORTION_EDGES.length - 1;
  while (PORTION_EDGES[i] > unit) i--;
  const deg = (u: number) => (u * 30) / PORTION_UNITS;
  return { signIndex, portion: i + 1, from: deg(PORTION_EDGES[i]), to: deg(PORTION_EDGES[i + 1] ?? PORTION_UNITS) };
}
