/**
 * Ephemeris wrapper for the planet summary: computes the Dhruva and Lahiri charts and the bhava
 * cusps of a birth moment, then reads every graha and node. Requires Swiss Ephemeris.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import { HouseSystem, calculateHousesAtJulianDay } from "../swisseph";
import { EphemerisTracker, julianDayOf, mergeEphemerisUsage, type EphemerisUsage, type JyotishEphemeris, type NodeConvention } from "./bodies";
import type { DashaLordCusps } from "./dasha-lord-chart";
import { READOUT_BODIES, type ReadoutBody } from "./dasha-lord";
import { calculateDhruvaChart } from "./dhruva";
import { normalizeDegrees } from "./frames";
import type { NakshatraFrame } from "./index";
import { calculateLahiriChart } from "./lahiri";
import type { NakshatraPlacement } from "./nakshatra";
import { getPrimeVerticalFacts, type CombustionMethod } from "./prime-vertical";
import { readPlanetSummaries, type PlanetSummaryOptions, type PlanetSummaryReading } from "./planet-summary";

export interface PlanetSummaryChartInput extends PlanetSummaryOptions {
  /** UT instant of birth. */
  date: Date;
  latitude: number;
  longitude: number;
  /** Sign frame of signs, houses and cusps: "tropical" (default) or "lahiri". */
  frame?: "tropical" | "lahiri";
  /** Nakshatra frame: "dhruva" (default) or "lahiri". */
  nakshatraFrame?: NakshatraFrame;
  node?: NodeConvention;
  /** Bhava cusps: "campanus" (default), "sripati" (Porphyry) or "none". */
  cusps?: DashaLordCusps;
  /** Combustion by the setting of the planet and the Sun ("setting", default) or on the prime vertical. */
  combustion?: CombustionMethod;
  /** Default true. Untimed: no Moon, lagna, houses, cusps or combustion. */
  timed?: boolean;
  ephemeris?: JyotishEphemeris;
  strictEphemeris?: boolean;
}

export interface PlanetSummaryChart extends PlanetSummaryReading {
  frame: "tropical" | "lahiri";
  nakshatraFrame: NakshatraFrame;
  cusps: DashaLordCusps;
  ephemerisUsage: EphemerisUsage;
}

/** The planet summary of a birth chart. */
export function getPlanetSummaryChart(input: PlanetSummaryChartInput): PlanetSummaryChart {
  const frame = input.frame ?? "tropical";
  if (frame !== "tropical" && frame !== "lahiri") throw new Error('frame must be "tropical" or "lahiri"');
  const nakshatraFrame = input.nakshatraFrame ?? "dhruva";
  if (nakshatraFrame !== "dhruva" && nakshatraFrame !== "lahiri") throw new Error('nakshatraFrame must be "dhruva" or "lahiri"');
  const cusps = input.cusps ?? "campanus";
  if (!["campanus", "sripati", "none"].includes(cusps)) throw new Error('cusps must be "campanus", "sripati" or "none"');
  const timed = input.timed !== false;
  const base = {
    date: input.date,
    latitude: input.latitude,
    longitude: input.longitude,
    node: input.node ?? DEFAULT_NODE_CONVENTION,
    timed,
    ephemeris: input.ephemeris ?? "swiss",
    strictEphemeris: input.strictEphemeris,
  };
  const dhruva = calculateDhruvaChart(base);
  const lahiri = calculateLahiriChart(base);
  const shift = frame === "lahiri" ? lahiri.ayanamsa : 0;
  const inFrame = (tropical: number) => normalizeDegrees(tropical - shift);

  const longitudes: Partial<Record<ReadoutBody, number>> = {};
  const nakshatras: Partial<Record<ReadoutBody, NakshatraPlacement>> = {};
  for (const body of READOUT_BODIES) {
    const point = dhruva.points[body];
    if (!point) continue;
    longitudes[body] = inFrame(point.longitude);
    const nak = nakshatraFrame === "dhruva" ? point : lahiri.points[body];
    if (nak) nakshatras[body] = nak;
  }
  const lagnaPoint = dhruva.points.lagna;
  let cuspLongitudes: number[] | undefined;
  if (timed && cusps !== "none") {
    const houses = calculateHousesAtJulianDay(julianDayOf(input.date), input.latitude, input.longitude, cusps === "campanus" ? HouseSystem.CAMPANUS : HouseSystem.PORPHYRIUS);
    const list = houses.houses.length >= 13 ? houses.houses.slice(1, 13) : houses.houses.slice(0, 12);
    cuspLongitudes = list.map(inFrame);
  }

  const tracker = new EphemerisTracker(base.ephemeris, input.strictEphemeris);
  const nashta = timed
    ? getPrimeVerticalFacts(julianDayOf(input.date), input.latitude, input.longitude, base.ephemeris, tracker, { combustion: input.combustion }).conditions.nashta
    : undefined;

  const reading = readPlanetSummaries(
    {
      longitudes,
      ...(timed && lagnaPoint ? { lagna: inFrame(lagnaPoint.longitude) } : {}),
      ...(cuspLongitudes ? { cuspLongitudes } : {}),
      nakshatras,
      nashta,
    },
    { mercury: input.mercury }
  );
  return { ...reading, frame, nakshatraFrame, cusps, ephemerisUsage: mergeEphemerisUsage(mergeEphemerisUsage(dhruva.ephemerisUsage, lahiri.ephemerisUsage), tracker.usage()) };
}
