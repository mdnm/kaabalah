/**
 * Navamsa deities (BPHS 6.12): every navamsa is Deva, Nri (Manushya, human) or Rakshasa. A planet's
 * navamsa deity is the path it walks; two charts share a path when the same planets carry the same
 * deity. Pure functions on longitudes in whatever frame the caller chose.
 */

import { TimelineError } from "../firdaria";
import { getVarga } from "./vargas";

export const NAVAMSA_DEITIES = ["deva", "nri", "rakshasa"] as const;
export type NavamsaDeity = (typeof NAVAMSA_DEITIES)[number];

export const NAVAMSA_DEITY_RULES = ["navamsa-sign", "santhanam"] as const;
export type NavamsaDeityRule = (typeof NAVAMSA_DEITY_RULES)[number];

/** Same deity, Nri with either of the others, or Deva with Rakshasa. */
export type NavamsaDeityRelation = "same" | "shareable" | "conflicting";

/** Bodies compared, most important first: the Moon, Venus, Jupiter, Mercury, Mars, the Sun, Saturn, then the lagna. */
export const NAVAMSA_DEITY_BODIES = ["moon", "venus", "jupiter", "mercury", "mars", "sun", "saturn", "lagna"] as const;
export type NavamsaDeityBody = (typeof NAVAMSA_DEITY_BODIES)[number];
const PLANETS: readonly NavamsaDeityBody[] = NAVAMSA_DEITY_BODIES.filter((b) => b !== "lagna");

// Order of the deities through the nine navamsas of a movable, a fixed and a dual sign (Santhanam's reading).
const SANTHANAM_ORDER: Readonly<Record<"movable" | "fixed" | "dual", readonly NavamsaDeity[]>> = {
  movable: ["deva", "nri", "rakshasa"],
  fixed: ["nri", "rakshasa", "deva"],
  dual: ["rakshasa", "nri", "deva"],
};
const MODALITIES = ["movable", "fixed", "dual"] as const;

export const NAVAMSA_DEITY_METHOD = Object.freeze({
  source:
    "BPHS 6.12: the navamsas start from the sign itself (movable), its 9th (fixed) or its 5th (dual), and 'devā nṛ-rākṣasāś caiva carādiṣu gṛheṣu': Deva, Nri and Rakshasa in the movable and the other signs. The verse gives no separate order for fixed and dual signs.",
  rules: {
    "navamsa-sign":
      "Default. The deity follows the modality of the navamsa's own sign: movable Deva, fixed Nri, dual Rakshasa. Every sign's first navamsa falls in a movable sign, so every sign runs Deva, Nri, Rakshasa three times (navamsas 1, 4, 7 Deva; 2, 5, 8 Nri; 3, 6, 9 Rakshasa).",
    santhanam:
      "The order given in parentheses in Santhanam's translation of BPHS 6.12, by the modality of the rasi: movable Deva, Nri, Rakshasa; fixed Nri, Rakshasa, Deva; dual Rakshasa, Nri, Deva, each repeated three times. The movable signs agree with the default; fixed and dual signs differ.",
  } satisfies Record<NavamsaDeityRule, string>,
  comparison:
    "The same deity in both charts is a shared path; Nri with Deva or with Rakshasa is shareable (Nri sits between them); Deva with Rakshasa is a conflicting path. The Moon decides the comparison (`path`); then Venus, Jupiter, Mercury and Mars, the Sun and Saturn; the lagna counts least, since it is the body and not the mind. This is a check after the kutas: it says whether the couple's paths let them use what the kutas show.",
  balance:
    "Counted over the seven planets (no lagna, no nodes). `dominant` is the deity with the most planets, null on a tie. Nri (fixed navamsa signs) is the steady path; Deva and Rakshasa (movable and dual) change more. `steadiness` is 'low' with at most one Nri planet and 'high' with four or more (a library threshold).",
});

export interface NavamsaDeityPlacement {
  deity: NavamsaDeity;
  /** 1..9 within the sign. */
  navamsa: number;
  /** Sign of the navamsa, 0 = Aries. */
  navamsaSignIndex: number;
  navamsaSign: string;
}

function checkRule(rule: NavamsaDeityRule) {
  if (!NAVAMSA_DEITY_RULES.includes(rule)) throw new TimelineError("INVALID_INPUT", `rule must be one of ${NAVAMSA_DEITY_RULES.join(", ")}.`);
}

