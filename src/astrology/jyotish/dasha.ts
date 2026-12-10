/**
 * Vimshottari (120-year) and Yogini (36-year) dashas, from the maha down to the
 * prana (five levels: maha, antar, pratyantar, sookshma, prana).
 *
 * Pure arithmetic, no ephemeris. Conventions (all explicit, none fitted):
 *
 *  - Birth balance: the nakshatra lord of the starting point (the Moon by
 *    default; the lagna or the Sun with `from`) began its maha
 *    `elapsedFraction * mahaYears * yearLengthDays` days BEFORE birth. That
 *    pre-birth start is kept as the first maha's `start` (`startsBeforeBirth`).
 *  - `yearLengthDays` is mandatory per call. Documented reference
 *    configurations: {@link DASHA_YEAR_LENGTH_REFERENCES} (Dhruva timelines used
 *    365.2422; the saved Lahiri comparison used 365.25, a reference
 *    configuration and not a claim about every Lahiri practitioner).
 *  - Antar lengths are proportional: `mahaLength * antarLordYears / totalYears`,
 *    starting from the maha lord and continuing in sequence order. Every lower
 *    level divides its parent the same way (`parentLength * lordYears /
 *    totalYears`, starting from the parent's lord), for Yogini as for
 *    Vimshottari. The last sub-period ends exactly on its parent's end.
 *  - The schedule stores levels down to `depth` (default 2, maha and antar);
 *    {@link getDashaSubPeriods} and `findActiveDasha(..., depth)` compute the
 *    lower ones on demand.
 *  - Intervals are half-open `[start, end)`; a boundary instant belongs to the
 *    period that STARTS there.
 *  - By default sub-periods that ended on or before birth are omitted from the
 *    first maha, at every stored level (`includePreBirthAntars` keeps them); the
 *    surviving first sub-period may start before birth.
 *  - Yogini: lords Mangala(1) .. Sankata(8), start index
 *    `(nakshatraNumber + 3 - 1) mod 8`, i.e. the common "(number + 3) mod 8"
 *    rule. This convention is chosen and implemented; it was NOT matched to
 *    another program's Yogini output.
 *  - Generation is bounded by `through` (default: one full cycle after birth)
 *    and `maxMahaPeriods`.
 */

import { NAKSHATRA_IDS, VIMSHOTTARI_LORDS, VIMSHOTTARI_YEARS } from "./nakshatra";

export type DashaSystem = "vimshottari" | "yogini";

export const YOGINI_LORDS = ["mangala", "pingala", "dhanya", "bhramari", "bhadrika", "ulka", "siddha", "sankata"] as const;
export const YOGINI_YEARS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8];

/** Named year-length reference configurations. */
export const DASHA_YEAR_LENGTH_REFERENCES = Object.freeze({
  /** Dhruva timeline year lengths. */
  dhruva: 365.2422,
  /** The saved Lahiri comparison. A reference configuration, not a universal claim. */
  lahiriReference: 365.25,
});

/**
 * Named dasha years. Each is 360 "days" of some kind, so a dasha year of 360 units is measured in
 * that unit. `saura` (360 days of one degree of the Sun's tropical motion, the tropical year) is the
 * Dhruva default; `julian` is the Lahiri reference configuration. The others are options.
 */
export const DASHA_YEAR_KINDS = Object.freeze({
  saura: { days: 365.2422, definition: "360 solar days, each one degree of the Sun's tropical motion: the tropical year." },
  sidereal: { days: 365.25636, definition: "The Sun's return to the same star (the sidereal year)." },
  savana: { days: 360, definition: "360 civil days, sunrise to sunrise." },
  nakshatra: {
    days: 359.01704,
    definition: "360 nakshatra days, each one rotation of the Earth against the stars (a sidereal day of 0.99726957 days).",
  },
  lunar: { days: 354.36706, definition: "360 tithis: twelve synodic months of 29.530588 days." },
  julian: { days: 365.25, definition: "The Julian year, kept as the Lahiri reference configuration." },
});
export type DashaYearKind = keyof typeof DASHA_YEAR_KINDS;
export const DASHA_YEAR_KIND_IDS = Object.keys(DASHA_YEAR_KINDS) as DashaYearKind[];

