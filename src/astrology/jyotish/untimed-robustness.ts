/**
 * What an untimed (or uncertain-time) birth can still say: over a window of possible birth instants
 * (the civil day by default), the Moon's longitude range and the nakshatras and padas it crosses,
 * whether each chara karaka holds for the whole window, and the lagna's range, each with the
 * instants where it changes. Requires Swiss Ephemeris.
 */

import { TimelineError } from "../firdaria";
import { getJyotishChart, type JyotishChart, type NakshatraFrame } from "./index";
import type { KarakaBody, KarakaDegreeFrame, KarakaScheme } from "./karakas";
import type { NodeConvention } from "./bodies";

export interface UntimedRobustnessInput {
  /** First possible birth instant (UTC), inclusive. */
  from: Date;
  /** Last possible birth instant (UTC), inclusive. */
  to: Date;
  latitude: number;
  longitude: number;
  /** Frame of the nakshatras; default "dhruva". */
  nakshatraFrame?: NakshatraFrame;
  node?: NodeConvention;
  karakaScheme?: KarakaScheme;
  karakaDegreeFrame?: KarakaDegreeFrame;
  /** Sampling step in minutes (default 10); changes are then located to within `precisionSeconds`. */
  stepMinutes?: number;
  /** Default 30 seconds. */
  precisionSeconds?: number;
}

/** A value and the span of the window during which it holds. */
export interface Segment<T> {
  value: T;
  from: Date;
  to: Date;
}

export interface UntimedRobustness {
  window: { from: Date; to: Date; hours: number };
  nakshatraFrame: NakshatraFrame;
  moon: {
    /** Tropical ecliptic longitude at the start and end of the window, and the arc travelled. */
    longitude: { from: number; to: number; arc: number };
    signs: Segment<string>[];
    nakshatras: Segment<string>[];
    padas: Segment<{ nakshatra: string; pada: number }>[];
    /** True when the Moon stays in one nakshatra (and so one dasha lord) for the whole window. */
    nakshatraFixed: boolean;
    padaFixed: boolean;
  };
  karakas: {
    scheme: KarakaScheme;
    degreeFrame: KarakaDegreeFrame;
    /** Per karaka (AK, AmK, ... DK): the body or bodies that hold it across the window. */
    roles: { karaka: string; abbreviation: string; holds: boolean; bodies: Segment<KarakaBody>[] }[];
  };
  lagna: {
    longitude: { from: number; to: number };
    /** Tropical signs of the lagna across the window. */
    signs: Segment<string>[];
    /** Lahiri sidereal signs of the lagna across the window. */
    siderealSigns: Segment<string>[];
  };
  method: string;
}

interface Sample {
  moonSign: string;
  nakshatra: string;
  pada: string;
  karakas: KarakaBody[];
  karakaNames: { karaka: string; abbreviation: string }[];
  lagnaSign: string;
  lagnaSidereal: string;
  moonLon: number;
  lagnaLon: number;
  scheme: KarakaScheme;
  degreeFrame: KarakaDegreeFrame;
}

/**
 * Robustness of an untimed chart over a window of possible birth instants.
 *
 * ```ts
 * const r = getUntimedRobustness({ from, to, latitude, longitude });
 * r.moon.nakshatraFixed; r.karakas.roles.find((k) => k.abbreviation === "DK")?.holds;
 * ```
 */
