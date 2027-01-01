/**
 * Planetary avasthas (BPHS ch. 45): the Lajjitaadi set, as presence-only BPHS rules or as rules
 * weighted by Shad Bala, and the Baladi, Jagradadi and Deeptadi sets. Each set stands on its own;
 * nothing here combines them. Pure arithmetic on D1 longitudes in whatever frame the caller chose
 * (tropical by default). Conjunction means the same rasi (or the same varga sign with the
 * Lajjitaadi `varga` option).
 */

import { getSputaDrishti, hasGrahaDrishti, type DrishtiBody, type SpecialAspectModel } from "./drishti";
import { normalizeDegrees } from "./frames";
import {
  GRAHAS,
  KRURA_GRAHAS,
  MULATRIKONA,
  SIGN_LORDS,
  getCompoundRelationship,
  getRelationship,
  getDegreeDignity,
  isDebilitationSign,
  isExaltationSign,
  isInMulatrikona,
  isNaturalBenefic,
  isOwnSign,
  MERCURY_RULES,
  type CompoundRelationship,
  type Graha,
  type MercuryRule,
  type NaturalRelationship,
  type RelationshipMode,
} from "./relationships";
import { decidePlanetaryWar, type StarPlanet } from "./brightness";
import { SHAD_BALA_REQUIRED } from "./shadbala";
import { getVarga, isSupportedVarga, type D2Variant, type VargaDivision } from "./vargas";

const signOf = (longitude: number) => Math.min(11, Math.floor(normalizeDegrees(longitude) / 30));
const WATER_SIGNS = [3, 7, 11];

export interface AvasthaChartInput {
  /** Sun..Saturn, Rahu and Ketu longitudes (D1), one frame. */
  longitudes: Readonly<Record<Graha | "rahu" | "ketu", number>>;
  /** Lagna longitude in the same frame (needed for the 5th-house rule of Lajjita). */
  ascendant: number;
  /** Daily motion in degrees per day, for `retrograde` and `combust` in the Deeptadi result. Optional; missing means direct. */
  speeds?: Readonly<Partial<Record<Graha, number>>>;
  /** Combust or not, when judged from the place of birth (`getPrimeVerticalFacts`). Missing: the orbs on the ecliptic (`COMBUSTION_ORBS`). */
  combust?: Readonly<Partial<Record<Graha, boolean>>>;
  /** Declinations, degrees north positive, for planetary war (Nipeedita). Optional; only Venus can win without declinations. */
  declinations?: Readonly<Partial<Record<Graha, number>>>;
}

// ---------------------------------------------------------------------------
// Lajjitaadi
// ---------------------------------------------------------------------------

export type LajjitadiMode = "bphs" | "weighted";
/** Weighted mode: by the planets' Shad Bala, or by the influence itself (60 per sign or conjunction, the aspect's virupas). */
export type LajjitadiWeights = "shad-bala" | "virupa";
/**
 * Weighted-mode rule set. "masters" (default): the Sun joining a friend gives Mudita and Kshobhita,
 * one malefic enemy aspect gives Kshobhita, and each causing planet counts once per side at its largest
 * influence. "heart": the Sun joining gives only Kshobhita, aspect Kshobhita needs the aspects of all
 * three cruel planets (Sun, Mars, Saturn) and of an enemy, and the totals keep the older sums.
 */
export type LajjitadiRules = "masters" | "heart";
export const LAJJITADI_RULES: readonly LajjitadiRules[] = Object.freeze(["masters", "heart"]);
/**
 * Weighted mode: what a water sign of an enemy gives. "kshudhita" (default, both rule sets): the enemy's
 * sign starves as anywhere else, and only an enemy's aspect turns into thirst. "trishita" (the older
 * reading): the enemy's water sign gives Trishita, not Kshudhita.
 */
export type LajjitadiEnemyWaterSign = "kshudhita" | "trishita";
export const LAJJITADI_ENEMY_WATER_SIGNS: readonly LajjitadiEnemyWaterSign[] = Object.freeze(["kshudhita", "trishita"]);
export type LajjitadiAvastha = "lajjita" | "garvita" | "kshudhita" | "trishita" | "mudita" | "kshobhita" | "svastha";
export type LajjitadiSource =
  | "sign"
  | "conjunction"
  | "same-lord"
  | "aspect"
  | "fifth-house"
  | "node-conjunction"
  | "exaltation"
  | "mulatrikona"
  | "own-sign";
export type AvasthaSeverity = "none" | "below-required" | "devastating";

export interface LajjitadiOptions {
  /** Default "bphs". */
  mode?: LajjitadiMode;
  /** Weighted mode: "shad-bala" (default) or "virupa" (no Shad Bala needed). Ignored in bphs mode. */
  weights?: LajjitadiWeights;
  /** Weighted mode: Kshobhita, Sun-conjunction Mudita and once-per-planet totals. Default "masters". Ignored in bphs mode. */
  rules?: LajjitadiRules;
  /** Weighted mode: what an enemy's water sign gives, "kshudhita" (default) or "trishita". Ignored in bphs mode. */
  enemyWaterSign?: LajjitadiEnemyWaterSign;
  /**
   * Weighted mode: two planets in different rasis with the same lord count as joined (Kshudhita,
   * Mudita, Kshobhita; source "same-lord"). Default false: joining is the same rasi only. Ignored in bphs mode.
   */
  sameLord?: boolean;
  /** Relationship table. Default "natural" (the Lajjitaadi read natural relationships). */
  relationships?: RelationshipMode;
  /** Aspect model. Default "sputa" in weighted mode, "sign" in bphs mode. */
  aspects?: "sign" | "sputa";
  /** Special aspects: "curve" (default, also true), "additive", or false for none. */
  specialAspects?: boolean | SpecialAspectModel;
  /** Let Rahu and Ketu cast aspects. Default false. */
  nodeAspects?: boolean;
  /** How Mercury is judged benefic or cruel (benefic aspects, Kshobhita malefics). Default "majority". */
  mercury?: MercuryRule;
  /**
   * Shad Bala total of each planet in virupas. Required in weighted mode with Shad Bala weights;
   * ignored otherwise.
   */
  shadBala?: Readonly<Record<Graha, number>>;
  /**
   * Divisional chart for the signs, conjunctions and aspects. Default 1 (the rasi). In any other
   * varga aspects are by sign ("sputa" is refused) and Garvita is the exaltation sign only.
   */
  varga?: VargaDivision;
  d2?: D2Variant;
}

export interface LajjitadiContribution {
  /** The planet (or node) that causes this part of the avastha; the planet itself for Garvita. */
  planet: Graha | "rahu" | "ketu";
  source: LajjitadiSource;
  /** Relationship of the affected planet toward `planet`, when one decided the rule. */
  relationship?: NaturalRelationship | CompoundRelationship;
  /** Aspect strength in virupas (sputa) or 60 (sign aspect). */
  aspect?: number;
  /** Weighted mode with Shad Bala weights: Shad Bala gained (+) or lost (-), virupas. */
  shadBalaDelta?: number;
  /** Weighted mode with virupa weights: gained (+) or lost (-), 60 for a sign or conjunction, the aspect's virupas. */
  weight?: number;
  /** Shad Bala weights, negative avasthas: what this single planet leaves of the affected planet's Shad Bala (Garvita included). */
  severity?: AvasthaSeverity;
  /** The Sun starved by an enemy's sign: counted, but a sacrificial starvation (putting something bigger first), never a pathology by itself. */
  sacrificial?: true;
}

