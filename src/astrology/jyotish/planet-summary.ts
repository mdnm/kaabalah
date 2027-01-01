/**
 * Planet summary (pure): for each graha and node, the facts read first in a chart, gathered in one
 * place: sign and degree, whole-sign house and its group, the signs it rules, gentle or cruel (with
 * the Moon's quarter and Mercury's company), nine-step dignity, the bodies joined with it and
 * aspecting it with how it regards each, the bhava cusps in its sign, and its nakshatra, pada and
 * nakshatra lord. Facts and ids only, no prose.
 */

import { computeMoonPhase, type MoonQuarterName } from "../moon-phase";
import { READOUT_BODIES, getHousePlacement, type HouseQuality, type ReadoutBody } from "./dasha-lord";
import { hasGrahaDrishti } from "./drishti";
import { normalizeDegrees } from "./frames";
import { TROPICAL_SIGNS, type NakshatraPlacement, type SignName, type VimshottariLord } from "./nakshatra";
import {
  GRAHAS,
  SIGN_LORDS,
  getCompoundRelationship,
  getDegreeDignity,
  getDignity,
  getDignityValue,
  getNaturalRelationship,
  getMercuryNature,
  type CompoundRelationship,
  type Dignity,
  type DignityEffect,
  type Graha,
  type MercuryNature,
  type MercuryRule,
} from "./relationships";
import type { NashtaFact } from "./prime-vertical";

export const PLANET_SUMMARY_METHOD = Object.freeze({
  houses:
    "Whole-sign house from the lagna's sign. Three groups: smooth (angles 1, 4, 7, 10 and trines 1, 5, 9), effort (2, 3, 11: extra work, not difficult but not smooth) and challenging (dusthanas 6, 8, 12). `rules` lists the whole-sign houses of the signs the graha rules; Rahu and Ketu rule none.",
  nature:
    "Gentle: Jupiter, Venus, the waxing Moon (0 up to 180 degrees ahead of the Sun) and Mercury by its company in the sign (`mercury` rule, majority by default). Cruel: the Sun, Mars, Saturn, Rahu, Ketu and the waning Moon. The Moon also gives its quarter: new from 0, first quarter from 90, full from 180, last quarter from 270 degrees ahead of the Sun.",
  dignity:
    "Exaltation and debilitation (by degree for the Moon and Mercury), mulatrikona and own sign; otherwise the compound relationship of the graha toward its sign lord, natural plus temporary from the rasi signs, read from the graha's own row. Rahu and Ketu have no dignity of their own: they take their sign lord's (`dignityVia`).",
  combustion:
    "Combustion by the rule of `COMBUSTION_METHOD` at the place of birth, beside the dignity and not part of it: a combust graha has less capacity to deliver, and so do the bhavas it rules. Never the Sun, Rahu or Ketu; null without a birth time.",
  contacts:
    "Joined: the same sign. Aspecting: whole-sign graha drishti onto the sign (every graha the 7th; Mars also the 4th and 8th, Jupiter the 5th and 9th, Saturn the 3rd and 10th); Rahu and Ketu cast none. `relation` is how the summarized graha regards each body (compound relationship, its own row); the nodes have no friends or enemies, so it is null for them and toward them. `friends` and `enemies` collect the joined and aspecting bodies with a friendly (friend, great friend) or hostile (enemy, great enemy) relation.",
  cusps: "Bhava cusps are points: a body influences every cusp in its sign; cusps never change the whole-sign house.",
  nakshatras:
    "Nakshatra, pada and lord in the chart's nakshatra frame (Dhruva by default). `sharedNakshatraLords` groups the bodies whose nakshatras have the same lord: they are related through that lord whatever their rasi relationship.",
});

export type HouseGroup = "smooth" | "effort" | "challenging";

export interface PlanetSummaryFacts {
  /** Longitudes in the sign frame (tropical by default). Sun is required; absent bodies are skipped (the Moon when untimed). */
  longitudes: Readonly<Partial<Record<ReadoutBody, number>>>;
  /** Lagna longitude in the same frame. Omit for an untimed chart: no houses or rulerships. */
  lagna?: number;
  /** Bhava cusp longitudes in the same frame, house 1 first. Omit to leave `cusps` empty. */
  cuspLongitudes?: readonly number[];
  /** Nakshatra placements in the chart's nakshatra frame. Omit to leave `nakshatra` out. */
  nakshatras?: Readonly<Partial<Record<ReadoutBody, NakshatraPlacement>>>;
  /** Combustion of the Moon to Saturn (`getPrimeVerticalFacts(...).conditions.nashta`). Omit to leave `combustion` null. */
  nashta?: Readonly<Partial<Record<Exclude<Graha, "sun">, NashtaFact>>>;
}

