/**
 * Gochara: transits counted by sign from the natal Moon, with Vedha (obstruction), graded by the
 * transiting planet's own Ashtakavarga; and the lineup of planets transiting the same house
 * counted from their own natal places. Pure functions on sign indices (0 = Aries ... 11 = Pisces),
 * plus an ephemeris wrapper.
 */

import { TimelineError } from "../firdaria";
import {
  ASHTAKAVARGA_PLANETS,
  calculateAshtakavarga,
  getKakshaBindu,
  getRasiPositions,
  houseFrom,
  positionsFromSigns,
  type AshtakavargaPlanet,
  type AshtakavargaRasiFrame,
  type AshtakavargaResult,
  type AshtakavargaVariant,
} from "./ashtakavarga";
import { EphemerisTracker, mergeEphemerisUsage, type EphemerisCheckOptions, type EphemerisUsage, type JyotishEphemeris } from "./bodies";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";

export const GOCHARA_PLANETS = ASHTAKAVARGA_PLANETS;
export type GocharaPlanet = AshtakavargaPlanet;

/**
 * Favourable houses from the natal Moon and, for each, its Vedha house (Phaladeepika 26.2-8;
 * Muhurta Chintamani 4.1-3).
 */
export const GOCHARA_VEDHA: Readonly<Record<GocharaPlanet, Readonly<Record<number, number>>>> = {
  sun: { 3: 9, 6: 12, 10: 4, 11: 5 },
  moon: { 1: 5, 3: 9, 6: 12, 7: 2, 10: 4, 11: 8 },
  mars: { 3: 12, 6: 9, 11: 5 },
  mercury: { 2: 5, 4: 3, 6: 9, 8: 1, 10: 8, 11: 12 },
  jupiter: { 2: 12, 5: 4, 7: 3, 9: 10, 11: 8 },
  venus: { 1: 8, 2: 7, 3: 1, 4: 10, 5: 9, 8: 5, 9: 11, 11: 3, 12: 6 },
  saturn: { 3: 12, 6: 9, 11: 5 },
};

/** Favourable houses from the natal Moon, ascending. */
export const GOCHARA_FAVORABLE: Readonly<Record<GocharaPlanet, readonly number[]>> = Object.fromEntries(
  GOCHARA_PLANETS.map((p) => [p, Object.keys(GOCHARA_VEDHA[p]).map(Number).sort((a, b) => a - b)])
) as unknown as Record<GocharaPlanet, readonly number[]>;

/** Pairs that never obstruct each other (Sun and Saturn, Moon and Mercury). */
export const VEDHA_EXEMPT: Readonly<Partial<Record<GocharaPlanet, GocharaPlanet>>> = { sun: "saturn", saturn: "sun", moon: "mercury", mercury: "moon" };

export const GOCHARA_METHOD = Object.freeze({
  houses: "Houses counted by sign from the natal Moon's sign (itself 1), Phaladeepika 26.1.",
  favorable:
    "Sun 3, 6, 10, 11; Moon 1, 3, 6, 7, 10, 11; Mars and Saturn 3, 6, 11; Mercury 2, 4, 6, 8, 10, 11; Jupiter 2, 5, 7, 9, 11; Venus all but 6, 7, 10 (Phaladeepika 26.2; Muhurta Chintamani 4.1-3).",
  vedha:
    "A favourable transit is obstructed (viddha) when another planet transits its paired Vedha house, counted from the natal Moon: Sun 3/9, 6/12, 10/4, 11/5; Moon 1/5, 3/9, 6/12, 7/2, 10/4, 11/8; Mars and Saturn 3/12, 6/9, 11/5; Mercury 2/5, 4/3, 6/9, 8/1, 10/8, 11/12; Jupiter 2/12, 5/4, 7/3, 9/10, 11/8; Venus 1/8, 2/7, 3/1, 4/10, 5/9, 8/5, 9/11, 11/3, 12/6 (Phaladeepika 26.3-8; Muhurta Chintamani 4.1-3).",
  exemptions: "No Vedha between the Sun and Saturn, nor between the Moon and Mercury (Phaladeepika 26.3-6; Muhurta Chintamani 4.4).",
  reverseVedha:
    "An unfavourable transit in a Vedha house is relieved when another planet (same exemptions) transits the paired favourable house (Muhurta Chintamani 4.4). Reported as `relieved`; it is not counted among the good transits.",
  obstructors: "Only the seven planets transit and obstruct here.",
  notEncoded:
    "Rahu and Ketu (Phaladeepika 26.2 treats them like the Sun, Muhurta Chintamani 4.1 like Mars and Saturn); the Moon's extra good houses 2, 5 and 9 in the bright fortnight (Muhurta Chintamani 4.4); Vedha counted from the obstructing planet's sign (the other view in Muhurta Chintamani 4.5).",
  bindus:
    "Each transiting planet's bindus in its own natal Ashtakavarga for the sign it transits (timed charts with a place only): 4 is average, 5-8 good, 0-3 weak; the transit's kaksha lord and whether it gave a bindu there are reported too (Phaladeepika 23.11, 23.16-19).",
  frames: "Rasis in the chosen rasi frame for both the natal and the transit chart (tropical by default).",
});

