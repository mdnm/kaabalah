/**
 * Ashtakavarga: the benefic points (bindus) that the seven planets and the lagna give to each
 * planet's transit through the twelve signs, the sarvashtakavarga, kakshas, and the trikona and
 * ekadhipatya reductions. Pure arithmetic on sign indices (0 = Aries ... 11 = Pisces), plus an
 * ephemeris wrapper for a natal chart.
 */

import { TimelineError } from "../firdaria";
import { EphemerisTracker, calculateGeocentricBodies, julianDayOf, tropicalAscendant, type EphemerisCheckOptions, type EphemerisUsage, type JyotishEphemeris } from "./bodies";
import { normalizeDegrees } from "./frames";
import { calculateLahiriAyanamsa } from "./lahiri";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";

export const ASHTAKAVARGA_PLANETS = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"] as const;
export type AshtakavargaPlanet = (typeof ASHTAKAVARGA_PLANETS)[number];
export const ASHTAKAVARGA_CONTRIBUTORS = [...ASHTAKAVARGA_PLANETS, "lagna"] as const;
export type AshtakavargaContributor = (typeof ASHTAKAVARGA_CONTRIBUTORS)[number];

/** Which text's benefic-place tables to use. The three differ in two cells only (see `ASHTAKAVARGA_METHOD.variants`). */
export type AshtakavargaVariant = "bphs" | "brihat-jataka" | "phaladeepika";
export const ASHTAKAVARGA_VARIANTS: readonly AshtakavargaVariant[] = ["bphs", "brihat-jataka", "phaladeepika"];

type Table = Readonly<Record<AshtakavargaPlanet, Readonly<Record<AshtakavargaContributor, readonly number[]>>>>;

/**
 * Benefic places (houses counted from each contributor, itself 1) in each planet's
 * Ashtakavarga, BPHS ch. 66 vv. 43-60 (Santhanam).
 */
const BPHS_TABLE: Table = {
  sun: {
    sun: [1, 2, 4, 7, 8, 9, 10, 11],
    moon: [3, 6, 10, 11],
    mars: [1, 2, 4, 7, 8, 9, 10, 11],
    mercury: [3, 5, 6, 9, 10, 11, 12],
    jupiter: [5, 6, 9, 11],
    venus: [6, 7, 12],
    saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    lagna: [3, 4, 6, 10, 11, 12],
  },
  moon: {
    sun: [3, 6, 7, 8, 10, 11],
    moon: [1, 3, 6, 7, 10, 11],
    mars: [2, 3, 5, 6, 9, 10, 11],
    mercury: [1, 3, 4, 5, 7, 8, 10, 11],
    jupiter: [1, 2, 4, 7, 8, 10, 11],
    venus: [3, 4, 5, 7, 9, 10, 11],
    saturn: [3, 5, 6, 11],
    lagna: [3, 6, 10, 11],
  },
  mars: {
    sun: [3, 5, 6, 10, 11],
    moon: [3, 6, 11],
    mars: [1, 2, 4, 7, 8, 10, 11],
    mercury: [3, 5, 6, 11],
    jupiter: [6, 10, 11, 12],
    venus: [6, 8, 11, 12],
    saturn: [1, 4, 7, 8, 9, 10, 11],
    lagna: [1, 3, 6, 10, 11],
  },
  mercury: {
    sun: [5, 6, 9, 11, 12],
    moon: [2, 4, 6, 8, 10, 11],
    mars: [1, 2, 4, 7, 8, 9, 10, 11],
    mercury: [1, 3, 5, 6, 9, 10, 11, 12],
    jupiter: [6, 8, 11, 12],
    venus: [1, 2, 3, 4, 5, 8, 9, 11],
    saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    lagna: [1, 2, 4, 6, 8, 10, 11],
  },
  jupiter: {
    sun: [1, 2, 3, 4, 7, 8, 9, 10, 11],
    moon: [2, 5, 7, 9, 11],
    mars: [1, 2, 4, 7, 8, 10, 11],
    mercury: [1, 2, 4, 5, 6, 9, 10, 11],
    jupiter: [1, 2, 3, 4, 7, 8, 10, 11],
    venus: [2, 5, 6, 9, 10, 11],
    saturn: [3, 5, 6, 12],
    lagna: [1, 2, 4, 5, 6, 7, 9, 10, 11],
  },
  venus: {
    sun: [8, 11, 12],
    moon: [1, 2, 3, 4, 5, 8, 9, 11, 12],
    mars: [3, 4, 6, 9, 11, 12],
    mercury: [3, 5, 6, 9, 11],
    jupiter: [5, 8, 9, 10, 11],
    venus: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    saturn: [3, 4, 5, 8, 9, 10, 11],
    lagna: [1, 2, 3, 4, 5, 8, 9, 11],
  },
  saturn: {
    sun: [1, 2, 4, 7, 8, 10, 11],
    moon: [3, 6, 11],
    mars: [3, 5, 6, 10, 11, 12],
    mercury: [6, 8, 9, 10, 11, 12],
    jupiter: [5, 6, 11, 12],
    venus: [6, 11, 12],
    saturn: [3, 5, 6, 11],
    lagna: [1, 3, 4, 6, 10, 11],
  },
};