export function getUntimedRobustness(input: UntimedRobustnessInput): UntimedRobustness {
  const from = input.from.getTime();
  const to = input.to.getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) throw new TimelineError("INVALID_INPUT", "The window must have from <= to.");
  if (to - from > 3 * 86_400_000) throw new TimelineError("INVALID_INPUT", "The window can be at most three days.");
  const step = (input.stepMinutes ?? 10) * 60_000;
  const precision = (input.precisionSeconds ?? 30) * 1000;
  if (!(step > 0) || !(precision > 0)) throw new TimelineError("INVALID_INPUT", "stepMinutes and precisionSeconds must be positive.");
  const frame = input.nakshatraFrame ?? "dhruva";

  const sample = (t: number): Sample => {
    const chart: JyotishChart = getJyotishChart({
      date: new Date(t),
      latitude: input.latitude,
      longitude: input.longitude,
      nakshatraFrame: frame,
      node: input.node,
      karakaScheme: input.karakaScheme,
      karakaDegreeFrame: input.karakaDegreeFrame,
      // Dashas are not needed here: stop their generation right after birth.
      through: new Date(t + 86_400_000),
    });
    const moon = frame === "lahiri" ? chart.lahiri.points.moon! : chart.dhruva.points.moon!;
    const entries = [...chart.karakas!.entries].sort((a, b) => a.rank - b.rank);
    return {
      moonSign: chart.dhruva.points.moon!.tropical.sign,
      nakshatra: moon.nakshatraId,
      pada: `${moon.nakshatraId}|${moon.pada}`,
      karakas: entries.map((e) => e.body),
      karakaNames: entries.map((e) => ({ karaka: e.karaka, abbreviation: e.abbreviation })),
      lagnaSign: chart.dhruva.points.lagna!.tropical.sign,
      lagnaSidereal: chart.lahiri.ascendant!.sidereal.sign,
      moonLon: chart.dhruva.points.moon!.longitude,
      lagnaLon: chart.dhruva.points.lagna!.longitude,
      scheme: chart.karakas!.scheme,
      degreeFrame: chart.karakas!.degreeFrame,
    };
  };

  const times: number[] = [];
  for (let t = from; t < to; t += step) times.push(t);
  times.push(to);
  const samples = times.map(sample);
  const first = samples[0];
  const last = samples[samples.length - 1];

  /** Segments of one key across the window; each change located by bisection. */
  const segments = <T>(key: (s: Sample) => string, value: (s: Sample) => T): Segment<T>[] => {
    const out: Segment<T>[] = [];
    let start = from;
    let current = samples[0];
    for (let i = 1; i < samples.length; i++) {
      if (key(samples[i]) === key(current)) continue;
      let lo = times[i - 1];
      let hi = times[i];
      while (hi - lo > precision) {
        const mid = Math.round((lo + hi) / 2);
        if (key(sample(mid)) === key(current)) lo = mid;
        else hi = mid;
      }
      out.push({ value: value(current), from: new Date(start), to: new Date(hi) });
      start = hi;
      current = samples[i];
    }
    out.push({ value: value(current), from: new Date(start), to: new Date(to) });
    return out;
  };

  const nakshatras = segments((s) => s.nakshatra, (s) => s.nakshatra);
  const padas = segments((s) => s.pada, (s) => ({ nakshatra: s.nakshatra, pada: Number(s.pada.split("|")[1]) }));
  const roles = first.karakaNames.map((name, i) => {
    const bodies = segments((s) => s.karakas[i], (s) => s.karakas[i]);
    return { ...name, holds: bodies.length === 1, bodies };
  });

  return {
    window: { from: new Date(from), to: new Date(to), hours: (to - from) / 3_600_000 },
    nakshatraFrame: frame,
    moon: {
      longitude: { from: first.moonLon, to: last.moonLon, arc: (((last.moonLon - first.moonLon) % 360) + 360) % 360 },
      signs: segments((s) => s.moonSign, (s) => s.moonSign),
      nakshatras,
      padas,
      nakshatraFixed: nakshatras.length === 1,
      padaFixed: padas.length === 1,
    },
    karakas: { scheme: first.scheme, degreeFrame: first.degreeFrame, roles },
    lagna: {
      longitude: { from: first.lagnaLon, to: last.lagnaLon },
      signs: segments((s) => s.lagnaSign, (s) => s.lagnaSign),
      siderealSigns: segments((s) => s.lagnaSidereal, (s) => s.lagnaSidereal),
    },
    method:
      "Charts sampled every stepMinutes across the window; each change of sign, nakshatra, pada or karaka is located by bisection to precisionSeconds. A change shorter than the step can be missed.",
  };
}
