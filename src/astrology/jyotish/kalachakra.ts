/**
 * Kalachakra dasha (BPHS 46.52-130): nine sign periods set by the pada of the Moon's nakshatra, with
 * the part of the pada already run taken off at birth. Pure arithmetic on the pada and its elapsed
 * fraction; `getRasiDashaChart` reads them from the ephemeris.
 */

import { DASHA_YEAR_KINDS } from "./dasha";
import { NAKSHATRA_IDS, TROPICAL_SIGNS, type NakshatraId, type SignName } from "./nakshatra";
import { SIGN_LORDS, type Graha } from "./relationships";

export type KalachakraType = "ashwini" | "bharani" | "rohini" | "mrigashira";

/**
 * The nine signs (1 Aries to 12 Pisces) of each pada, by type. Ashwini and Bharani are the direct
 * (savya) wheel, Rohini and Mrigashira the reverse one (apasavya): each of their rows is a direct row
 * read backward. Ardra belongs with Mrigashira.
 */
export const KALACHAKRA_SEQUENCES: Readonly<Record<KalachakraType, readonly (readonly number[])[]>> = Object.freeze({
  ashwini: [[1, 2, 3, 4, 5, 6, 7, 8, 9], [10, 11, 12, 8, 7, 6, 4, 5, 3], [2, 1, 12, 11, 10, 9, 1, 2, 3], [4, 5, 6, 7, 8, 9, 10, 11, 12]],
  bharani: [[8, 7, 6, 4, 5, 3, 2, 1, 12], [11, 10, 9, 1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12, 8, 7, 6], [4, 5, 3, 2, 1, 12, 11, 10, 9]],
  rohini: [[9, 10, 11, 12, 1, 2, 3, 5, 4], [6, 7, 8, 12, 11, 10, 9, 8, 7], [6, 5, 4, 3, 2, 1, 9, 10, 11], [12, 1, 2, 3, 5, 4, 6, 7, 8]],
  mrigashira: [[12, 11, 10, 9, 8, 7, 6, 5, 4], [3, 2, 1, 9, 10, 11, 12, 1, 2], [3, 5, 4, 6, 7, 8, 12, 11, 10], [9, 8, 7, 6, 5, 4, 3, 2, 1]],
});

/** Years of a sign, by its lord. */
export const KALACHAKRA_YEARS: Readonly<Record<Graha, number>> = Object.freeze({ sun: 5, moon: 21, mars: 7, mercury: 9, jupiter: 10, venus: 16, saturn: 4 });

export const KALACHAKRA_CONTINUATIONS = ["next-pada", "same-pada", "none"] as const;
export type KalachakraContinuation = (typeof KALACHAKRA_CONTINUATIONS)[number];
export const KALACHAKRA_GATI_RULES = ["named", "named-as-written", "geometric"] as const;
export type KalachakraGatiRule = (typeof KALACHAKRA_GATI_RULES)[number];
export type KalachakraGati = "regular" | "manduki" | "markati" | "simhavalokana";

export const KALACHAKRA_DASHA_METHOD = Object.freeze({
  tables: "The nine signs of each pada as the Sanskrit verses give them (BPHS 46.52-83); where a printed translation has other signs for Rohini 1 and 2 and Mrigashira 2, the verses are followed. Years by sign lord: Sun 5, Moon 21, Mars 7, Mercury 9, Jupiter 10, Venus 16, Saturn 4; Scorpio and Aquarius by Mars and Saturn.",
  amsa: "Counted from Aries forward in the direct wheel, where it is the Moon's navamsa, and from Scorpio backward in the reverse one, where it is not. The nine periods add up to 100 years for an Aries amsa, 85 Taurus, 83 Gemini, 86 Cancer, and the same for their trines.",
  dehaJiva: "Deha is the first sign of the pada and jiva the last; the other way round in the reverse wheel.",
  balance: "The elapsed fraction of the pada times its total years has run at birth. The running sign keeps the rest; its period starts before birth.",
  subPeriods: "Parent years times the sign's years over the total of the pada, from the parent's own place in the sequence and round its nine signs (by place, since some sequences repeat a sign). There are two levels only: no text gives a third.",
  continuation: "After the ninth sign: `next-pada` (default) goes on with the next pada, its signs and total; `same-pada` repeats the birth pada; `none` stops, since the verses speak of the nine only.",
  gatis: "`named` (default): the steps the verses name, in both directions: Virgo-Cancer and Leo-Gemini (manduki, the frog), Cancer-Leo beside one of these, back to the sign it skipped (markati, the monkey), Pisces-Scorpio and Sagittarius-Aries (simhavalokana, the lion's glance). `named-as-written`: only in the direction written. `geometric`: any step over a sign, any step back by one, any step to a trine.",
  transition: "From the start of the outgoing period's last sub-period to the end of the incoming one's first.",
});