/** Cells where Brihat Jataka 9.2 and 9.6 differ from BPHS. */
const BRIHAT_JATAKA_CELLS = {
  moonFromJupiter: [1, 4, 7, 8, 10, 11, 12],
  venusFromMars: [3, 5, 6, 9, 11, 12],
} as const;

function tableFor(variant: AshtakavargaVariant): Table {
  if (variant === "bphs") return BPHS_TABLE;
  const moonFromJupiter = variant === "brihat-jataka" ? BRIHAT_JATAKA_CELLS.moonFromJupiter : BPHS_TABLE.moon.jupiter;
  return {
    ...BPHS_TABLE,
    moon: { ...BPHS_TABLE.moon, jupiter: moonFromJupiter },
    venus: { ...BPHS_TABLE.venus, mars: BRIHAT_JATAKA_CELLS.venusFromMars },
  };
}

/** Fixed bindu total of each planet's Ashtakavarga (the same in every variant). */
export const ASHTAKAVARGA_TOTALS: Readonly<Record<AshtakavargaPlanet, number>> = { sun: 48, moon: 49, mars: 39, mercury: 54, jupiter: 56, venus: 52, saturn: 39 };
export const SARVASHTAKAVARGA_TOTAL = 337;

/** Kaksha lords of the eight 3 deg 45 min divisions of every sign, in order (Phaladeepika 23.19). */
export const KAKSHA_LORDS: readonly AshtakavargaContributor[] = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon", "lagna"];
export const KAKSHA_SPAN = 30 / 8;

export const ASHTAKAVARGA_METHOD = Object.freeze({
  tables:
    "Benefic places counted by sign from each of the seven planets and the lagna (itself 1), BPHS ch. 66 vv. 43-60 (Santhanam), the same lists as Phaladeepika 23.3-9 and Brihat Jataka 9.1-7 except the two cells in `variants`. A bindu here is a benefic point; BPHS 66.13-15 marks the benefic places with rekhas and the malefic ones with dots, so counts are of benefic places in either notation.",
  variants: {
    bphs: "Default. Moon's Ashtakavarga from Jupiter 1, 2, 4, 7, 8, 10, 11; Venus's from Mars 3, 4, 6, 9, 11, 12 (BPHS 66.46-48 and 66.56-58; the 4th and 5th rows of the Venus chart confirm the Mars cell).",
    "brihat-jataka": "Brihat Jataka 9.2 and 9.6: Moon's from Jupiter 1, 4, 7, 8, 10, 11, 12; Venus's from Mars 3, 5, 6, 9, 11, 12.",
    phaladeepika: "Phaladeepika 23.4 and 23.8: Moon's from Jupiter as BPHS, Venus's from Mars as Brihat Jataka (the translator's notes to both verses record the other reading).",
  },
  bphsTranslationNote:
    "Santhanam's English of BPHS 66.46-48 puts the Moon instead of Mars in the 9th of the Moon's Ashtakavarga; the dot list of 66.20-22 and Phaladeepika 23.4 give Mars, which keeps the Moon's total at 49. Mars is used.",
  totals: "Sun 48, Moon 49, Mars 39, Mercury 54, Jupiter 56, Venus 52, Saturn 39; sarvashtakavarga 337 (sum of the seven, the lagna has no table of its own here).",
  sarva: "Sarvashtakavarga = the seven planets' bindus added sign by sign; above 28 is favourable for transits (Phaladeepika 23.20).",
  reading: "A planet transiting a sign with more bindus in its own Ashtakavarga gives better results (Phaladeepika 23.10-11; Brihat Jataka 9.8).",
  kaksha:
    "Each sign is divided into eight kakshas of 3 deg 45 min ruled in order by Saturn, Jupiter, Mars, the Sun, Venus, Mercury, the Moon and the lagna; a bindu fructifies when the transiting planet crosses the kaksha of the contributor that gave it (Phaladeepika 23.16-19).",
  trikona:
    "BPHS ch. 67 vv. 1-5: in each triplicity (Aries-Leo-Sagittarius, Taurus-Virgo-Capricorn, Gemini-Libra-Aquarius, Cancer-Scorpio-Pisces) subtract the smallest of the three from each; no change if any of the three is 0; all three become 0 when equal. Checked against the chapter's worked example (Sun in Capricorn).",
  ekadhipatya:
    "BPHS ch. 68 vv. 1-5 on the trikona-reduced numbers, for the two signs of Mars, Venus, Mercury, Jupiter and Saturn (Cancer and Leo unchanged): no change if either is 0 or both are occupied; both unoccupied and equal: both 0; both unoccupied and unequal: both take the smaller; one occupied: if the occupied sign has the smaller number the unoccupied one loses that number (subtraction, as the translation says), otherwise the unoccupied one becomes 0. Occupied = holding one of the seven planets (not the lagna, not the nodes). The translator's illustration after the verses departs from rule 1 for unoccupied pairs; the verses are followed.",
  notEncoded: "Pinda sadhana (BPHS ch. 69) and the lagna's own Ashtakavarga are not encoded.",
});

