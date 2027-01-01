/**
 * "Dhruva" equatorial nakshatras.
 *
 * The calculation uses the following method:
 *
 *  - Anchor: the radio source Sgr A* at the Galactic Center, from its measured ICRS
 *    position and proper motion. (The origin of galactic coordinates, RA 266.405 deg,
 *    is a 1958 convention 43 arcsec away in right ascension, not the Galactic Center.)
 *  - `zeroRA = (GC_RA_of_date - (246 + 2/3)) mod 360`.
 *  - `nakPos = (actual RA of date - zeroRA) mod 360`; 27 equal sectors of
 *    40/3 deg, 4 padas of 10/3 deg each.
 *  - Bodies and anchor are both geocentric apparent places on the true equator and
 *    equinox of date: precession, nutation and annual aberration are in both. So
 *    nakPos is the difference in right ascension seen in the sky, and Sgr A* itself
 *    always stands at 246 2/3 deg, the middle of Mula. Bodies keep their actual
 *    ecliptic latitude (Swiss `SEFLG_EQUATORIAL`).
 *  - Lagna: RA of the tropical ASC at ecliptic latitude 0 with true obliquity.
 *  - Rahu is the latitude-0 node point (mean primary, true as a variant); Ketu is
 *    the antipode of the corresponding Rahu.
 *
 * It is NOT ecliptic longitude minus Lahiri and NOT Swiss ayanamsa mode 36.
 * Tropical rasis and tropical houses are reported separately and unchanged.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import {
  EphemerisTracker,
  type EphemerisCheckOptions,
  type EphemerisUsage,
  GeocentricBody,
  JyotishBodyId,
  JyotishEphemeris,
  NodeConvention,
  apparentPlaceFacts,
  assertFiniteGeo,
  calculateGeocentricBodies,
  julianDayOf,
  trueObliquity,
  tropicalAscendant,
  JYOTISH_BODY_IDS,
} from "./bodies";
import {
  JD_J2000,
  apparentPlaceOfDate,
  ecliptic0ToDeclination,
  ecliptic0ToRightAscension,
  icrsToFk5OfDate,
  normalizeDegrees,
  utcJdToTtJd,
} from "./frames";
import {
  NAKSHATRA_WIDTH_DEGREES,
  NakshatraPlacement,
  SignPlacement,
  nakshatraFromPosition,
  signPlacement,
} from "./nakshatra";

/** Explicit, named method constants. Never fitted to any fixture. */
export interface DhruvaConstants {
  /** Sgr A* ICRS right ascension at `gcEpoch`, degrees. */
  gcIcrsRightAscension: number;
  /** Sgr A* ICRS declination at `gcEpoch`, degrees. */
  gcIcrsDeclination: number;
  /** Julian year of the position. */
  gcEpoch: number;
  /** Proper motion in right ascension times cos(declination), milliarcseconds a year. */
  gcProperMotionRightAscension: number;
  /** Proper motion in declination, milliarcseconds a year. */
  gcProperMotionDeclination: number;
  /** Degrees subtracted from the GC RA of date to get the RA origin (246 + 2/3). */
  anchorOffsetDegrees: number;
  /** Nakshatra width (40/3 deg). */
  sectorWidthDegrees: number;
  /** Default dasha year length for this method, days. */
  yearLengthDays: number;
}

export const DHRUVA_CONSTANTS: Readonly<DhruvaConstants> = Object.freeze({
  // Xu et al. 2022 (ApJ 940, 15): 17h45m40.032863s, -29d00m28.24260s at 2020.0.
  gcIcrsRightAscension: (17 + 45 / 60 + 40.032863 / 3600) * 15,
  gcIcrsDeclination: -(29 + 28.2426 / 3600),
  gcEpoch: 2020,
  gcProperMotionRightAscension: -3.152,
  gcProperMotionDeclination: -5.586,
  anchorOffsetDegrees: 246 + 2 / 3,
  sectorWidthDegrees: NAKSHATRA_WIDTH_DEGREES,
  yearLengthDays: 365.2422,
});

