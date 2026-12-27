/**
 * Ephemeris wrapper for relationship compatibility: builds both charts in the chosen frame and
 * runs the Moon and Venus kutas, Kuja dosha and the navamsa sexual-compatibility report.
 */

import { TimelineError } from "../firdaria";
import {
  NAME_SOUND_GROUPS,
  evaluateKuja,
  evaluateKutas,
  evaluateNameVarna,
  getCompatibilityMeasurements,
  type NameSoundGroup,
  sexualLinks,
  type CompatibilityPolicy,
  type CompatibilityRoles,
  type CompatibilityTables,
  type KujaInput,
  type KutaMatch,
  type KutaPlacement,
  type SexualInput,
} from "./compatibility";
import { COMPATIBILITY_SOURCES, SIGN_LORD_INDEX } from "./compatibility-tables";
import { getCapacityReadings, getCompatibilityReadings, getNavamsaDeityReadings } from "./compatibility-interpretations";
import { NAVAMSA_DEITY_RULES, getNavamsaDeityCompatibility, type NavamsaDeityLongitudes, type NavamsaDeityRule } from "./navamsa-deities";
import { getRelationshipCapacity } from "./relationship-capacity";
import { getFrameLongitudes, getJyotishChart, type JyotishChart, type VargaFrame } from "./index";
import { getVarga } from "./vargas";

export type CompatibilityFrame = "lahiri" | "tropical-dhruva" | "dhruva-sidereal";
export const COMPATIBILITY_FRAMES: readonly CompatibilityFrame[] = ["lahiri", "tropical-dhruva", "dhruva-sidereal"];

export const COMPATIBILITY_FRAME_METHOD: Readonly<Record<CompatibilityFrame, { signs: VargaFrame; nakshatras: "lahiri" | "dhruva"; note: string }>> = {
  lahiri: {
    signs: "lahiri",
    nakshatras: "lahiri",
    note: "Default for the classical tables. Signs and nakshatras both Lahiri sidereal: every nakshatra sits inside a fixed sign, as the classical sign-and-nakshatra tables assume.",
  },
  "tropical-dhruva": {
    signs: "tropical",
    nakshatras: "dhruva",
    note: "Default for the modern tables. Sign kutas, Kuja and the navamsa links from tropical signs; nakshatra kutas from Dhruva nakshatras, as the published method's own reports compute them (checked on a full report: every kuta, Kuja count and measurement agrees).",
  },
  "dhruva-sidereal": {
    signs: "dhruva",
    nakshatras: "dhruva",
    note: "Signs and nakshatras both on the Dhruva circle (30-degree signs measured from the Dhruva origin).",
  },
};

export interface BirthMoment {
  /** UT instant. */
  date: Date;
  latitude: number;
  longitude: number;
}

export interface CompatibilityOptions {
  A: BirthMoment;
  B: BirthMoment;
  /** Default "tropical-dhruva" with the modern tables, "lahiri" with the classical ones. */
  frame?: CompatibilityFrame;
  /** Default "modern". */
  tables?: CompatibilityTables;
  roles?: CompatibilityRoles;
  /**
   * Default "both" (Moon and Venus). "all" also compares the Sun, Mars, Mercury, Jupiter, Saturn
   * and the lagna in the same way, in `others`.
   */
  planet?: "moon" | "venus" | "both" | "all";
  /** Default "strict". */
  policy?: CompatibilityPolicy;
  /**
   * Optional sound group of each person's first name (see `approximateNameSoundGroup`) for the
   * name Varna dosha. Omitted: the check is skipped.
   */
  nameGroups?: { A: NameSoundGroup; B: NameSoundGroup };
  /** Navamsa deity rule (`NAVAMSA_DEITY_METHOD`). Default "navamsa-sign". */
  navamsaDeityRule?: NavamsaDeityRule;
}

/**
 * Kuja D30: the modern tables use the equal 30-fold division counted from Aries, one sign per degree
 * (sign = floor(sidereal longitude) mod 12); the classical tables use the Parasari trimsamsa.
 */
export const KUJA_D30_METHOD: Readonly<Record<CompatibilityTables, string>> = {
  modern: "Equal 30-fold division from Aries: each degree one sign, sign = floor(longitude) mod 12.",
  classical: "Parasari trimsamsa (unequal portions ruled by Mars, Saturn, Jupiter, Mercury, Venus).",
};