export interface LajjitadiEntry {
  avastha: LajjitadiAvastha;
  contributions: LajjitadiContribution[];
  /**
   * Shad Bala weights: the contributions' deltas added up, each causing planet once at its largest
   * (masters rules) or every contribution (heart rules). Trishita: the thirst figure minus the base.
   */
  shadBalaDelta?: number;
  /** Virupa weights: the contributions' weights added up as for `shadBalaDelta`. */
  weight?: number;
  /** Shad Bala weights, Trishita only: Shad Bala (with Garvita) minus enemy aspects plus non-enemy benefic aspects. */
  thirst?: number;
  severity?: AvasthaSeverity;
}

export interface LajjitadiInfluence {
  planet: Graha | "rahu" | "ketu";
  /** Shad Bala or virupas, as the weights; losses are given as positive numbers. */
  value: number;
}

/**
 * Weighted mode: the favourable side (Garvita, Mudita) against the unfavourable one (Lajjita,
 * Kshudhita, Kshobhita, Trishita), per causing planet. Masters rules: each planet gives at most its
 * largest gain and takes at most its largest loss. Heart rules: gains add up and each loss (planet and
 * source) counts once.
 */
export interface LajjitadiBalance {
  favourable: number;
  unfavourable: number;
  /** favourable - unfavourable. */
  net: number;
  /** The planet whose influences give the most, and the one whose influences take the most. */
  best?: LajjitadiInfluence;
  worst?: LajjitadiInfluence;
  /** True when the best planet gives at least what the worst takes (it can overcome it); null when one side is empty. */
  bestOutweighsWorst: boolean | null;
}

export interface PlanetLajjitadi {
  planet: Graha;
  avasthas: LajjitadiEntry[];
  /** Weighted mode with Shad Bala weights only. */
  shadBala?: number;
  required?: number;
  /**
   * Shad Bala weights: Shad Bala + Garvita + Mudita - the losses, Trishita's included. Masters rules: each
   * causing planet gives once and takes once, at its largest influence (sign, conjunction or aspect), whatever
   * states it makes. Heart rules: each loss (planet and source) counts once, so a conjunction that makes both
   * Kshudhita and Kshobhita counts once, but a sign and an aspect of the same planet count twice.
   */
  net?: { value: number; severity: AvasthaSeverity };
  /** Weighted mode (either weights). */
  balance?: LajjitadiBalance;
}

export interface LajjitadiResult {
  mode: LajjitadiMode;
  /** Weighted mode only. */
  weights?: LajjitadiWeights;
  /** Weighted mode only. */
  rules?: LajjitadiRules;
  /** Weighted mode only. */
  enemyWaterSign?: LajjitadiEnemyWaterSign;
  /** Weighted mode only. */
  sameLord?: boolean;
  relationships: RelationshipMode;
  aspects: "sign" | "sputa";
  /** The divisional chart the signs, conjunctions and aspects were read in (1 = rasi). */
  varga: VargaDivision;
  planets: Record<Graha, PlanetLajjitadi>;
  method: typeof LAJJITADI_METHOD;
}

export const LAJJITADI_METHOD = Object.freeze({
  conjunction: "Same sign. By default the rasi (D1): conjunctions, sign placements and aspects are read in the D1.",
  varga:
    "Option varga (default 1, the rasi): read the signs, conjunctions, same-lord pairs, the 5th sign from the lagna, water signs and aspects in that divisional chart (signs from getVarga, lagna included). Aspects are by sign there, since degrees inside a varga sign are not positions on the ecliptic; Garvita is the exaltation sign only (the mulatrikona range is a D1 degree range). Shad Bala weights, temporal relationships (compound mode) and benefic status stay those of the D1. Some practice computes the Lajjitaadi for each varga; the default keeps the rasi.",
  relationships: "Read from the affected planet's row. Natural by default; compound uses temporal relationships from D1 signs.",
  bphs: {
    lajjita: "In the 5th rasi from the lagna and joined with Rahu, Ketu, the Sun, Saturn or Mars.",
    garvita: "In the exaltation sign or the mulatrikona range.",
    kshudhita: "In an enemy's sign, joined or aspected by an enemy, or joined with Saturn.",
    trishita: "In a water sign (Cancer, Scorpio, Pisces), aspected by a malefic and by no benefic.",
    mudita: "In a friend's sign, joined or aspected by a friend, or joined with Jupiter.",
    kshobhita: "Joined with the Sun and aspected by a malefic or an enemy.",
  },
  svastha:
    "Every mode: in its own sign and not Garvita, so outside the mulatrikona range and, in the weighted rules, outside Mercury's exaltation and mulatrikona degrees of Virgo (Mercury in Virgo 20-30 is Svastha there). In a varga the whole own sign counts. A later addition to the six classical states; it carries no weight.",
  weighted: {
    lajjita: "Joined with the Sun, Saturn or Mars, and either in the 5th rasi from the lagna or joined with Rahu or Ketu. Loses the shaming planet's weight.",
    garvita: "Exaltation sign or mulatrikona; Mercury only in Virgo 0-20 (exaltation and mulatrikona), its last 10 degrees being own sign. With Shad Bala weights it withstands losses up to its own Shad Bala, so it gains its own Shad Bala; with virupa weights it counts 60.",
    kshudhita: "Enemy's sign (loses the sign lord's weight), enemy or Saturn joining (the joining planet's), enemy aspect of any strength (the aspecting planet's weight x aspect / 60). In a water sign an enemy's aspect makes Trishita instead; the enemy's sign and the joining still make Kshudhita (see enemyWaterSign). The Sun in an enemy's sign is starved too and it counts, but the contribution is marked `sacrificial`: the Sun creates the signs, so this starvation is the person putting something bigger than themselves first, not a pathology; starved by joining or aspect, or shamed, it is.",
    trishita: "Water sign and an enemy's aspect (with enemyWaterSign 'trishita', also an enemy's water sign, at the sign lord's weight). Thirst = Shad Bala (with Garvita) - the enemy aspects (and with 'trishita' the enemy sign lord) + aspects of benefics that are not enemies, each as Shad Bala x aspect / 60, each planet once (see oncePerPlanet) (virupa weights: the same sum without the Shad Bala base).",
    mudita: "Friend's sign, friend joining, friend aspect, or Jupiter joining; gains as for Kshudhita. Saturn joining never gives Mudita; the Sun joining a planet that regards it as a friend gives Mudita and Kshobhita together.",
    kshobhita: "Joined by the Sun (loses the Sun's weight), or aspected by a malefic that is also an enemy (that planet's weight x aspect / 60). Malefics here: the Sun, Mars, Saturn and the waning Moon.",
    rules:
      "Option rules (default 'masters', the rules above). 'heart' keeps the older reading of two rules: the Sun joining a planet gives only Kshobhita (no Mudita, even to a friend of the Sun), and aspect Kshobhita needs the aspects of all three cruel planets (the Sun, Mars and Saturn) and at least one enemy aspect, so the Sun is never Kshobhita by aspect; each of those aspects then counts its weight. 'heart' also keeps the older totals (see oncePerPlanet). Every other rule is the same.",
    enemyWaterSign:
      "Option enemyWaterSign (default 'kshudhita', under both rule sets): a planet in a water sign of an enemy is Kshudhita by that sign, as in any other sign, and only an enemy's aspect turns into thirst (Trishita) there. 'trishita' is the earlier reading: the enemy's water sign gives Trishita instead of Kshudhita and its lord counts in the thirst.",
    sameLord:
      "Option sameLord (default false): two planets in different rasis with the same lord count as joined for Kshudhita, Mudita and Kshobhita, with the same weight (source 'same-lord'), never for Lajjita. It is an earlier reading of these avasthas, independent of the rule set; the default joins planets only in the same rasi.",
    severity: "Shad Bala weights, per planet causing a loss: below the required minimum is 'below-required' (significant disappointment), zero or less is 'devastating'.",
    benefics: "Jupiter, Venus, the waxing Moon, and Mercury unless it shares a sign with the Sun, Mars, Saturn, Rahu or Ketu.",
    weights:
      "'shad-bala' (default): a sign counts the sign lord's Shad Bala, a conjunction the joining planet's, an aspect that Shad Bala x aspect / 60. 'virupa': a sign or conjunction counts 60 and an aspect its virupas, with no Shad Bala.",
    balance:
      "Favourable (Garvita, Mudita) and unfavourable (Lajjita, Kshudhita, Trishita, Kshobhita) totals per causing planet; the planet that gives most can overcome the one that takes most when it gives at least as much.",
    oncePerPlanet:
      "Masters rules: each causing planet counts once on each side, at its largest single influence. A planet that delights by its sign and by joining or aspect gives one measure, not two; a planet that starves by its sign and thirsts or agitates by its aspect, or that shames, starves and agitates by joining, takes one measure. The two sides stay apart: the Sun joining a friend gives its Mudita and takes its Kshobhita. Every contribution is still listed; the rule applies to each state's total, the thirst, the balance and the Shad Bala net. Heart rules keep the older sums: gains add up, and a loss counts once per planet and source.",
  },
});