/** The named year whose length is `days` (to a millionth of a day), or "custom". */
export function dashaYearKindOf(days: number): DashaYearKind | "custom" {
  return DASHA_YEAR_KIND_IDS.find((kind) => Math.abs(DASHA_YEAR_KINDS[kind].days - days) < 1e-6) ?? "custom";
}

/**
 * The point whose nakshatra starts the dasha: the Moon (default), the lagna, or the Sun. The lagna
 * moves a nakshatra in about an hour, so casting from it needs a birth time accurate to the second.
 */
export type DashaCastPoint = "moon" | "lagna" | "sun";
export const DASHA_CAST_POINTS: readonly DashaCastPoint[] = ["moon", "lagna", "sun"];

const MS_PER_DAY = 86400000;
const UNIX_EPOCH_JD = 2440587.5;

export function dateToJulianDay(date: Date): number {
  return date.getTime() / MS_PER_DAY + UNIX_EPOCH_JD;
}
export function julianDayToDate(jd: number): Date {
  return new Date(Math.round((jd - UNIX_EPOCH_JD) * MS_PER_DAY));
}

interface SystemDefinition {
  lords: readonly string[];
  years: readonly number[];
  totalYears: number;
  startIndex(nakshatraIndex: number): number;
}

const SYSTEMS: Record<DashaSystem, SystemDefinition> = {
  vimshottari: {
    lords: VIMSHOTTARI_LORDS,
    years: VIMSHOTTARI_YEARS,
    totalYears: 120,
    startIndex: (n) => n % 9,
  },
  yogini: {
    lords: YOGINI_LORDS,
    years: YOGINI_YEARS,
    totalYears: 36,
    startIndex: (n) => (n + 1 + 3 - 1) % 8,
  },
};

export const DASHA_LEVELS = ["maha", "antar", "pratyantar", "sookshma", "prana"] as const;
export type DashaLevel = (typeof DASHA_LEVELS)[number];
/** Number of levels stored or looked up: 1 maha ... 5 prana. */
export type DashaDepth = 1 | 2 | 3 | 4 | 5;

export interface DashaPeriod {
  level: DashaLevel;
  lord: string;
  /** Julian day (UT) of the inclusive start. */
  startJd: number;
  /** Julian day (UT) of the exclusive end. */
  endJd: number;
  start: Date;
  end: Date;
  /** True when the period began before the birth instant. */
  startsBeforeBirth: boolean;
  /** Nominal length in the schedule's years. */
  years: number;
  /** Antars (maha only, when `depth` is 2 or more). */
  antars?: DashaPeriod[];
  /** The next level down (antar and below, when `depth` reaches it). */
  subPeriods?: DashaPeriod[];
}

export interface DashaBalance {
  /** Lord of the birth maha. */
  lord: string;
  mahaYears: number;
  /** Fraction of the birth maha already elapsed at birth (the Moon's elapsed fraction). */
  elapsedFraction: number;
  remainingFraction: number;
  elapsedDays: number;
  remainingDays: number;
  /** Remaining time expressed in `yearLengthDays` years. */
  remainingYears: number;
}

export interface DashaScheduleInput {
  system: DashaSystem;
  /** Birth instant. */
  birth: Date;
  /** Overrides `birth` with an explicit UT Julian day (sub-millisecond precision). */
  birthJulianDayUt?: number;
  /**
   * 0-based nakshatra index of the starting point in the SELECTED frame (Dhruva or Lahiri): the
   * Moon unless `from` says otherwise.
   */
  moonNakshatraIndex: number;
  /** The starting point's elapsed fraction in that nakshatra, [0, 1). */
  moonElapsedFraction: number;
  /** The point the nakshatra belongs to, echoed in the schedule. Default "moon". */
  from?: DashaCastPoint;
  /** Mandatory length of a dasha year in days. */
  yearLengthDays: number;
  /** Exclusive end of generation. Default: birth + one full cycle (120 / 36 years). */
  through?: Date;
  /** Keep sub-periods of the first maha that ended on/before birth. Default false. */
  includePreBirthAntars?: boolean;
  /** Levels stored: 1 maha, 2 antar (default), 3 pratyantar, 4 sookshma, 5 prana. */
  depth?: DashaDepth;
  /** Hard cap on generated mahas. Default 200. */
  maxMahaPeriods?: number;
}