/** Bodies compared with `planet: "all"` besides the Moon and Venus. */
export const COMPATIBILITY_OTHER_BODIES = ["sun", "mars", "mercury", "jupiter", "saturn", "lagna"] as const;
export type CompatibilityBody = "moon" | "venus" | (typeof COMPATIBILITY_OTHER_BODIES)[number];

function placement(chart: JyotishChart, frame: CompatibilityFrame, body: CompatibilityBody): KutaPlacement & { sign: string; nakshatraId: string } {
  const method = COMPATIBILITY_FRAME_METHOD[frame];
  const lon = getFrameLongitudes(chart, method.signs)[body];
  const nak =
    method.nakshatras === "lahiri"
      ? body === "lagna" ? chart.lahiri.ascendant! : chart.lahiri.points[body]!
      : chart.dhruva.points[body]!;
  const signIndex = Math.min(11, Math.floor(lon / 30));
  return {
    signIndex,
    sign: getVarga(lon, 1).sign,
    degreeInSign: lon - signIndex * 30,
    nakshatraIndex: nak.nakshatraIndex,
    nakshatraId: nak.nakshatraId,
    pada: nak.pada,
  };
}

/** Equal 30-fold division: one sign per degree, counted from Aries. */
export const equalThirtyFoldSign = (longitude: number) => Math.floor((((longitude % 360) + 360) % 360)) % 12;

function vargaSigns(chart: JyotishChart, frame: CompatibilityFrame, tables: CompatibilityTables) {
  const lons = getFrameLongitudes(chart, COMPATIBILITY_FRAME_METHOD[frame].signs);
  const sign = (lon: number, division: 1 | 9 | 30) =>
    division === 30 && tables === "modern" ? equalThirtyFoldSign(lon) : getVarga(lon, division, { d30: "parasari" }).signIndex;
  const at = (division: 1 | 9 | 30) => ({
    lagna: sign(lons.lagna, division),
    moon: sign(lons.moon, division),
    venus: sign(lons.venus, division),
    mars: sign(lons.mars, division),
  });
  const kuja: KujaInput = { vargas: { D1: at(1), D9: at(9), D30: at(30) } };
  const lordSign = (division: 1 | 9) => {
    const lord = SIGN_LORD_INDEX[(getVarga(lons.lagna, division).signIndex + 6) % 12];
    return getVarga(lons[lord], division).signIndex;
  };
  const sexual: SexualInput = { D1: at(1), D9: at(9), seventhLordSign: { D1: lordSign(1), D9: lordSign(9) } };
  return { kuja, sexual };
}

/**
 * Relationship compatibility of two births. Requires Swiss Ephemeris.
 *
 * ```ts
 * const c = getCompatibility({ A, B, roles: { man: "A", woman: "B" } });
 * c.moon?.totalOf36; c.verdict.compatible;
 * ```
 */