export const OWN_TRANSIT_PLANETS = ["sun", "mercury", "venus", "mars", "jupiter", "saturn"] as const;
export type OwnTransitPlanet = (typeof OWN_TRANSIT_PLANETS)[number];
const SLOW_PLANETS: readonly OwnTransitPlanet[] = ["mars", "jupiter", "saturn"];

export const TRANSITS_FROM_THEMSELVES_METHOD = Object.freeze({
  rule:
    "Convention of a published Ashtakavarga transit method: each planet's transit house is counted from its own natal sign (itself 1); a house is triggered when at least `minPlanets` (3 by default) planets transit the same house from themselves and at least one of them is Mars, Jupiter or Saturn. The Moon is left out (too fast). The Sun, Mercury and Venus travel together, so lineups of only those three are common and are not triggers.",
  grading: "Each planet is graded by its own bindus in the sign it transits: 0-3 weak, 4 average, 5-8 good.",
});

export type BinduGrade = "weak" | "average" | "good";
export const gradeBindus = (bindus: number): BinduGrade => (bindus >= 5 ? "good" : bindus === 4 ? "average" : "weak");

export type GocharaResultState = "favorable" | "obstructed" | "unfavorable" | "relieved";

export interface GocharaPlanetResult {
  signIndex: number;
  sign: SignName;
  /** House from the natal Moon (1..12). */
  house: number;
  favorable: boolean;
  /** Vedha house of this favourable house, or null. */
  vedhaHouse: number | null;
  /** Planets in the Vedha house that obstruct (exemptions removed). */
  obstructedBy: GocharaPlanet[];
  /** For an unfavourable house that is a Vedha house: the paired favourable house and the planets there. */
  reverseVedha: { house: number; by: GocharaPlanet[] } | null;
  result: GocharaResultState;
}

export interface GocharaResult {
  natalMoonSign: number;
  planets: Record<GocharaPlanet, GocharaPlanetResult>;
  counts: Record<GocharaResultState, number>;
  method: typeof GOCHARA_METHOD;
}

function assertSign(value: number, label: string) {
  if (!Number.isInteger(value) || value < 0 || value > 11) throw new TimelineError("INVALID_INPUT", `${label} must be a sign index 0..11.`);
}

