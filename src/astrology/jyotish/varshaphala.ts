/**
 * Ephemeris wrapper for the Tajika Varshaphala: the annual chart at the solar return, its house
 * cusps, Panchavargiya and Harsha Bala, Muntha, the office-bearers and year lord, and the 49
 * Sahams with their Mudda activators. Optional birth-time sensitivity of the Sahams.
 * Requires Swiss Ephemeris.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import { HouseSystem, calculateHousesAtJulianDay } from "../swisseph";
import { dateToJulianDay, julianDayToDate } from "./dasha";
import { calculateDhruvaChart } from "./dhruva";
import { calculateLahiriChart } from "./lahiri";
import { getFrameLongitudes } from "./index";
import { EphemerisTracker, mergeEphemerisUsage, type EphemerisUsage, type NodeConvention } from "./bodies";
import { normalizeDegrees } from "./frames";
import { getVarga } from "./vargas";
import { GRAHAS, type Graha } from "./relationships";
import { returnTargetLongitude, solarReturnNear, trackedSun, type ReturnTarget } from "./mudda-chart";
import {
  TAJIKA_METHOD,
  getHarshaBala,
  getPanchavargiyaBala,
  getTajikaAspect,
  getTajikaYearLord,
  type HarshaBala,
  type PanchavargiyaBala,
  type YearLord,
} from "./tajika";
import { SAHAM_IDS, SAHAM_METHOD, calculateSahams, type Saham, type SahamId } from "./tajika-sahams";
import { TAJIKA_DASA_METHOD, getHaddaDasa, getPatyayiniDasa, type HaddaDasa, type PatyayiniDasa, type TajikaPeriod } from "./tajika-dasas";
import { findBodyLongitudeCrossings, sampleBodyAtJd } from "../returns";
import { planetIdFor } from "./bodies";
import { getTajikaYogas, type TajikaYogaResult } from "./tajika-yogas";
import { getDvadashavargiBala, type DvadashavargiBala } from "./tajika-dvadasha";
import { SIGN_LORDS } from "./relationships";
import { Planet } from "../swisseph";

const TROPICAL_YEAR_DAYS = 365.2422;
const mod12 = (n: number) => ((n % 12) + 12) % 12;
const signOf = (longitude: number) => Math.min(11, Math.floor(normalizeDegrees(longitude) / 30));

export type TajikaDasaTiming = "days" | "sun";

export interface TajikaDasaTimingOptions {
  /** Default "days": shares of `yearLengthDays`. */
  patyayini?: TajikaDasaTiming;
  /** Default "sun": solar days, the Sun's motion from the return. */
  hadda?: TajikaDasaTiming;
  /** Year length for "days" timing. Default 365.2422. */
  yearLengthDays?: number;
}

export interface TimedTajikaPeriod<L extends string> extends Omit<TajikaPeriod<L>, "periods"> {
  start: Date;
  end: Date;
  startJd: number;
  endJd: number;
  periods?: TimedTajikaPeriod<L>[];
}

export interface VarshaphalaInput {
  /** UT instant of birth. */
  birth: Date;
  latitude: number;
  longitude: number;
  /** Years completed at the solar return that opens the year. */
  completedYears: number;
  /** Where the annual chart is cast. Default: the birthplace. */
  returnLatitude?: number;
  returnLongitude?: number;
  /** Frame of the signs. Default "tropical". */
  signFrame?: "tropical" | "lahiri";
  /** Rahu/Ketu convention (for the Muntha-Rahu reading). Default "true". */
  node?: NodeConvention;
  /**
   * Cusps for the cusp Sahams (2nd, 6th, 8th, 9th, 11th): `campanus` (default), `sripati` (the bhava
   * madhyas that trisect the quadrants, as the classical commentaries compute them) or `equal` (every
   * 30 degrees from the ascendant's degree).
   */
  sahamCusps?: SahamCuspSystem;
  /** When the Muntha lord takes the year (see `getTajikaYearLord`). Default "winner". */
  munthaFallback?: "winner" | "all";
  /** Panchavargiya navamsa enemy points: 1.5 (default) or 1.25. */
  navamsaEnemy?: 1.5 | 1.25;
  /** How the Patyayini and Hadda dasa shares become dates. */
  dasaTiming?: TajikaDasaTimingOptions;
  /** Recompute the lagna and Sahams with the birth time moved by -N..N minutes, one minute apart. */
  sensitivityMinutes?: number;
  /**
   * The natal Sun the return is solved for: `exact` (default) as computed; `arcsecond` floors it to
   * the whole arcsecond (the return then comes up to 24 s earlier).
   */
  returnTarget?: ReturnTarget;
  strictEphemeris?: boolean;
}

