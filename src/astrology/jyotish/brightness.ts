/**
 * Apparent visual magnitudes of the five star planets, for the brightness rule of planetary war (a
 * planet usually dimmer than its opponent wins when it is in fact the brighter one). Pure: takes the
 * heliocentric distance r, the geocentric distance delta and the Sun-Earth distance (all in AU).
 *
 * Phase curves: Mallama and Hilton, "Computing apparent planetary magnitudes for The Astronomical
 * Almanac" (2018). Saturn's ring tilt: Meeus, Astronomical Algorithms, ch. 45.
 */

import type { Graha } from "./relationships";

export type StarPlanet = "mars" | "mercury" | "jupiter" | "venus" | "saturn";

/** Least to most bright on an ordinary day. */
export const NATURAL_BRIGHTNESS_ORDER: readonly StarPlanet[] = Object.freeze(["saturn", "mars", "mercury", "jupiter", "venus"]);

export const BRIGHTNESS_METHOD = Object.freeze({
  magnitudes:
    "Apparent visual magnitude from the heliocentric and geocentric distances and the phase angle, with the phase curves of Mallama and Hilton (2018); Saturn adds its ring tilt seen from the Earth (Meeus ch. 45 for the ring plane). Outside a curve's fitted phase range the nearest fitted curve is used.",
  order: "Natural order, least to most bright: Saturn, Mars, Mercury, Jupiter, Venus.",
  war:
    "Planetary war is decided by Venus, then the northern declination, unless the brightness option is on. The natural order is a traditional rank, not a magnitude rank (averaged over a synodic period Saturn outshines Mars), so a plain magnitude comparison calls the exception far more often than the rare case the sources describe, and it overturned the one worked example available (Mars over Saturn by declination while Saturn was the brighter by about a magnitude).",
});

const R = Math.PI / 180;

/** Phase angle (degrees) at the planet between the Sun and the Earth. */
export function phaseAngle(r: number, delta: number, sunDistance: number): number {
  const c = (r * r + delta * delta - sunDistance * sunDistance) / (2 * r * delta);
  return Math.acos(Math.max(-1, Math.min(1, c))) / R;
}

/**
 * Saturn's ring tilt (degrees, sign kept) seen from the Earth, from Saturn's geocentric ecliptic
 * longitude and latitude of date and the Julian day.
 */
export function saturnRingTilt(longitude: number, latitude: number, julianDay: number): number {
  const t = (julianDay - 2451545.0) / 36525;
  const i = (28.075216 - 0.012998 * t + 0.000004 * t * t) * R;
  const node = (169.50847 + 1.394681 * t + 0.000412 * t * t) * R;
  const l = longitude * R;
  const b = latitude * R;
  const s = Math.sin(i) * Math.cos(b) * Math.sin(l - node) - Math.cos(i) * Math.sin(b);
  return Math.asin(Math.max(-1, Math.min(1, s))) / R;
}

export interface MagnitudeInput {
  /** Heliocentric distance, AU. */
  r: number;
  /** Geocentric distance, AU. */
  delta: number;
  /** Sun-Earth distance, AU. */
  sunDistance: number;
  /** Saturn only: the ring tilt seen from the Earth (degrees). */
  ringTilt?: number;
}

/** Apparent visual magnitude (smaller is brighter). */
export function apparentMagnitude(planet: StarPlanet, input: MagnitudeInput): number {
  const { r, delta, sunDistance } = input;
  if (!(r > 0 && delta > 0 && sunDistance > 0)) throw new Error("Distances must be positive");
  const a = phaseAngle(r, delta, sunDistance);
  const d = 5 * Math.log10(r * delta);
  switch (planet) {
    case "mercury":
      return -0.613 + d + 6.328e-2 * a - 1.6336e-3 * a ** 2 + 3.3644e-5 * a ** 3 - 3.4265e-7 * a ** 4 + 1.6893e-9 * a ** 5 - 3.0334e-12 * a ** 6;
    case "venus":
      return a < 163.7
        ? -4.384 + d - 1.044e-3 * a + 3.687e-4 * a ** 2 - 2.814e-6 * a ** 3 + 8.938e-9 * a ** 4
        : 236.05828 + d - 2.81914 * a + 8.39034e-3 * a ** 2;
    case "mars":
      return -1.601 + d + 2.267e-2 * a - 1.302e-4 * a ** 2;
    case "jupiter":
      return -9.395 + d + 3.7e-4 * a + 6.16e-4 * a ** 2;
    case "saturn": {
      const beta = Math.abs(input.ringTilt ?? 0) * R;
      return -8.914 + d - 1.825 * Math.sin(beta) + 0.026 * a - 0.378 * Math.sin(beta) * Math.exp(-2.25 * a);
    }
  }
}

export interface WarDecision {
  winner: Graha;
  loser: Graha;
  rule: "venus" | "brightness" | "north";
}

/**
 * The winner of a planetary war: Venus always; else the planet usually dimmer wins when it is the
 * brighter (by magnitude, when magnitudes are given); else the more northern declination.
 */
export function decidePlanetaryWar(
  a: StarPlanet,
  b: StarPlanet,
  declinations: Readonly<Partial<Record<Graha, number>>>,
  magnitudes?: Readonly<Partial<Record<Graha, number>>>
): WarDecision {
  if (a === "venus" || b === "venus") return { winner: "venus", loser: a === "venus" ? b : a, rule: "venus" };
  const [dim, bright] = NATURAL_BRIGHTNESS_ORDER.indexOf(a) < NATURAL_BRIGHTNESS_ORDER.indexOf(b) ? [a, b] : [b, a];
  const md = magnitudes?.[dim];
  const mb = magnitudes?.[bright];
  if (md !== undefined && mb !== undefined && md < mb) return { winner: dim, loser: bright, rule: "brightness" };
  const da = declinations[a];
  const db = declinations[b];
  if (da === undefined || db === undefined) throw new Error(`Planetary war between ${a} and ${b} needs the planets' declinations`);
  return da >= db ? { winner: a, loser: b, rule: "north" } : { winner: b, loser: a, rule: "north" };
}