export function getCompatibility(options: CompatibilityOptions) {
  const tables = options.tables ?? "modern";
  const frame = options.frame ?? (tables === "classical" ? "lahiri" : "tropical-dhruva");
  const planet = options.planet ?? "both";
  const policy = options.policy ?? "strict";
  const roles = options.roles ?? null;
  if (!COMPATIBILITY_FRAMES.includes(frame)) throw new TimelineError("INVALID_INPUT", 'frame must be "lahiri", "tropical-dhruva" or "dhruva-sidereal".');
  if (tables !== "modern" && tables !== "classical") throw new TimelineError("INVALID_INPUT", 'tables must be "modern" or "classical".');
  if (!["moon", "venus", "both", "all"].includes(planet)) throw new TimelineError("INVALID_INPUT", 'planet must be "moon", "venus", "both" or "all".');
  if (policy !== "strict" && policy !== "lenient") throw new TimelineError("INVALID_INPUT", 'policy must be "strict" or "lenient".');
  if (roles && roles.man === roles.woman) throw new TimelineError("INVALID_INPUT", "roles must give one man and one woman.");
  const navamsaDeityRule = options.navamsaDeityRule ?? "navamsa-sign";
  if (!NAVAMSA_DEITY_RULES.includes(navamsaDeityRule)) throw new TimelineError("INVALID_INPUT", `navamsaDeityRule must be one of ${NAVAMSA_DEITY_RULES.join(", ")}.`);
  const nameGroups = options.nameGroups;
  if (nameGroups && !(NAME_SOUND_GROUPS.includes(nameGroups.A) && NAME_SOUND_GROUPS.includes(nameGroups.B))) {
    throw new TimelineError("INVALID_INPUT", `nameGroups must be one of ${NAME_SOUND_GROUPS.join(", ")}.`);
  }

  const charts = { A: getJyotishChart(options.A), B: getJyotishChart(options.B) };
  const lagnaNakshatras =
    charts.A.lahiri.ascendant && charts.B.lahiri.ascendant
      ? { A: placement(charts.A, frame, "lagna").nakshatraIndex, B: placement(charts.B, frame, "lagna").nakshatraIndex }
      : undefined;
  const run = (body: CompatibilityBody) => {
    const a = placement(charts.A, frame, body);
    const b = placement(charts.B, frame, body);
    const match = evaluateKutas(a, b, { tables, roles, lagnaNakshatras });
    // Dearness is read for the Moon only.
    if (body !== "moon") match.upaskaras = { ...match.upaskaras, dearness: null };
    // frame and body are echoed so runs from several calls (or bodies) cannot be mixed up downstream.
    return { frame, body, placements: { A: a, B: b }, ...match };
  };
  const moon = planet !== "venus" ? run("moon") : null;
  const venus = planet !== "moon" ? run("venus") : null;
  let others: Partial<Record<(typeof COMPATIBILITY_OTHER_BODIES)[number], ReturnType<typeof run>>> | null = null;
  let bestShared: CompatibilityBody | null = null;
  if (planet === "all") {
    others = {};
    for (const body of COMPATIBILITY_OTHER_BODIES) {
      if (body === "lagna" && !charts.A.lahiri.ascendant) continue;
      others[body] = run(body);
    }
    // The body whose flow is intact (no Vedha, no Rajju left, Stri Dirgha good) with the most points shows what the couple shares best.
    const candidates = [["moon", moon], ["venus", venus], ...Object.entries(others)] as [CompatibilityBody, KutaMatch | null][];
    let bestScore = -1;
    for (const [body, m] of candidates) {
      if (!m || !m.flow.intact) continue;
      if (m.totalOf36 > bestScore) [bestScore, bestShared] = [m.totalOf36, body];
    }
  }
  const signsA = vargaSigns(charts.A, frame, tables);
  const signsB = vargaSigns(charts.B, frame, tables);
  const mars = { ...evaluateKuja(signsA.kuja, signsB.kuja, tables, roles), d30: KUJA_D30_METHOD[tables] };
  const navamsa = { AtoB: sexualLinks(signsA.sexual, signsB.sexual), BtoA: sexualLinks(signsB.sexual, signsA.sexual) };
  // Navamsa deities on the same signs as the kutas and Kuja; an untimed chart has no Moon or lagna to compare.
  const deityLongitudes = (chart: JyotishChart) => getFrameLongitudes(chart, COMPATIBILITY_FRAME_METHOD[frame].signs) as NavamsaDeityLongitudes;
  const deityRun = getNavamsaDeityCompatibility(deityLongitudes(charts.A), deityLongitudes(charts.B), { rule: navamsaDeityRule });
  const navamsaDeities = { frame, ...deityRun, readings: getNavamsaDeityReadings(deityRun) };
  const nameVarna = nameGroups ? evaluateNameVarna(nameGroups.A, nameGroups.B) : null;
  const main = moon ?? venus!;
  const measurements = getCompatibilityMeasurements(main, { kuja: mars, nameVarna });
  // Readings speak of the Moons, so they are given for the Moon comparison only.
  const readings = moon ? getCompatibilityReadings(moon, { kuja: mars, roles, nameVarna, measurements }) : [];
  const capA = getRelationshipCapacity(charts.A, roles ? (roles.man === "A" ? "masculine" : "feminine") : null, options.A);
  const capB = getRelationshipCapacity(charts.B, roles ? (roles.man === "B" ? "masculine" : "feminine") : null, options.B);
  const levels = ["low", "moderate", "strong"];
  const capacity = {
    A: capA ? { ...capA, readings: getCapacityReadings(capA) } : null,
    B: capB ? { ...capB, readings: getCapacityReadings(capB) } : null,
    /** Passion and needs should be about equal: levels within one step, and the oral indicators in both charts or in neither. */
    sexualMatch:
      capA && capB
        ? {
            passion: Math.abs(levels.indexOf(capA.passion.level) - levels.indexOf(capB.passion.level)) <= 1 ? ("matched" as const) : ("unequal" as const),
            oral: (capA.sexualNature.oral.length > 0 && !capA.sexualNature.oralNullified) === (capB.sexualNature.oral.length > 0 && !capB.sexualNature.oralNullified),
          }
        : null,
  };

  const blemishes: string[] = [];
  const describe = (name: string, m: (KutaMatch & object) | null) => {
    if (!m) return;
    if (m.flow.vedha) blemishes.push(`${name}: vedha (obstacles)`);
    if (m.flow.rajju === "present" || m.flow.rajju === "partial") blemishes.push(`${name}: rajju${m.flow.rajju === "partial" ? " (partly cancelled)" : ""}`);
    if (m.flow.striDirgha === "reduced" || m.flow.striDirgha === "poor") blemishes.push(`${name}: stri dirgha ${m.flow.striDirgha}`);
    if (m.pointsBand !== "ideal") blemishes.push(`${name}: ${m.totalOf36.toFixed(1)} of 36 (${m.pointsBand})`);
    for (const d of m.doshas) {
      if (d.id === "vedha" || d.id === "rajju") continue;
      if (d.present && d.cancelled !== true) blemishes.push(`${name}: ${d.id} dosha`);
    }
  };
  describe("moon", moon);
  describe("venus", venus);
  if (!mars.good) blemishes.push(`mars: Kuja counts ${mars.A.count} and ${mars.B.count}`);
  // The name Varna dosha alone rejects nothing; with any Moon defect it lowers the assessment one step.
  const moonDefect = main.flow.vedha || main.flow.rajju === "present" || main.flow.rajju === "partial" || !(main.flow.striDirgha === null || main.flow.striDirgha === "good" || main.flow.striDirgha === "same-nakshatra") || main.totalOf36 <= 15;
  const lowered = nameVarna?.dosha === true && moonDefect;
  if (nameVarna?.dosha) blemishes.push(`names: varna dosha (${nameVarna.A} and ${nameVarna.B})`);
  const steps = ["poor", "acceptable", "good"] as const;
  const assessment = lowered ? steps[Math.max(0, steps.indexOf(main.assessment) - 1)] : main.assessment;
  const compatible = policy === "strict" ? assessment === "good" && mars.good : assessment !== "poor";

  return {
    frame,
    frameMethod: COMPATIBILITY_FRAME_METHOD[frame],
    tables,
    roles,
    rolesNote: roles ? undefined : "No roles given: Varna, Tara (modern tables), Gana, Vashya (classical), Mahendra and Stri Dirgha are scored only where both orders agree.",
    moon,
    venus,
    /** The other grahas and the lagna (only with `planet: "all"`). */
    others,
    bestShared,
    mars,
    navamsa,
    /** Deva, Nri and Rakshasa navamsas compared body by body (`NAVAMSA_DEITY_METHOD`), with their readings. */
    navamsaDeities,
    /** The name Varna dosha, when `nameGroups` were given. */
    nameVarna,
    /** Respect, affinity, obstacles, misfortune and assertive pressure, each favourable, acceptable or troublesome. */
    measurements,
    /** Each person's own capacity for relationship (masculine or feminine role when roles are given). */
    capacity,
    /** Interpretations for the Moon comparison and Kuja, `{ en, pt }`; most need roles. */
    readings,
    verdict: {
      policy,
      compatible,
      /** The Moon's assessment (Venus alone when only Venus is compared), lowered one step by a name Varna dosha with a Moon defect. */
      assessment,
      blemishes,
      rule:
        policy === "strict"
          ? "Strict (arranged marriage): the Moon run (Venus when only Venus is compared) is 'good' (no Vedha, Rajju absent or cancelled, Stri Dirgha good, and more than 15 of 36 or Mahendra) and the Kuja counts are within one. Venus is the romance layer and is reported, not required."
          : "Lenient (a couple already together, where some blemishes are tolerated): the Moon (or Venus alone) is at least 'acceptable' (no Vedha, Rajju at most partly cancelled, more than 15 of 36); the rest is listed as blemishes.",
    },
    sources: COMPATIBILITY_SOURCES[tables],
  };
}