export interface VarshaphalaChart {
  julianDayUt: number;
  latitude: number;
  longitude: number;
  longitudes: Record<Graha | "rahu" | "ketu", number>;
  /** Daily motion of the seven grahas (negative when retrograde). */
  speeds: Record<Graha, number>;
  lagna: number;
  /** House cusps (Campanus by default), house 1 first, in the sign frame. */
  cusps: number[];
}

export interface VarshaphalaSensitivityRow {
  offsetMinutes: number;
  returnUtc: Date;
  lagna: number;
  /** Shashtiamsa (D60) sign index of the lagna and of each Saham. */
  d60: { lagna: number; sahams: Record<SahamId, number> };
}

export interface Varshaphala {
  completedYears: number;
  returnUtc: Date;
  nextReturnUtc: Date;
  signFrame: "tropical" | "lahiri";
  sahamCusps: SahamCuspSystem;
  natalLagna: number;
  chart: VarshaphalaChart;
  day: boolean;
  panchavargiya: Record<Graha, PanchavargiyaBala>;
  harsha: Record<Graha, HarshaBala>;
  /** Dvadashavargi Bala: auspicious and inauspicious divisions of each graha among the twelve. */
  dvadashavargi: Record<Graha, DvadashavargiBala>;
  yearLord: YearLord;
  muntha: YearLord["muntha"] & {
    /** House of the Muntha from the annual lagna and from the natal lagna (whole sign). */
    house: number;
    natalHouse: number;
    /** Rahu moving toward the Muntha (building year) or away from it (inward year). */
    rahu: "building" | "inward";
    /** Tajika aspect of each graha on the Muntha. */
    aspects: Record<Graha, number>;
  };
  /** Tajika aspect of each graha on the annual lagna. */
  aspectsToLagna: Record<Graha, number>;
  sahams: Record<SahamId, Saham & { effectiveness: SahamEffectiveness }>;
  /** Houses in focus this year, each with the reasons (see `SAHAM_EFFECTIVENESS_METHOD`). */
  focusHouses: { house: number; reasons: string[] }[];
  /** The sixteen Tajika yogas found in the annual chart. */
  yogas: TajikaYogaResult;
  dasas: {
    patyayini: Omit<PatyayiniDasa, "periods"> & { timing: TajikaDasaTiming; periods: TimedTajikaPeriod<PatyayiniDasa["periods"][number]["lord"]>[] };
    hadda: Omit<HaddaDasa, "periods"> & { timing: TajikaDasaTiming; periods: TimedTajikaPeriod<HaddaDasa["periods"][number]["lord"]>[] };
  };
  sensitivity?: VarshaphalaSensitivityRow[];
  method: { tajika: typeof TAJIKA_METHOD; sahams: typeof SAHAM_METHOD; dasas: typeof TAJIKA_DASA_METHOD; effectiveness: typeof SAHAM_EFFECTIVENESS_METHOD };
  ephemerisUsage: EphemerisUsage;
}

export const SAHAM_CUSP_SYSTEMS = ["campanus", "sripati", "equal"] as const;
export type SahamCuspSystem = (typeof SAHAM_CUSP_SYSTEMS)[number];

const SAHAM_HOUSE_SYSTEMS: Record<SahamCuspSystem, HouseSystem> = { campanus: HouseSystem.CAMPANUS, sripati: HouseSystem.PORPHYRIUS, equal: HouseSystem.EQUAL };

