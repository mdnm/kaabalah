/**
 * Jyotish: Dhruva (equatorial) and Lahiri (ecliptic sidereal) nakshatras,
 * chara karakas, Vimshottari and Yogini dashas. Calculation data and method
 * metadata only; no interpretation text.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import {
  DHRUVA_CONSTANTS,
  DhruvaChart,
  calculateDhruvaChart,
} from "./dhruva";
import { type Ayanamsa, LahiriChart, calculateLahiriChart } from "./lahiri";
import {
  KarakaBody,
  KarakaDegreeFrame,
  KarakaEighth,
  KarakaInput,
  KarakaResult,
  KarakaScheme,
  calculateCharaKarakas,
} from "./karakas";
import {
  DASHA_CAST_POINTS,
  DASHA_YEAR_KINDS,
  DASHA_YEAR_LENGTH_REFERENCES,
  DashaSchedule,
  dashaYearKindOf,
  generateDashaSchedule,
  type DashaCastPoint,
  type DashaDepth,
  type DashaYearKind,
} from "./dasha";
import { mergeEphemerisUsage, type EphemerisUsage, type JyotishEphemeris, type NodeConvention } from "./bodies";

export * from "./frames";
export * from "./nakshatra";
export * from "./dhruva";
export * from "./lahiri";
export * from "./karakas";
export * from "./dasha";
export * from "./dasha-timing";
export * from "./dasha-lookup";
export * from "./dasha-lord";
export * from "./dasha-texts";
export * from "./dasha-bhava-lords";
export * from "./dasha-deeper-texts";
export * from "./dasha-antar-ranking";
export * from "./dasha-lord-chart";
export * from "./node-readout";
export * from "./node-readout-chart";
export * from "./planet-summary";
export * from "./planet-summary-chart";
export * from "./varga-profiles";
export * from "./graha-avataras";
export * from "./bhava-readout";
export * from "./bhava-readout-chart";
export * from "./bhava-indications";
export * from "./varga-time-margins";
export * from "./rasi-dasha-subjects";
export * from "./rasi-dashas";
export * from "./kalachakra";
export * from "./rasi-dasha-chart";
export { DVARA_BAHYA_DASHAS, DVARA_BAHYA_METHOD, getDvaraBahya, readDvaraSign, type DvaraBahya, type DvaraBody, type DvaraInfluence, type DvaraReadingOptions, type DvaraSignReading } from "./dvara-bahya";
export { SECOND_STRENGTH_METHOD, getSecondStrength, type CombustionFacts, type SecondStrength, type SecondStrengthFactor, type SecondStrengthGrade, type SecondStrengthOptions, type SecondStrengthRole } from "./second-strength";
export * from "./prime-vertical";
export * from "./brightness";
export {
  DEFAULT_VARGA_VARIANTS, D2_VARIANTS, D10_VARIANTS, D24_VARIANTS, D30_VARIANTS, SUPPORTED_VARGAS, VARGA_NAMES, VARGA_VARIANT_METHOD,
  COMBINED_VARGA_PORTIONS, getCombinedVargaPortion, getVarga, getVargaAngularity, getVargaChart, isSupportedVarga, isVargottama,
  type D2Variant, type D10Variant, type D24Variant, type D30Variant, type VargaChart, type VargaChartOptions,
  type CombinedVargaPortion, type VargaAngularity, type VargaDivision, type VargaHousePlacement, type VargaOptions, type VargaPlacement,
} from "./vargas";
export * from "./jaimini";
export * from "./jaimini-counting";
export * from "./jaimini-shares";
export * from "./jaimini-yogas";
export * from "./jaimini-strength";
export * from "./jaimini-dasha";
export * from "./time-lagnas";
export * from "./time-lagnas-chart";
export * from "./yogada";
export * from "./jaimini-chart";
export * from "./panchanga";
export * from "./hora";
export * from "./nadika";
export * from "./tithyamsa";
export * from "./current-timing";
export * from "./relationships";
export * from "./padas";
export * from "./padas-varga";
export * from "./argala";
export * from "./drishti";
export * from "./shadbala";
export * from "./avasthas";
export * from "./avastha-chart";
export * from "./tara";
export * from "./compatibility-tables";
export * from "./compatibility";
export * from "./compatibility-chart";
export * from "./compatibility-interpretations";
export * from "./untimed-robustness";
export * from "./neecha-bhanga";
export * from "./relationship-capacity";
export * from "./avastha-interpretations";
export * from "./ashtakavarga";
export * from "./gochara";
export * from "./adityas";
export * from "./varga-deities";
export * from "./aditya-lunar-new-year";
export * from "./navamsa-deities";
export * from "./mudda";
export * from "./mudda-chart";
export * from "./mudda-timing";
export * from "./tajika";
export * from "./tajika-sahams";
export * from "./tajika-dasas";
export * from "./tajika-yogas";
export * from "./tajika-rectification";
export * from "./tajika-dvadasha";
export * from "./varshaphala";
export * from "./nakshatra-profiles";
export * from "./muhurta-checks";
export { evaluateMuhurtaCombinations, MUHURTA_RULES_METHOD, type MuhurtaCombinationKind } from "./muhurta-combinations";
export type { MuhurtaVara, CurrentElectionalOptions } from "./muhurta-factors";
export {
  JYOTISH_BODY_IDS,
  EphemerisTracker,
  mergeEphemerisUsage,
  type EphemerisCheckOptions,
  type EphemerisUsage,
  type GeocentricBodies,
  type GeocentricBody,
  type JyotishBodyId,
  type JyotishEphemeris,
  type NodeConvention,
} from "./bodies";

/**
 * Calculation methods and numerical validation limits.
 */
