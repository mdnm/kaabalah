/**
 * Combustion (Nashta) and planetary war (Yuddha) as seen from the place of birth, not on the
 * ecliptic. War is measured on the prime vertical (each planet's Campanus house position).
 * Combustion (asta, setting) is the difference between the planet's and the Sun's setting, in
 * degrees of oblique descension; the prime vertical is the other reading, kept as an option.
 * `getPrimeVerticalConditions` is pure; `getPrimeVerticalFacts` gathers the positions,
 * declinations, retrograde flags and magnitudes from the ephemeris.
 */

import { HouseSystem, calculateHousePosition, calculateHousesAtJulianDay } from "../swisseph";
import { CalcFlag } from "../../../wasm/src/swisseph";
import { EphemerisTracker, calculateGeocentricBodies, ephemerisFlags, planetIdFor, trueObliquity, type JyotishEphemeris } from "./bodies";
import { apparentMagnitude, decidePlanetaryWar, saturnRingTilt, type StarPlanet, type WarDecision, type WarWinnerRule } from "./brightness";
import { GRAHAS, type Graha } from "./relationships";

/** How the distance from the Sun is measured for combustion. */
export const COMBUSTION_METHODS = ["setting", "prime-vertical"] as const;
export type CombustionMethod = (typeof COMBUSTION_METHODS)[number];

export const COMBUSTION_METHOD = Object.freeze({
  setting:
    "Default. The difference of the oblique descensions of the planet and the Sun: right ascension plus the ascensional difference, asin(tan(declination) x tan(latitude)). It is the arc of the equator that sets between them, 15 degrees an hour. The setting side is used by day and by night, and whether the planet is ahead of the Sun or behind it. Where the planet or the Sun does not rise or set at that latitude, the difference of their longitudes is used.",
  "prime-vertical": "The distance between the two on the prime vertical (Campanus house positions).",
  orbs: "Moon 12, Mars 17, Mercury 14, Jupiter 11, Venus 10, Saturn 15.",
  exempt: "Retrograde Mercury and Venus, between the Sun and the Earth, are not combust.",
});

/** Combustion orbs (degrees from the Sun). */
export const NASHTA_ORBS: Readonly<Record<Exclude<Graha, "sun">, number>> = Object.freeze({
  moon: 12, mars: 17, mercury: 14, jupiter: 11, venus: 10, saturn: 15,
});

/** Planetary war: the five star planets within this many prime-vertical degrees. */
export const WAR_SEPARATION = 1;

export interface NashtaFact {
  /** Distance from the Sun in degrees, measured by `method`. */
  separation: number;
  method: CombustionMethod;
  orb: number;
  /** Within the orb. */
  withinOrb: boolean;
  /** Retrograde Mercury or Venus, between the Sun and the Earth: not Nashta even within the orb. */
  exempt: boolean;
  nashta: boolean;
}

export interface PlanetaryWar {
  bodies: [Graha, Graha];
  /** Prime-vertical separation, degrees. */
  separation: number;
  winner: Graha;
  loser: Graha;
  rule: WarDecision["rule"];
  /** Magnitudes of the two planets, when given (smaller is brighter). */
  magnitudes?: Partial<Record<Graha, number>>;
  /** Shad Bala moved from the loser to the winner (the difference of their other balas), when computed. */
  amount?: number;
  /** The loser's Shad Bala over its required strength after the war, when computed: below 1 the loss is severe. */
  loserRatio?: number;
}

export interface PrimeVerticalConditions {
  nashta: Record<Exclude<Graha, "sun">, NashtaFact>;
  wars: PlanetaryWar[];
}

const STAR_PLANETS: readonly StarPlanet[] = ["mars", "mercury", "jupiter", "venus", "saturn"];

/** Tangent product whose arcsine is the ascensional difference; beyond 1 the body does not rise or set. */
const ascensionalSine = (declination: number, latitude: number) =>
  Math.tan((declination * Math.PI) / 180) * Math.tan((latitude * Math.PI) / 180);

/**
 * Distance between a planet and the Sun by their setting: the difference of their oblique
 * descensions in degrees, 0 to 180. Where either does not rise or set, the difference of their longitudes. Pure.
 */
export function getSettingSeparation(planet: EquatorialPoint, sun: EquatorialPoint, latitude: number): number {
  const p = ascensionalSine(planet.declination, latitude);
  const s = ascensionalSine(sun.declination, latitude);
  if (Math.abs(p) > 1 || Math.abs(s) > 1) return pvDistance(planet.longitude, sun.longitude);
  const descension = (point: EquatorialPoint, x: number) => point.rightAscension + (Math.asin(x) * 180) / Math.PI;
  return pvDistance(descension(planet, p), descension(sun, s));
}

export interface EquatorialPoint {
  rightAscension: number;
  declination: number;
  /** Ecliptic longitude. */
  longitude: number;
}

const pvDistance = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};

/**
 * Combustion and planetary war from prime-vertical positions (degrees, the Campanus position minus
 * one times 30), declinations and retrograde flags. Combustion reads `settingSeparations` when they
 * are given, the prime vertical otherwise. Pure.
 */