function annualChart(jd: number, latitude: number, longitude: number, frame: "tropical" | "lahiri", node: NodeConvention, strictEphemeris?: boolean, cuspSystem: SahamCuspSystem = "campanus") {
  const base = { date: julianDayToDate(jd), julianDayUt: jd, latitude, longitude, node, strictEphemeris };
  const dhruva = calculateDhruvaChart(base);
  const lahiri = calculateLahiriChart(base);
  const points = getFrameLongitudes({ dhruva, lahiri }, frame);
  const houses = calculateHousesAtJulianDay(jd, latitude, longitude, SAHAM_HOUSE_SYSTEMS[cuspSystem]);
  const shift = frame === "lahiri" ? normalizeDegrees(houses.ascendant - points.lagna) : 0;
  const cusps = houses.houses.slice(1, 13).map((c) => normalizeDegrees(c - shift));
  const chart: VarshaphalaChart = {
    julianDayUt: jd,
    latitude,
    longitude,
    longitudes: Object.fromEntries(["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"].map((k) => [k, points[k]])) as VarshaphalaChart["longitudes"],
    speeds: Object.fromEntries(GRAHAS.map((g) => [g, sampleBodyAtJd(planetIdFor(g), jd).speed])) as Record<Graha, number>,
    lagna: points.lagna,
    cusps,
  };
  return { chart, usage: mergeEphemerisUsage(dhruva.ephemerisUsage, lahiri.ephemerisUsage) };
}

function natalLagnaOf(birth: Date, latitude: number, longitude: number, frame: "tropical" | "lahiri", node: NodeConvention, strictEphemeris?: boolean) {
  const base = { date: birth, latitude, longitude, node, strictEphemeris };
  const dhruva = calculateDhruvaChart(base);
  const lahiri = calculateLahiriChart(base);
  return { lagna: getFrameLongitudes({ dhruva, lahiri }, frame).lagna, usage: mergeEphemerisUsage(dhruva.ephemerisUsage, lahiri.ephemerisUsage) };
}

const grahaLongitudes = (chart: VarshaphalaChart) => Object.fromEntries(GRAHAS.map((g) => [g, chart.longitudes[g]])) as Record<Graha, number>;

export const SAHAM_EFFECTIVENESS_METHOD = Object.freeze({
  conditions:
    "A Saham works in a year when its lord aspects the lagna; it is tied to the house it signifies (placed in it, or its lord is that house's lord or in Itthasala with it); it falls in the sign of the lagna or the Muntha; it is joined (same sign) by the lagna lord, the Muntha lord or the year lord; or its lord is in Itthasala with the lagna lord or the year lord.",
  strength:
    "A lord with Panchavargiya Bala of 5 or less cannot produce the Saham's result; the strength of the lord and of the planets aspecting the Saham colours it.",
  focus:
    "Houses in focus: the Muntha's house, the houses ruled by planets in the Muntha's or the lagna's sign, the houses of the year lord, the lagna lord and the Muntha lord and those they rule, the house of Punya Saham and the house of the Sun.",
  houses: "Whole-sign houses from the annual lagna.",
});

export interface SahamEffectiveness {
  /** Conditions met (ids from `SAHAM_EFFECTIVENESS_METHOD.conditions`). */
  reasons: Array<"lord-aspects-lagna" | "in-own-house" | "lord-is-house-lord" | "lord-itthasala-house-lord" | "in-lagna-sign" | "in-muntha-sign" | "joined-lagna-lord" | "joined-muntha-lord" | "joined-year-lord" | "lord-itthasala-lagna-lord" | "lord-itthasala-year-lord">;
  /** The lord's Panchavargiya Bala; 5 or less cannot produce. */
  lordPanchavargiya: number;
  canProduce: boolean;
  /** The Saham's house is among the focus houses. */
  inFocus: boolean;
}

