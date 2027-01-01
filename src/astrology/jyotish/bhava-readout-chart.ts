/** Ephemeris wrapper for the bhava readout: positions and bhava cusps of a birth moment. Requires Swiss Ephemeris. */

import { HouseSystem, calculateHousesAtJulianDay } from "../swisseph";
import { readBhavas, type BhavaReadout, type BhavaReadoutOptions } from "./bhava-readout";
import { EphemerisTracker, calculateGeocentricBodies, julianDayOf, trueObliquity, type EphemerisUsage, type JyotishEphemeris, type NodeConvention } from "./bodies";
import type { ReadoutBody } from "./dasha-lord";
import { DEFAULT_NODE_CONVENTION, normalizeDegrees } from "./frames";
import { dhruvaLagnaFromAscendant, getDhruvaOrigin } from "./dhruva";
import type { NakshatraFrame } from "./index";
import { calculateLahiriAyanamsa } from "./lahiri";
import { nakshatraFromPosition } from "./nakshatra";
import { GRAHAS, type Graha } from "./relationships";

export interface BhavaReadoutChartInput extends BhavaReadoutOptions {
  /** UT instant of birth. */
  date: Date;
  latitude: number;
  longitude: number;
  /** Sign frame: "tropical" (default) or "lahiri". */
  frame?: "tropical" | "lahiri";
  /** Nakshatras of the cusps: "dhruva" (default) or "lahiri". */
  nakshatraFrame?: NakshatraFrame;
  node?: NodeConvention;
  /** Bhava cusps: "campanus" (default) or "sripati" (Porphyry). */
  cusps?: "campanus" | "sripati";
  ephemeris?: JyotishEphemeris;
  strictEphemeris?: boolean;
}

export interface BhavaReadoutChart extends BhavaReadout {
  frame: "tropical" | "lahiri";
  nakshatraFrame: NakshatraFrame;
  cusps: "campanus" | "sripati";
  ephemerisUsage: EphemerisUsage;
}

/** The bhava readout of a birth chart. Needs a birth time. */
export function getBhavaReadoutChart(input: BhavaReadoutChartInput): BhavaReadoutChart {
  const { date, latitude, longitude, frame = "tropical", nakshatraFrame = "dhruva", node = DEFAULT_NODE_CONVENTION, cusps = "campanus", ephemeris = "swiss", strictEphemeris, ...options } = input;
  if (frame !== "tropical" && frame !== "lahiri") throw new Error('frame must be "tropical" or "lahiri"');
  if (nakshatraFrame !== "dhruva" && nakshatraFrame !== "lahiri") throw new Error('nakshatraFrame must be "dhruva" or "lahiri"');
  if (cusps !== "campanus" && cusps !== "sripati") throw new Error('cusps must be "campanus" or "sripati"');
  const tracker = new EphemerisTracker(ephemeris, strictEphemeris);
  const jd = julianDayOf(date);
  const bodies = calculateGeocentricBodies(jd, ephemeris, tracker);
  const shift = frame === "lahiri" ? calculateLahiriAyanamsa(jd, ephemeris, tracker) : 0;
  const inFrame = (tropical: number) => normalizeDegrees(tropical - shift);
  const rahu = (node === "true" ? bodies.trueNode : bodies.meanNode).longitude;
  const longitudes: Record<ReadoutBody, number> = {
    ...(Object.fromEntries(GRAHAS.map((g) => [g, inFrame(bodies.planets[g].longitude)])) as Record<Graha, number>),
    rahu: inFrame(rahu),
    ketu: inFrame(rahu + 180),
  };
  const { houses } = calculateHousesAtJulianDay(jd, latitude, longitude, cusps === "campanus" ? HouseSystem.CAMPANUS : HouseSystem.PORPHYRIUS);
  const tropicalCusps = houses.length >= 13 ? houses.slice(1, 13) : houses.slice(0, 12);
  const cuspLongitudes = tropicalCusps.map(inFrame);
  const obliquity = trueObliquity(jd, ephemeris, tracker);
  const origin = nakshatraFrame === "dhruva" ? getDhruvaOrigin(jd, { tracker }) : null;
  const ayanamsa = origin ? 0 : calculateLahiriAyanamsa(jd, ephemeris, tracker);
  // Each cusp is a point of the ecliptic, read like the lagna.
  const cuspNakshatras = tropicalCusps.map((c) => (origin ? dhruvaLagnaFromAscendant(c, obliquity, origin) : nakshatraFromPosition(c - ayanamsa)));
  return { ...readBhavas({ longitudes, cuspLongitudes, cuspNakshatras }, options), frame, nakshatraFrame, cusps, ephemerisUsage: tracker.usage() };
}