/** Navamsa deity of a longitude (in the frame the caller chose for the signs). */
export function getNavamsaDeity(longitude: number, rule: NavamsaDeityRule = "navamsa-sign"): NavamsaDeityPlacement {
  checkRule(rule);
  if (!Number.isFinite(longitude)) throw new TimelineError("INVALID_INPUT", "longitude must be a finite number.");
  const lon = ((longitude % 360) + 360) % 360;
  const signIndex = Math.min(11, Math.floor(lon / 30));
  const navamsa = Math.min(9, Math.floor((lon - signIndex * 30) / (30 / 9)) + 1);
  const d9 = getVarga(lon, 9);
  const deity =
    rule === "navamsa-sign" ? NAVAMSA_DEITIES[d9.signIndex % 3] : SANTHANAM_ORDER[MODALITIES[signIndex % 3]][(navamsa - 1) % 3];
  return { deity, navamsa, navamsaSignIndex: d9.signIndex, navamsaSign: d9.sign };
}

/** How two navamsa deities meet. */
export function compareNavamsaDeities(a: NavamsaDeity, b: NavamsaDeity): NavamsaDeityRelation {
  if (a === b) return "same";
  return a === "nri" || b === "nri" ? "shareable" : "conflicting";
}

export type NavamsaDeityLongitudes = Partial<Record<NavamsaDeityBody, number>>;

export interface NavamsaDeityBalance {
  counts: Record<NavamsaDeity, number>;
  /** Deity with the most of the seven planets, null on a tie. */
  dominant: NavamsaDeity | null;
  /** Nri is the steady path: "low" with at most one Nri planet, "high" with four or more. */
  steadiness: "low" | "medium" | "high";
}

/** One chart's spread of the seven planets over the three deities. */
export function getNavamsaDeityBalance(longitudes: NavamsaDeityLongitudes, rule: NavamsaDeityRule = "navamsa-sign"): NavamsaDeityBalance {
  checkRule(rule);
  const counts: Record<NavamsaDeity, number> = { deva: 0, nri: 0, rakshasa: 0 };
  for (const body of PLANETS) {
    const lon = longitudes[body];
    if (lon !== undefined) counts[getNavamsaDeity(lon, rule).deity]++;
  }
  const top = Math.max(...Object.values(counts));
  const leaders = NAVAMSA_DEITIES.filter((d) => counts[d] === top);
  return {
    counts,
    dominant: top > 0 && leaders.length === 1 ? leaders[0] : null,
    steadiness: counts.nri <= 1 ? "low" : counts.nri >= 4 ? "high" : "medium",
  };
}

export interface NavamsaDeityPair {
  body: NavamsaDeityBody;
  A: NavamsaDeityPlacement;
  B: NavamsaDeityPlacement;
  relation: NavamsaDeityRelation;
}

/**
 * Navamsa deity comparison of two charts. Bodies missing from either side (an untimed lagna or Moon)
 * are skipped.
 *
 * ```ts
 * const r = getNavamsaDeityCompatibility(lonsA, lonsB);
 * r.path; // "shared" | "workable" | "conflicting", from the Moons
 * ```
 */
export function getNavamsaDeityCompatibility(
  A: NavamsaDeityLongitudes,
  B: NavamsaDeityLongitudes,
  { rule = "navamsa-sign" }: { rule?: NavamsaDeityRule } = {}
) {
  checkRule(rule);
  const pairs: NavamsaDeityPair[] = [];
  for (const body of NAVAMSA_DEITY_BODIES) {
    const a = A[body];
    const b = B[body];
    if (a === undefined || b === undefined) continue;
    const pa = getNavamsaDeity(a, rule);
    const pb = getNavamsaDeity(b, rule);
    pairs.push({ body, A: pa, B: pb, relation: compareNavamsaDeities(pa.deity, pb.deity) });
  }
  const counts: Record<NavamsaDeityRelation, number> = { same: 0, shareable: 0, conflicting: 0 };
  for (const p of pairs) counts[p.relation]++;
  const moon = pairs.find((p) => p.body === "moon")?.relation ?? null;
  const balance = { A: getNavamsaDeityBalance(A, rule), B: getNavamsaDeityBalance(B, rule) };
  const dA = balance.A.dominant;
  const dB = balance.B.dominant;
  return {
    rule,
    pairs,
    /** The Moons' relation, which decides `path`. */
    moon,
    path: moon === null ? null : moon === "same" ? ("shared" as const) : moon === "shareable" ? ("workable" as const) : ("conflicting" as const),
    counts,
    /** Bodies on conflicting paths, most important first. */
    conflicts: pairs.filter((p) => p.relation === "conflicting").map((p) => p.body),
    balance,
    /** How the two charts' dominant deities meet; null when either has no single dominant deity. */
    dominantRelation: dA && dB ? compareNavamsaDeities(dA, dB) : null,
    method: NAVAMSA_DEITY_METHOD,
  };
}

export type NavamsaDeityCompatibility = ReturnType<typeof getNavamsaDeityCompatibility>;