interface Ctx {
  input: AvasthaChartInput;
  mode: LajjitadiMode;
  weights: LajjitadiWeights;
  rules: LajjitadiRules;
  enemyWaterSign: LajjitadiEnemyWaterSign;
  sameLord: boolean;
  relationships: RelationshipMode;
  aspects: "sign" | "sputa";
  specialAspects: boolean | SpecialAspectModel;
  nodeAspects: boolean;
  mercury: MercuryRule;
  /** Signs in the chosen varga (the D1 by default). */
  signs: Record<Graha | "rahu" | "ketu", number>;
  /** Lagna sign in the chosen varga. */
  lagnaSign: number;
  varga: VargaDivision;
  d1: Record<Graha, number>;
}

function relationOf(ctx: Ctx, of: Graha, toward: Graha): NaturalRelationship {
  return getRelationship(of, toward, ctx.relationships, ctx.d1);
}

function relationLabel(ctx: Ctx, of: Graha, toward: Graha): NaturalRelationship | CompoundRelationship {
  return ctx.relationships === "compound" ? getCompoundRelationship(of, toward, ctx.d1) : relationOf(ctx, of, toward);
}

/** Aspect cast by `from` on `to`, virupas (0 if none). */
function aspectOn(ctx: Ctx, from: DrishtiBody, to: Graha): number {
  if ((from === "rahu" || from === "ketu") && !ctx.nodeAspects) return 0;
  if (ctx.aspects === "sign") return hasGrahaDrishti(from, ctx.signs[from], ctx.signs[to]) ? 60 : 0;
  return getSputaDrishti(ctx.input.longitudes[from], ctx.input.longitudes[to], from, {
    special: ctx.specialAspects,
    nodes: ctx.nodeAspects,
  }).value;
}

const joined = (ctx: Ctx, a: Graha | "rahu" | "ketu", b: Graha | "rahu" | "ketu") => a !== b && ctx.signs[a] === ctx.signs[b];
/** Different rasis ruled by the same planet (counted as joining in the weighted rules). */
const sameLord = (ctx: Ctx, a: Graha, b: Graha) =>
  a !== b && ctx.signs[a] !== ctx.signs[b] && SIGN_LORDS[ctx.signs[a]] === SIGN_LORDS[ctx.signs[b]];

function benefic(ctx: Ctx, body: Graha | "rahu" | "ketu"): boolean {
  return isNaturalBenefic(body, { longitudes: ctx.input.longitudes, mercury: ctx.mercury });
}

/** Malefics whose aspect, as an enemy, makes Kshobhita in the weighted rules. */
function kshobhitaMalefic(ctx: Ctx, q: Graha): boolean {
  return KRURA_GRAHAS.includes(q) || ((q === "moon" || q === "mercury") && !benefic(ctx, q));
}

