/**
 * Vedic relationship compatibility: the eight kutas (36 points) and the factors outside them
 * (Rajju, Vedha, Mahendra, Stri Dirgha), run on the Moon and on Venus; Kuja dosha for Mars; and a
 * navamsa sexual-compatibility report. Pure functions on sign and nakshatra placements; the caller
 * (or `getCompatibility`) picks the frame.
 */

import {
  GANA_BY_NAKSHATRA,
  GANA_POINTS,
  KUJA_HOUSES,
  MAGNETIC_VASHYA_SIGNS,
  MAHENDRA_COUNTS,
  NAKSHATRA_SEX,
  NAKSHATRA_SEX_EFFECT,
  NAKSHATRA_SEX_RESULT,
  RAJJU_EFFECT,
  SAME_NAKSHATRA_GROUP,
  SIGN_LORD_INDEX,
  VARNA_BY_SIGN,
  VARNA_RANK,
  VEDHA_PAIRS,
  YONI_BY_NAKSHATRA,
  YONI_RELATION,
  dearnessPart,
  grahaMaitriPoints,
  nadiOf,
  rajjuOf,
  vashyaClassical,
  vashyaGroup,
  vashyaRelation,
  yoniPoints,
  type DearnessPart,
  type NakshatraSex,
  type NakshatraSexResult,
  type RajjuGroup,
  type SameNakshatraGroup,
} from "./compatibility-tables";
import { getNaturalRelationship } from "./relationships";

export type CompatibilityTables = "modern" | "classical";
export type CompatibilityPolicy = "strict" | "lenient";
export type Person = "A" | "B";
/** Who is the man and who the woman; `null` skips the factors that depend on it. */
export type CompatibilityRoles = { man: Person; woman: Person } | null;

export interface KutaPlacement {
  signIndex: number;
  degreeInSign: number;
  nakshatraIndex: number;
  pada: number;
}

export interface KutaResult {
  id: "varna" | "vashya" | "tara" | "yoni" | "grahaMaitri" | "gana" | "bhakoot" | "nadi";
  max: number;
  /** null when the factor needs roles that were not given and the two orders disagree. */
  points: number | null;
  inputs: Record<string, unknown>;
  note?: string;
}

export interface DoshaResult {
  id: "nadi" | "bhakoot" | "gana" | "rajju" | "vedha";
  present: boolean;
  /** true, false, or "partial" (the modern tables' Rajju). */
  cancelled: boolean | "partial";
  /** Rajju only: the share cancelled, a quarter for each canceller met (1 when fully cancelled). */
  cancelledFraction?: number;
  /** The shared Rajju (body part), on the Rajju dosha when present. */
  group?: RajjuGroup;
  reasons: string[];
  note?: string;
}

export interface KutaMatch {
  tables: CompatibilityTables;
  kutas: KutaResult[];
  /** Sum of the scored kutas, and the maximum of those scored. */
  total: number;
  max: number;
  /** Total rescaled to 36 when some kutas could not be scored. */
  totalOf36: number;
  doshas: DoshaResult[];
  mahendra: { present: boolean; count: number } | null;
  striDirgha: { count: number; status: "good" | "reduced" | "poor" | "same-nakshatra"; note?: string } | null;
  /** Both placements in one nakshatra: its group decides how much the shared Nadi, Rajju and Stri Dirgha weigh. */
  sameNakshatra: { group: SameNakshatraGroup; samePada: boolean } | null;
  /** Sex of the two nakshatras as wholes (null without roles). Modifies Stri Dirgha, Tara and Varna. */
  nakshatraSex: { man: NakshatraSex; woman: NakshatraSex; result: NakshatraSexResult; effect: "enhances" | "neutral" | "worsens" } | null;
  /**
   * Supplements that add to a relationship without deciding it: Mahendra (as above), the magnetic
   * Vashya (one Moon sign drawn to the other) and Dearness (both nakshatras in the same third).
   */
  upaskaras: {
    magneticVashya: { AtoB: boolean; BtoA: boolean; manToWoman: boolean | null; womanToMan: boolean | null };
    dearness: { part: DearnessPart } | null;
  };
  /**
   * The three factors that decide whether the relationship flows at all, ahead of the points:
   * Vedha (obstacles), Rajju (roped to misfortune) and Stri Dirgha (null without roles).
   */
  flow: {
    vedha: boolean;
    rajju: "none" | "cancelled" | "partial" | "present";
    striDirgha: "good" | "reduced" | "poor" | "same-nakshatra" | null;
    /** No Vedha, Rajju absent or cancelled, and Stri Dirgha good (or not judged). */
    intact: boolean;
  };
  /** The points read on their own: "ideal" 20+, "average" above 15, "poor" 15 or less (of 36). */
  pointsBand: "ideal" | "average" | "poor";
  /**
   * "good": flow intact and more than 15 points, or flow intact with Mahendra (which makes up for
   * low points, never for a dosha), or both Moons in a nakshatra of the good group; "acceptable":
   * no Vedha, Rajju at most partly cancelled and more than 15 points; otherwise "poor".
   */
  assessment: "good" | "acceptable" | "poor";
  /** The kuta scoring 0 with the largest maximum: the main issue between the two (null when none scores 0). */
  mainIssue: KutaResult["id"] | null;
  /**
   * Where the two placements stand from each other, read from the placements themselves: the
   * angular separation (0 to 180 degrees) and the sign counts each way, inclusive, as Bhakoot and
   * Graha Maitri use them. Prose about the comparison should quote these, not work them out.
   */
  geometry: KutaGeometry;
  skipped: string[];
}