export interface DhruvaOrigin {
  /** UT Julian day read on the UTC scale (as the reference does). */
  julianDayUt: number;
  /** Apparent right ascension of the GC, true equator and equinox of date, degrees. */
  gcRightAscensionOfDate: number;
  gcDeclinationOfDate: number;
  /** `(gcRightAscensionOfDate - anchorOffsetDegrees) mod 360`. */
  zeroRightAscension: number;
  constants: DhruvaConstants;
}

/** Date-specific GC anchor and RA origin. Requires Swiss Ephemeris, for the nutation and the Earth's velocity. */
export function getDhruvaOrigin(
  julianDayUt: number,
  { constants = DHRUVA_CONSTANTS, tracker = new EphemerisTracker("swiss") }: { constants?: DhruvaConstants; tracker?: EphemerisTracker } = {}
): DhruvaOrigin {
  if (!Number.isFinite(julianDayUt)) throw new Error("Finite Julian day required");
  const years = 2000 + (utcJdToTtJd(julianDayUt) - JD_J2000) / 365.25 - constants.gcEpoch;
  const degrees = years / 3_600_000;
  const mean = icrsToFk5OfDate(
    constants.gcIcrsRightAscension +
      (constants.gcProperMotionRightAscension * degrees) / Math.cos((constants.gcIcrsDeclination * Math.PI) / 180),
    constants.gcIcrsDeclination + constants.gcProperMotionDeclination * degrees,
    julianDayUt
  );
  const gc = apparentPlaceOfDate(mean, apparentPlaceFacts(julianDayUt, tracker));
  return {
    julianDayUt,
    gcRightAscensionOfDate: gc.rightAscension,
    gcDeclinationOfDate: gc.declination,
    zeroRightAscension: normalizeDegrees(gc.rightAscension - constants.anchorOffsetDegrees),
    constants,
  };
}

export interface DhruvaPoint extends NakshatraPlacement {
  /** Actual right ascension used (degrees, [0, 360)). */
  rightAscension: number;
  declination: number;
  /** Tropical ecliptic longitude of date (unchanged by the nakshatra frame). */
  longitude: number;
  /** Ecliptic latitude (0 for lagna and nodes). */
  latitude: number;
  /** Tropical rasi (sign of the tropical longitude); independent of nakshatra frame. */
  tropical: SignPlacement;
  /** Set for derived points (Ketu). */
  derivedFrom?: string;
}

/** Nakshatra placement for an actual RA against an origin. Mirrors the reference `nakshatra_position`. */
export function dhruvaPlacementFromRightAscension(
  rightAscension: number,
  origin: Pick<DhruvaOrigin, "zeroRightAscension">
): NakshatraPlacement & { rightAscension: number } {
  const ra = normalizeDegrees(rightAscension);
  return { rightAscension: ra, ...nakshatraFromPosition(ra - origin.zeroRightAscension) };
}

function point(
  rightAscension: number,
  declination: number,
  longitude: number,
  latitude: number,
  origin: DhruvaOrigin,
  derivedFrom?: string
): DhruvaPoint {
  const lon = normalizeDegrees(longitude);
  return {
    ...dhruvaPlacementFromRightAscension(rightAscension, origin),
    declination,
    longitude: lon,
    latitude,
    tropical: signPlacement(lon),
    ...(derivedFrom ? { derivedFrom } : {}),
  };
}

/** Build a Dhruva point from an already-computed geocentric body (actual latitude retained in its RA). */
export function dhruvaPointFromBody(body: GeocentricBody, origin: DhruvaOrigin): DhruvaPoint {
  return point(body.rightAscension, body.declination, body.longitude, body.latitude, origin);
}

/** Ketu as the antipode of a Rahu point: RA + 180, declination negated, longitude + 180. */
export function dhruvaKetuFromRahu(rahu: DhruvaPoint, origin: DhruvaOrigin, convention: NodeConvention): DhruvaPoint {
  return point(
    rahu.rightAscension + 180,
    -rahu.declination,
    rahu.longitude + 180,
    -rahu.latitude,
    origin,
    `${convention}_node antipode`
  );
}