function evaluatePlanet(ctx: Ctx, p: Graha, shadBala?: Readonly<Record<Graha, number>>): PlanetLajjitadi {
  const weighted = ctx.mode === "weighted";
  const virupa = weighted && ctx.weights === "virupa";
  // Internally every weight is held in `shadBalaDelta`; with virupa weights it is moved to `weight` at the end.
  const sbOf = (g: Graha) => (shadBala ? shadBala[g] : 0);
  /** Weight of a sign or conjunction (no aspect) or of an aspect of `v` virupas from `g`. */
  const sb = (g: Graha, v = 60) => (virupa ? v : v === 60 ? sbOf(g) : (sbOf(g) * v) / 60);
  const others = GRAHAS.filter((g) => g !== p);
  const lon = ctx.input.longitudes[p];
  const sign = ctx.signs[p];
  const fifth = ((sign - ctx.lagnaSign + 12) % 12) + 1 === 5;
  const entries: LajjitadiEntry[] = [];
  const push = (avastha: LajjitadiAvastha, contributions: LajjitadiContribution[]) => {
    if (contributions.length) entries.push({ avastha, contributions });
  };
  /** Joined, or (weighted rules with the sameLord option) in a different rasi of the same lord. */
  const joinSource = (q: Graha): "conjunction" | "same-lord" | null =>
    joined(ctx, p, q) ? "conjunction" : weighted && ctx.sameLord && sameLord(ctx, p, q) ? "same-lord" : null;

  // Lajjita
  const lajjita: LajjitadiContribution[] = [];
  if (weighted) {
    const nodes = (["rahu", "ketu"] as const).filter((n) => joined(ctx, p, n));
    if (fifth || nodes.length) {
      for (const s of (["sun", "saturn", "mars"] as const).filter((s) => joined(ctx, p, s))) {
        lajjita.push({ planet: s, source: "conjunction", shadBalaDelta: -sb(s) });
      }
      if (lajjita.length) {
        if (fifth) lajjita.push({ planet: p, source: "fifth-house" });
        for (const n of nodes) lajjita.push({ planet: n, source: "node-conjunction" });
      }
    }
  } else if (fifth) {
    for (const s of (["rahu", "ketu", "sun", "saturn", "mars"] as const).filter((s) => joined(ctx, p, s))) {
      lajjita.push({ planet: s, source: s === "rahu" || s === "ketu" ? "node-conjunction" : "conjunction" });
    }
  }
  push("lajjita", lajjita);

  // Garvita
  const garvita: LajjitadiContribution[] = [];
  // Weighted rules, D1: an exaltation sign that is also the planet's own sign (Mercury in Virgo)
  // is Garvita only up to the end of the mulatrikona range; the rest is own sign.
  const ownPartOfExaltation =
    weighted &&
    ctx.varga === 1 &&
    isOwnSign(p, sign) &&
    MULATRIKONA[p].signIndex === sign &&
    normalizeDegrees(lon) - sign * 30 >= MULATRIKONA[p].to;
  if (isExaltationSign(p, sign) && !ownPartOfExaltation) garvita.push({ planet: p, source: "exaltation" });
  else if (ctx.varga === 1 && isInMulatrikona(p, lon)) garvita.push({ planet: p, source: "mulatrikona" });
  if (weighted && garvita.length) garvita[0].shadBalaDelta = sb(p);
  push("garvita", garvita);
  const garvitaGain = weighted && garvita.length ? sbOf(p) : 0;

  // Svastha: own sign outside the Garvita degrees.
  if (isOwnSign(p, sign) && !garvita.length) push("svastha", [{ planet: p, source: "own-sign" }]);

  // Kshudhita
  const kshudhita: LajjitadiContribution[] = [];
  const lord = SIGN_LORDS[sign];
  // Weighted rules: in a water sign an enemy's aspect makes thirst (Trishita), not hunger. The enemy's
  // sign starves there as anywhere else, unless enemyWaterSign "trishita" turns it into thirst too.
  const watery = weighted && WATER_SIGNS.includes(sign);
  const thirst: LajjitadiContribution[] = [];
  if (lord !== p && relationOf(ctx, p, lord) === "enemy") {
    (watery && ctx.enemyWaterSign === "trishita" ? thirst : kshudhita).push({
      planet: lord,
      source: "sign",
      relationship: relationLabel(ctx, p, lord),
      shadBalaDelta: -sb(lord),
      ...(p === "sun" ? { sacrificial: true } : {}),
    });
  }
  for (const q of others) {
    const src = joinSource(q);
    if (!src) continue;
    const enemy = relationOf(ctx, p, q) === "enemy";
    if (enemy || q === "saturn") {
      kshudhita.push({ planet: q, source: src, relationship: relationLabel(ctx, p, q), shadBalaDelta: -sb(q) });
    }
  }
  const enemyAspects: LajjitadiContribution[] = [];
  for (const q of others) {
    const v = aspectOn(ctx, q, p);
    if (v > 0 && relationOf(ctx, p, q) === "enemy") {
      enemyAspects.push({ planet: q, source: "aspect", relationship: relationLabel(ctx, p, q), aspect: v, shadBalaDelta: -sb(q, v) });
    }
  }
  if (!watery) kshudhita.push(...enemyAspects);
  push("kshudhita", kshudhita);

  // Trishita
  if (WATER_SIGNS.includes(sign)) {
    const aspecting = [...others, ...(ctx.nodeAspects ? (["rahu", "ketu"] as const) : [])];
    const withAspect = aspecting.map((q) => ({ q, v: aspectOn(ctx, q, p) })).filter((x) => x.v > 0);
    if (weighted) {
      if (thirst.length || enemyAspects.length) {
        const helpers = withAspect.filter(
          (x): x is { q: Graha; v: number } => x.q !== "rahu" && x.q !== "ketu" && benefic(ctx, x.q) && relationOf(ctx, p, x.q) !== "enemy"
        );
        const contributions: LajjitadiContribution[] = [
          ...thirst,
          ...enemyAspects.map((c) => ({ ...c })),
          ...helpers.map(({ q, v }) => ({
            planet: q, source: "aspect" as const, relationship: relationLabel(ctx, p, q), aspect: v, shadBalaDelta: sb(q, v),
          })),
        ];
        entries.push({ avastha: "trishita", contributions });
      }
    } else {
      const malefic = withAspect.filter((x) => !benefic(ctx, x.q));
      const anyBenefic = withAspect.some((x) => benefic(ctx, x.q));
      if (malefic.length && !anyBenefic) {
        push("trishita", malefic.map(({ q, v }) => ({ planet: q, source: "aspect" as const, aspect: v })));
      }
    }
  }

  // Mudita
  const mudita: LajjitadiContribution[] = [];
  if (lord !== p && relationOf(ctx, p, lord) === "friend") {
    mudita.push({ planet: lord, source: "sign", relationship: relationLabel(ctx, p, lord), shadBalaDelta: sb(lord) });
  }
  for (const q of others) {
    const src = joinSource(q);
    if (!src) continue;
    if (weighted && q === "saturn") continue;
    if (weighted && q === "sun" && ctx.rules === "heart") continue;
    if (q === "jupiter" || relationOf(ctx, p, q) === "friend") {
      mudita.push({ planet: q, source: src, relationship: relationLabel(ctx, p, q), shadBalaDelta: sb(q) });
    }
  }
  for (const q of others) {
    const v = aspectOn(ctx, q, p);
    if (v > 0 && relationOf(ctx, p, q) === "friend") {
      mudita.push({ planet: q, source: "aspect", relationship: relationLabel(ctx, p, q), aspect: v, shadBalaDelta: sb(q, v) });
    }
  }
  push("mudita", mudita);

  // Kshobhita
  const kshobhita: LajjitadiContribution[] = [];
  if (weighted) {
    const sunJoin = p === "sun" ? null : joinSource("sun");
    if (sunJoin) kshobhita.push({ planet: "sun", source: sunJoin, relationship: relationLabel(ctx, p, "sun"), shadBalaDelta: -sb("sun") });
    if (ctx.rules === "heart") {
      const cruel = KRURA_GRAHAS.map((q) => ({ q, v: q === p ? 0 : aspectOn(ctx, q, p) }));
      if (enemyAspects.length && cruel.every((x) => x.v > 0)) {
        for (const { q, v } of cruel) kshobhita.push({ planet: q, source: "aspect", relationship: relationLabel(ctx, p, q), aspect: v, shadBalaDelta: -sb(q, v) });
        kshobhita.push(...enemyAspects.filter((c) => !KRURA_GRAHAS.includes(c.planet as Graha)).map((c) => ({ ...c })));
      }
    } else {
      kshobhita.push(...enemyAspects.filter((c) => kshobhitaMalefic(ctx, c.planet as Graha)).map((c) => ({ ...c })));
    }
  } else if (p !== "sun") {
    if (joined(ctx, p, "sun")) {
      const aspectors = others.filter((q) => aspectOn(ctx, q, p) > 0 && (!benefic(ctx, q) || relationOf(ctx, p, q) === "enemy"));
      if (aspectors.length) {
        kshobhita.push({ planet: "sun", source: "conjunction" });
        for (const q of aspectors) kshobhita.push({ planet: q, source: "aspect", aspect: aspectOn(ctx, q, p), relationship: relationLabel(ctx, p, q) });
      }
    }
  }
  push("kshobhita", kshobhita);

  const result: PlanetLajjitadi = { planet: p, avasthas: entries };
  if (!weighted) {
    // BPHS mode reports presence only.
    for (const entry of entries) for (const c of entry.contributions) delete c.shadBalaDelta;
    return result;
  }

  // Masters rules: a causing planet counts once on each side, at its largest single influence.
  const once = ctx.rules === "masters";
  const entryTotal = (contributions: readonly LajjitadiContribution[], w: (c: LajjitadiContribution) => number | undefined) =>
    once ? oncePerPlanet(contributions, w) : contributions.reduce((a, c) => a + (w(c) ?? 0), 0);

  if (virupa) {
    for (const entry of entries) {
      for (const c of entry.contributions) {
        if (c.shadBalaDelta === undefined) continue;
        c.weight = c.shadBalaDelta;
        delete c.shadBalaDelta;
      }
      if (entry.avastha !== "svastha") entry.weight = entryTotal(entry.contributions, (c) => c.weight);
    }
    return { ...result, balance: balanceOf(entries, (c) => c.weight, once) };
  }

  const required = SHAD_BALA_REQUIRED[p];
  const base = sbOf(p) + garvitaGain;
  const grade = (value: number): AvasthaSeverity => (value <= 0 ? "devastating" : value < required ? "below-required" : "none");
  // Each distinct loss once: by causing planet (masters), or by planet and source (heart).
  const lossKey = (c: LajjitadiContribution) => (once ? c.planet : `${c.planet}:${c.source}`);
  const losses = new Map<string, number>();
  for (const entry of entries) {
    if (entry.avastha === "svastha") continue;
    if (entry.avastha === "trishita") {
      const thirst = base + entryTotal(entry.contributions, (c) => c.shadBalaDelta);
      entry.thirst = thirst;
      entry.shadBalaDelta = thirst - base;
      entry.severity = grade(thirst);
      // Its losses count once with the others (a water sign's enemy sign and enemy aspects live only here).
      for (const c of entry.contributions) {
        if (c.shadBalaDelta === undefined || c.shadBalaDelta >= 0) continue;
        const key = lossKey(c);
        losses.set(key, Math.min(losses.get(key) ?? 0, c.shadBalaDelta));
      }
      continue;
    }
    entry.shadBalaDelta = entryTotal(entry.contributions, (c) => c.shadBalaDelta);
    if (entry.avastha === "garvita" || entry.avastha === "mudita") continue;
    for (const c of entry.contributions) {
      if (c.shadBalaDelta === undefined) continue;
      c.severity = grade(base + c.shadBalaDelta);
      const key = lossKey(c);
      losses.set(key, Math.min(losses.get(key) ?? 0, c.shadBalaDelta));
    }
    const worst = entry.contributions.reduce<AvasthaSeverity>(
      (w, c) => (c.severity === "devastating" || w === "devastating" ? "devastating" : c.severity === "below-required" || w === "below-required" ? "below-required" : "none"),
      "none"
    );
    entry.severity = worst;
  }
  const gains = entries.filter((e) => e.avastha === "mudita").reduce((a, e) => a + (e.shadBalaDelta ?? 0), 0);
  const value = base + gains + [...losses.values()].reduce((a, b) => a + b, 0);
  return {
    ...result,
    shadBala: sbOf(p),
    required,
    net: { value, severity: grade(value) },
    balance: balanceOf(entries, (c) => c.shadBalaDelta, once),
  };
}