export interface PlanetSummaryOptions {
  /** How Mercury's nature is read. Default "majority". */
  mercury?: MercuryRule;
}

export interface PlanetContact {
  body: ReadoutBody;
  /** How the summarized graha regards this body; null when either is a node. */
  relation: CompoundRelationship | null;
}

export interface PlanetSummary {
  body: ReadoutBody;
  longitude: number;
  signIndex: number;
  sign: SignName;
  /** Degree inside the sign, [0, 30). */
  degree: number;
  /** Whole-sign house from the lagna; null when untimed. */
  house: number | null;
  houseQualities: HouseQuality[];
  houseGroup: HouseGroup | null;
  /** Whole-sign houses this graha rules; empty for the nodes and when untimed. */
  rules: number[];
  nature: "gentle" | "cruel";
  /** The Moon only. */
  moonPhase?: { elongation: number; quarter: MoonQuarterName; waxing: boolean };
  /** Mercury only: the company that decides its nature. */
  mercury?: MercuryNature;
  /** Nine-step dignity; for a node, its sign lord's (null when that lord is absent, the untimed Moon). Untimed charts read the relationship toward an absent sign lord as natural only. */
  dignity: Dignity | null;
  /** For Rahu and Ketu: the sign lord whose dignity they take. */
  dignityVia: Graha | null;
  /** What that dignity does to the bhavas and points it influences, with its signed value (`DIGNITY_VALUE_METHOD`); null without a dignity. */
  dignityValue: { effect: DignityEffect; value: number } | null;
  /** Combustion with its distance from the Sun and orb; null for the Sun, the nodes and when not computed. */
  combustion: NashtaFact | null;
  joined: PlanetContact[];
  aspectedBy: PlanetContact[];
  friends: ReadoutBody[];
  enemies: ReadoutBody[];
  /** Bhava cusps (house numbers) in this body's sign. */
  cusps: number[];
  nakshatra?: { index: number; id: string; name: string; pada: number; lord: VimshottariLord };
}

export interface SharedNakshatraLord {
  lord: VimshottariLord;
  bodies: ReadoutBody[];
}

export interface PlanetSummaryReading {
  lagna: { longitude: number; signIndex: number; sign: SignName } | null;
  planets: PlanetSummary[];
  /** Nakshatra lords shared by two or more bodies (needs `nakshatras`). */
  sharedNakshatraLords: SharedNakshatraLord[];
  method: typeof PLANET_SUMMARY_METHOD;
}

const signOf = (lon: number) => Math.floor(normalizeDegrees(lon) / 30) % 12;
const mod12 = (n: number) => ((n % 12) + 12) % 12;
const isNode = (b: ReadoutBody): b is "rahu" | "ketu" => b === "rahu" || b === "ketu";

function houseGroup(qualities: readonly HouseQuality[]): HouseGroup {
  if (qualities.includes("angle") || qualities.includes("trine")) return "smooth";
  if (qualities.includes("effort")) return "effort";
  return "challenging";
}