export function getPrimeVerticalConditions(input: {
  primeVertical: Readonly<Record<Graha, number>>;
  declinations: Readonly<Record<Graha, number>>;
  retrograde: Readonly<Record<Graha, boolean>>;
  /** Distance of each planet from the Sun by setting (`getSettingSeparation`). */
  settingSeparations?: Readonly<Record<Exclude<Graha, "sun">, number>>;
  /** Apparent magnitudes of the star planets: recorded on each war and used to decide it (without them the northern declination does). */
  magnitudes?: Readonly<Partial<Record<Graha, number>>>;
  /**
   * Same as `warWinner: "brighter"`: a planet usually dimmer than its opponent wins when its magnitude is
   * the brighter, otherwise the northern declination. Default false: plain magnitudes call that exception
   * far more often than the "very rare" case the sources describe.
   */
  brightness?: boolean;
  /** Winner of a war without Venus: "dimmer" (default), "brighter" or "north" (see `WAR_WINNER_RULES`). */
  warWinner?: WarWinnerRule;
}): PrimeVerticalConditions {
  const nashta = {} as Record<Exclude<Graha, "sun">, NashtaFact>;
  for (const g of GRAHAS) {
    if (g === "sun") continue;
    const separation = input.settingSeparations?.[g] ?? pvDistance(input.primeVertical[g], input.primeVertical.sun);
    const orb = NASHTA_ORBS[g];
    const withinOrb = separation <= orb;
    const exempt = (g === "mercury" || g === "venus") && input.retrograde[g];
    nashta[g] = { separation, method: input.settingSeparations ? "setting" : "prime-vertical", orb, withinOrb, exempt, nashta: withinOrb && !exempt };
  }
  const wars: PlanetaryWar[] = [];
  for (let i = 0; i < STAR_PLANETS.length; i++) {
    for (let j = i + 1; j < STAR_PLANETS.length; j++) {
      const a = STAR_PLANETS[i];
      const b = STAR_PLANETS[j];
      const separation = pvDistance(input.primeVertical[a], input.primeVertical[b]);
      if (separation > WAR_SEPARATION) continue;
      const decision = decidePlanetaryWar(a, b, input.declinations, input.magnitudes, input.brightness ? "brighter" : input.warWinner);
      const magnitudes = input.magnitudes && input.magnitudes[a] !== undefined && input.magnitudes[b] !== undefined
        ? { [a]: input.magnitudes[a], [b]: input.magnitudes[b] }
        : undefined;
      wars.push({ bodies: [a, b], separation, ...decision, ...(magnitudes ? { magnitudes } : {}) });
    }
  }
  return { nashta, wars };
}


export interface PrimeVerticalFacts {
  /** Prime-vertical degree of each graha: (Campanus house position - 1) x 30, counted from the east point. */
  primeVertical: Record<Graha, number>;
  declinations: Record<Graha, number>;
  retrograde: Record<Graha, boolean>;
  /** Apparent visual magnitudes of the star planets. */
  magnitudes: Record<StarPlanet, number>;
  conditions: PrimeVerticalConditions;
}

/** Prime-vertical positions, magnitudes and the resulting combustion and wars at a moment and place. Requires Swiss Ephemeris. */
export function getPrimeVerticalFacts(
  julianDayUt: number,
  latitude: number,
  longitude: number,
  ephemeris: JyotishEphemeris = "swiss",
  tracker: EphemerisTracker = new EphemerisTracker(ephemeris),
  options: { brightness?: boolean; warWinner?: WarWinnerRule; combustion?: CombustionMethod } = {}
): PrimeVerticalFacts {
  const combustion = options.combustion ?? "setting";
  if (!COMBUSTION_METHODS.includes(combustion)) throw new Error('combustion must be "setting" or "prime-vertical"');
  const flags = ephemerisFlags(ephemeris);
  const bodies = calculateGeocentricBodies(julianDayUt, ephemeris, tracker);
  const houses = calculateHousesAtJulianDay(julianDayUt, latitude, longitude, HouseSystem.CAMPANUS);
  const armc = houses.ascmc?.armc;
  if (armc === undefined) throw new Error("Swiss Ephemeris returned no ARMC");
  const eps = trueObliquity(julianDayUt, ephemeris, tracker);
  const geo = Object.fromEntries(GRAHAS.map((g) => [g, tracker.calc(julianDayUt, planetIdFor(g), flags)])) as Record<Graha, ReturnType<EphemerisTracker["calc"]>>;
  const primeVertical = Object.fromEntries(
    GRAHAS.map((g) => [g, (calculateHousePosition(armc, latitude, eps, HouseSystem.CAMPANUS, bodies.planets[g].longitude, bodies.planets[g].latitude) - 1) * 30])
  ) as Record<Graha, number>;
  const declinations = Object.fromEntries(GRAHAS.map((g) => [g, bodies.planets[g].declination])) as Record<Graha, number>;
  const retrograde = Object.fromEntries(GRAHAS.map((g) => [g, (geo[g].longitudeSpeed ?? 0) < 0])) as Record<Graha, boolean>;
  const sunDistance = geo.sun.distance;
  const magnitudes = {} as Record<StarPlanet, number>;
  for (const p of STAR_PLANETS) {
    const r = tracker.calc(julianDayUt, planetIdFor(p), flags | CalcFlag.HELIOCENTRIC).distance;
    const ringTilt = p === "saturn" ? saturnRingTilt(bodies.planets.saturn.longitude, bodies.planets.saturn.latitude, julianDayUt) : undefined;
    magnitudes[p] = apparentMagnitude(p, { r, delta: geo[p].distance, sunDistance, ringTilt });
  }
  const settingSeparations = combustion === "setting"
    ? (Object.fromEntries(
        GRAHAS.filter((g) => g !== "sun").map((g) => [g, getSettingSeparation(bodies.planets[g], bodies.planets.sun, latitude)])
      ) as Record<Exclude<Graha, "sun">, number>)
    : undefined;
  return {
    primeVertical,
    declinations,
    retrograde,
    magnitudes,
    conditions: getPrimeVerticalConditions({ primeVertical, declinations, retrograde, magnitudes, settingSeparations, brightness: options.brightness, warWinner: options.warWinner }),
  };
}
