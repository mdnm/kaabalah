/**
 * Mudda dasa: a one-year Vimshottari-type dasa for the Varshaphala (solar return) year.
 * Pure arithmetic; `mudda-chart.ts` adds the solar returns and the annual chart.
 *
 * - First lord: (completed years + birth nakshatra number - 2) mod 9, counted in the order
 *   Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury, Ketu, Venus (remainder 1 = Sun ... 0 = Venus).
 *   The birth Moon's nakshatra moves on by one nakshatra each year, so the sequence repeats every 27 years.
 * - Lengths: Vimshottari years / 120 of the actual year from one solar return to the next.
 * - First period: `balance` gives the first lord only the fraction of its period that the birth
 *   Moon had still to run in its nakshatra; the elapsed part closes the year, so that lord comes in
 *   two fragments. `full` starts the year with the whole first period.
 * - Sub-periods are proportional and start from the parent lord, in the same order.
 * - Intervals are half-open `[start, end)`.
 */

import { julianDayToDate } from "./dasha";
import { getBaladiAvastha } from "./avasthas";
import { getVarga, type VargaDivision } from "./vargas";
import {
  GRAHAS,
  SIGN_LORDS,
  getCompoundRelationship,
  isDebilitationSign,
  isExaltationSign,
  isOwnSign,
  type CompoundRelationship,
  type Graha,
} from "./relationships";
import pairNotes from "./dasha-pair-notes.json";

export const MUDDA_LORDS = ["sun", "moon", "mars", "rahu", "jupiter", "saturn", "mercury", "ketu", "venus"] as const;
export type MuddaLord = (typeof MUDDA_LORDS)[number];

export const MUDDA_YEARS: Readonly<Record<MuddaLord, number>> = Object.freeze({
  sun: 6, moon: 10, mars: 7, rahu: 18, jupiter: 16, saturn: 19, mercury: 17, ketu: 7, venus: 20,
});

export const MUDDA_FIRST_PERIODS = ["balance", "full"] as const;
export type MuddaFirstPeriod = (typeof MUDDA_FIRST_PERIODS)[number];

export type MuddaLevel = "maha" | "antar" | "pratyantar";
const LEVELS: readonly MuddaLevel[] = ["maha", "antar", "pratyantar"];

/** The vargas read for each period lord. */
export const MUDDA_VARGAS = [1, 60, 45, 40] as const satisfies readonly VargaDivision[];
export type MuddaVarga = (typeof MUDDA_VARGAS)[number];

export const MUDDA_METHOD = Object.freeze({
  firstLord:
    "(completed years + birth nakshatra number - 2) mod 9 in the order Sun, Moon, Mars, Rahu, Jupiter, Saturn, Mercury, Ketu, Venus; remainder 1 is the Sun and 0 is Venus.",
  completedYears: "Years completed at the solar return that opens the year (the return marks the completion).",
  lengths: "Vimshottari years / 120 of the actual interval from this solar return to the next.",
  returnTarget:
    "The return is solved for the natal Sun as computed (`returnTarget: \"exact\"`, default). `\"arcsecond\"` floors it to the whole arcsecond (the return then comes up to 24 seconds earlier).",
  firstPeriod: {
    balance:
      "Default. The first lord runs only the fraction of its period that the birth Moon had still to run in its nakshatra (the balance of the birth dasa); the elapsed fraction closes the year, so the first lord comes in two fragments.",
    full: "The first lord runs its whole period from the solar return; the year ends with the lord before it. The other common reading: when Mudda dates from another calculation do not match, check which of the two it uses before anything else.",
  } satisfies Record<MuddaFirstPeriod, string>,
  subPeriods: "Proportional (parent length x lord years / 120), starting from the parent lord in the same order.",
  birthNakshatra: "The birth Moon's nakshatra in the chosen frame (Dhruva by default); the frame changes the balance.",
  intervals: "half-open [start, end)",
  readings: {
    vargas:
      "Each lord is read in the annual chart's rasi (D1), Shashtiamsa (D60), Akshavedamsa (D45) and Khavedamsa (D40): the maha lord matters most in the D60, the antar lord in the D45 (how things are set up) and the D40 (the extremes).",
    dignity:
      "Parashara dignity, not Tajika: exalted, debilitated or own sign by sign; otherwise the compound (natural plus temporary) relationship of the planet to the lord of the sign it occupies, the temporary part read once from the signs of the annual rasi and carried into every varga.",
    dead: "Dead: the last 6 degrees of an odd sign or the first 6 degrees of an even sign (Baladi Mrita), measured with the degree inside the varga sign.",
    nodes: "Rahu and Ketu act for the lord of the sign they occupy; Rahu also always acts for Saturn and Ketu for Mars.",
    antar:
      "The antar lord's house counted from the maha lord in the D60: 6, 8 or 12 uncomfortable; 1, 4, 7, 10, 5 or 9 comfortable; the others neutral. An antar lord that disposits the maha lord in the D60 marks a very important time.",
    houses: "Whole-sign houses from the lagna of each varga; houses ruled by traditional sign lords.",
    pairNotes: "Fixed notes for some maha/antar pairs; `basis` is `anecdote` where the note rests on a single reported case.",
  },
});