/**
 * Sum of contributions where each causing planet counts once on each side: its largest gain plus its
 * largest loss (a planet that delights by sign and by conjunction gives one measure, not two).
 */
function oncePerPlanet(contributions: readonly LajjitadiContribution[], weightOf: (c: LajjitadiContribution) => number | undefined): number {
  const gain = new Map<LajjitadiContribution["planet"], number>();
  const loss = new Map<LajjitadiContribution["planet"], number>();
  for (const c of contributions) {
    const w = weightOf(c);
    if (w === undefined || w === 0) continue;
    if (w > 0) gain.set(c.planet, Math.max(gain.get(c.planet) ?? 0, w));
    else loss.set(c.planet, Math.min(loss.get(c.planet) ?? 0, w));
  }
  let total = 0;
  for (const v of gain.values()) total += v;
  for (const v of loss.values()) total += v;
  return total;
}

const FAVOURABLE_AVASTHAS: readonly LajjitadiAvastha[] = ["garvita", "mudita"];
const UNFAVOURABLE_AVASTHAS: readonly LajjitadiAvastha[] = ["lajjita", "kshudhita", "kshobhita", "trishita"];

/**
 * Favourable and unfavourable totals per causing planet. With `once` (masters rules) each planet
 * gives at most its largest gain and takes at most its largest loss; otherwise gains add up and each
 * loss (planet and source) counts once.
 */
function balanceOf(
  entries: readonly LajjitadiEntry[],
  weightOf: (c: LajjitadiContribution) => number | undefined,
  once: boolean
): LajjitadiBalance {
  const gains = new Map<LajjitadiInfluence["planet"], number>();
  const losses = new Map<string, { planet: LajjitadiInfluence["planet"]; value: number }>();
  for (const entry of entries) {
    const favourable = FAVOURABLE_AVASTHAS.includes(entry.avastha);
    if (!favourable && !UNFAVOURABLE_AVASTHAS.includes(entry.avastha)) continue;
    for (const c of entry.contributions) {
      const w = weightOf(c);
      if (w === undefined || (!favourable && w >= 0)) continue;
      if (favourable) {
        gains.set(c.planet, once ? Math.max(gains.get(c.planet) ?? 0, w) : (gains.get(c.planet) ?? 0) + w);
      } else {
        const key = once ? c.planet : `${c.planet}:${c.source}`;
        losses.set(key, { planet: c.planet, value: Math.max(losses.get(key)?.value ?? 0, -w) });
      }
    }
  }
  const lossByPlanet = new Map<LajjitadiInfluence["planet"], number>();
  for (const { planet, value } of losses.values()) lossByPlanet.set(planet, (lossByPlanet.get(planet) ?? 0) + value);
  const top = (m: Map<LajjitadiInfluence["planet"], number>): LajjitadiInfluence | undefined =>
    [...m.entries()].reduce<LajjitadiInfluence | undefined>((b, [planet, value]) => (b && b.value >= value ? b : { planet, value }), undefined);
  const sum = (m: Map<LajjitadiInfluence["planet"], number>) => [...m.values()].reduce((a, b) => a + b, 0);
  const favourable = sum(gains);
  const unfavourable = sum(lossByPlanet);
  const best = top(gains);
  const worst = top(lossByPlanet);
  return {
    favourable,
    unfavourable,
    net: favourable - unfavourable,
    ...(best ? { best } : {}),
    ...(worst ? { worst } : {}),
    bestOutweighsWorst: best && worst ? best.value >= worst.value : null,
  };
}

/**
 * Lajjitaadi avasthas of the seven planets.
 *
 * ```ts
 * const r = getLajjitadiAvasthas(chart, { mode: "weighted", shadBala });
 * r.planets.sun.avasthas.map((a) => a.avastha); // e.g. ["kshudhita", "mudita"]
 * ```
 */