/** Gochara of the seven planets from the natal Moon's sign. */
export function calculateGochara(natalMoonSign: number, transitSigns: Readonly<Record<GocharaPlanet, number>>): GocharaResult {
  assertSign(natalMoonSign, "natalMoonSign");
  for (const p of GOCHARA_PLANETS) assertSign(transitSigns[p], p);
  const houses = Object.fromEntries(GOCHARA_PLANETS.map((p) => [p, houseFrom(natalMoonSign, transitSigns[p])])) as Record<GocharaPlanet, number>;
  const blockersIn = (house: number, self: GocharaPlanet) => GOCHARA_PLANETS.filter((q) => q !== self && q !== VEDHA_EXEMPT[self] && houses[q] === house);
  const planets = {} as Record<GocharaPlanet, GocharaPlanetResult>;
  const counts: Record<GocharaResultState, number> = { favorable: 0, obstructed: 0, unfavorable: 0, relieved: 0 };
  for (const p of GOCHARA_PLANETS) {
    const house = houses[p];
    const table = GOCHARA_VEDHA[p];
    const vedhaHouse = table[house] ?? null;
    const obstructedBy = vedhaHouse === null ? [] : blockersIn(vedhaHouse, p);
    let reverseVedha: GocharaPlanetResult["reverseVedha"] = null;
    if (vedhaHouse === null) {
      const paired = Object.entries(table).find(([, v]) => v === house);
      if (paired) reverseVedha = { house: Number(paired[0]), by: blockersIn(Number(paired[0]), p) };
    }
    const result: GocharaResultState =
      vedhaHouse !== null ? (obstructedBy.length ? "obstructed" : "favorable") : reverseVedha && reverseVedha.by.length ? "relieved" : "unfavorable";
    counts[result] += 1;
    planets[p] = { signIndex: transitSigns[p], sign: TROPICAL_SIGNS[transitSigns[p]], house, favorable: vedhaHouse !== null, vedhaHouse, obstructedBy, reverseVedha, result };
  }
  return { natalMoonSign, planets, counts, method: GOCHARA_METHOD };
}

export interface OwnTransit {
  /** House of the transit counted from the planet's own natal sign. */
  house: number;
  bindus?: number;
  grade?: BinduGrade;
}

export interface OwnTransitLineup {
  house: number;
  planets: OwnTransitPlanet[];
  /** At least `minPlanets` planets with one of Mars, Jupiter or Saturn. */
  triggered: boolean;
  /** Mean of the planets' own bindus (when Ashtakavarga is available). */
  meanBindus?: number;
}

/**
 * Transits from themselves: each planet's house from its own natal sign, grouped by house.
 * `bindus` (optional) are each planet's own Ashtakavarga by sign index.
 */
export function calculateTransitsFromThemselves(
  natalSigns: Readonly<Record<OwnTransitPlanet, number>>,
  transitSigns: Readonly<Record<OwnTransitPlanet, number>>,
  { bindus, minPlanets = 3 }: { bindus?: Readonly<Record<OwnTransitPlanet, readonly number[]>>; minPlanets?: number } = {}
) {
  if (!Number.isInteger(minPlanets) || minPlanets < 2 || minPlanets > OWN_TRANSIT_PLANETS.length) {
    throw new TimelineError("INVALID_INPUT", `minPlanets must be an integer 2..${OWN_TRANSIT_PLANETS.length}.`);
  }
  const planets = {} as Record<OwnTransitPlanet, OwnTransit>;
  for (const p of OWN_TRANSIT_PLANETS) {
    assertSign(natalSigns[p], `natal ${p}`);
    assertSign(transitSigns[p], `transit ${p}`);
    const entry: OwnTransit = { house: houseFrom(natalSigns[p], transitSigns[p]) };
    if (bindus) {
      entry.bindus = bindus[p][transitSigns[p]];
      entry.grade = gradeBindus(entry.bindus);
    }
    planets[p] = entry;
  }
  const byHouse = new Map<number, OwnTransitPlanet[]>();
  for (const p of OWN_TRANSIT_PLANETS) byHouse.set(planets[p].house, [...(byHouse.get(planets[p].house) ?? []), p]);
  const lineups: OwnTransitLineup[] = [...byHouse.entries()]
    .filter(([, ps]) => ps.length >= 2)
    .map(([house, ps]) => {
      const lineup: OwnTransitLineup = { house, planets: ps, triggered: ps.length >= minPlanets && ps.some((p) => SLOW_PLANETS.includes(p)) };
      if (bindus) lineup.meanBindus = ps.reduce((s, p) => s + planets[p].bindus!, 0) / ps.length;
      return lineup;
    })
    .sort((a, b) => b.planets.length - a.planets.length || a.house - b.house);
  return { minPlanets, planets, lineups, triggered: lineups.filter((l) => l.triggered), method: TRANSITS_FROM_THEMSELVES_METHOD };
}

// ---------------------------------------------------------------------------
// Ephemeris wrapper
// ---------------------------------------------------------------------------