const mod = (n: number, m: number) => ((n % m) + m) % m;

/** First Mudda lord of the year after `completedYears` completed years. */
export function getMuddaFirstLord(completedYears: number, birthNakshatraNumber: number): { lord: MuddaLord; remainder: number } {
  if (!Number.isInteger(completedYears) || completedYears < 0) throw new Error("completedYears must be a non-negative integer");
  if (!Number.isInteger(birthNakshatraNumber) || birthNakshatraNumber < 1 || birthNakshatraNumber > 27) {
    throw new Error("birthNakshatraNumber must be an integer 1..27");
  }
  const remainder = mod(completedYears + birthNakshatraNumber - 2, 9);
  return { lord: MUDDA_LORDS[mod(remainder - 1, 9)], remainder };
}

export interface MuddaPeriod {
  level: MuddaLevel;
  lord: MuddaLord;
  /** Lords from the maha down to this period. */
  path: MuddaLord[];
  /** Clipped to the year: inclusive start, exclusive end (JD UT). */
  startJd: number;
  endJd: number;
  start: Date;
  end: Date;
  days: number;
  /** Whole span of this lord at this level; differs from start/end only for a fragment. */
  nominalStartJd: number;
  nominalEndJd: number;
  /** `balance` only: the two pieces of the first lord's period (or of a sub-period cut by the year). */
  fragment?: "opening" | "closing";
  periods?: MuddaPeriod[];
}

export interface MuddaPeriodsInput {
  /** JD UT of the solar return that opens the year. */
  returnJd: number;
  /** JD UT of the next solar return. */
  nextReturnJd: number;
  completedYears: number;
  /** Birth Moon's nakshatra, 1..27, in the chosen frame. */
  birthNakshatraNumber: number;
  /** Fraction of that nakshatra the birth Moon had already crossed, [0, 1). Used by `balance`. */
  birthElapsedFraction: number;
  /** Default "balance". */
  firstPeriod?: MuddaFirstPeriod;
  /** 1 maha, 2 antar (default), 3 pratyantar. */
  depth?: 1 | 2 | 3;
}

export interface MuddaPeriods {
  firstLord: MuddaLord;
  remainder: number;
  firstPeriod: MuddaFirstPeriod;
  completedYears: number;
  yearLengthDays: number;
  /** `balance`: share of the first lord's period run at the start of the year. */
  openingFraction: number;
  periods: MuddaPeriod[];
  intervalConvention: "half-open [start, end)";
}

function subdivide(
  parent: { lord: MuddaLord; path: MuddaLord[]; a: number; b: number },
  level: number,
  depth: number,
  from: number,
  to: number
): MuddaPeriod[] {
  const out: MuddaPeriod[] = [];
  const span = parent.b - parent.a;
  let cursor = parent.a;
  const first = MUDDA_LORDS.indexOf(parent.lord);
  for (let k = 0; k < 9; k++) {
    const lord = MUDDA_LORDS[(first + k) % 9];
    const a = cursor;
    const b = k === 8 ? parent.b : cursor + (span * MUDDA_YEARS[lord]) / 120;
    cursor = b;
    const period = makePeriod(lord, [...parent.path, lord], a, b, level, depth, from, to);
    if (period) out.push(period);
  }
  return out;
}

function makePeriod(
  lord: MuddaLord,
  path: MuddaLord[],
  a: number,
  b: number,
  level: number,
  depth: number,
  from: number,
  to: number
): MuddaPeriod | undefined {
  const startJd = Math.max(a, from);
  const endJd = Math.min(b, to);
  if (!(endJd > startJd)) return undefined;
  const period: MuddaPeriod = {
    level: LEVELS[level],
    lord,
    path,
    startJd,
    endJd,
    start: julianDayToDate(startJd),
    end: julianDayToDate(endJd),
    days: endJd - startJd,
    nominalStartJd: a,
    nominalEndJd: b,
  };
  if (a < from) period.fragment = "opening";
  else if (b > to) period.fragment = "closing";
  if (level + 1 < depth) period.periods = subdivide({ lord, path, a, b }, level + 1, depth, from, to);
  return period;
}