export function getLajjitadiAvasthas(input: AvasthaChartInput, options: LajjitadiOptions = {}): LajjitadiResult {
  const mode = options.mode ?? "bphs";
  if (mode !== "bphs" && mode !== "weighted") throw new Error('mode must be "bphs" or "weighted"');
  const relationships = options.relationships ?? "natural";
  if (relationships !== "natural" && relationships !== "compound") throw new Error('relationships must be "natural" or "compound"');
  const varga = options.varga ?? 1;
  if (!isSupportedVarga(varga)) throw new Error(`Unsupported varga D${varga}`);
  if (varga !== 1 && options.aspects === "sputa") throw new Error("aspects in a varga are by sign; sputa aspects need the rasi (varga 1)");
  const aspects = varga !== 1 ? "sign" : options.aspects ?? (mode === "weighted" ? "sputa" : "sign");
  if (aspects !== "sign" && aspects !== "sputa") throw new Error('aspects must be "sign" or "sputa"');
  const weights = options.weights ?? "shad-bala";
  if (weights !== "shad-bala" && weights !== "virupa") throw new Error('weights must be "shad-bala" or "virupa"');
  if (options.mercury !== undefined && !MERCURY_RULES.includes(options.mercury)) throw new Error('mercury must be "majority" or "bphs"');
  const rules = options.rules ?? "masters";
  if (!LAJJITADI_RULES.includes(rules)) throw new Error('rules must be "masters" or "heart"');
  const enemyWaterSign = options.enemyWaterSign ?? "kshudhita";
  if (!LAJJITADI_ENEMY_WATER_SIGNS.includes(enemyWaterSign)) throw new Error('enemyWaterSign must be "kshudhita" or "trishita"');
  const sameLordOption = options.sameLord ?? false;
  if (typeof sameLordOption !== "boolean") throw new Error("sameLord must be a boolean");
  if (mode === "weighted" && weights === "shad-bala" && !options.shadBala) {
    throw new Error('weighted mode needs the planets\' Shad Bala (or weights: "virupa")');
  }
  const bodies = [...GRAHAS, "rahu", "ketu"] as const;
  for (const b of bodies) if (!Number.isFinite(input.longitudes[b])) throw new Error(`Missing longitude for ${b}`);
  if (!Number.isFinite(input.ascendant)) throw new Error("Missing ascendant");
  const vargaSign = (lon: number) => (varga === 1 ? signOf(lon) : getVarga(lon, varga, { d2: options.d2 }).signIndex);
  const signs = Object.fromEntries(bodies.map((b) => [b, vargaSign(input.longitudes[b])])) as Ctx["signs"];
  const ctx: Ctx = {
    input,
    mode,
    weights,
    rules,
    enemyWaterSign,
    sameLord: sameLordOption,
    relationships,
    aspects,
    specialAspects: options.specialAspects ?? true,
    nodeAspects: options.nodeAspects === true,
    mercury: options.mercury ?? "majority",
    signs,
    lagnaSign: vargaSign(input.ascendant),
    varga,
    d1: Object.fromEntries(GRAHAS.map((g) => [g, signOf(input.longitudes[g])])) as Record<Graha, number>,
  };
  const planets = Object.fromEntries(GRAHAS.map((g) => [g, evaluatePlanet(ctx, g, options.shadBala)])) as Record<Graha, PlanetLajjitadi>;
  return { mode, ...(mode === "weighted" ? { weights, rules, enemyWaterSign, sameLord: sameLordOption } : {}), relationships, aspects, varga, planets, method: LAJJITADI_METHOD };
}

// ---------------------------------------------------------------------------
// Baladi, Jagradadi, Deeptadi
// ---------------------------------------------------------------------------

export const BALADI_STATES = ["bala", "kumara", "yuva", "vriddha", "mrita"] as const;
export type BaladiState = (typeof BALADI_STATES)[number];
/** Results given (BPHS 45.4): one fourth, half, full, negligible, nil. */
export const BALADI_RESULTS: Readonly<Record<BaladiState, "quarter" | "half" | "full" | "negligible" | "nil">> = Object.freeze({
  bala: "quarter", kumara: "half", yuva: "full", vriddha: "negligible", mrita: "nil",
});

/** Baladi (age) avastha: 6-degree bands Bala..Mrita in odd signs, reversed in even signs. */
export function getBaladiAvastha(longitude: number): { state: BaladiState; band: number; results: (typeof BALADI_RESULTS)[BaladiState] } {
  const lon = normalizeDegrees(longitude);
  const s = signOf(lon);
  const band = Math.min(4, Math.floor((lon - s * 30) / 6));
  const state = BALADI_STATES[s % 2 === 0 ? band : 4 - band];
  return { state, band: band + 1, results: BALADI_RESULTS[state] };
}

export type JagradadiState = "jagrat" | "svapna" | "sushupti";

/**
 * Jagradadi (alertness): own sign, mulatrikona or exaltation = Jagrat; friend's or neutral sign =
 * Svapna; enemy's sign or debilitation = Sushupti. Natural relationships by default. The Moon and
 * Mercury are exalted and debilitated only in their degree ranges (`getDegreeDignity`).
 */
export function getJagradadiAvastha(
  planet: Graha,
  longitude: number,
  options: { relationships?: RelationshipMode; signIndices?: Readonly<Partial<Record<Graha, number>>> } = {}
): JagradadiState {
  const s = signOf(longitude);
  const dignity = getDegreeDignity(planet, longitude);
  if (dignity === "debilitated") return "sushupti";
  if (dignity !== null) return "jagrat";
  const rel = getRelationship(planet, SIGN_LORDS[s], options.relationships ?? "natural", { ...options.signIndices, [planet]: s });
  return rel === "enemy" ? "sushupti" : "svapna";
}

/** The nine Deeptadi states in the order of BPHS 45.7. */
export const DEEPTADI_STATES = ["deepta", "svastha", "mudita", "shanta", "dina", "dukhita", "vikala", "khala", "kopa"] as const;
export type DeeptadiState = (typeof DEEPTADI_STATES)[number];
/** The states given by company in the sign; they hold together with the dignity state. */
export type DeeptadiCompanyState = "vikala" | "kopa";
/** The seven states given by the sign the planet stands in; every planet has exactly one. */
export type DeeptadiDignityState = Exclude<DeeptadiState, DeeptadiCompanyState>;

/**
 * Ecliptic combustion orbs (degrees), used without a place of birth. `null`: not combust, as
 * retrograde Mercury and Venus stand between the Sun and the Earth (the rule of `COMBUSTION_METHOD`).
 */
export const COMBUSTION_ORBS: Readonly<Record<Exclude<Graha, "sun">, { direct: number; retrograde: number | null }>> = Object.freeze({
  moon: { direct: 12, retrograde: 12 },
  mars: { direct: 17, retrograde: 17 },
  mercury: { direct: 14, retrograde: null },
  jupiter: { direct: 11, retrograde: 11 },
  venus: { direct: 10, retrograde: null },
  saturn: { direct: 15, retrograde: 15 },
});