/** Lagna point from a tropical ASC longitude and the true obliquity (ecliptic latitude 0). */
export function dhruvaLagnaFromAscendant(
  ascendantLongitude: number,
  trueObliquityDegrees: number,
  origin: DhruvaOrigin
): DhruvaPoint {
  return point(
    ecliptic0ToRightAscension(ascendantLongitude, trueObliquityDegrees),
    ecliptic0ToDeclination(ascendantLongitude, trueObliquityDegrees),
    ascendantLongitude,
    0,
    origin
  );
}

export type DhruvaPointId = JyotishBodyId | "rahu" | "ketu" | "lagna";

export interface DhruvaChart {
  origin: DhruvaOrigin;
  nodeConvention: NodeConvention;
  /** Sun..Saturn, Rahu/Ketu (selected node convention) and, when timed, Moon and lagna. */
  points: Partial<Record<DhruvaPointId, DhruvaPoint>>;
  /** Both node conventions side by side. */
  nodeVariants: Record<NodeConvention, { rahu: DhruvaPoint; ketu: DhruvaPoint }>;
  trueObliquity?: number;
  timed: boolean;
  ephemeris: JyotishEphemeris;
  /** Ephemeris that actually produced the numbers (detects a silent Moshier substitution). */
  ephemerisUsage: EphemerisUsage;
}

export interface DhruvaChartInput extends EphemerisCheckOptions {
  /** UT instant. */
  date: Date;
  /** Overrides `date` with an explicit UT Julian day (sub-second precision). */
  julianDayUt?: number;
  latitude: number;
  longitude: number;
  /** Mean node is primary (default); true node is exposed as a variant either way. */
  node?: NodeConvention;
  /** `false` excludes Moon and lagna (untimed births). Default `true`. */
  timed?: boolean;
  /** Swiss files (default) or Moshier. Moshier exists to reproduce the reference fixtures. */
  ephemeris?: JyotishEphemeris;
  constants?: DhruvaConstants;
}

/** Compute the Dhruva chart through the Swiss ephemeris. */
export function calculateDhruvaChart(input: DhruvaChartInput): DhruvaChart {
  const jd = input.julianDayUt ?? julianDayOf(input.date);
  assertFiniteGeo(jd, input.latitude, input.longitude);
  const timed = input.timed !== false;
  const ephemeris = input.ephemeris ?? "swiss";
  const node = input.node ?? DEFAULT_NODE_CONVENTION;
  const tracker = new EphemerisTracker(ephemeris, input.strictEphemeris);
  const origin = getDhruvaOrigin(jd, { constants: input.constants, tracker });
  const bodies = calculateGeocentricBodies(jd, ephemeris, tracker);

  const points: DhruvaChart["points"] = {};
  for (const id of JYOTISH_BODY_IDS) {
    if (!timed && id === "moon") continue;
    points[id] = dhruvaPointFromBody(bodies.planets[id], origin);
  }

  const meanRahu = dhruvaPointFromBody(bodies.meanNode, origin);
  const trueRahu = dhruvaPointFromBody(bodies.trueNode, origin);
  const nodeVariants = {
    mean: { rahu: meanRahu, ketu: dhruvaKetuFromRahu(meanRahu, origin, "mean") },
    true: { rahu: trueRahu, ketu: dhruvaKetuFromRahu(trueRahu, origin, "true") },
  };
  points.rahu = nodeVariants[node].rahu;
  points.ketu = nodeVariants[node].ketu;

  let obliquity: number | undefined;
  if (timed) {
    obliquity = trueObliquity(jd, ephemeris, tracker);
    points.lagna = dhruvaLagnaFromAscendant(tropicalAscendant(jd, input.latitude, input.longitude), obliquity, origin);
  }
  return { origin, nodeConvention: node, points, nodeVariants, trueObliquity: obliquity, timed, ephemeris, ephemerisUsage: tracker.usage() };
}