export interface KalachakraPada {
  nakshatraIndex: number;
  nakshatra: NakshatraId;
  /** 1 to 4. */
  pada: number;
  chakra: "savya" | "apasavya";
  type: KalachakraType;
  /** Sign indexes (0 Aries) of the nine periods. */
  sequence: number[];
  dehaSignIndex: number;
  jivaSignIndex: number;
  amsaSignIndex: number;
  navamsaSignIndex: number;
  totalYears: number;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;
const TYPES: readonly KalachakraType[] = ["ashwini", "bharani", "ashwini", "rohini", "mrigashira", "mrigashira"];
const yearsOfSign = (s: number) => KALACHAKRA_YEARS[SIGN_LORDS[s]];

/** The wheel, signs, amsa and total years of a nakshatra pada. */
export function getKalachakraPada(nakshatraIndex: number, pada: number): KalachakraPada {
  if (!Number.isInteger(nakshatraIndex) || nakshatraIndex < 0 || nakshatraIndex > 26) throw new RangeError("nakshatraIndex must be an integer 0..26");
  if (!Number.isInteger(pada) || pada < 1 || pada > 4) throw new RangeError("pada must be an integer 1..4");
  const type = TYPES[nakshatraIndex % 6];
  const savya = type === "ashwini" || type === "bharani";
  const sequence = KALACHAKRA_SEQUENCES[type][pada - 1].map((s) => s - 1);
  const place = (nakshatraIndex % 3) * 4 + pada - 1;
  const [first, last] = [sequence[0], sequence[8]];
  return {
    nakshatraIndex, nakshatra: NAKSHATRA_IDS[nakshatraIndex], pada, chakra: savya ? "savya" : "apasavya", type, sequence,
    dehaSignIndex: savya ? first : last,
    jivaSignIndex: savya ? last : first,
    amsaSignIndex: savya ? place : mod(7 - place, 12),
    navamsaSignIndex: (nakshatraIndex * 4 + pada - 1) % 12,
    totalYears: sequence.reduce((sum, s) => sum + yearsOfSign(s), 0),
  };
}

export interface KalachakraStep {
  from: number;
  to: number;
  gati: KalachakraGati;
  /** For a named movement: in the direction the verses write it, or the other. */
  named: "as-written" | "reversed" | null;
}

const NAMED: Readonly<Record<string, KalachakraGati>> = { "5>3": "manduki", "4>2": "manduki", "3>4": "markati", "11>7": "simhavalokana", "8>0": "simhavalokana" };

/** The movement of each step along a run of signs. Cancer to Leo counts as named only beside a manduki step. */
export function classifyKalachakraSteps(signs: readonly number[], rule: KalachakraGatiRule = "named"): KalachakraStep[] {
  if (!KALACHAKRA_GATI_RULES.includes(rule)) throw new RangeError(`Unknown gatis option ${String(rule)}`);
  const named = (i: number): Pick<KalachakraStep, "gati" | "named"> | null => {
    if (i < 0 || i + 1 >= signs.length) return null;
    const [a, b] = [signs[i], signs[i + 1]];
    if (NAMED[`${a}>${b}`]) return { gati: NAMED[`${a}>${b}`], named: "as-written" };
    return NAMED[`${b}>${a}`] ? { gati: NAMED[`${b}>${a}`], named: "reversed" } : null;
  };
  return signs.slice(1).map((to, i) => {
    const from = signs[i];
    let hit = named(i);
    if (hit?.gati === "markati" && named(i - 1)?.gati !== "manduki" && named(i + 1)?.gati !== "manduki") hit = null;
    if (rule === "geometric") {
      const d = mod(to - from, 12);
      const gati: KalachakraGati = d === 2 || d === 10 ? "manduki" : d === 11 ? "markati" : d === 4 || d === 8 ? "simhavalokana" : "regular";
      return { from, to, gati, named: hit?.named ?? null };
    }
    if (rule === "named-as-written" && hit?.named === "reversed") hit = null;
    return { from, to, gati: hit?.gati ?? "regular", named: hit?.named ?? null };
  });
}

export interface KalachakraPeriod {
  level: "maha" | "antar";
  signIndex: number;
  sign: SignName;
  /** Place in the pada's sequence, 0 to 8. */
  position: number;
  years: number;
  startJd: number;
  endJd: number;
  startsBeforeBirth: boolean;
  /** How this period was reached from the one before it at the same level; null for the first. */
  step: KalachakraStep | null;
  /** Maha only: the pada it belongs to. */
  pada?: { nakshatraIndex: number; pada: number; amsaSignIndex: number; totalYears: number };
  /** Maha only: the passage from the previous maha into this one. */
  transition?: { startJd: number; endJd: number };
  subPeriods?: KalachakraPeriod[];
}

export interface KalachakraDashaInput {
  nakshatraIndex: number;
  /** 1 to 4. */
  pada: number;
  /** Part of the pada already run at birth, [0, 1). */
  elapsedFraction: number;
  birthJd: number;
  options?: {
    /** Default "next-pada". */
    continuation?: KalachakraContinuation;
    /** Default "named". */
    gatis?: KalachakraGatiRule;
    /** 1 maha, 2 antar (default). */
    depth?: 1 | 2;
    /** Mahas are built until this many years from birth. Default 120. */
    untilYears?: number;
    /** Days in a dasha year. Default the saura year. */
    yearDays?: number;
  };
}

export interface KalachakraDashaResult {
  system: "kalachakra";
  birthPada: KalachakraPada;
  balance: { signIndex: number; sign: SignName; elapsedYears: number; elapsedInPeriod: number; remainingYears: number };
  periods: KalachakraPeriod[];
  birthJd: number;
  options: Required<NonNullable<KalachakraDashaInput["options"]>>;
  method: typeof KALACHAKRA_DASHA_METHOD;
}

/** Kalachakra dasha from the Moon's pada and the part of it already run. */
export function getKalachakraDasha(input: KalachakraDashaInput): KalachakraDashaResult {
  const { elapsedFraction, birthJd } = input;
  const { continuation = "next-pada", gatis = "named", depth = 2, untilYears = 120, yearDays = DASHA_YEAR_KINDS.saura.days } = input.options ?? {};
  if (!KALACHAKRA_CONTINUATIONS.includes(continuation)) throw new RangeError(`Unknown continuation option ${String(continuation)}`);
  if (![1, 2].includes(depth)) throw new RangeError(`Invalid depth ${String(depth)}`);
  if (!(elapsedFraction >= 0 && elapsedFraction < 1)) throw new RangeError("elapsedFraction must be in [0, 1)");
  if (!Number.isFinite(birthJd)) throw new RangeError("birthJd must be finite");
  if (!(untilYears > 0 && untilYears <= 1000)) throw new RangeError("untilYears must be in (0, 1000]");
  if (!(yearDays > 0 && Number.isFinite(yearDays))) throw new RangeError("yearDays must be positive");
  const birthPada = getKalachakraPada(input.nakshatraIndex, input.pada);
  const elapsedYears = elapsedFraction * birthPada.totalYears;

  // The run of signs, each with the pada it belongs to, from the start of the birth pada.
  const run: { pada: KalachakraPada; position: number; start: number; years: number }[] = [];
  let t = -elapsedYears;
  for (let pada = birthPada; t < untilYears; ) {
    for (let position = 0; position < 9; position++) {
      const years = yearsOfSign(pada.sequence[position]);
      if (t < untilYears) run.push({ pada, position, start: t, years });
      t += years;
    }
    if (continuation === "none") break;
    if (continuation === "next-pada") {
      const index = (pada.nakshatraIndex * 4 + pada.pada) % 108;
      pada = getKalachakraPada(Math.floor(index / 4), (index % 4) + 1);
    }
  }
  const steps = classifyKalachakraSteps(run.map((r) => r.pada.sequence[r.position]), gatis);
  const jd = (years: number) => birthJd + years * yearDays;
  const share = (r: (typeof run)[number], position: number) => (r.years * yearsOfSign(r.pada.sequence[position])) / r.pada.totalYears;

  const divide = (parent: KalachakraPeriod, pada: KalachakraPada): KalachakraPeriod => {
    if (depth === 1) return parent;
    const positions = Array.from({ length: 9 }, (_, i) => (parent.position + i) % 9);
    const signs = positions.map((p) => pada.sequence[p]);
    const moves = classifyKalachakraSteps(signs, gatis);
    let cursor = parent.startJd;
    const subPeriods = positions.map((position, i) => {
      const years = (parent.years * yearsOfSign(signs[i])) / pada.totalYears;
      const endJd = i === 8 ? parent.endJd : cursor + years * yearDays;
      const sub: KalachakraPeriod = {
        level: "antar", signIndex: signs[i], sign: TROPICAL_SIGNS[signs[i]], position, years,
        startJd: cursor, endJd, startsBeforeBirth: cursor < birthJd, step: i === 0 ? null : moves[i - 1],
      };
      cursor = endJd;
      return sub;
    });
    return { ...parent, subPeriods };
  };

  const periods = run.flatMap((r, i) => {
    if (r.start + r.years <= 0) return [];
    const signIndex = r.pada.sequence[r.position];
    const before = run[i - 1];
    const maha: KalachakraPeriod = {
      level: "maha", signIndex, sign: TROPICAL_SIGNS[signIndex], position: r.position, years: r.years,
      startJd: jd(r.start), endJd: jd(r.start + r.years), startsBeforeBirth: r.start < 0, step: i === 0 ? null : steps[i - 1],
      pada: { nakshatraIndex: r.pada.nakshatraIndex, pada: r.pada.pada, amsaSignIndex: r.pada.amsaSignIndex, totalYears: r.pada.totalYears },
      ...(before ? { transition: { startJd: jd(r.start - share(before, (before.position + 8) % 9)), endJd: jd(r.start + share(r, r.position)) } } : {}),
    };
    return [divide(maha, r.pada)];
  });
  const first = run.find((r) => r.start + r.years > 0)!;
  return {
    system: "kalachakra",
    birthPada,
    balance: {
      signIndex: periods[0].signIndex, sign: periods[0].sign, elapsedYears,
      elapsedInPeriod: -first.start, remainingYears: first.start + first.years,
    },
    periods,
    birthJd,
    options: { continuation, gatis, depth, untilYears, yearDays },
    method: KALACHAKRA_DASHA_METHOD,
  };
}

/** The maha and antar running at a Julian day (half-open intervals), as deep as they were built. */
export function findActiveKalachakraDasha(periods: readonly KalachakraPeriod[], julianDay: number): KalachakraPeriod[] {
  const hit = periods.find((p) => p.startJd <= julianDay && julianDay < p.endJd);
  return hit ? [hit, ...findActiveKalachakraDasha(hit.subPeriods ?? [], julianDay)] : [];
}