/** The Mudda periods of one solar-return year. */
export function generateMuddaPeriods(input: MuddaPeriodsInput): MuddaPeriods {
  const { returnJd, nextReturnJd } = input;
  if (!Number.isFinite(returnJd) || !Number.isFinite(nextReturnJd) || !(nextReturnJd > returnJd)) {
    throw new Error("nextReturnJd must be after returnJd");
  }
  if (!(input.birthElapsedFraction >= 0 && input.birthElapsedFraction < 1)) throw new Error("birthElapsedFraction must be in [0, 1)");
  const firstPeriod = input.firstPeriod ?? "balance";
  if (!(MUDDA_FIRST_PERIODS as readonly string[]).includes(firstPeriod)) throw new Error(`Unknown firstPeriod: ${String(firstPeriod)}`);
  const depth = input.depth ?? 2;
  if (![1, 2, 3].includes(depth)) throw new Error("depth must be 1, 2 or 3");
  const { lord: firstLord, remainder } = getMuddaFirstLord(input.completedYears, input.birthNakshatraNumber);
  const yearLengthDays = nextReturnJd - returnJd;
  const elapsed = firstPeriod === "balance" ? input.birthElapsedFraction : 0;

  // One cycle of nine lords spans exactly the year; under `balance` it starts before the return
  // by the elapsed part of the first lord and a tenth slot (the first lord again) closes the year.
  const firstIndex = MUDDA_LORDS.indexOf(firstLord);
  let cursor = returnJd - (elapsed * yearLengthDays * MUDDA_YEARS[firstLord]) / 120;
  const periods: MuddaPeriod[] = [];
  const slots = elapsed > 0 ? 10 : 9;
  for (let k = 0; k < slots; k++) {
    const lord = MUDDA_LORDS[(firstIndex + k) % 9];
    const a = cursor;
    const b = k === slots - 1 && elapsed === 0 ? nextReturnJd : cursor + (yearLengthDays * MUDDA_YEARS[lord]) / 120;
    cursor = b;
    const period = makePeriod(lord, [lord], a, b, 0, depth, returnJd, nextReturnJd);
    if (period) periods.push(period);
  }

  return {
    firstLord,
    remainder,
    firstPeriod,
    completedYears: input.completedYears,
    yearLengthDays,
    openingFraction: 1 - elapsed,
    periods,
    intervalConvention: "half-open [start, end)",
  };
}

/** Maha, antar and pratyantar active at a JD (half-open). */
export function findActiveMudda(periods: readonly MuddaPeriod[], jd: number): MuddaPeriod[] {
  const chain: MuddaPeriod[] = [];
  let level: readonly MuddaPeriod[] | undefined = periods;
  while (level) {
    const hit: MuddaPeriod | undefined = level.find((p) => jd >= p.startJd && jd < p.endJd);
    if (!hit) break;
    chain.push(hit);
    level = hit.periods;
  }
  return chain;
}

// ---------------------------------------------------------------------------
// Readings of the period lords in the annual chart
// ---------------------------------------------------------------------------

export type MuddaDignity = "exalted" | "debilitated" | "own" | CompoundRelationship;

export interface MuddaVargaReading {
  division: MuddaVarga;
  sign: string;
  signIndex: number;
  /** Degree inside the varga sign, [0, 30). */
  degree: number;
  /** Whole-sign house from the varga lagna. */
  house: number;
  /** Lord of the sign occupied. */
  dispositor: Graha;
  /** Grahas only: Parashara dignity in this varga. */
  dignity?: MuddaDignity;
  /** Last 6 degrees of an odd sign or first 6 of an even sign, inside the varga sign. */
  dead: boolean;
  /** Rahu and Ketu: the grahas they act for (dispositor first) and their dignities in this varga. */
  actsFor?: { planet: Graha; dignity: MuddaDignity }[];
}

export interface MuddaLordReading {
  lord: MuddaLord;
  /** Grahas only: houses of the annual D1 it rules. */
  housesRuled: number[];
  vargas: Record<MuddaVarga, MuddaVargaReading>;
}

export type MuddaComfort = "comfortable" | "uncomfortable" | "neutral";