/** Sign index 0..11 of each contributor. */
export type AshtakavargaPositions = Readonly<Record<AshtakavargaContributor, number>>;

export interface Bhinnashtakavarga {
  planet: AshtakavargaPlanet;
  /** Bindus by sign index (0 = Aries). */
  bindus: number[];
  /** For each contributor, whether it gives a bindu in each sign (by sign index). */
  contributions: Record<AshtakavargaContributor, boolean[]>;
  total: number;
}

export interface AshtakavargaResult {
  variant: AshtakavargaVariant;
  positions: AshtakavargaPositions;
  planets: Record<AshtakavargaPlanet, Bhinnashtakavarga>;
  /** Sarvashtakavarga by sign index. */
  sarva: number[];
  sarvaTotal: number;
  method: typeof ASHTAKAVARGA_METHOD;
}

function assertSign(value: number, label: string) {
  if (!Number.isInteger(value) || value < 0 || value > 11) throw new TimelineError("INVALID_INPUT", `${label} must be a sign index 0..11.`);
}

function assertVariant(variant: string): asserts variant is AshtakavargaVariant {
  if (!ASHTAKAVARGA_VARIANTS.includes(variant as AshtakavargaVariant)) throw new TimelineError("INVALID_INPUT", `variant must be one of ${ASHTAKAVARGA_VARIANTS.join(", ")}.`);
}

/** House (1..12) of `sign` counted from `from` (itself 1). */
export const houseFrom = (from: number, sign: number) => ((sign - from + 12) % 12) + 1;

/** Benefic houses that `contributor` gives in `planet`'s Ashtakavarga. */
export function getBeneficHouses(planet: AshtakavargaPlanet, contributor: AshtakavargaContributor, variant: AshtakavargaVariant = "bphs"): readonly number[] {
  assertVariant(variant);
  return tableFor(variant)[planet][contributor];
}

/** One planet's Ashtakavarga (bhinnashtakavarga). */
export function calculateBhinnashtakavarga(planet: AshtakavargaPlanet, positions: AshtakavargaPositions, variant: AshtakavargaVariant = "bphs"): Bhinnashtakavarga {
  assertVariant(variant);
  if (!ASHTAKAVARGA_PLANETS.includes(planet)) throw new TimelineError("INVALID_INPUT", `planet must be one of ${ASHTAKAVARGA_PLANETS.join(", ")}.`);
  const table = tableFor(variant)[planet];
  const bindus = new Array<number>(12).fill(0);
  const contributions = {} as Record<AshtakavargaContributor, boolean[]>;
  for (const c of ASHTAKAVARGA_CONTRIBUTORS) {
    const from = positions[c];
    assertSign(from, c);
    const houses = new Set(table[c]);
    contributions[c] = Array.from({ length: 12 }, (_, sign) => houses.has(houseFrom(from, sign)));
    contributions[c].forEach((yes, sign) => {
      if (yes) bindus[sign] += 1;
    });
  }
  return { planet, bindus, contributions, total: bindus.reduce((a, b) => a + b, 0) };
}