export const DEEPTADI_METHOD = Object.freeze({
  states: "The nine states of BPHS 45.7-9: seven by the sign the planet stands in and two (Vikala, Kopa) by the company it keeps there.",
  dignity:
    "Exaltation Deepta, own sign Svastha, great friend's sign Mudita (Pramudita), friend's Shanta, neutral's Dina, enemy's or great enemy's Dukhita, debilitation Khala. Compound relationships by default. The Moon is exalted only in 0-3 Taurus (its mulatrikona in the rest of Taurus also counts as Deepta) and debilitated only in 0-3 Scorpio; Mercury exalted only in 0-15 Virgo (the rest of Virgo is own sign) and debilitated only in 0-15 Pisces.",
  khala:
    "BPHS 45.9 says only 'in the sign of the khala' (the low or wicked one). It is read as debilitation: the verse has already given the enemy's sign to Dukhita, and debilitation would otherwise have no state. Another reading takes it as an enemy's or a malefic's sign.",
  vikala: "In the same rasi as a malefic other than the Sun: Mars, Saturn, Rahu, Ketu or the waning Moon.",
  kopa: "In the same rasi as the Sun, at any distance. The Sun's company gives Kopa and not Vikala; with the Sun and another malefic both hold.",
  combination:
    "BPHS gives no order of precedence. A planet has one dignity state and can have Vikala and Kopa as well; all that apply are reported and all give their effects.",
  facts:
    "Not Deeptadi states, reported beside them: `combust`, `nipeedita` and `retrograde`.",
  combust:
    "`getAvasthas` judges it by the setting of the planet and the Sun at the place of birth (`COMBUSTION_METHOD`). Without `combust` in the input, within the orb of the Sun in longitude (Moon 12, Mars 17, Mercury 14, Jupiter 11, Venus 10, Saturn 15). Retrograde Mercury and Venus are exempt in both.",
  nipeedita: "Overcome in planetary war: Mars to Saturn within 1 degree of longitude. Venus always wins; otherwise the more southern declination loses (decidePlanetaryWar). Judged when Venus is in the war or declinations are given.",
  retrograde: "Mars to Saturn with negative daily motion.",
});

export interface DeeptadiResult {
  /** The state by dignity. */
  state: DeeptadiDignityState;
  /** Every state that applies: the dignity state, then `vikala` and `kopa` when they hold. */
  states: DeeptadiState[];
  /** Joined with a malefic other than the Sun. */
  vikala: boolean;
  /** Joined with the Sun (same rasi), combust or not. */
  kopa: boolean;
  /** Combust: a fact apart from Kopa, and possible across a sign boundary. */
  combust: boolean;
  /** Overcome in planetary war; null when no declinations were given to judge one. */
  nipeedita: boolean | null;
  retrograde: boolean;
}

const STAR_PLANETS: readonly Graha[] = ["mars", "mercury", "jupiter", "venus", "saturn"];

/** Deeptadi avasthas (BPHS 45.7-9), with combustion, planetary war and retrogradation as separate facts. */
export function getDeeptadiAvastha(
  planet: Graha,
  input: AvasthaChartInput,
  options: { relationships?: RelationshipMode } = {}
): DeeptadiResult {
  const signs = Object.fromEntries(GRAHAS.map((g) => [g, signOf(input.longitudes[g])])) as Record<Graha, number>;
  const s = signs[planet];
  let state: DeeptadiDignityState;
  const dignity = getDegreeDignity(planet, input.longitudes[planet]);
  if (dignity === "debilitated") state = "khala";
  // The Moon's mulatrikona portion of Taurus counts as Deepta with its exaltation.
  else if (dignity === "exalted" || (planet === "moon" && dignity === "mulatrikona")) state = "deepta";
  else if (dignity === "own" || dignity === "mulatrikona") state = "svastha";
  else {
    const lord = SIGN_LORDS[s];
    const rel: CompoundRelationship | NaturalRelationship =
      (options.relationships ?? "compound") === "compound"
        ? getCompoundRelationship(planet, lord, signs)
        : getRelationship(planet, lord, "natural");
    state = ({ "great-friend": "mudita", friend: "shanta", neutral: "dina", enemy: "dukhita", "great-enemy": "dukhita" } as const)[rel];
  }
  const joined = (body: Graha | "rahu" | "ketu") => body !== planet && signOf(input.longitudes[body]) === s;
  const kopa = joined("sun");
  const vikala =
    (["mars", "saturn", "rahu", "ketu"] as const).some(joined) ||
    (joined("moon") && !isNaturalBenefic("moon", { longitudes: input.longitudes }));
  const states: DeeptadiState[] = [state, ...(vikala ? (["vikala"] as const) : []), ...(kopa ? (["kopa"] as const) : [])];
  let combust = false;
  if (planet !== "sun" && input.combust?.[planet] !== undefined) combust = input.combust[planet]!;
  else if (planet !== "sun") {
    const orb = COMBUSTION_ORBS[planet][(input.speeds?.[planet] ?? 1) < 0 ? "retrograde" : "direct"];
    const distance = Math.abs(((input.longitudes[planet] - input.longitudes.sun + 540) % 360) - 180);
    combust = orb !== null && distance <= orb;
  }
  const star = STAR_PLANETS.includes(planet);
  const retrograde = star && (input.speeds?.[planet] ?? 0) < 0;
  let nipeedita: boolean | null = star ? null : false;
  if (star) {
    const dec = input.declinations ?? {};
    let lost = false;
    let undecided = false;
    let venusWar = false;
    for (const o of STAR_PLANETS) {
      if (o === planet) continue;
      const gap = Math.abs(((input.longitudes[planet] - input.longitudes[o] + 540) % 360) - 180);
      if (gap >= 1) continue;
      // Venus wins any war; the rest need declinations.
      if (planet === "venus" || o === "venus") venusWar = true;
      if (planet !== "venus" && o !== "venus" && (dec[planet] === undefined || dec[o] === undefined)) {
        undecided = true;
        continue;
      }
      if (decidePlanetaryWar(planet as StarPlanet, o as StarPlanet, dec).loser === planet) lost = true;
    }
    // Without the planet's declination and without a Venus war nothing is judged (null).
    nipeedita = lost ? true : undecided ? null : dec[planet] !== undefined || venusWar ? false : null;
  }
  return { state, states, vikala, kopa, combust, nipeedita, retrograde };
}

export const SHAYANADI_STATES = [
  "shayana", "upaveshana", "netrapani", "prakasha", "gamana", "agamana", "sabha", "agama", "bhojana", "nrityalipsa", "kautuka", "nidra",
] as const;
export type ShayanadiState = (typeof SHAYANADI_STATES)[number];
/** Planet numbers for Shayanadi, in weekday order (Sun 1, Moon 2, ... Saturn 7, Rahu 8, Ketu 9). */
export const SHAYANADI_PLANET_NUMBER: Readonly<Record<Graha | "rahu" | "ketu", number>> = Object.freeze({
  sun: 1, moon: 2, mars: 3, mercury: 4, jupiter: 5, venus: 6, saturn: 7, rahu: 8, ketu: 9,
});

export const SHAYANADI_METHOD = Object.freeze({
  formula:
    "(s x p x n + a + g + r) mod 12, remainder 1 = Shayana ... 11 = Kautuka, 0 = Nidra (BPHS 45.30-37 with the translator's note and worked example).",
  terms:
    "s: the planet's nakshatra number from Ashwini; p: the planet's number (Sun 1, Moon 2, Mars 3, Mercury 4, Jupiter 5, Venus 6, Saturn 7, Rahu 8, Ketu 9); n: the amsa; a: the Moon's nakshatra number; g: the ghati of birth counted from sunrise, the running one (20 ghatis 2 vighatis is 21); r: the ascendant's sign number from Aries.",
  amsa:
    "The verse's 'amsa' is read two ways: 'pada' (default), the nakshatra quarter 1 to 4, which gives every nakshatra the full range of factors; or 'navamsa', the navamsa within the sign 1 to 9 (the translator's note to BPHS 45.30-37).",
  subState:
    "Drishti, Cheshta or Vicheshta: ((avastha number squared + the name's first-sound value) mod 12 + the planet's kshepaka) mod 3, remainder 1 Drishti (medium effect), 2 Cheshta (full effect), 0 Vicheshta (little effect). Kshepaka: Sun 5, Moon 2, Mars 2, Mercury 3, Jupiter 5, Venus 3, Saturn 3, Rahu 4, Ketu 4. The name value runs 1 to 5 through the alphabet, nasals skipped (NAME_SYLLABLE_VALUE).",
});