/** The mutual sign relation of two placements, named by the two inclusive counts. */
export type SignRelation = "same" | "2/12" | "3/11" | "4/10" | "5/9" | "6/8" | "7/7";

export interface KutaGeometry {
  /** Shortest angular distance between the two longitudes, 0 to 180 degrees, in the run's sign frame. */
  separation: number;
  /** Sign of B counted from the sign of A (A's sign is 1), and the reverse. */
  signDistance: { AtoB: number; BtoA: number };
  relation: SignRelation;
}

const NAK = 27;
const countFrom = (from: number, to: number) => ((to - from + NAK) % NAK) + 1;
const signDistance = (from: number, to: number) => ((to - from + 12) % 12) + 1;

const SIGN_RELATIONS: readonly SignRelation[] = ["same", "2/12", "3/11", "4/10", "5/9", "6/8", "7/7"];

/** Separation, sign counts and sign relation of two placements. */
export function getKutaGeometry(a: Pick<KutaPlacement, "signIndex" | "degreeInSign">, b: Pick<KutaPlacement, "signIndex" | "degreeInSign">): KutaGeometry {
  const diff = Math.abs(a.signIndex * 30 + a.degreeInSign - (b.signIndex * 30 + b.degreeInSign)) % 360;
  const separation = diff > 180 ? 360 - diff : diff;
  const AtoB = signDistance(a.signIndex, b.signIndex);
  const BtoA = signDistance(b.signIndex, a.signIndex);
  return { separation, signDistance: { AtoB, BtoA }, relation: SIGN_RELATIONS[Math.min(AtoB, BtoA) - 1] };
}
const has = (pairs: readonly (readonly [number, number])[], a: number, b: number) =>
  pairs.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

/** Score a role-dependent factor: by roles, or by agreement of both orders without them. */
function byRoles(roles: CompatibilityRoles, a: KutaPlacement, b: KutaPlacement, score: (woman: KutaPlacement, man: KutaPlacement) => number) {
  if (roles) {
    const woman = roles.woman === "A" ? a : b;
    const man = roles.man === "A" ? a : b;
    return { points: score(woman, man), roleBased: false };
  }
  const one = score(a, b);
  const other = score(b, a);
  return { points: one === other ? one : null, roleBased: one !== other, range: [Math.min(one, other), Math.max(one, other)] };
}

function taraGood(count: number, tables: CompatibilityTables): boolean {
  const r = count % 9;
  // The same remainders are bad in both (3, 5, 7); the tables differ in counting one way or both ways.
  void tables;
  return ![3, 5, 7].includes(r);
}

/**
 * The eight kutas and the extra factors between two placements of the same planet.
 */