/** The seven Ashtakavargas and the sarvashtakavarga. */
export function calculateAshtakavarga(positions: AshtakavargaPositions, { variant = "bphs" }: { variant?: AshtakavargaVariant } = {}): AshtakavargaResult {
  assertVariant(variant);
  const planets = Object.fromEntries(ASHTAKAVARGA_PLANETS.map((p) => [p, calculateBhinnashtakavarga(p, positions, variant)])) as Record<AshtakavargaPlanet, Bhinnashtakavarga>;
  const sarva = Array.from({ length: 12 }, (_, sign) => ASHTAKAVARGA_PLANETS.reduce((sum, p) => sum + planets[p].bindus[sign], 0));
  return { variant, positions, planets, sarva, sarvaTotal: sarva.reduce((a, b) => a + b, 0), method: ASHTAKAVARGA_METHOD };
}

export interface Kaksha {
  signIndex: number;
  /** 0..7 within the sign. */
  index: number;
  lord: AshtakavargaContributor;
  /** Degrees within the sign. */
  start: number;
  end: number;
}

/** Kaksha (eighth of a sign) of an ecliptic longitude in the frame the caller uses. */
export function getKaksha(longitude: number): Kaksha {
  if (!Number.isFinite(longitude)) throw new TimelineError("INVALID_INPUT", "longitude must be finite.");
  const lon = normalizeDegrees(longitude);
  const signIndex = Math.min(11, Math.floor(lon / 30));
  const index = Math.min(7, Math.floor((lon - signIndex * 30) / KAKSHA_SPAN));
  return { signIndex, index, lord: KAKSHA_LORDS[index], start: index * KAKSHA_SPAN, end: (index + 1) * KAKSHA_SPAN };
}

/** The kaksha a planet occupies and whether its lord gave a bindu there in `bav` (that planet's Ashtakavarga). */
export function getKakshaBindu(bav: Pick<Bhinnashtakavarga, "contributions">, longitude: number) {
  const kaksha = getKaksha(longitude);
  return { ...kaksha, contributed: bav.contributions[kaksha.lord][kaksha.signIndex] };
}

function assertTwelve(values: readonly number[]) {
  if (values.length !== 12 || !values.every((v) => Number.isInteger(v) && v >= 0)) throw new TimelineError("INVALID_INPUT", "values must be twelve non-negative integers by sign index.");
}

/** Trikona sodhana (BPHS ch. 67) on twelve numbers by sign index. */
export function trikonaSodhana(values: readonly number[]): number[] {
  assertTwelve(values);
  const out = [...values];
  for (let start = 0; start < 4; start++) {
    const group = [start, start + 4, start + 8];
    const nums = group.map((s) => values[s]);
    const min = Math.min(...nums);
    if (min === 0) continue;
    for (const s of group) out[s] = values[s] - min;
  }
  return out;
}

/** Pairs of signs with one lord (Mars, Venus, Mercury, Jupiter, Saturn). */
export const EKADHIPATYA_PAIRS: readonly (readonly [number, number])[] = [
  [0, 7],
  [1, 6],
  [2, 5],
  [8, 11],
  [9, 10],
];