export const JYOTISH_METHODS = Object.freeze({
  version: "1.0.0",
  dhruva: {
    name: "Dhruva equatorial nakshatras (Galactic Center anchor)",
    provenance:
      "Equatorial nakshatra algorithm with fixed constants; constants are never calibrated against individual charts.",
    anchor: "The radio source Sgr A* at the Galactic Center: ICRS 17h45m40.032863s, -29d00m28.2426s at 2020.0, proper motion -3.152 and -5.586 mas a year (Xu et al. 2022).",
    anchorFrame:
      "Geocentric apparent place on the true equator and equinox of date, like the bodies: proper motion, IAU 2006 precession, nutation and annual aberration. Within 0.05 arcsec of ERFA from 1900 to 2050.",
    equinoxTimeScale: "Input Julian date read on the UTC scale, converted UTC->TAI->TT (leap seconds, +32.184 s).",
    origin: "zeroRA = (GC_RA_of_date - (246 + 2/3)) mod 360",
    bodyFrame:
      "Swiss geocentric apparent equatorial RA (SEFLG_EQUATORIAL: true equator/equinox of date, nutation, aberration, light-time) with actual ecliptic latitude retained.",
    lagna: "RA of the tropical ASC at ecliptic latitude 0 using true obliquity.",
    nodes: "Latitude-0 node point; true node by default, mean node variant; Ketu = antipode of the corresponding Rahu.",
    sectors: "27 equal sectors of 40/3 degrees; pada = floor(4 * elapsedFraction) + 1.",
    notEquivalentTo: ["ecliptic longitude minus Lahiri ayanamsa", "Swiss sidereal mode 36"],
    defaultYearLengthDays: DHRUVA_CONSTANTS.yearLengthDays,
  },
  lahiri: {
    name: "Lahiri (Chitrapaksha) sidereal comparison",
    frame: "Swiss sidereal mode 1, apparent, nutation included; ascendant = tropical ASC minus the same true ayanamsa.",
    nakshatras: "Ecliptic sidereal longitude / (40/3).",
    wholeSign: "Houses counted from the sidereal ascendant's sign.",
    referenceYearLengthDays: DASHA_YEAR_LENGTH_REFERENCES.lahiriReference,
  },
  karakas:
    "Degree-in-sign ranking. 7 scheme (default): Sun to Saturn, the Matrukaraka is also the Putrakaraka and the 5th is the Pitrukaraka (Upadesa Sutras 1.1.14-19). 8 scheme: the lagna is the eighth factor; Rahu, ranked by 30 - degree (BPHS 32.1-2), only on request.",
  vargas: {
    name: "Parashari divisional charts D1 to D60 (sixteen vargas)",
    provenance: "Brihat Parashara Hora Shastra rules; pure arithmetic on an ecliptic longitude, no ephemeris call.",
    frame: "The caller chooses the frame (tropical by default: tropical rasis with Vedic techniques); nothing is converted here.",
    supported: [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60],
    degree: "Position inside the varga sign scaled back to [0, 30); the parasari D30 scales across each unequal part.",
    d2: "Same sign then seventh by default. Choose parasari for Leo and Cancer by parity.",
    d9: "Fire signs from Aries, earth from Capricorn, air from Libra, water from Cancer.",
    vargottama:
      "Same sign in the D1 and the D9, both read from the one longitude supplied (tropical unless the caller converts): first navamsa of a movable sign, fifth of a fixed sign, ninth of a dual sign.",
    d30: "Thirty equal parts by default, one sign per degree counted on from Aries. Choose parasari for the unequal division (5/5/8/7/5 degrees; Mars, Saturn, Jupiter, Mercury, Venus), reversed for even signs.",
    d60: "Counted from the sign itself, 0.5 degree each, same for odd and even signs.",
    houses: "Whole-sign houses counted from the varga lagna when a lagna is supplied.",
  },
  jaimini: {
    counting: "Odd signs forward and even signs backward for relative signs in the combined chart. Padas, numbered bhavas and ordinary years count forward. Only Ketu reverses argala.",
    upapada: "Project the actual tenth cusp by default. The MC and lagna-relative bases are separate options.",
    timeLagnas: "From the Sun at birth by default, by the time since the Yamakoti sunrise (disc centre, no refraction), in sixtieths of the day from sunrise to sunrise. Yogada uses D1, D9 and D3.",
    signPeriods: "Caranavamsa (primary) starts at the navamsa lagna or its mirror and always runs forward, with its sub-periods by the same rule. The lagna-started Chara of the older reading follows the lagna's parity, and its sub-period order is inferred. Drig starts at Mars's sign, whose modality (dual signs by parity) sets one direction for every peak and listing; the other peak models are options. Each runs one round of twelve signs unless a span is asked for. These are calculation conventions without predictive validation.",
    karakamsha: "Navamsa sign of the Atmakaraka, always the highest of the seven grahas (never the eighth factor of an 8 ranking); Svamsa is the same sign.",
    rasiDrishti:
      "Movable aspect fixed signs except the adjacent (next) one; fixed aspect movable except the adjacent (previous) one; dual aspect the other three duals.",
    yogakarakas:
      "One planet ruling a kendra (4,7,10) and a trikona (5,9) by whole-sign houses and traditional rulers is a yogakaraka alone, when it stands in an angle or a trine (BPHS 34.13-14); the 1st, both angle and trine, is left out. The pairs each lagna's verses name or refuse (BPHS 34.19-44) are a separate fact and need a link between the two planets (34.11-12).",
    parivartana: "Mutual exchange of signs between two of the seven classical planets by traditional rulership.",
  },
  dashas: {
    from:
      "Cast from the Moon's nakshatra by default; `dashaFrom` casts from the lagna's or the Sun's nakshatra in the same frame (balance = that point's elapsed fraction). The lagna changes nakshatra in about an hour, so it needs a birth time accurate to the second. The Mudda dasa always counts from the birth Moon.",
    years:
      "A dasha year is 360 days of some kind (`DASHA_YEAR_KINDS`): saura (tropical year, 365.2422, the Dhruva default and the year the old texts mean), sidereal (365.25636), savana (360 civil days), nakshatra (360 sidereal days, 359.017), lunar (360 tithis, 354.367), julian (365.25, the Lahiri reference). `dashaYear` names one; `yearLengthDays` overrides both.",
    vimshottari: "120 years; lord sequence ketu venus sun moon mars rahu jupiter saturn mercury.",
    yogini: "36 years; chosen '(nakshatraNumber + 3) mod 8' convention; not matched to another program's Yogini output.",
    intervals: "half-open [start, end); first maha keeps its pre-birth start",
  },
  validation: {
    layers: [
      "Unit/invariant tests (synthetic): sector/pada boundaries, RA wrap, Ketu antipode, durations, half-open boundaries.",
      "Independent numerical reference (synthetic fixtures generated by the reference Python implementation: Astropy 8.0.2, pyerfa 2.0.1.5, pyswisseph 2.10.3.2).",
      "The apparent place of the Galactic Center agrees with ERFA (pyerfa 2.0.1.5) within 0.05 arcsec from 1900 to 2050. No constant was fitted to a chart or to other software, and exact date parity with other software is not claimed.",
    ],
    residualStatement:
      "Placement labels and calendar dates are validated separately. Frame mathematics matches the reference to well under 1e-6 degrees; ephemeris differences (Swiss files vs Moshier) are recorded separately.",
  },
});