function sahamEffectiveness(
  sahams: Record<SahamId, Saham>,
  chart: VarshaphalaChart,
  yearLord: YearLord,
  pvb: Record<Graha, PanchavargiyaBala>,
  yogas: TajikaYogaResult
): { sahams: Varshaphala["sahams"]; focusHouses: Varshaphala["focusHouses"] } {
  const lagnaSign = signOf(chart.lagna);
  const houseOf = (signIndex: number) => mod12(signIndex - lagnaSign) + 1;
  const lordOfHouse = (house: number) => SIGN_LORDS[mod12(lagnaSign + house - 1)];
  const housesRuledBy = (g: Graha) => Array.from({ length: 12 }, (_, h) => h + 1).filter((h) => lordOfHouse(h) === g);
  const signs = Object.fromEntries(GRAHAS.map((g) => [g, signOf(chart.longitudes[g])])) as Record<Graha, number>;
  const lagnaLord = SIGN_LORDS[lagnaSign];
  const munthaLord = yearLord.muntha.lord;
  const year = yearLord.yearLord;
  const itthasala = (a: Graha, b: Graha) =>
    a === b || yogas.yogas.some((y) => y.id === "itthasala" && y.kind !== "bhavishyata" && y.planets.includes(a) && y.planets.includes(b));

  const focus = new Map<number, Set<string>>();
  const mark = (house: number, reason: string) => {
    if (!focus.has(house)) focus.set(house, new Set());
    focus.get(house)!.add(reason);
  };
  mark(houseOf(yearLord.muntha.signIndex), "muntha");
  for (const g of GRAHAS) {
    if (signs[g] === yearLord.muntha.signIndex) for (const h of housesRuledBy(g)) mark(h, `lord-in-muntha:${g}`);
    if (signs[g] === lagnaSign) for (const h of housesRuledBy(g)) mark(h, `lord-in-lagna:${g}`);
  }
  for (const [role, g] of [["year-lord", year], ["lagna-lord", lagnaLord], ["muntha-lord", munthaLord]] as const) {
    mark(houseOf(signs[g]), role);
    for (const h of housesRuledBy(g)) mark(h, `${role}-rules`);
  }
  mark(sahams.punya.house, "punya");
  mark(houseOf(signs.sun), "sun");
  const focusHouses = [...focus.entries()].sort((a, b) => a[0] - b[0]).map(([house, reasons]) => ({ house, reasons: [...reasons] }));

  const out = {} as Varshaphala["sahams"];
  for (const id of SAHAM_IDS) {
    const sa = sahams[id];
    const reasons: SahamEffectiveness["reasons"] = [];
    if (getTajikaAspect(chart.longitudes[sa.lord], chart.lagna) > 0) reasons.push("lord-aspects-lagna");
    if (sa.bhava !== null) {
      const houseLord = lordOfHouse(sa.bhava);
      if (sa.house === sa.bhava) reasons.push("in-own-house");
      if (sa.lord === houseLord) reasons.push("lord-is-house-lord");
      else if (itthasala(sa.lord, houseLord)) reasons.push("lord-itthasala-house-lord");
    }
    if (sa.signIndex === lagnaSign) reasons.push("in-lagna-sign");
    if (sa.signIndex === yearLord.muntha.signIndex) reasons.push("in-muntha-sign");
    if (signs[lagnaLord] === sa.signIndex) reasons.push("joined-lagna-lord");
    if (signs[munthaLord] === sa.signIndex) reasons.push("joined-muntha-lord");
    if (signs[year] === sa.signIndex) reasons.push("joined-year-lord");
    if (sa.lord !== lagnaLord && itthasala(sa.lord, lagnaLord)) reasons.push("lord-itthasala-lagna-lord");
    if (sa.lord !== year && itthasala(sa.lord, year)) reasons.push("lord-itthasala-year-lord");
    const lordPanchavargiya = pvb[sa.lord].total;
    out[id] = { ...sa, effectiveness: { reasons, lordPanchavargiya, canProduce: lordPanchavargiya > 5, inFocus: focus.has(sa.house) } };
  }
  return { sahams: out, focusHouses };
}