/** Kshepaka (additive) per body for the Shayanadi sub-state. */
export const SHAYANADI_KSHEPAKA: Readonly<Record<Graha | "rahu" | "ketu", number>> = Object.freeze({
  sun: 5, moon: 2, mars: 2, mercury: 3, jupiter: 5, venus: 3, saturn: 3, rahu: 4, ketu: 4,
});

/**
 * Value (1 to 5) of the first sound of a name, by Sanskrit sound (IAST-like keys): the vowels
 * a i u e o give 1 to 5, then the consonants run 1 to 5 in alphabet order with the nasals skipped
 * (k kh g gh c, ch j jh ṭ ṭh, ḍ ḍh t th d, dh n p ph b, bh m y r l, v ś ṣ s h): c is the plain palatal
 * (English "ch"), ch its aspirate, retroflexes carry a dot, ś is the palatal and ṣ the retroflex sibilant.
 */
export const NAME_SYLLABLE_VALUE: Readonly<Record<string, number>> = Object.freeze({
  a: 1, i: 2, u: 3, e: 4, o: 5,
  k: 1, kh: 2, g: 3, gh: 4, c: 5,
  ch: 1, j: 2, jh: 3, "ṭ": 4, "ṭh": 5,
  "ḍ": 1, "ḍh": 2, t: 3, th: 4, d: 5,
  dh: 1, n: 2, p: 3, ph: 4, b: 5,
  bh: 1, m: 2, y: 3, r: 4, l: 5,
  v: 1, "ś": 2, "ṣ": 3, s: 4, h: 5,
});

/**
 * Approximate first-sound value of a name written in the Latin alphabet. English "ch" (Charles) is
 * the Sanskrit c (5), English "sh" the palatal ś (2), w counts as v, f as ph; t, d and their aspirates
 * are dental before i or e and retroflex otherwise (Tom 4, Tiffany 3, Doug 1, Denise 5). A guess to
 * confirm by sound.
 */
export function approximateNameSyllableValue(name: string): { value: number; sound: string; ambiguous: boolean } {
  const w = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  if (!w) throw new Error("name must contain a letter");
  const vowelAfter = (from: number) => w.slice(from).match(/[aeiouy]/)?.[0] ?? "";
  const pick = (sound: string, ambiguous = false) => ({ value: NAME_SYLLABLE_VALUE[sound], sound, ambiguous });
  const c0 = w[0];
  const two = w.slice(0, 2);
  if ("aeiou".includes(c0)) return pick(c0);
  if (two === "ch") return pick("rl".includes(w[2] ?? "") ? "k" : "c", true);
  if (two === "sh") return pick("ś");
  if (two === "ph") return pick("ph");
  if (two === "kh" || two === "gh" || two === "jh" || two === "bh") return pick(two);
  if (c0 === "t" || c0 === "d") {
    const aspirate = w[1] === "h";
    const dental = ["i", "e"].includes(vowelAfter(1));
    const base = c0 === "t" ? (dental ? "t" : "ṭ") : dental ? "d" : "ḍ";
    return pick(aspirate ? base + "h" : base, true);
  }
  if (c0 === "c") return "eiy".includes(w[1] ?? "") ? pick("s") : pick("k");
  if (c0 === "q" || c0 === "x") return pick("k", true);
  if (c0 === "f") return pick("ph");
  if (c0 === "w") return pick("v");
  if (c0 === "z") return pick("j", true);
  return pick(c0);
}

export type ShayanadiSubState = "drishti" | "cheshta" | "vicheshta";

/** Drishti, Cheshta or Vicheshta of a Shayanadi avastha, from its number (1..12) and the name's value (1..5). */
export function getShayanadiSubState(avasthaNumber: number, body: Graha | "rahu" | "ketu", nameValue: number): ShayanadiSubState {
  if (!Number.isInteger(avasthaNumber) || avasthaNumber < 1 || avasthaNumber > 12) throw new Error("avasthaNumber must be 1..12");
  if (!Number.isInteger(nameValue) || nameValue < 1 || nameValue > 5) throw new Error("nameValue must be 1..5");
  const r = (((avasthaNumber * avasthaNumber + nameValue) % 12) + SHAYANADI_KSHEPAKA[body]) % 3;
  return r === 1 ? "drishti" : r === 2 ? "cheshta" : "vicheshta";
}

export interface ShayanadiInput {
  /** 1..27 from Ashwini. */
  nakshatraNumber: number;
  /** 1..9 (see SHAYANADI_PLANET_NUMBER). */
  planetNumber: number;
  /** The amsa: nakshatra pada 1..4, or navamsa within the sign 1..9 (see SHAYANADI_METHOD.amsa). */
  amsa: number;
  /** The Moon's nakshatra number, 1..27. */
  janmaNakshatra: number;
  /** Running ghati of birth from sunrise, 1..60 (or more on a long day). */
  ghati: number;
  /** Ascendant sign number, 1 = Aries ... 12 = Pisces. */
  ascendantSign: number;
}

/** Shayanadi avastha of one planet (BPHS 45.30-37). */
export function getShayanadiAvastha(input: ShayanadiInput): { state: ShayanadiState; number: number; value: number } {
  const { nakshatraNumber: s, planetNumber: p, amsa: n, janmaNakshatra: a, ghati: g, ascendantSign: r } = input;
  for (const [k, v] of Object.entries(input)) if (!Number.isInteger(v) || v < 1) throw new Error(`${k} must be a positive integer`);
  const value = s * p * n + a + g + r;
  const number = ((value - 1) % 12) + 1;
  return { state: SHAYANADI_STATES[number - 1], number, value };
}

export interface OtherAvasthas {
  baladi: ReturnType<typeof getBaladiAvastha>;
  jagradadi: JagradadiState;
  deeptadi: ReturnType<typeof getDeeptadiAvastha>;
}

/** Baladi, Jagradadi and Deeptadi of the seven planets, each reported on its own. */
export function getOtherAvasthas(
  input: AvasthaChartInput,
  options: { jagradadiRelationships?: RelationshipMode; deeptadiRelationships?: RelationshipMode } = {}
): Record<Graha, OtherAvasthas> {
  const signIndices = Object.fromEntries(GRAHAS.map((g) => [g, signOf(input.longitudes[g])])) as Record<Graha, number>;
  return Object.fromEntries(
    GRAHAS.map((g) => [
      g,
      {
        baladi: getBaladiAvastha(input.longitudes[g]),
        jagradadi: getJagradadiAvastha(g, input.longitudes[g], { relationships: options.jagradadiRelationships, signIndices }),
        deeptadi: getDeeptadiAvastha(g, input, { relationships: options.deeptadiRelationships }),
      },
    ])
  ) as Record<Graha, OtherAvasthas>;
}