export function evaluateKutas(
  a: KutaPlacement,
  b: KutaPlacement,
  {
    tables = "modern",
    roles = null,
    lagnaNakshatras,
  }: {
    tables?: CompatibilityTables;
    roles?: CompatibilityRoles;
    /** Nakshatra indices of both lagnas: a Rakshasa woman's Gana zero is relieved when both lagnas are Rakshasa. */
    lagnaNakshatras?: { A: number; B: number };
  } = {}
): KutaMatch {
  const kutas: KutaResult[] = [];
  const skipped: string[] = [];
  const manOf = (x: { A: unknown; B: unknown }) => (roles ? x[roles.man] : undefined);
  const lordA = SIGN_LORD_INDEX[a.signIndex];
  const lordB = SIGN_LORD_INDEX[b.signIndex];

  // 1 Varna
  const varna = byRoles(roles, a, b, (w, m) => (VARNA_RANK[VARNA_BY_SIGN[m.signIndex]] >= VARNA_RANK[VARNA_BY_SIGN[w.signIndex]] ? 1 : 0));
  kutas.push({ id: "varna", max: 1, points: varna.points, inputs: { A: VARNA_BY_SIGN[a.signIndex], B: VARNA_BY_SIGN[b.signIndex] }, note: "1 when the man's varna is the same as or higher than the woman's." });

  // 2 Vashya
  const groupA = vashyaGroup(a.signIndex, a.degreeInSign);
  const groupB = vashyaGroup(b.signIndex, b.degreeInSign);
  let vashya: number | null;
  let vashyaNote: string;
  let vashyaDirection: { AtoB: "vashya" | "food" | null; BtoA: "vashya" | "food" | null } | undefined;
  if (tables === "modern") {
    vashyaDirection = { AtoB: vashyaRelation(groupA, groupB), BtoA: vashyaRelation(groupB, groupA) };
    const relation = vashyaDirection.AtoB ?? vashyaDirection.BtoA;
    vashya = groupA === groupB ? 2 : relation === "vashya" ? 1 : relation === "food" ? 0.5 : 0;
    vashyaNote = "Same group 2; one group vashya to the other 1 (quadruped, human and water to Leo; quadruped, water and insect to the human signs); vashya but also the other's food 1/2 (water to human, quadruped to Leo); otherwise 0.";
  } else {
    const r = byRoles(roles, a, b, (w, m) => vashyaClassical(vashyaGroup(w.signIndex, w.degreeInSign), vashyaGroup(m.signIndex, m.degreeInSign)));
    vashya = r.points;
    vashyaNote = "Group matrix, bride row and groom column.";
  }
  kutas.push({ id: "vashya", max: 2, points: vashya, inputs: { A: groupA, B: groupB, ...(vashyaDirection ? { relation: vashyaDirection } : {}) }, note: vashyaNote });

  // 3 Tara
  const ab = countFrom(a.nakshatraIndex, b.nakshatraIndex);
  const ba = countFrom(b.nakshatraIndex, a.nakshatraIndex);
  let tara: number | null;
  let taraGoodForRajju: boolean | null;
  if (tables === "modern") {
    // The man's nakshatra counted from the woman's, one direction only.
    const r = byRoles(roles, a, b, (w, m) => (taraGood(countFrom(w.nakshatraIndex, m.nakshatraIndex), "modern") ? 3 : 0));
    tara = r.points;
    taraGoodForRajju = tara === null ? null : tara === 3;
  } else {
    const good = [taraGood(ab, "classical"), taraGood(ba, "classical")].filter(Boolean).length;
    tara = good * 1.5;
    taraGoodForRajju = good === 2;
  }
  kutas.push({
    id: "tara",
    max: 3,
    points: tara,
    inputs: { countAtoB: ab, countBtoA: ba, taraAtoB: ((ab - 1) % 9) + 1, taraBtoA: ((ba - 1) % 9) + 1 },
    note: tables === "modern"
      ? "The man's nakshatra counted from the woman's: remainders 0, 1, 2, 4, 6, 8 of the count by 9 give 3, otherwise 0."
      : "Both directions: 1.5 for each that is not Vipat, Pratyak or Vadha (3, 5, 7).",
  });

  // 4 Yoni
  const yoniA = YONI_BY_NAKSHATRA[a.nakshatraIndex];
  const yoniB = YONI_BY_NAKSHATRA[b.nakshatraIndex];
  let yoniNote = "The sex of the yoni does not change the points.";
  if (roles) {
    const manYoni = manOf({ A: yoniA, B: yoniB }) as typeof yoniA;
    const womanYoni = roles.woman === "A" ? yoniA : yoniB;
    if (manYoni.sex === "female" && womanYoni.sex === "male") {
      yoniNote += " The man has a female yoni and the woman a male one: under shock or stress she takes the initiative.";
    }
  }
  const yoni = yoniPoints(yoniA.animal, yoniB.animal, tables);
  kutas.push({ id: "yoni", max: 4, points: yoni, inputs: { A: yoniA, B: yoniB, relation: YONI_RELATION[yoni] }, note: yoniNote });

  // 5 Graha Maitri
  const seventh = signDistance(a.signIndex, b.signIndex) === 7;
  let maitri: number;
  // Which rule gave the points: one lord for both signs, the modern 7th-sign rule, or the lords' natural relationships.
  let maitriReason: "same-lord" | "seventh" | "natural-views";
  if (lordA === lordB) [maitri, maitriReason] = [5, "same-lord"];
  else if (tables === "modern" && seventh) [maitri, maitriReason] = [5, "seventh"];
  else [maitri, maitriReason] = [grahaMaitriPoints(getNaturalRelationship(lordA, lordB), getNaturalRelationship(lordB, lordA)), "natural-views"];
  kutas.push({
    id: "grahaMaitri",
    max: 5,
    points: maitri,
    inputs: { A: lordA, B: lordB, AtoB: getNaturalRelationship(lordA, lordB), BtoA: getNaturalRelationship(lordB, lordA), reason: maitriReason },
    note: tables === "modern"
      ? "Same lord 5; placements 7th from each other also 5; otherwise the lords' natural relationships each way. `inputs.reason` names the rule applied."
      : "Same lord 5; otherwise the lords' natural relationships each way. `inputs.reason` names the rule applied.",
  });

  // 6 Gana
  const ganaA = GANA_BY_NAKSHATRA[a.nakshatraIndex];
  const ganaB = GANA_BY_NAKSHATRA[b.nakshatraIndex];
  const gana = byRoles(roles, a, b, (w, m) => GANA_POINTS[tables][GANA_BY_NAKSHATRA[w.nakshatraIndex]][GANA_BY_NAKSHATRA[m.nakshatraIndex]]);
  kutas.push({ id: "gana", max: 6, points: gana.points, inputs: { A: ganaA, B: ganaB } });

  // 7 Bhakoot
  const dAB = signDistance(a.signIndex, b.signIndex);
  const dBA = signDistance(b.signIndex, a.signIndex);
  const bad = [[2, 12], [5, 9], [6, 8]].some(([x, y]) => (dAB === x && dBA === y) || (dAB === y && dBA === x));
  kutas.push({ id: "bhakoot", max: 7, points: bad ? 0 : 7, inputs: { AtoB: dAB, BtoA: dBA } });

  // 8 Nadi
  const nadiA = nadiOf(a.nakshatraIndex);
  const nadiB = nadiOf(b.nakshatraIndex);
  kutas.push({ id: "nadi", max: 8, points: nadiA === nadiB ? 0 : 8, inputs: { A: nadiA, B: nadiB } });

  for (const k of kutas) if (k.points === null) skipped.push(`${k.id}: needs roles (the two orders score differently)`);
  const scored = kutas.filter((k) => k.points !== null);
  const total = scored.reduce((s, k) => s + (k.points as number), 0);
  const max = scored.reduce((s, k) => s + k.max, 0);
  const totalOf36 = max === 0 ? 0 : (total * 36) / max;

  // Mahendra and Stri Dirgha: counted from the woman's nakshatra to the man's.
  let mahendra: KutaMatch["mahendra"] = null;
  let striDirgha: KutaMatch["striDirgha"] = null;
  if (roles) {
    const w = roles.woman === "A" ? a : b;
    const m = roles.man === "A" ? a : b;
    const count = countFrom(w.nakshatraIndex, m.nakshatraIndex);
    mahendra = { present: MAHENDRA_COUNTS.includes(count), count };
    if (w.nakshatraIndex === m.nakshatraIndex && tables === "modern") {
      // Same nakshatra: the man's Moon behind the woman's keeps the flow from him to her.
      const behind = m.signIndex * 30 + m.degreeInSign < w.signIndex * 30 + w.degreeInSign;
      striDirgha = {
        count,
        status: behind ? "good" : "poor",
        note: behind ? "Same nakshatra with the man's placement behind the woman's: read as good." : "Same nakshatra with the man's placement ahead of the woman's: read as 13 or less.",
      };
    } else if (w.nakshatraIndex === m.nakshatraIndex) {
      striDirgha = { count, status: "same-nakshatra", note: "The same nakshatra has its own rules, which are not encoded." };
    } else if (tables === "modern") {
      striDirgha = { count, status: count >= 14 ? "good" : count >= 9 ? "reduced" : "poor" };
      if (striDirgha.status !== "good" && totalOf36 >= 20) striDirgha.note = "With 20 or more points the problems are taken as acceptable.";
    } else {
      striDirgha = { count, status: count > 9 ? "good" : "poor", note: "Classical: beyond the 9th." };
    }
  } else {
    skipped.push("mahendra: needs roles", "striDirgha: needs roles");
  }

  // Same nakshatra: its group decides how much the shared Nadi and Rajju weigh (modern tables).
  const sameNakshatra: KutaMatch["sameNakshatra"] =
    a.nakshatraIndex === b.nakshatraIndex ? { group: SAME_NAKSHATRA_GROUP[a.nakshatraIndex], samePada: a.pada === b.pada } : null;
  const sameNakshatraRelief: boolean | "partial" =
    tables !== "modern" || !sameNakshatra ? false : sameNakshatra.group === "good" ? true : sameNakshatra.group === "okay" ? "partial" : false;
  const sameNakshatraReason = sameNakshatra ? `same nakshatra (${sameNakshatra.group} group)` : "";

  // Doshas
  const doshas: DoshaResult[] = [];
  const lordsFriendly =
    lordA === lordB || (getNaturalRelationship(lordA, lordB) === "friend" && getNaturalRelationship(lordB, lordA) === "friend");

  const nadiReasons: string[] = [];
  if (tables === "classical" && nadiA === nadiB) {
    if (a.nakshatraIndex === b.nakshatraIndex && a.signIndex !== b.signIndex) nadiReasons.push("same nakshatra, different signs");
    if (a.signIndex === b.signIndex && a.nakshatraIndex !== b.nakshatraIndex) nadiReasons.push("same sign, different nakshatras");
    if (a.nakshatraIndex === b.nakshatraIndex && a.signIndex === b.signIndex && a.pada !== b.pada) nadiReasons.push("same nakshatra, different padas");
    if (lordsFriendly) nadiReasons.push("sign lords the same or mutual friends");
  }
  let nadiCancelled: boolean | "partial" = nadiReasons.length > 0;
  if (nadiA === nadiB && sameNakshatraRelief) {
    nadiCancelled = sameNakshatraRelief;
    nadiReasons.push(sameNakshatraReason);
  }
  doshas.push({
    id: "nadi",
    present: nadiA === nadiB,
    cancelled: nadiCancelled,
    reasons: nadiReasons,
    note: tables === "modern" ? "No exceptions in the modern tables, except the weight a shared nakshatra gives it." : undefined,
  });

  const bhakootReasons = tables === "classical" && bad && lordsFriendly ? ["sign lords the same or mutual friends"] : [];
  doshas.push({
    id: "bhakoot",
    present: bad,
    cancelled: bhakootReasons.length > 0,
    reasons: bhakootReasons,
    note: tables === "modern" ? "No cancellation; taken at full weight only at 15 points or less." : undefined,
  });

  const ganaDosha = ganaA !== ganaB && (ganaA === "rakshasa" || ganaB === "rakshasa");
  const ganaReasons: string[] = [];
  if (tables === "classical" && ganaDosha) {
    // Muhurta Chintamani 6.33 and 6.36.
    if (lordsFriendly) ganaReasons.push("sign lords the same or mutual friends");
    if (a.nakshatraIndex === b.nakshatraIndex && a.signIndex !== b.signIndex) ganaReasons.push("same nakshatra, different signs");
    if (a.signIndex === b.signIndex && a.nakshatraIndex !== b.nakshatraIndex) ganaReasons.push("same sign, different nakshatras");
  }
  if (ganaDosha && lagnaNakshatras) {
    // The Rakshasa woman (or, without roles, the Rakshasa partner) with a non-Rakshasa partner.
    const womanRakshasa = roles ? GANA_BY_NAKSHATRA[(roles.woman === "A" ? a : b).nakshatraIndex] === "rakshasa" : true;
    const bothLagnasRakshasa = GANA_BY_NAKSHATRA[lagnaNakshatras.A] === "rakshasa" && GANA_BY_NAKSHATRA[lagnaNakshatras.B] === "rakshasa";
    if (womanRakshasa && bothLagnasRakshasa) ganaReasons.push("both lagnas in Rakshasa nakshatras");
  }
  doshas.push({ id: "gana", present: ganaDosha, cancelled: ganaReasons.length > 0, reasons: ganaReasons });

  const rajjuA = rajjuOf(a.nakshatraIndex);
  const rajjuB = rajjuOf(b.nakshatraIndex);
  const rajjuPresent = rajjuA === rajjuB;
  let rajjuCancelled: boolean | "partial" = false;
  const rajjuReasons: string[] = [];
  if (rajjuPresent) {
    const conditions: [string, boolean | null][] = tables === "modern"
      ? [
          ["Stri Dirgha", striDirgha ? striDirgha.status === "good" : null],
          ["full Graha Maitri", maitri === 5],
          ["Tara", taraGoodForRajju],
          ["Mahendra", mahendra ? mahendra.present : null],
        ]
      : [
          ["full Graha Maitri", maitri === 5],
          ["Bhakoot", !bad],
          ["Tara", taraGoodForRajju],
          ["Mahendra", mahendra ? mahendra.present : null],
        ];
    const met = conditions.filter(([, ok]) => ok === true).map(([n]) => n);
    rajjuReasons.push(...met);
    if (met.length === conditions.length) rajjuCancelled = true;
    else if (tables === "modern" && met.length > 0) rajjuCancelled = "partial";
    // In one nakshatra several cancellers are met by construction: the group decides instead.
    if (tables === "modern" && sameNakshatra) {
      rajjuCancelled = sameNakshatraRelief;
      rajjuReasons.splice(0, rajjuReasons.length, sameNakshatraReason);
    }
  }
  const rajjuFraction = !rajjuPresent ? undefined
    : rajjuCancelled === true ? 1
    : tables === "modern" && sameNakshatra ? (rajjuCancelled === "partial" ? 0.5 : 0)
    : rajjuReasons.length / 4;
  doshas.push({
    id: "rajju",
    present: rajjuPresent,
    cancelled: rajjuCancelled,
    reasons: rajjuReasons,
    ...(rajjuPresent ? { group: rajjuA, cancelledFraction: rajjuFraction } : {}),
    note: rajjuPresent ? `Both in ${rajjuA} rajju (${RAJJU_EFFECT[rajjuA]}).` : undefined,
  });

  const vedha = has(VEDHA_PAIRS[tables], a.nakshatraIndex, b.nakshatraIndex);
  doshas.push({ id: "vedha", present: vedha, cancelled: false, reasons: [], note: vedha ? "A major dosha: obstacles keep the two from coming fully together." : undefined });

  const rajju: KutaMatch["flow"]["rajju"] = !rajjuPresent ? "none" : rajjuCancelled === true ? "cancelled" : rajjuCancelled === "partial" ? "partial" : "present";
  let striStatus = striDirgha ? striDirgha.status : null;
  // A good same-nakshatra group carries a poor Stri Dirgha; an okay group softens it to reduced.
  if (striStatus === "poor" && sameNakshatraRelief === true) striStatus = "good";
  else if (striStatus === "poor" && sameNakshatraRelief === "partial") striStatus = "reduced";
  const flow: KutaMatch["flow"] = {
    vedha,
    rajju,
    striDirgha: striStatus,
    intact: !vedha && (rajju === "none" || rajju === "cancelled") && (striStatus === null || striStatus === "good" || striStatus === "same-nakshatra"),
  };
  const pointsBand: KutaMatch["pointsBand"] = totalOf36 >= 20 ? "ideal" : totalOf36 > 15 ? "average" : "poor";
  const goodGroup = tables === "modern" && sameNakshatra?.group === "good";
  const assessment: KutaMatch["assessment"] =
    flow.intact && (totalOf36 > 15 || mahendra?.present === true || goodGroup) ? "good"
    : !vedha && rajju !== "present" && totalOf36 > 15 ? "acceptable"
    : "poor";
  let mainIssue: KutaMatch["mainIssue"] = null;
  for (const k of kutas) if (k.points === 0 && (!mainIssue || k.max > kutas.find((x) => x.id === mainIssue)!.max)) mainIssue = k.id;
  let nakshatraSex: KutaMatch["nakshatraSex"] = null;
  if (roles) {
    const man = NAKSHATRA_SEX[(roles.man === "A" ? a : b).nakshatraIndex];
    const woman = NAKSHATRA_SEX[(roles.woman === "A" ? a : b).nakshatraIndex];
    const result = NAKSHATRA_SEX_RESULT[man][woman];
    nakshatraSex = { man, woman, result, effect: NAKSHATRA_SEX_EFFECT[result] };
  } else {
    skipped.push("nakshatraSex: needs roles");
  }

  // Magnetic Vashya: MAGNETIC_VASHYA_SIGNS[s] lists the signs drawn to s.
  const drawn = MAGNETIC_VASHYA_SIGNS[tables];
  const AtoB = drawn[b.signIndex].includes(a.signIndex);
  const BtoA = drawn[a.signIndex].includes(b.signIndex);
  const magneticVashya = {
    AtoB,
    BtoA,
    manToWoman: roles ? (roles.man === "A" ? AtoB : BtoA) : null,
    womanToMan: roles ? (roles.woman === "A" ? AtoB : BtoA) : null,
  };
  const partA = dearnessPart(a.nakshatraIndex);
  const upaskaras: KutaMatch["upaskaras"] = { magneticVashya, dearness: partA === dearnessPart(b.nakshatraIndex) ? { part: partA } : null };

  return { tables, kutas, total, max, totalOf36, doshas, mahendra, striDirgha, sameNakshatra, nakshatraSex, upaskaras, flow, pointsBand, assessment, mainIssue, geometry: getKutaGeometry(a, b), skipped };
}