/** Turn shares of the year into instants: civil days of a fixed year, or the Sun's motion from the return. */
function timeShares<L extends string>(
  periods: TajikaPeriod<L>[],
  timing: TajikaDasaTiming,
  returnJd: number,
  nextReturnJd: number,
  returnSun: number,
  yearLengthDays: number
): TimedTajikaPeriod<L>[] {
  const cache = new Map<number, number>();
  const at = (share: number): number => {
    const hit = cache.get(share);
    if (hit !== undefined) return hit;
    let jd: number;
    if (share <= 0) jd = returnJd;
    else if (timing === "days") jd = returnJd + share * yearLengthDays;
    else if (share >= 1) jd = nextReturnJd;
    else {
      const guess = returnJd + share * (nextReturnJd - returnJd);
      const found = findBodyLongitudeCrossings({
        body: Planet.SUN,
        targetLongitude: normalizeDegrees(returnSun + share * 360),
        from: julianDayToDate(guess - 8),
        to: julianDayToDate(guess + 8),
        stepDays: 0.5,
      }).crossings;
      if (found.length === 0) throw new Error("Failed to time a Tajika dasa period");
      jd = found.reduce((best, c) => (Math.abs(c.jd - guess) < Math.abs(best.jd - guess) ? c : best)).jd;
    }
    cache.set(share, jd);
    return jd;
  };
  return periods.map((p) => {
    const startJd = at(p.from);
    const endJd = at(p.to);
    const { periods: sub, ...rest } = p;
    return {
      ...rest,
      startJd,
      endJd,
      start: julianDayToDate(startJd),
      end: julianDayToDate(endJd),
      ...(sub ? { periods: timeShares(sub, timing, returnJd, nextReturnJd, returnSun, yearLengthDays) } : {}),
    };
  });
}

function tajikaDasas(chart: VarshaphalaChart, returnJd: number, nextReturnJd: number, returnSun: number, options: TajikaDasaTimingOptions = {}): Varshaphala["dasas"] {
  const yearLengthDays = options.yearLengthDays ?? TROPICAL_YEAR_DAYS;
  if (!(yearLengthDays > 0)) throw new Error("yearLengthDays must be positive");
  const patyayiniTiming = options.patyayini ?? "days";
  const haddaTiming = options.hadda ?? "sun";
  const patyayini = getPatyayiniDasa({ ...grahaLongitudes(chart), lagna: chart.lagna });
  const hadda = getHaddaDasa(chart.lagna);
  return {
    patyayini: { ...patyayini, timing: patyayiniTiming, periods: timeShares(patyayini.periods, patyayiniTiming, returnJd, nextReturnJd, returnSun, yearLengthDays) },
    hadda: { ...hadda, timing: haddaTiming, periods: timeShares(hadda.periods, haddaTiming, returnJd, nextReturnJd, returnSun, yearLengthDays) },
  };
}