export interface DashaSchedule {
  system: DashaSystem;
  yearLengthDays: number;
  totalYears: number;
  /** Levels stored in `mahas`. */
  depth: DashaDepth;
  birthJd: number;
  /** The point the dasha is cast from. */
  from: DashaCastPoint;
  /** Nakshatra of the starting point (`from`; the name is kept from when it was always the Moon). */
  moonNakshatra: { index: number; id: string; elapsedFraction: number };
  balance: DashaBalance;
  mahas: DashaPeriod[];
  /** Exclusive generation horizon (JD UT). */
  throughJd: number;
  /** True if `maxMahaPeriods` stopped generation before the horizon. */
  truncated: boolean;
  intervalConvention: "half-open [start, end)";
}

function makePeriod(
  level: DashaLevel,
  lord: string,
  startJd: number,
  endJd: number,
  birthJd: number,
  years: number
): DashaPeriod {
  return {
    level,
    lord,
    startJd,
    endJd,
    start: julianDayToDate(startJd),
    end: julianDayToDate(endJd),
    startsBeforeBirth: startJd < birthJd,
    years,
  };
}

function isDepth(depth: unknown): depth is DashaDepth {
  return depth === 1 || depth === 2 || depth === 3 || depth === 4 || depth === 5;
}

/** Children of `parent` in `def` (no recursion, no birth filter). */
function divide(def: SystemDefinition, parent: DashaPeriod, birthJd: number): DashaPeriod[] {
  const levelIndex = DASHA_LEVELS.indexOf(parent.level);
  if (levelIndex < 0 || levelIndex >= DASHA_LEVELS.length - 1) {
    throw new Error(`A ${String(parent.level)} period has no sub-periods`);
  }
  const lordIndex = def.lords.indexOf(parent.lord);
  if (lordIndex < 0) throw new Error(`Unknown lord for this system: ${String(parent.lord)}`);
  const level = DASHA_LEVELS[levelIndex + 1];
  const span = parent.endJd - parent.startJd;
  const out: DashaPeriod[] = [];
  let cursor = parent.startJd;
  for (let q = 0; q < def.lords.length; q++) {
    const i = (lordIndex + q) % def.lords.length;
    const end = q === def.lords.length - 1 ? parent.endJd : cursor + (span * def.years[i]) / def.totalYears;
    out.push(makePeriod(level, def.lords[i], cursor, end, birthJd, (parent.years * def.years[i]) / def.totalYears));
    cursor = end;
  }
  return out;
}

/** Fills the stored levels below `period` down to `depth`. */
function fill(def: SystemDefinition, period: DashaPeriod, depth: number, birthJd: number, dropPreBirth: boolean): void {
  const levelIndex = DASHA_LEVELS.indexOf(period.level);
  if (levelIndex + 1 >= depth) return;
  const children = divide(def, period, birthJd).filter((c) => !dropPreBirth || c.endJd > birthJd);
  for (const child of children) fill(def, child, depth, birthJd, dropPreBirth);
  if (period.level === "maha") period.antars = children;
  else period.subPeriods = children;
}

