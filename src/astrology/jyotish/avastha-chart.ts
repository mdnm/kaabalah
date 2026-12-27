/**
 * Ephemeris wrapper: the avasthas, Shad Bala and sputa drishti of a birth moment in one call.
 */

import { EphemerisTracker, ephemerisFlags, julianDayOf, mergeEphemerisUsage, planetIdFor, type EphemerisUsage } from "./bodies";
import {
  SHAYANADI_METHOD,
  SHAYANADI_PLANET_NUMBER,
  getLajjitadiAvasthas,
  getOtherAvasthas,
  getShayanadiAvastha,
  getShayanadiSubState,
  type ShayanadiSubState,
  type AvasthaChartInput,
  type LajjitadiMode,
  type LajjitadiWeights,
  type LajjitadiRules,
  type LajjitadiEnemyWaterSign,
  type LajjitadiResult,
  type OtherAvasthas,
  type ShayanadiState,
} from "./avasthas";
import { getSputaDrishtiMatrix, type SpecialAspectModel, type SputaDrishtiMatrixEntry } from "./drishti";
import { getJyotishChart } from "./index";
import { getPrimeVerticalFacts, type CombustionMethod } from "./prime-vertical";
import { getVarga, type VargaDivision } from "./vargas";
import { GRAHAS, getRelationshipTable, type Graha, type MercuryRule, type RelationshipEntry, type RelationshipMode } from "./relationships";
import { calculateShadBala, getShadBalaFacts, shadBalaCalculationOptions, type ShadBalaOptions, type ShadBalaResult } from "./shadbala";

export interface AvasthaOptions extends ShadBalaOptions {
  /** Lajjitaadi rules. Default "weighted". */
  mode?: LajjitadiMode;
  /** Lajjitaadi weights in weighted mode: "shad-bala" (default) or "virupa". */
  weights?: LajjitadiWeights;
  /** Weighted Lajjitaadi rule set: "masters" (default) or "heart". */
  lajjitadiRules?: LajjitadiRules;
  /** Weighted Lajjitaadi: what an enemy's water sign gives, "kshudhita" (default) or "trishita". */
  enemyWaterSign?: LajjitadiEnemyWaterSign;
  /** Weighted Lajjitaadi: count two rasis of one lord as joined. Default false. */
  sameLord?: boolean;
  /** Relationships for the Lajjitaadi set. Default "natural". */
  relationships?: RelationshipMode;
  /** Default "sputa" (weighted) or "sign" (bphs). */
  aspects?: "sign" | "sputa";
  specialAspects?: boolean | SpecialAspectModel;
  nodeAspects?: boolean;
  /** How Mercury is judged benefic or cruel for the Lajjitaadi: "majority" (default) or "bphs". */
  mercury?: MercuryRule;
  /** Shayanadi amsa: "pada" (default) or "navamsa". */
  shayanadiAmsa?: "pada" | "navamsa";
  /** Value 1..5 of the first sound of the native's name (NAME_SYLLABLE_VALUE), for the Shayanadi sub-states. Optional. */
  nameValue?: number;
  /** Relationships for Jagradadi (default natural) and Deeptadi (default compound). */
  jagradadiRelationships?: RelationshipMode;
  deeptadiRelationships?: RelationshipMode;
  /** Combustion for Kopa: by setting (default) or on the prime vertical. */
  combustion?: CombustionMethod;
  /** Divisional chart for the Lajjitaadi signs, conjunctions and aspects. Default 1 (the rasi). */
  varga?: VargaDivision;
}

export interface AvasthaChart {
  frame: "tropical" | "lahiri";
  chart: AvasthaChartInput;
  shadBala: ShadBalaResult;
  relationships: Record<Graha, Record<Graha, RelationshipEntry>>;
  drishti: SputaDrishtiMatrixEntry[];
  lajjitadi: LajjitadiResult;
  /** Baladi, Jagradadi and Deeptadi, each on its own. */
  other: Record<Graha, OtherAvasthas>;
  /**
   * Shayanadi of the nine bodies. Nakshatras come from the Dhruva frame with tropical signs and from
   * Lahiri with Lahiri signs; navamsa and ascendant from the chosen sign frame.
   */
  shayanadi: {
    nakshatraFrame: "dhruva" | "lahiri";
    amsa: "pada" | "navamsa";
    ghati: number;
    planets: Record<Graha | "rahu" | "ketu", { state: ShayanadiState; number: number; value: number; subState?: ShayanadiSubState }>;
    /** The name value used for the sub-states (absent when not given). */
    nameValue?: number;
    method: typeof SHAYANADI_METHOD;
  };
  ephemerisUsage: EphemerisUsage;
}

/**
 * Avasthas of a birth moment, with the Shad Bala that weights the Lajjitaadi rules.
 * Requires Swiss Ephemeris.
 */