// ---------------------------------------------------------------------------
// Kuja dosha
// ---------------------------------------------------------------------------

export interface KujaInput {
  /** Sign indices of the lagna, Moon, Venus and Mars in each varga used. */
  vargas: Partial<Record<"D1" | "D9" | "D30", { lagna: number; moon: number; venus: number; mars: number }>>;
}

export interface KujaPerson {
  /** One entry per varga and reference point. */
  placements: { varga: string; from: "lagna" | "moon" | "venus"; house: number; dosha: boolean }[];
  count: number;
}

/**
 * Kuja dosha of each person and their comparison. Modern: Mars in the 2nd, 4th, 7th, 8th or 12th
 * from the lagna, Moon and Venus, in the D1, D9 and D30; no cancellation; the two counts should be
 * within one. Classical: houses 1, 2, 4, 7, 8, 12 in the D1, cancelled when both have it.
 */
export function evaluateKuja(a: KujaInput, b: KujaInput, tables: CompatibilityTables = "modern", roles: CompatibilityRoles = null) {
  const houses = KUJA_HOUSES[tables];
  const vargas = tables === "modern" ? (["D1", "D9", "D30"] as const) : (["D1"] as const);
  const person = (p: KujaInput): KujaPerson => {
    const placements: KujaPerson["placements"] = [];
    for (const v of vargas) {
      const s = p.vargas[v];
      if (!s) throw new Error(`Kuja dosha needs the ${v} placements`);
      for (const from of ["lagna", "moon", "venus"] as const) {
        const house = signDistance(s[from], s.mars);
        placements.push({ varga: v, from, house, dosha: houses.includes(house) });
      }
    }
    return { placements, count: placements.filter((x) => x.dosha).length };
  };
  const A = person(a);
  const B = person(b);
  const difference = Math.abs(A.count - B.count);
  // Classical: no dosha in either chart, or a dosha in both (dosha samya).
  const good = tables === "modern" ? difference <= 1 : (A.count > 0) === (B.count > 0);
  // The pressure Mars puts on the partner should be matched: equal is best, one apart is
  // manageable when everything else is good, two or more wears down the one with fewer.
  const balance: "equal" | "one-apart" | "imbalanced" = difference === 0 ? "equal" : difference === 1 ? "one-apart" : "imbalanced";
  const heavier: Person | null = A.count === B.count ? null : A.count > B.count ? "A" : "B";
  const heavierRole: "man" | "woman" | null = roles && heavier ? (roles.man === heavier ? "man" : "woman") : null;
  return {
    tables,
    houses,
    vargas: [...vargas],
    A,
    B,
    difference,
    balance,
    heavier,
    heavierRole,
    good,
    note:
      tables === "modern"
        ? "The two counts (out of 9) are compared: a difference of one is acceptable, two or more is a problem."
        : "Present when Mars occupies one of the houses from any reference point; cancelled when both have it. Sign and planet exceptions are not evaluated.",
  };
}