export function generateDashaSchedule(input: DashaScheduleInput): DashaSchedule {
  const def = SYSTEMS[input.system];
  if (!def) throw new Error(`Unknown dasha system: ${String(input.system)}`);
  const { yearLengthDays } = input;
  if (!Number.isFinite(yearLengthDays) || yearLengthDays <= 0) throw new Error("yearLengthDays must be a positive number");
  if (!Number.isInteger(input.moonNakshatraIndex) || input.moonNakshatraIndex < 0 || input.moonNakshatraIndex > 26) {
    throw new Error("moonNakshatraIndex must be an integer 0..26");
  }
  if (!(input.moonElapsedFraction >= 0 && input.moonElapsedFraction < 1)) {
    throw new Error("moonElapsedFraction must be in [0, 1)");
  }
  const depth = input.depth ?? 2;
  if (!isDepth(depth)) throw new Error("depth must be an integer 1..5");
  const birthJd = input.birthJulianDayUt ?? dateToJulianDay(input.birth);
  if (!Number.isFinite(birthJd)) throw new Error("Invalid birth instant");
  const throughJd = input.through ? dateToJulianDay(input.through) : birthJd + def.totalYears * yearLengthDays;
  const maxMahas = input.maxMahaPeriods ?? 200;

  let idx = def.startIndex(input.moonNakshatraIndex);
  const firstYears = def.years[idx];
  const elapsedDays = input.moonElapsedFraction * firstYears * yearLengthDays;
  let cursor = birthJd - elapsedDays;

  const balance: DashaBalance = {
    lord: def.lords[idx],
    mahaYears: firstYears,
    elapsedFraction: input.moonElapsedFraction,
    remainingFraction: 1 - input.moonElapsedFraction,
    elapsedDays,
    remainingDays: (1 - input.moonElapsedFraction) * firstYears * yearLengthDays,
    remainingYears: (1 - input.moonElapsedFraction) * firstYears,
  };

  const mahas: DashaPeriod[] = [];
  let truncated = false;
  let first = true;
  while (cursor < throughJd) {
    if (mahas.length >= maxMahas) {
      truncated = true;
      break;
    }
    const mahaYears = def.years[idx];
    const stop = cursor + mahaYears * yearLengthDays;
    const maha = makePeriod("maha", def.lords[idx], cursor, stop, birthJd, mahaYears);
    fill(def, maha, depth, birthJd, first && !input.includePreBirthAntars);
    mahas.push(maha);
    cursor = stop;
    idx = (idx + 1) % def.lords.length;
    first = false;
  }

  return {
    system: input.system,
    yearLengthDays,
    totalYears: def.totalYears,
    depth,
    birthJd,
    from: input.from ?? "moon",
    moonNakshatra: {
      index: input.moonNakshatraIndex,
      id: NAKSHATRA_IDS[input.moonNakshatraIndex],
      elapsedFraction: input.moonElapsedFraction,
    },
    balance,
    mahas,
    throughJd,
    truncated,
    intervalConvention: "half-open [start, end)",
  };
}

/** Convenience wrappers. */
export function generateVimshottariDasha(input: Omit<DashaScheduleInput, "system">): DashaSchedule {
  return generateDashaSchedule({ ...input, system: "vimshottari" });
}
export function generateYoginiDasha(input: Omit<DashaScheduleInput, "system">): DashaSchedule {
  return generateDashaSchedule({ ...input, system: "yogini" });
}

/**
 * The periods one level below `period` (antars of a maha, pratyantars of an antar, ... pranas of a
 * sookshma), proportional and starting from the period's own lord. Computed whole: no birth filter.
 */
export function getDashaSubPeriods(schedule: Pick<DashaSchedule, "system" | "birthJd">, period: DashaPeriod): DashaPeriod[] {
  const def = SYSTEMS[schedule.system];
  if (!def) throw new Error(`Unknown dasha system: ${String(schedule.system)}`);
  return divide(def, period, schedule.birthJd);
}

export interface ActiveDasha {
  maha: DashaPeriod;
  antar?: DashaPeriod;
  pratyantar?: DashaPeriod;
  sookshma?: DashaPeriod;
  prana?: DashaPeriod;
}

/**
 * Active periods at `asOf`, half-open `[start, end)`, from the maha down to `depth` levels
 * (default 2: maha and antar). Levels below what the schedule stores are computed on demand.
 * Returns `undefined` outside the generated range. Instants before birth that fall in
 * the first maha's pre-birth portion are returned as-is (inspect `startsBeforeBirth`);
 * callers wanting "life only" should check `asOf >= birth`.
 */
export function findActiveDasha(schedule: DashaSchedule, asOf: Date | number, depth: DashaDepth = 2): ActiveDasha | undefined {
  if (!isDepth(depth)) throw new Error("depth must be an integer 1..5");
  const jd = typeof asOf === "number" ? asOf : dateToJulianDay(asOf);
  const contains = (p: DashaPeriod) => jd >= p.startJd && jd < p.endJd;
  const maha = schedule.mahas.find(contains);
  if (!maha) return undefined;
  const active: ActiveDasha = { maha };
  let current = maha;
  for (let level = 1; level < depth; level++) {
    const stored = level === 1 ? current.antars : current.subPeriods;
    const next = (stored ?? getDashaSubPeriods(schedule, current)).find(contains);
    if (!next) break;
    active[DASHA_LEVELS[level] as Exclude<DashaLevel, "maha">] = next;
    current = next;
  }
  return active;
}

/** The active periods of `findActiveDasha` as a list, maha first. */
export function activeDashaChain(active: ActiveDasha | undefined): DashaPeriod[] {
  if (!active) return [];
  return DASHA_LEVELS.map((level) => active[level]).filter((p): p is DashaPeriod => p !== undefined);
}