export function getAvasthas(options: AvasthaOptions): AvasthaChart {
  const frame = options.frame ?? "tropical";
  const { facts, ephemerisUsage } = getShadBalaFacts(options);
  const shadBala = calculateShadBala(facts, options.date, shadBalaCalculationOptions(options));

  const ephemeris = options.ephemeris ?? "swiss";
  const tracker = new EphemerisTracker(ephemeris, options.strictEphemeris);
  const jd = julianDayOf(options.date);
  const speeds = Object.fromEntries(
    GRAHAS.map((g) => [g, tracker.calc(jd, planetIdFor(g), ephemerisFlags(ephemeris)).longitudeSpeed ?? 0])
  ) as Record<Graha, number>;

  const { nashta } = getPrimeVerticalFacts(jd, options.latitude, options.longitude, ephemeris, tracker, { combustion: options.combustion }).conditions;
  const chart: AvasthaChartInput = {
    longitudes: { ...facts.longitudes, rahu: facts.nodes!.rahu, ketu: facts.nodes!.ketu },
    ascendant: facts.ascendant,
    speeds,
    combust: Object.fromEntries(Object.entries(nashta).map(([g, fact]) => [g, fact.nashta])),
    declinations: facts.declinations,
    magnitudes: facts.magnitudes,
  };
  const totals = Object.fromEntries(GRAHAS.map((g) => [g, shadBala.planets[g].total])) as Record<Graha, number>;
  const lajjitadi = getLajjitadiAvasthas(chart, {
    mode: options.mode ?? "weighted",
    weights: options.weights,
    rules: options.lajjitadiRules,
    enemyWaterSign: options.enemyWaterSign,
    sameLord: options.sameLord,
    relationships: options.relationships,
    aspects: options.aspects,
    specialAspects: options.specialAspects,
    nodeAspects: options.nodeAspects,
    mercury: options.mercury,
    shadBala: totals,
    varga: options.varga,
    d2: options.d2,
  });
  const nakshatraFrame = frame === "lahiri" ? "lahiri" : "dhruva";
  const amsa = options.shayanadiAmsa ?? "pada";
  if (amsa !== "pada" && amsa !== "navamsa") throw new Error('shayanadiAmsa must be "pada" or "navamsa"');
  const jyotish = getJyotishChart({ date: options.date, latitude: options.latitude, longitude: options.longitude, node: options.node, ephemeris, strictEphemeris: options.strictEphemeris });
  const points = nakshatraFrame === "lahiri" ? jyotish.lahiri.points : jyotish.dhruva.points;
  // The running ghati (24 minutes) since the sunrise that opened the day.
  const ghati = Math.floor((options.date.getTime() - facts.sunrise.getTime()) / 1_440_000) + 1;
  const bodies = [...GRAHAS, "rahu", "ketu"] as const;
  const nameValue = options.nameValue;
  if (nameValue !== undefined && (!Number.isInteger(nameValue) || nameValue < 1 || nameValue > 5)) throw new Error("nameValue must be an integer 1..5");
  const withSubState = (b: (typeof bodies)[number], r: ReturnType<typeof getShayanadiAvastha>) =>
    nameValue === undefined ? r : { ...r, subState: getShayanadiSubState(r.number, b, nameValue) };
  const shayanadiPlanets = Object.fromEntries(
    bodies.map((b) => [
      b,
      withSubState(b, getShayanadiAvastha({
        nakshatraNumber: points[b]!.nakshatraIndex + 1,
        planetNumber: SHAYANADI_PLANET_NUMBER[b],
        amsa: amsa === "pada" ? points[b]!.pada : Math.min(8, Math.floor((chart.longitudes[b] % 30) / (30 / 9))) + 1,
        janmaNakshatra: points.moon!.nakshatraIndex + 1,
        ghati,
        ascendantSign: getVarga(facts.ascendant, 1).signIndex + 1,
      })),
    ])
  ) as AvasthaChart["shayanadi"]["planets"];
  const drishti = getSputaDrishtiMatrix(chart.longitudes, { special: options.specialAspects ?? true, nodes: options.nodeAspects === true }).entries;
  return {
    frame,
    chart,
    shadBala,
    relationships: getRelationshipTable(facts.longitudes),
    drishti,
    lajjitadi,
    other: getOtherAvasthas(chart, {
      jagradadiRelationships: options.jagradadiRelationships,
      deeptadiRelationships: options.deeptadiRelationships,
    }),
    shayanadi: { nakshatraFrame, amsa, ghati, planets: shayanadiPlanets, ...(nameValue !== undefined ? { nameValue } : {}), method: SHAYANADI_METHOD },
    ephemerisUsage: mergeEphemerisUsage(ephemerisUsage, tracker.usage(), jyotish.ephemerisUsage),
  };
}