export type NakshatraFrame = "dhruva" | "lahiri";

export interface JyotishChartInput {
  /** UT instant of birth. */
  date: Date;
  latitude: number;
  longitude: number;
  /** Frame for nakshatras/dashas. Default "dhruva". */
  nakshatraFrame?: NakshatraFrame;
  /** Zero point of the sidereal chart (`chart.lahiri`) and of what is read from it: "lahiri" (default) or "galactic-plane". */
  ayanamsa?: Ayanamsa;
  /** Node convention for Rahu/Ketu. Default "true". */
  node?: NodeConvention;
  /** Dasha year length in days; overrides `dashaYear`. Default 365.2422 (dhruva) or 365.25 (lahiri reference). */
  yearLengthDays?: number;
  /** Named dasha year (`DASHA_YEAR_KINDS`). Default "saura" (dhruva) or "julian" (lahiri reference). */
  dashaYear?: DashaYearKind;
  /** Point whose nakshatra starts the Vimshottari and Yogini dashas. Default "moon". */
  dashaFrom?: DashaCastPoint;
  /** 7 (default) or 8, the lagna being the eighth factor. */
  karakaScheme?: KarakaScheme;
  /** Frame of the karaka degrees. Default: tropical for dhruva, sidereal for lahiri. */
  karakaDegreeFrame?: KarakaDegreeFrame;
  /** Default true. Untimed: no Moon, lagna, karakas, or dashas. */
  timed?: boolean;
  ephemeris?: JyotishEphemeris;
  /**
   * Throw `SwissEphEphemerisMismatchError` if Swiss Ephemeris substitutes another ephemeris
   * (for example Moshier outside the installed .se1 range). Default false: the substitution is
   * then reported in `ephemerisUsage` instead of being silent.
   */
  strictEphemeris?: boolean;
  /** Exclusive end of dasha generation; default one full cycle. */
  through?: Date;
  /** Dasha levels stored: 1 maha, 2 antar (default), 3 pratyantar, 4 sookshma, 5 prana. */
  dashaDepth?: DashaDepth;
}