export type CompatibilityResult = ReturnType<typeof getCompatibility>;
type CompatibilityRun = NonNullable<CompatibilityResult["moon"]>;

/** One run (one body, one frame) reduced to what a reading quotes. */
export interface CompatibilityRunSummary {
  frame: CompatibilityFrame;
  body: CompatibilityBody;
  total: number;
  max: number;
  totalOf36: number;
  pointsBand: KutaMatch["pointsBand"];
  assessment: KutaMatch["assessment"];
  mainIssue: KutaMatch["mainIssue"];
  flow: KutaMatch["flow"];
  /** Doshas present, with whether they are cancelled. */
  doshas: { id: string; cancelled: boolean | "partial" }[];
  striDirgha: { count: number; status: string } | null;
  mahendra: KutaMatch["mahendra"];
  geometry: KutaMatch["geometry"];
  /** Points per kuta, and the rule that gave the Graha Maitri points. */
  kutas: Record<string, number | null>;
  grahaMaitriReason: string | undefined;
}

function summarizeRun(run: CompatibilityRun): CompatibilityRunSummary {
  return {
    frame: run.frame,
    body: run.body,
    total: run.total,
    max: run.max,
    totalOf36: run.totalOf36,
    pointsBand: run.pointsBand,
    assessment: run.assessment,
    mainIssue: run.mainIssue,
    flow: run.flow,
    doshas: run.doshas.filter((d) => d.present).map((d) => ({ id: d.id, cancelled: d.cancelled })),
    striDirgha: run.striDirgha ? { count: run.striDirgha.count, status: run.striDirgha.status } : null,
    mahendra: run.mahendra,
    geometry: run.geometry,
    kutas: Object.fromEntries(run.kutas.map((k) => [k.id, k.points])),
    grahaMaitriReason: run.kutas.find((k) => k.id === "grahaMaitri")?.inputs.reason as string | undefined,
  };
}