export interface MuddaAntarRelation {
  /** House of the antar lord counted from the maha lord in the D60. */
  d60HouseFromMaha: number;
  comfort: MuddaComfort;
  /** The antar lord disposits the maha lord in the D60. */
  disposesMaha: boolean;
}

export interface MuddaPairNote {
  pair: string;
  basis: "rule" | "anecdote";
  text: { en: string; pt: string };
}

/** Longitudes of the annual chart: the seven grahas, Rahu, Ketu and the lagna, in one frame. */
export type MuddaLongitudes = Record<Graha | "rahu" | "ketu" | "lagna", number>;

function dignityIn(planet: Graha, signIndex: number, rasiSigns: Record<Graha, number>): MuddaDignity {
  if (isExaltationSign(planet, signIndex)) return "exalted";
  if (isDebilitationSign(planet, signIndex)) return "debilitated";
  if (isOwnSign(planet, signIndex)) return "own";
  return getCompoundRelationship(planet, SIGN_LORDS[signIndex], rasiSigns);
}

/** Every Mudda lord read in the annual D1, D60, D45 and D40. */
export function readMuddaLords(longitudes: MuddaLongitudes): Record<MuddaLord, MuddaLordReading> {
  const lagnaD1 = getVarga(longitudes.lagna, 1).signIndex;
  const byVarga = {} as Record<MuddaVarga, { lagna: number; placements: Record<MuddaLord, ReturnType<typeof getVarga>>; signs: Record<Graha, number> }>;
  for (const division of MUDDA_VARGAS) {
    const placements = {} as Record<MuddaLord, ReturnType<typeof getVarga>>;
    for (const lord of MUDDA_LORDS) placements[lord] = getVarga(longitudes[lord], division);
    const signs = Object.fromEntries(GRAHAS.map((g) => [g, placements[g].signIndex])) as Record<Graha, number>;
    byVarga[division] = { lagna: getVarga(longitudes.lagna, division).signIndex, placements, signs };
  }
  const rasiSigns = byVarga[1].signs;
  const out = {} as Record<MuddaLord, MuddaLordReading>;
  for (const lord of MUDDA_LORDS) {
    const vargas = {} as Record<MuddaVarga, MuddaVargaReading>;
    for (const division of MUDDA_VARGAS) {
      const { lagna, placements, signs } = byVarga[division];
      const p = placements[lord];
      const dispositor = SIGN_LORDS[p.signIndex];
      const reading: MuddaVargaReading = {
        division,
        sign: p.sign,
        signIndex: p.signIndex,
        degree: p.degree,
        house: mod(p.signIndex - lagna, 12) + 1,
        dispositor,
        dead: getBaladiAvastha(p.signIndex * 30 + p.degree).state === "mrita",
      };
      if (lord === "rahu" || lord === "ketu") {
        const fixed: Graha = lord === "rahu" ? "saturn" : "mars";
        const planets = dispositor === fixed ? [dispositor] : [dispositor, fixed];
        reading.actsFor = planets.map((planet) => ({ planet, dignity: dignityIn(planet, signs[planet], rasiSigns) }));
      } else {
        reading.dignity = dignityIn(lord, p.signIndex, rasiSigns);
      }
      vargas[division] = reading;
    }
    const housesRuled =
      lord === "rahu" || lord === "ketu" ? [] : Array.from({ length: 12 }, (_, h) => h + 1).filter((h) => SIGN_LORDS[mod(lagnaD1 + h - 1, 12)] === lord);
    out[lord] = { lord, housesRuled, vargas };
  }
  return out;
}

/** How an antar lord stands to its maha lord in the D60. */
export function getMuddaAntarRelation(maha: MuddaLordReading, antar: MuddaLordReading): MuddaAntarRelation {
  const house = mod(antar.vargas[60].signIndex - maha.vargas[60].signIndex, 12) + 1;
  const comfort: MuddaComfort = [6, 8, 12].includes(house) ? "uncomfortable" : [1, 4, 7, 10, 5, 9].includes(house) ? "comfortable" : "neutral";
  return { d60HouseFromMaha: house, comfort, disposesMaha: maha.vargas[60].dispositor === antar.lord };
}

/** Fixed note for a maha/antar pair, if any. */
export function getDashaPairNote(maha: MuddaLord, antar: MuddaLord): MuddaPairNote | undefined {
  const pair = `${maha}/${antar}`;
  const note = (pairNotes as Record<string, { basis: "rule" | "anecdote"; text: { en: string; pt: string } }>)[pair];
  return note ? { pair, ...note } : undefined;
}