export interface JyotishChart {
  method: typeof JYOTISH_METHODS;
  nakshatraFrame: NakshatraFrame;
  node: NodeConvention;
  /** Always computed: tropical rasis/longitudes live on each point (`tropical`). */
  dhruva: DhruvaChart;
  lahiri: LahiriChart;
  karakas?: KarakaResult;
  vimshottari?: DashaSchedule;
  yogini?: DashaSchedule;
  yearLengthDays: number;
  /** The named year of `yearLengthDays`, or "custom". */
  dashaYear: DashaYearKind | "custom";
  /** The point the dashas are cast from. */
  dashaFrom: DashaCastPoint;
  /** Ephemeris actually used by both frames combined (see `EphemerisUsage`). */
  ephemerisUsage: EphemerisUsage;
  /** Atmakaraka (same scheme) ranked on each frame's degrees; tropical and Lahiri can disagree. Timed charts only. */
  atmakarakaByFrame?: Record<VargaFrame, KarakaBody>;
}

/** Longitude frames for vargas and karakas: tropical, Lahiri sidereal, or the Dhruva nakshatra circle. */
export type VargaFrame = "tropical" | "lahiri" | "dhruva";
export const VARGA_FRAMES: readonly VargaFrame[] = ["tropical", "lahiri", "dhruva"];

/**
 * Longitudes of the chart's points in a frame: tropical ecliptic, Lahiri sidereal, or the position on
 * the Dhruva nakshatra circle ((nakshatra index + elapsed fraction) x 40/3, measured from the
 * Dhruva origin on the equator). Keys: sun..saturn, rahu, ketu and lagna (timed only).
 */
export function getFrameLongitudes(chart: Pick<JyotishChart, "dhruva" | "lahiri">, frame: VargaFrame): Record<string, number> {
  const out: Record<string, number> = {};
  const keys = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu", "lagna"] as const;
  for (const key of keys) {
    if (frame === "lahiri") {
      const p = key === "lagna" ? chart.lahiri.ascendant : chart.lahiri.points[key];
      if (p) out[key] = p.longitude;
    } else {
      const p = chart.dhruva.points[key];
      if (!p) continue;
      out[key] = frame === "tropical" ? p.longitude : (p.nakshatraIndex + p.elapsedFraction) * (40 / 3);
    }
  }
  return out;
}

const KARAKA_DEGREE_FRAME: Record<VargaFrame, KarakaDegreeFrame> = { tropical: "tropical", lahiri: "sidereal", dhruva: "dhruva" };

