/**
 * The Tajika annual dasas that depend on the annual chart alone: Patyayini (deducted degrees,
 * patyamsa) and Hadda. Pure: they return each period as a share of the year; `varshaphala.ts`
 * turns the shares into instants.
 */

import { normalizeDegrees } from "./frames";
import { GRAHAS, type Graha } from "./relationships";
import { HADDA_TABLE } from "./tajika";

export type PatyayiniLord = Graha | "lagna";

export interface TajikaPeriod<L extends string> {
  lord: L;
  /** Share of the year before the period starts, [0, 1). */
  from: number;
  /** Share of the year at its end, (0, 1]. */
  to: number;
  /** to - from. */
  share: number;
  /** Hadda only: the two pieces of the lagna's own Hadda. */
  fragment?: "remaining" | "elapsed";
  periods?: TajikaPeriod<L>[];
}

export interface PatyayiniEntry {
  lord: PatyayiniLord;
  /** Degrees within the sign (krishamsa). */
  reducedDegrees: number;
  /** Reduced degrees minus those of the previous entry (patyamsa). */
  deductedDegrees: number;
  /** deductedDegrees / the largest reduced degrees. */
  share: number;
}

export interface PatyayiniDasa {
  entries: PatyayiniEntry[];
  periods: TajikaPeriod<PatyayiniLord>[];
}

const degreeInSign = (longitude: number) => {
  const lon = normalizeDegrees(longitude);
  return lon - Math.min(11, Math.floor(lon / 30)) * 30;
};

/**
 * Patyayini dasa: the seven grahas and the lagna ordered by their degrees within the sign, fewest
 * first. Each one's period is its degrees minus those of the one before it, as a share of the largest
 * degrees. Sub-periods start from the period's lord, continue in the same order and wrap round, each
 * the period times the sub-lord's own share. Ties go to the higher `strength` (when given), then to
 * the order Sun ... Saturn, lagna.
 */
export function getPatyayiniDasa(
  longitudes: Readonly<Record<PatyayiniLord, number>>,
  options: { strength?: Partial<Record<PatyayiniLord, number>>; depth?: 1 | 2 } = {}
): PatyayiniDasa {
  const depth = options.depth ?? 2;
  const lords: PatyayiniLord[] = [...GRAHAS, "lagna"];
  const sorted = lords
    .map((lord, index) => ({ lord, index, reduced: degreeInSign(longitudes[lord]) }))
    .sort((a, b) => a.reduced - b.reduced || (options.strength?.[b.lord] ?? 0) - (options.strength?.[a.lord] ?? 0) || a.index - b.index);
  const largest = sorted[sorted.length - 1].reduced;
  if (!(largest > 0)) throw new Error("Patyayini needs at least one point past 0 degrees of its sign");
  const entries: PatyayiniEntry[] = sorted.map((e, i) => {
    const deductedDegrees = e.reduced - (i === 0 ? 0 : sorted[i - 1].reduced);
    return { lord: e.lord, reducedDegrees: e.reduced, deductedDegrees, share: deductedDegrees / largest };
  });
  const periods: TajikaPeriod<PatyayiniLord>[] = [];
  let cursor = 0;
  entries.forEach((e, i) => {
    const from = cursor;
    const to = i === entries.length - 1 ? 1 : cursor + e.share;
    cursor = to;
    const period: TajikaPeriod<PatyayiniLord> = { lord: e.lord, from, to, share: to - from };
    if (depth > 1) {
      let sub = from;
      period.periods = entries.map((_, k) => {
        const s = entries[(i + k) % entries.length];
        const start = sub;
        const end = k === entries.length - 1 ? to : sub + period.share * s.share;
        sub = end;
        return { lord: s.lord, from: start, to: end, share: end - start };
      });
    }
    periods.push(period);
  });
  return { entries, periods };
}

export type HaddaLord = "mars" | "mercury" | "jupiter" | "venus" | "saturn";

export interface HaddaDasa {
  /** Sign of the annual lagna and the Hadda it occupies. */
  lagnaSignIndex: number;
  lagnaHadda: { lord: HaddaLord; from: number; to: number; elapsed: number; remaining: number };
  periods: TajikaPeriod<HaddaLord>[];
}

/**
 * Hadda dasa: the year runs through the five Haddas of the annual lagna's sign, each for its span
 * (12 solar days a degree, 360 in all). It opens with the part of the lagna's Hadda still to rise,
 * runs through the following Haddas of the sign and back to its first, and closes with the part
 * already risen.
 */
export function getHaddaDasa(lagna: number): HaddaDasa {
  const lon = normalizeDegrees(lagna);
  const signIndex = Math.min(11, Math.floor(lon / 30));
  const degree = lon - signIndex * 30;
  const row = HADDA_TABLE[signIndex];
  const spans = row.map(([upper, lord], i) => ({ lord, from: i === 0 ? 0 : row[i - 1][0], to: upper }));
  const k = spans.findIndex((h) => degree < h.to);
  const current = spans[k === -1 ? spans.length - 1 : k];
  const index = spans.indexOf(current);
  const remaining = current.to - degree;
  const elapsed = degree - current.from;
  const pieces: Array<{ lord: HaddaLord; degrees: number; fragment?: "remaining" | "elapsed" }> = [
    { lord: current.lord, degrees: remaining, fragment: "remaining" },
  ];
  for (let j = 1; j < spans.length; j++) {
    const h = spans[(index + j) % spans.length];
    pieces.push({ lord: h.lord, degrees: h.to - h.from });
  }
  if (elapsed > 0) pieces.push({ lord: current.lord, degrees: elapsed, fragment: "elapsed" });
  const periods: TajikaPeriod<HaddaLord>[] = [];
  let cursor = 0;
  pieces.forEach((p, i) => {
    if (!(p.degrees > 0)) return;
    const from = cursor;
    const to = i === pieces.length - 1 ? 1 : cursor + p.degrees / 30;
    cursor = to;
    periods.push({ lord: p.lord, from, to, share: to - from, ...(p.fragment && elapsed > 0 ? { fragment: p.fragment } : {}) });
  });
  return { lagnaSignIndex: signIndex, lagnaHadda: { lord: current.lord, from: current.from, to: current.to, elapsed, remaining }, periods };
}

export const TAJIKA_DASA_METHOD = Object.freeze({
  patyayini:
    "The seven grahas and the lagna by their degrees within the sign (krishamsa), fewest first; each period is its degrees minus those of the previous one (patyamsa), as a share of the largest degrees; ties go to the stronger. Sub-periods start from the period's lord and run in the same order, wrapping round, each the period times the sub-lord's share (Varshatantra 17, Tajika Nilakanthi).",
  hadda:
    "The five Haddas of the annual lagna's sign, each for its span at 12 solar days a degree (360 in all): first the part of the lagna's Hadda still to rise, then the following Haddas of the sign, back to its first, and last the part already risen (Tajikamuktavali 81). The sources read give no sub-periods for it.",
  timing: {
    sun: "Solar days: a period ends when the Sun has moved its share of 360 degrees from its place at the solar return, so the year runs exactly from one return to the next.",
    days: "Civil days: the shares of a fixed year length (365.2422 days unless given).",
  },
});