// ---------------------------------------------------------------------------
// Navamsa sexual compatibility
// ---------------------------------------------------------------------------

export interface SexualInput {
  D1: { lagna: number; mars: number; venus: number };
  D9: { lagna: number; mars: number; venus: number };
  /** Sign of the 7th lord in the D1 and the D9 (the 7th lord counted in each chart). */
  seventhLordSign: { D1: number; D9: number };
}

export interface SexualLink {
  planet: "mars" | "venus";
  planetChart: "D1" | "D9";
  target: "7th-house" | "7th-lord";
  targetChart: "D1" | "D9";
  signIndex: number;
  /** Same chart on both sides, or read across rasi and navamsa. */
  kind: "same-chart" | "across";
}

/**
 * Links from one person's Mars and Venus to the other's 7th house and 7th lord, by sign, in the
 * rasi and the navamsa and across them (same sign is the strongest link; rasi and navamsa can be
 * read across each other). No points.
 */
export function sexualLinks(from: SexualInput, to: SexualInput): SexualLink[] {
  const links: SexualLink[] = [];
  for (const planet of ["mars", "venus"] as const) {
    for (const planetChart of ["D1", "D9"] as const) {
      const s = from[planetChart][planet];
      for (const targetChart of ["D1", "D9"] as const) {
        const seventh = (to[targetChart].lagna + 6) % 12;
        const kind = planetChart === targetChart ? "same-chart" : "across";
        if (s === seventh) links.push({ planet, planetChart, target: "7th-house", targetChart, signIndex: s, kind });
        if (s === to.seventhLordSign[targetChart]) links.push({ planet, planetChart, target: "7th-lord", targetChart, signIndex: s, kind });
      }
    }
  }
  return links;
}