/** The Varshaphala (Tajika annual chart) of one solar-return year. */
export function getVarshaphala(input: VarshaphalaInput): Varshaphala {
  const signFrame = input.signFrame ?? "tropical";
  const node = input.node ?? DEFAULT_NODE_CONVENTION;
  if (!Number.isInteger(input.completedYears) || input.completedYears < 0) throw new Error("completedYears must be a non-negative integer");
  const sensitivity = input.sensitivityMinutes ?? 0;
  if (!Number.isInteger(sensitivity) || sensitivity < 0 || sensitivity > 30) throw new Error("sensitivityMinutes must be an integer 0..30");
  const latitude = input.returnLatitude ?? input.latitude;
  const longitude = input.returnLongitude ?? input.longitude;

  const sunTracker = new EphemerisTracker("swiss", input.strictEphemeris);
  const yearOf = (birth: Date) => {
    const birthJd = dateToJulianDay(birth);
    const natalSun = returnTargetLongitude(trackedSun(sunTracker, birthJd), input.returnTarget);
    const returnJd = solarReturnNear(natalSun, birthJd + input.completedYears * TROPICAL_YEAR_DAYS);
    trackedSun(sunTracker, returnJd);
    return { natalSun, returnJd };
  };
  const { natalSun, returnJd } = yearOf(input.birth);
  const nextReturnJd = solarReturnNear(natalSun, returnJd + TROPICAL_YEAR_DAYS);
  trackedSun(sunTracker, nextReturnJd);
  const natal = natalLagnaOf(input.birth, input.latitude, input.longitude, signFrame, node, input.strictEphemeris);
  const sahamCusps = input.sahamCusps ?? "campanus";
  if (!(SAHAM_CUSP_SYSTEMS as readonly string[]).includes(sahamCusps)) throw new Error(`Unknown sahamCusps: ${String(sahamCusps)}`);
  const { chart, usage } = annualChart(returnJd, latitude, longitude, signFrame, node, input.strictEphemeris, sahamCusps);
  const longitudes = grahaLongitudes(chart);

  const panchavargiya = getPanchavargiyaBala(longitudes, { navamsaEnemy: input.navamsaEnemy });
  const yearLord = getTajikaYearLord({ longitudes, lagna: chart.lagna, natalLagna: natal.lagna, completedYears: input.completedYears, panchavargiya, munthaFallback: input.munthaFallback });
  const harsha = getHarshaBala(longitudes, chart.lagna, yearLord.day);
  const sahams = calculateSahams({ longitudes, lagna: chart.lagna, cusps: chart.cusps, day: yearLord.day });
  const yogas = getTajikaYogas({ longitudes, speeds: chart.speeds, lagna: chart.lagna });
  const effectiveness = sahamEffectiveness(sahams, chart, yearLord, panchavargiya, yogas);
  const aspectsOn = (point: number) => Object.fromEntries(GRAHAS.map((g) => [g, getTajikaAspect(longitudes[g], point)])) as Record<Graha, number>;
  const munthaSign = yearLord.muntha.signIndex;

  const result: Varshaphala = {
    completedYears: input.completedYears,
    returnUtc: julianDayToDate(returnJd),
    nextReturnUtc: julianDayToDate(nextReturnJd),
    signFrame,
    sahamCusps,
    natalLagna: natal.lagna,
    chart,
    day: yearLord.day,
    panchavargiya,
    harsha,
    dvadashavargi: getDvadashavargiBala(longitudes),
    yearLord,
    muntha: {
      ...yearLord.muntha,
      house: mod12(munthaSign - signOf(chart.lagna)) + 1,
      natalHouse: mod12(munthaSign - signOf(natal.lagna)) + 1,
      // Rahu moves backwards through the signs: it approaches a Muntha that lies behind it.
      rahu: normalizeDegrees(chart.longitudes.rahu - yearLord.muntha.longitude) < 180 ? "building" : "inward",
      aspects: aspectsOn(yearLord.muntha.longitude),
    },
    aspectsToLagna: aspectsOn(chart.lagna),
    sahams: effectiveness.sahams,
    focusHouses: effectiveness.focusHouses,
    yogas,
    dasas: tajikaDasas(chart, returnJd, nextReturnJd, natalSun, input.dasaTiming),
    method: { tajika: TAJIKA_METHOD, sahams: SAHAM_METHOD, dasas: TAJIKA_DASA_METHOD, effectiveness: SAHAM_EFFECTIVENESS_METHOD },
    ephemerisUsage: mergeEphemerisUsage(natal.usage, usage, sunTracker.usage()),
  };

  if (sensitivity > 0) {
    result.sensitivity = [];
    for (let offset = -sensitivity; offset <= sensitivity; offset++) {
      const birth = new Date(input.birth.getTime() + offset * 60000);
      const jd = offset === 0 ? returnJd : yearOf(birth).returnJd;
      const natalLagna = offset === 0 ? natal.lagna : natalLagnaOf(birth, input.latitude, input.longitude, signFrame, node, input.strictEphemeris).lagna;
      const shifted = offset === 0 ? chart : annualChart(jd, latitude, longitude, signFrame, node, input.strictEphemeris, sahamCusps).chart;
      const lons = grahaLongitudes(shifted);
      const day = getTajikaYearLord({ longitudes: lons, lagna: shifted.lagna, natalLagna, completedYears: input.completedYears }).day;
      const rowSahams = calculateSahams({ longitudes: lons, lagna: shifted.lagna, cusps: shifted.cusps, day });
      result.sensitivity.push({
        offsetMinutes: offset,
        returnUtc: julianDayToDate(jd),
        lagna: shifted.lagna,
        d60: {
          lagna: getVarga(shifted.lagna, 60).signIndex,
          sahams: Object.fromEntries(SAHAM_IDS.map((id) => [id, getVarga(rowSahams[id].longitude, 60).signIndex])) as Record<SahamId, number>,
        },
      });
    }
  }
  return result;
}