/** Chara karakas ranked on one frame's degrees. `eighth` is the eighth factor of the 8 scheme. */
export function getKarakasInFrame(
  chart: Pick<JyotishChart, "dhruva" | "lahiri" | "node">,
  frame: VargaFrame,
  scheme: KarakaScheme = 7,
  eighth: KarakaEighth = "lagna"
): KarakaResult {
  const longitudes = getFrameLongitudes(chart, frame);
  const bodies: KarakaBody[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];
  if (scheme === 8) bodies.push(eighth);
  const inputs: KarakaInput[] = bodies.map((body) => {
    const lon = longitudes[body];
    if (lon === undefined) throw new Error(`Missing point ${body}`);
    return { body, degreeInSign: lon - Math.floor(lon / 30) * 30 };
  });
  return calculateCharaKarakas(inputs, { scheme, eighth, degreeFrame: KARAKA_DEGREE_FRAME[frame], node: chart.node });
}

/** Top-level convenience: both frames are computed, dashas/karakas follow the selected one. */
export function getJyotishChart(input: JyotishChartInput): JyotishChart {
  const nakshatraFrame = input.nakshatraFrame ?? "dhruva";
  const node = input.node ?? DEFAULT_NODE_CONVENTION;
  const timed = input.timed !== false;
  const ephemeris = input.ephemeris ?? "swiss";
  const dashaFrom = input.dashaFrom ?? "moon";
  if (!DASHA_CAST_POINTS.includes(dashaFrom)) throw new Error(`Unknown dasha starting point: ${String(dashaFrom)}`);
  if (input.dashaYear !== undefined && !(input.dashaYear in DASHA_YEAR_KINDS)) {
    throw new Error(`Unknown dasha year: ${String(input.dashaYear)}`);
  }
  const yearLengthDays =
    input.yearLengthDays ??
    (input.dashaYear ? DASHA_YEAR_KINDS[input.dashaYear].days : undefined) ??
    (nakshatraFrame === "dhruva" ? DASHA_YEAR_LENGTH_REFERENCES.dhruva : DASHA_YEAR_LENGTH_REFERENCES.lahiriReference);
  const base = {
    date: input.date,
    latitude: input.latitude,
    longitude: input.longitude,
    node,
    timed,
    ephemeris,
    strictEphemeris: input.strictEphemeris,
  };
  const dhruva = calculateDhruvaChart(base);
  const lahiri = calculateLahiriChart({ ...base, ayanamsa: input.ayanamsa });

  const result: JyotishChart = {
    method: JYOTISH_METHODS,
    nakshatraFrame,
    node,
    dhruva,
    lahiri,
    yearLengthDays,
    dashaYear: dashaYearKindOf(yearLengthDays),
    dashaFrom,
    ephemerisUsage: mergeEphemerisUsage(dhruva.ephemerisUsage, lahiri.ephemerisUsage),
  };
  if (!timed) return result;

  const karakaFrame: KarakaDegreeFrame = input.karakaDegreeFrame ?? (nakshatraFrame === "dhruva" ? "tropical" : "sidereal");
  const scheme = input.karakaScheme ?? 7;
  const frameOfDegrees: Record<KarakaDegreeFrame, VargaFrame> = { tropical: "tropical", sidereal: "lahiri", dhruva: "dhruva" };
  result.karakas = getKarakasInFrame(result, frameOfDegrees[karakaFrame], scheme);
  const atmakarakaOf = (frame: VargaFrame) => getKarakasInFrame(result, frame, scheme).entries.find((e) => e.rank === 1)!.body;
  result.atmakarakaByFrame = { tropical: atmakarakaOf("tropical"), lahiri: atmakarakaOf("lahiri"), dhruva: atmakarakaOf("dhruva") };

  const start =
    nakshatraFrame === "dhruva"
      ? dhruva.points[dashaFrom]
      : dashaFrom === "lagna"
        ? lahiri.ascendant
        : lahiri.points[dashaFrom];
  if (start) {
    const common = {
      birth: input.date,
      moonNakshatraIndex: start.nakshatraIndex,
      moonElapsedFraction: start.elapsedFraction,
      from: dashaFrom,
      yearLengthDays,
      through: input.through,
      depth: input.dashaDepth,
    };
    result.vimshottari = generateDashaSchedule({ ...common, system: "vimshottari" });
    result.yogini = generateDashaSchedule({ ...common, system: "yogini" });
  }
  return result;
}