export interface GocharaOptions extends EphemerisCheckOptions {
  /** Birth instant (UT) and, for the lagna and the Ashtakavarga, the birth place. */
  natal: { date: Date; latitude?: number; longitude?: number };
  /** The moment asked about (UT). */
  date: Date;
  /** Rasi frame for both charts. Default "tropical" (the library's convention, as in `getPersonalMoonCondition`). */
  rasiFrame?: AshtakavargaRasiFrame;
  /** Ashtakavarga tables. Default "bphs". */
  variant?: AshtakavargaVariant;
  /** Planets needed for a lineup from themselves. Default 3. */
  minPlanets?: number;
  ephemeris?: JyotishEphemeris;
}

/** Gochara from the natal Moon with Vedha, bindus and the lineups from themselves. Requires Swiss Ephemeris. */
export function getGochara(options: GocharaOptions) {
  const { rasiFrame = "tropical", variant = "bphs", ephemeris = "swiss" } = options;
  if (rasiFrame !== "tropical" && rasiFrame !== "lahiri") throw new TimelineError("INVALID_INPUT", 'rasiFrame must be "tropical" or "lahiri".');
  const natalTracker = new EphemerisTracker(ephemeris, options.strictEphemeris);
  const transitTracker = new EphemerisTracker(ephemeris, options.strictEphemeris);
  const natal = getRasiPositions(options.natal.date, { latitude: options.natal.latitude, longitude: options.natal.longitude, rasiFrame, ephemeris }, natalTracker);
  const transit = getRasiPositions(options.date, { rasiFrame, ephemeris }, transitTracker);
  const sign = (chart: typeof natal, p: GocharaPlanet) => chart.signs[p]!.signIndex;
  const transitSigns = Object.fromEntries(GOCHARA_PLANETS.map((p) => [p, sign(transit, p)])) as Record<GocharaPlanet, number>;
  const natalSigns = Object.fromEntries(GOCHARA_PLANETS.map((p) => [p, sign(natal, p)])) as Record<GocharaPlanet, number>;
  const gochara = calculateGochara(natalSigns.moon, transitSigns);

  let ashtakavarga: AshtakavargaResult | undefined;
  if (natal.signs.lagna) ashtakavarga = calculateAshtakavarga(positionsFromSigns(natal.signs), { variant });
  const planets = Object.fromEntries(
    GOCHARA_PLANETS.map((p) => {
      const base = { ...gochara.planets[p], longitude: transit.longitudes[p]! };
      if (!ashtakavarga) return [p, base];
      const bav = ashtakavarga.planets[p];
      const bindus = bav.bindus[transitSigns[p]];
      return [p, { ...base, bindus, grade: gradeBindus(bindus), kaksha: getKakshaBindu(bav, transit.longitudes[p]!) }];
    })
  ) as Record<GocharaPlanet, GocharaPlanetResult & { longitude: number; bindus?: number; grade?: BinduGrade; kaksha?: ReturnType<typeof getKakshaBindu> }>;

  const fromThemselves = calculateTransitsFromThemselves(natalSigns, transitSigns, {
    minPlanets: options.minPlanets,
    bindus: ashtakavarga ? (Object.fromEntries(OWN_TRANSIT_PLANETS.map((p) => [p, ashtakavarga!.planets[p].bindus])) as Record<OwnTransitPlanet, number[]>) : undefined,
  });

  return {
    rasiFrame,
    variant: ashtakavarga ? variant : null,
    natalMoon: { signIndex: natalSigns.moon, sign: TROPICAL_SIGNS[natalSigns.moon], longitude: natal.longitudes.moon! },
    natal: { longitudes: natal.longitudes, signs: natal.signs },
    planets,
    counts: gochara.counts,
    ...(ashtakavarga ? { sarvaInTransitSigns: Object.fromEntries(GOCHARA_PLANETS.map((p) => [p, ashtakavarga!.sarva[transitSigns[p]]])) as Record<GocharaPlanet, number> } : {}),
    fromThemselves,
    method: GOCHARA_METHOD,
    ephemerisUsage: mergeEphemerisUsage(natalTracker.usage(), transitTracker.usage()) as EphemerisUsage,
  };
}