/**
 * A compact view of `getCompatibility`'s result (the full one is large): per run the frame, body,
 * points, band, assessment, main issue, flow, doshas present, Stri Dirgha, Mahendra and geometry;
 * the Kuja counts and balance; the five measurements; the verdict; the reading ids and summaries;
 * and the titles of each person's capacity readings. Every value is copied from the result.
 */
export function getCompatibilitySummary(result: CompatibilityResult) {
  const others = result.others
    ? Object.fromEntries(Object.entries(result.others).map(([body, run]) => [body, summarizeRun(run as CompatibilityRun)]))
    : null;
  const capacity = (side: "A" | "B") => {
    const c = result.capacity[side];
    return c ? { role: c.role, readings: c.readings.map((r) => ({ id: r.id, title: r.title })) } : null;
  };
  return {
    frame: result.frame,
    tables: result.tables,
    roles: result.roles,
    moon: result.moon ? summarizeRun(result.moon) : null,
    venus: result.venus ? summarizeRun(result.venus) : null,
    others,
    bestShared: result.bestShared,
    kuja: {
      A: result.mars.A.count,
      B: result.mars.B.count,
      difference: result.mars.difference,
      balance: result.mars.balance,
      heavier: result.mars.heavier,
      heavierRole: result.mars.heavierRole,
      good: result.mars.good,
    },
    navamsaDeities: result.navamsaDeities
      ? {
          rule: result.navamsaDeities.rule,
          moon: result.navamsaDeities.moon,
          path: result.navamsaDeities.path,
          counts: result.navamsaDeities.counts,
          conflicts: result.navamsaDeities.conflicts,
          dominant: { A: result.navamsaDeities.balance.A.dominant, B: result.navamsaDeities.balance.B.dominant },
          dominantRelation: result.navamsaDeities.dominantRelation,
          readings: result.navamsaDeities.readings.couple.map((r) => r.id),
        }
      : null,
    nameVarna: result.nameVarna,
    measurements: result.measurements,
    verdict: result.verdict,
    readings: result.readings.map((r) => ({ id: r.id, factor: r.factor, summary: r.summary })),
    capacity: { A: capacity("A"), B: capacity("B") },
  };
}