/** One summary per body present, Sun to Saturn then Rahu and Ketu (pure). */
export function readPlanetSummaries(facts: PlanetSummaryFacts, options: PlanetSummaryOptions = {}): PlanetSummaryReading {
  const lon = facts.longitudes;
  if (lon.sun === undefined) throw new Error("The Sun's longitude is needed");
  const bodies = READOUT_BODIES.filter((b) => lon[b] !== undefined);
  const sign = Object.fromEntries(bodies.map((b) => [b, signOf(lon[b] as number)])) as Record<ReadoutBody, number>;
  const rasiSigns = Object.fromEntries(GRAHAS.filter((g) => lon[g] !== undefined).map((g) => [g, sign[g]])) as Partial<Record<Graha, number>>;
  const lagnaSign = facts.lagna === undefined ? null : signOf(facts.lagna);
  const phase = lon.moon === undefined ? null : computeMoonPhase(lon.sun, lon.moon);
  const cuspSigns = facts.cuspLongitudes?.map(signOf) ?? [];

  const relationOf = (of: ReadoutBody, toward: ReadoutBody): CompoundRelationship | null =>
    isNode(of) || isNode(toward) ? null : getCompoundRelationship(of, toward, rasiSigns);

  const dignityOf = (body: Graha, longitude: number): Dignity => {
    // Untimed charts have no Moon: toward an absent sign lord only the natural relationship is known.
    const lord = SIGN_LORDS[signOf(longitude)];
    if (rasiSigns[lord] === undefined) return getDegreeDignity(body, longitude) ?? getNaturalRelationship(body, lord);
    return getDignity(body, longitude, rasiSigns);
  };

  const planets = bodies.map((body): PlanetSummary => {
    const longitude = normalizeDegrees(lon[body] as number);
    const s = sign[body];
    const placement = lagnaSign === null ? null : getHousePlacement(mod12(s - lagnaSign) + 1);
    const rules = lagnaSign === null || isNode(body) ? [] : SIGN_LORDS.flatMap((l, i) => (l === body ? [mod12(i - lagnaSign) + 1] : [])).sort((a, b) => a - b);

    let nature: "gentle" | "cruel";
    let mercury: MercuryNature | undefined;
    if (body === "jupiter" || body === "venus") nature = "gentle";
    else if (body === "moon") nature = phase!.waxing ? "gentle" : "cruel";
    else if (body === "mercury") {
      mercury = getMercuryNature(lon, options.mercury, phase ? { moonWaxing: phase.waxing } : {});
      nature = mercury.benefic ? "gentle" : "cruel";
    } else nature = "cruel";

    const via = isNode(body) ? SIGN_LORDS[s] : null;
    const dignity = via ? (lon[via] === undefined ? null : dignityOf(via, lon[via] as number)) : dignityOf(body as Graha, longitude);

    const others = bodies.filter((b) => b !== body);
    const joined = others.filter((b) => sign[b] === s).map((b) => ({ body: b, relation: relationOf(body, b) }));
    const aspectedBy = others
      .filter((b) => !isNode(b) && sign[b] !== s && hasGrahaDrishti(b, sign[b], s))
      .map((b) => ({ body: b, relation: relationOf(body, b) }));
    const contacts = [...joined, ...aspectedBy];
    const friends = [...new Set(contacts.filter((c) => c.relation === "friend" || c.relation === "great-friend").map((c) => c.body))];
    const enemies = [...new Set(contacts.filter((c) => c.relation === "enemy" || c.relation === "great-enemy").map((c) => c.body))];

    const nak = facts.nakshatras?.[body];
    return {
      body,
      longitude,
      signIndex: s,
      sign: TROPICAL_SIGNS[s],
      degree: longitude - s * 30,
      house: placement?.house ?? null,
      houseQualities: placement?.qualities ?? [],
      houseGroup: placement ? houseGroup(placement.qualities) : null,
      rules,
      nature,
      ...(body === "moon" && phase ? { moonPhase: { elongation: phase.elongation, quarter: phase.quarter, waxing: phase.waxing } } : {}),
      ...(mercury ? { mercury } : {}),
      dignity,
      dignityVia: via,
      dignityValue: dignity ? getDignityValue(dignity) : null,
      combustion: isNode(body) || body === "sun" ? null : facts.nashta?.[body] ?? null,
      joined,
      aspectedBy,
      friends,
      enemies,
      cusps: cuspSigns.flatMap((c, i) => (c === s ? [i + 1] : [])),
      ...(nak ? { nakshatra: { index: nak.nakshatraIndex, id: nak.nakshatraId, name: nak.nakshatra, pada: nak.pada, lord: nak.lord } } : {}),
    };
  });

  const byLord = new Map<VimshottariLord, ReadoutBody[]>();
  for (const p of planets) if (p.nakshatra) byLord.set(p.nakshatra.lord, [...(byLord.get(p.nakshatra.lord) ?? []), p.body]);
  const sharedNakshatraLords = [...byLord].filter(([, bs]) => bs.length > 1).map(([lord, bs]) => ({ lord, bodies: bs }));

  return {
    lagna: facts.lagna === undefined ? null : { longitude: normalizeDegrees(facts.lagna), signIndex: lagnaSign!, sign: TROPICAL_SIGNS[lagnaSign!] },
    planets,
    sharedNakshatraLords,
    method: PLANET_SUMMARY_METHOD,
  };
}