// ---------------------------------------------------------------------------
// Varna dosha by the first sound of the name (optional)
// ---------------------------------------------------------------------------

/**
 * The eight sound groups of the first sound of a name, in order: vowels (eagle), gutturals (tomcat),
 * palatals (lion), retroflexes (dog), dentals (snake), labials (mouse), semivowels y r l v (deer),
 * sibilants and h (ram). Two names obstruct each other when one group is 5th from the other
 * (eagle-snake, tomcat-mouse, lion-deer, dog-ram).
 */
export const NAME_SOUND_GROUPS = ["eagle", "tomcat", "lion", "dog", "snake", "mouse", "deer", "ram"] as const;
export type NameSoundGroup = (typeof NAME_SOUND_GROUPS)[number];

export interface NameVarnaResult {
  A: NameSoundGroup;
  B: NameSoundGroup;
  /** One group 5th from the other: outside obstacles, like a mild Vedha. Not a rejection on its own. */
  dosha: boolean;
}

export function evaluateNameVarna(a: NameSoundGroup, b: NameSoundGroup): NameVarnaResult {
  const i = NAME_SOUND_GROUPS.indexOf(a);
  const j = NAME_SOUND_GROUPS.indexOf(b);
  if (i < 0 || j < 0) throw new Error(`Unknown name sound group: ${i < 0 ? a : b}`);
  return { A: a, B: b, dosha: (j - i + 8) % 8 === 4 };
}

