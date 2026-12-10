/**
 * Combustion (Nashta) and planetary war (Yuddha) measured on the prime vertical: each planet's
 * Campanus house position, the apparent position from the place of birth, not its ecliptic
 * longitude. `getPrimeVerticalConditions` is pure; `getPrimeVerticalFacts` gathers the positions,
 * declinations, retrograde flags and magnitudes from the ephemeris.
 */

import { HouseSystem, calculateHousePosition, calculateHousesAtJulianDay } from "../swisseph";
import { CalcFlag } from "../../../wasm/src/swisseph";
import { EphemerisTracker, calculateGeocentricBodies, ephemerisFlags, planetIdFor, trueObliquity, type JyotishEphemeris } from "./bodies";
import { apparentMagnitude, decidePlanetaryWar, saturnRingTilt, type StarPlanet } from "./brightness";
import { GRAHAS, type Graha } from "./relationships";

/** Combustion orbs on the prime vertical (degrees from the Sun). */
export const NASHTA_ORBS: Readonly<Record<Exclude<Graha, "sun">, number>> = Object.freeze({
  moon: 12, mars: 17, mercury: 14, jupiter: 11, venus: 10, saturn: 15,
});

/** Planetary war: the five star planets within this many prime-vertical degrees. */
export const WAR_SEPARATION = 1;

export interface NashtaFact {
  /** Distance from the Sun along the prime vertical, degrees. */
  separation: number;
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
  rule: "venus" | "brightness" | "north";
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

const pvDistance = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};

/**
 * Combustion and planetary war from prime-vertical positions (degrees, the Campanus position minus
 * one times 30), declinations and retrograde flags. Pure.
 */
export function getPrimeVerticalConditions(input: {
  primeVertical: Readonly<Record<Graha, number>>;
  declinations: Readonly<Record<Graha, number>>;
  retrograde: Readonly<Record<Graha, boolean>>;
  /** Apparent magnitudes of the star planets: recorded on each war, and used to decide it with `brightness`. */
  magnitudes?: Readonly<Partial<Record<Graha, number>>>;
  /**
   * Let a planet usually dimmer than its opponent win when its magnitude is the brighter. Default false:
   * Venus, then the northern declination (BPHS). Comparing plain magnitudes calls the exception far more
   * often than the "very rare" case the sources describe, so it is offered as an option only.
   */
  brightness?: boolean;
}): PrimeVerticalConditions {
  const nashta = {} as Record<Exclude<Graha, "sun">, NashtaFact>;
  for (const g of GRAHAS) {
    if (g === "sun") continue;
    const separation = pvDistance(input.primeVertical[g], input.primeVertical.sun);
    const orb = NASHTA_ORBS[g];
    const withinOrb = separation <= orb;
    const exempt = (g === "mercury" || g === "venus") && input.retrograde[g];
    nashta[g] = { separation, orb, withinOrb, exempt, nashta: withinOrb && !exempt };
  }
  const wars: PlanetaryWar[] = [];
  for (let i = 0; i < STAR_PLANETS.length; i++) {
    for (let j = i + 1; j < STAR_PLANETS.length; j++) {
      const a = STAR_PLANETS[i];
      const b = STAR_PLANETS[j];
      const separation = pvDistance(input.primeVertical[a], input.primeVertical[b]);
      if (separation > WAR_SEPARATION) continue;
      const decision = decidePlanetaryWar(a, b, input.declinations, input.brightness ? input.magnitudes : undefined);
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
  options: { brightness?: boolean } = {}
): PrimeVerticalFacts {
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
  return {
    primeVertical,
    declinations,
    retrograde,
    magnitudes,
    conditions: getPrimeVerticalConditions({ primeVertical, declinations, retrograde, magnitudes, brightness: options.brightness }),
  };
}