/** Ekadhipatya sodhana (BPHS ch. 68) on trikona-reduced numbers; `occupiedSigns` are the signs holding a planet. */
export function ekadhipatyaSodhana(values: readonly number[], occupiedSigns: Iterable<number>): number[] {
  assertTwelve(values);
  const occupied = new Set(occupiedSigns);
  const out = [...values];
  for (const [a, b] of EKADHIPATYA_PAIRS) {
    const va = values[a];
    const vb = values[b];
    if (va === 0 || vb === 0) continue;
    const oa = occupied.has(a);
    const ob = occupied.has(b);
    if (oa && ob) continue;
    if (!oa && !ob) {
      if (va === vb) out[a] = out[b] = 0;
      else out[a] = out[b] = Math.min(va, vb);
      continue;
    }
    const [full, empty] = oa ? [a, b] : [b, a];
    out[empty] = values[full] < values[empty] ? values[empty] - values[full] : 0;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Ephemeris wrapper
// ---------------------------------------------------------------------------

export type AshtakavargaRasiFrame = "tropical" | "lahiri";

export interface RasiChartPositions {
  rasiFrame: AshtakavargaRasiFrame;
  /** Longitudes in the rasi frame; lagna only when a place is given. */
  longitudes: Partial<Record<AshtakavargaContributor, number>>;
  signs: Partial<Record<AshtakavargaContributor, { signIndex: number; sign: SignName }>>;
}

/** Sun..Saturn (and the lagna when latitude and longitude are given) in the chosen rasi frame. Requires Swiss Ephemeris. */
export function getRasiPositions(
  date: Date,
  { latitude, longitude, rasiFrame = "tropical", ephemeris = "swiss" }: { latitude?: number; longitude?: number; rasiFrame?: AshtakavargaRasiFrame; ephemeris?: JyotishEphemeris },
  tracker: EphemerisTracker
): RasiChartPositions {
  if (rasiFrame !== "tropical" && rasiFrame !== "lahiri") throw new TimelineError("INVALID_INPUT", 'rasiFrame must be "tropical" or "lahiri".');
  const jd = julianDayOf(date);
  const bodies = calculateGeocentricBodies(jd, ephemeris, tracker);
  const shift = rasiFrame === "lahiri" ? calculateLahiriAyanamsa(jd, ephemeris, tracker) : 0;
  const longitudes: RasiChartPositions["longitudes"] = {};
  for (const p of ASHTAKAVARGA_PLANETS) longitudes[p] = normalizeDegrees(bodies.planets[p].longitude - shift);
  if (latitude !== undefined && longitude !== undefined) {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new TimelineError("INVALID_INPUT", "latitude and longitude must be finite.");
    longitudes.lagna = normalizeDegrees(tropicalAscendant(jd, latitude, longitude) - shift);
  }
  const signs: RasiChartPositions["signs"] = {};
  for (const [k, lon] of Object.entries(longitudes) as [AshtakavargaContributor, number][]) {
    const signIndex = Math.min(11, Math.floor(lon / 30));
    signs[k] = { signIndex, sign: TROPICAL_SIGNS[signIndex] };
  }
  return { rasiFrame, longitudes, signs };
}

export function positionsFromSigns(signs: RasiChartPositions["signs"]): AshtakavargaPositions {
  const out = {} as Record<AshtakavargaContributor, number>;
  for (const c of ASHTAKAVARGA_CONTRIBUTORS) {
    const s = signs[c];
    if (!s) throw new TimelineError("INVALID_INPUT", `Ashtakavarga needs the ${c}; give the birth place for the lagna.`);
    out[c] = s.signIndex;
  }
  return out;
}

export interface AshtakavargaOptions extends EphemerisCheckOptions {
  /** Birth instant (UT). */
  date: Date;
  latitude: number;
  longitude: number;
  /** Rasi frame of the signs. Default "tropical" (the library's convention: tropical rasis with Vedic techniques). */
  rasiFrame?: AshtakavargaRasiFrame;
  variant?: AshtakavargaVariant;
  ephemeris?: JyotishEphemeris;
}

/** Natal Ashtakavarga with the trikona and ekadhipatya reductions of each planet's table. Requires Swiss Ephemeris. */
export function getAshtakavarga(options: AshtakavargaOptions) {
  const { rasiFrame = "tropical", variant = "bphs", ephemeris = "swiss" } = options;
  assertVariant(variant);
  const tracker = new EphemerisTracker(ephemeris, options.strictEphemeris);
  const chart = getRasiPositions(options.date, { latitude: options.latitude, longitude: options.longitude, rasiFrame, ephemeris }, tracker);
  const positions = positionsFromSigns(chart.signs);
  const result = calculateAshtakavarga(positions, { variant });
  const occupied = ASHTAKAVARGA_PLANETS.map((p) => positions[p]);
  const sodhana = Object.fromEntries(
    ASHTAKAVARGA_PLANETS.map((p) => {
      const trikona = trikonaSodhana(result.planets[p].bindus);
      return [p, { trikona, ekadhipatya: ekadhipatyaSodhana(trikona, occupied) }];
    })
  ) as Record<AshtakavargaPlanet, { trikona: number[]; ekadhipatya: number[] }>;
  const kakshas = Object.fromEntries(ASHTAKAVARGA_PLANETS.map((p) => [p, getKakshaBindu(result.planets[p], chart.longitudes[p]!)])) as Record<
    AshtakavargaPlanet,
    ReturnType<typeof getKakshaBindu>
  >;
  return {
    ...result,
    rasiFrame,
    longitudes: chart.longitudes,
    signs: chart.signs,
    sodhana,
    kakshas,
    ephemerisUsage: tracker.usage() as EphemerisUsage,
  };
}