/**
 * Approximate sound group of a name written in the Latin alphabet. The rule goes by sound, not
 * spelling, so this is a guess to confirm: "ch" is palatal (Charles) unless followed by r or l
 * (Chris), c before e/i/y is a sibilant, j and g before e/i/y palatal, w counts as v, f and ph as
 * labials, and t/d/n are dental before i or e and retroflex otherwise (retroflex when unsure).
 * Use the first name the person goes by.
 */
export function approximateNameSoundGroup(name: string): { group: NameSoundGroup; ambiguous: boolean } {
  const s = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  if (!s) throw new Error("name must contain a letter");
  const c = s[0];
  const next = s[1] ?? "";
  const vowelAfter = (from: number) => s.slice(from).match(/[aeiouy]/)?.[0] ?? "";
  if ("aeiou".includes(c)) return { group: "eagle", ambiguous: false };
  if (c === "c") {
    if (next === "h") return { group: "rl".includes(s[2] ?? "") ? "tomcat" : "lion", ambiguous: true };
    return "eiy".includes(next) ? { group: "ram", ambiguous: false } : { group: "tomcat", ambiguous: false };
  }
  if (c === "g") return "eiy".includes(next) ? { group: "lion", ambiguous: true } : { group: "tomcat", ambiguous: false };
  if (c === "k" || c === "q" || c === "x") return { group: "tomcat", ambiguous: c === "x" };
  if (c === "j") return { group: "lion", ambiguous: false };
  if (c === "t" || c === "d" || c === "n") {
    const v = vowelAfter(1);
    return { group: v === "i" || v === "e" ? "snake" : "dog", ambiguous: true };
  }
  if ("pbmf".includes(c)) return { group: "mouse", ambiguous: false };
  if ("yrlvw".includes(c)) return { group: "deer", ambiguous: false };
  return { group: "ram", ambiguous: c === "z" }; // s, sh, h, z
}

// ---------------------------------------------------------------------------
// The five measurements
// ---------------------------------------------------------------------------

export type MeasurementStatus = "favourable" | "acceptable" | "troublesome";

export interface CompatibilityMeasurements {
  /** Stri Dirgha: good, or carried by more than 15 points. */
  respect: MeasurementStatus;
  /** The point total: 20+, above 15, 15 or less. */
  affinity: MeasurementStatus;
  /** Vedha (and the name Varna dosha, which only lowers it to acceptable). */
  obstacles: MeasurementStatus;
  /** Rajju: absent or cancelled, partly cancelled, present. `quarters` is how many of four are clear. */
  misfortune: MeasurementStatus;
  misfortuneQuarters: number;
  /** Kuja balance: equal, one apart, two or more apart (null without the Kuja comparison). */
  assertivePressure: MeasurementStatus | null;
  /** None of the measurements is troublesome: the foundation for a good relationship is there. */
  foundation: boolean;
}

/**
 * The five measurements a reading rests on, each favourable, acceptable or troublesome. A weak Stri
 * Dirgha is acceptable when the points are above 15 (the affinity smooths the reversed flow).
 */
export function getCompatibilityMeasurements(
  match: KutaMatch,
  { kuja, nameVarna }: { kuja?: { balance: "equal" | "one-apart" | "imbalanced" }; nameVarna?: NameVarnaResult | null } = {}
): CompatibilityMeasurements {
  const points = match.totalOf36;
  const sd = match.flow.striDirgha;
  const respect: MeasurementStatus = sd === null || sd === "good" || sd === "same-nakshatra" ? "favourable" : points > 15 ? "acceptable" : "troublesome";
  const affinity: MeasurementStatus = points >= 20 ? "favourable" : points > 15 ? "acceptable" : "troublesome";
  const obstacles: MeasurementStatus = match.flow.vedha ? "troublesome" : nameVarna?.dosha ? "acceptable" : "favourable";
  const rajju = match.doshas.find((d) => d.id === "rajju")!;
  const misfortune: MeasurementStatus =
    match.flow.rajju === "none" || match.flow.rajju === "cancelled" ? "favourable" : match.flow.rajju === "partial" ? "acceptable" : "troublesome";
  const misfortuneQuarters = rajju.present ? Math.round((rajju.cancelledFraction ?? 0) * 4) : 4;
  const assertivePressure: MeasurementStatus | null = !kuja ? null : kuja.balance === "equal" ? "favourable" : kuja.balance === "one-apart" ? "acceptable" : "troublesome";
  const all = [respect, affinity, obstacles, misfortune, assertivePressure];
  return { respect, affinity, obstacles, misfortune, misfortuneQuarters, assertivePressure, foundation: !all.includes("troublesome") };
}
