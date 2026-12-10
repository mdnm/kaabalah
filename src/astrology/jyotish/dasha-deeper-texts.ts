/**
 * Vimshottari texts below the antar (BPHS chs. 61-63 in Santhanam's numbering): what the
 * pratyantar, sookshma and prana of a lord bring inside the period one level up. Each level has 81
 * pair texts keyed "upper/lower" (antar/pratyantar, pratyantar/sookshma, sookshma/prana); the level
 * above the upper lord does not change them. In our own words, checked against the Sanskrit.
 */

import data from "./dasha-deeper-texts.json";
import { readBhavaLordDasha, type BhavaLordReading } from "./dasha-bhava-lords";
import type { DashaLordFacts, ReadoutBody } from "./dasha-lord";
import { READOUT_BODIES } from "./dasha-lord";
import type { DashaTextCondition, DashaTextExtras, DashaTextLord, DashaTextString } from "./dasha-texts";
import { checkDashaCondition } from "./dasha-texts";
import { SIGN_LORDS, getDegreeDignity, getNaturalRelationship, type Graha } from "./relationships";
import { getVarga, type VargaDivision } from "./vargas";

export type DeeperDashaLevel = "pratyantar" | "sookshma" | "prana";
export const DEEPER_DASHA_LEVELS: readonly DeeperDashaLevel[] = ["pratyantar", "sookshma", "prana"];

export interface DeeperDashaEffect {
  tone: "favorable" | "unfavorable" | "mixed";
  text: DashaTextString;
  /** Alternative groups of conditions (empty: unconditional). */
  when: DashaTextCondition[][];
}

export interface DeeperDashaText {
  level: DeeperDashaLevel;
  upper: DashaTextLord;
  lower: DashaTextLord;
  chapter: number;
  verse: string;
  effects: DeeperDashaEffect[];
}

const DATA = data as unknown as Record<DeeperDashaLevel, Record<string, { verse: string; effects: DeeperDashaEffect[] }>>;
const CHAPTERS: Record<DeeperDashaLevel, number> = { pratyantar: 61, sookshma: 62, prana: 63 };

export const DEEPER_DASHA_TEXT_METHOD = Object.freeze({
  source:
    "BPHS chs. 61 (pratyantar), 62 (sookshma) and 63 (prana) in Santhanam's numbering, verses 2-82, checked verse by verse against four Sanskrit editions in two recensions; where the translation departs from the Sanskrit or the editions differ, the data follows the reading the evidence supports. Texts in our own words. Each text belongs to the pair of the period and the one directly above it; what lies higher does not change it.",
  mitigation:
    "A period's adverse text does not come to pass when its lord stands in an angle or trine from the lagna, or rules an angle or trine (`mitigation.mitigated`); a lord also in good dignity (exalted, mulatrikona, own or a friend's sign) or in a benefic varga is better still. This rule is printed with the first pratyantar text in the translation but is not in the Sanskrit of any edition; it is how these texts are read in practice, at every level below the antar. The lord's own houses (`distinctive`, BPHS ch. 48) weigh more than the printed text, which is read as good or bad.",
  depth: "Broad matters need two levels, marriage or work three, critical moments such as illness four or five.",
  vargas:
    "Each level below the pratyantar is read in its own vargas: the sookshma lord in the D16, D20 and D24, the prana lord in the D1 to D12 (D1, D2, D3, D4, D7, D9, D10, D12). `vargas` gives the lord's sign and dignity in each (exaltation, mulatrikona, own and debilitation by sign and degree, else the natural relationship to the sign lord; Rahu and Ketu take the lord of the sign they occupy in that varga); a lord in an enemy's sign or debilitation there brings trouble in that varga's matters (`poor`).",
});

/** The text of `lower` inside `upper` at `level`. */
export function getDeeperDashaText(level: DeeperDashaLevel, upper: DashaTextLord, lower: DashaTextLord): DeeperDashaText {
  if (!DEEPER_DASHA_LEVELS.includes(level)) throw new RangeError(`Unknown level: ${level}. Use pratyantar, sookshma or prana.`);
  for (const l of [upper, lower]) {
    if (!(READOUT_BODIES as readonly string[]).includes(l)) throw new RangeError(`Unknown dasha lord: ${l}.`);
  }
  const entry = DATA[level][`${upper}/${lower}`];
  if (!entry) throw new RangeError(`No ${level} text for ${upper}/${lower}.`);
  return { level, upper, lower, chapter: CHAPTERS[level], ...entry };
}

/** Every text of a level, upper lords in the order of the chapter. */
export function listDeeperDashaTexts(level: DeeperDashaLevel): DeeperDashaText[] {
  if (!DEEPER_DASHA_LEVELS.includes(level)) throw new RangeError(`Unknown level: ${level}.`);
  return Object.keys(DATA[level]).map((key) => {
    const [upper, lower] = key.split("/") as [DashaTextLord, DashaTextLord];
    return getDeeperDashaText(level, upper, lower);
  });
}

export interface DeeperDashaMitigation {
  /** In an angle or trine from the lagna. */
  kendraTrikona: boolean;
  /** Rules an angle or trine (a node: its sign lord does). */
  rulesKendraTrikona: boolean;
  /** Exalted, mulatrikona, own or a natural friend's sign (a node: its sign lord's). */
  dignified: boolean;
  /** The adverse text is held back: in or ruling an angle or trine. */
  mitigated: boolean;
}

export interface DeeperDashaEffectReading extends DeeperDashaEffect {
  holds: boolean | null;
}

export interface DeeperDashaVarga {
  division: VargaDivision;
  signIndex: number;
  /** Rahu and Ketu: the lord of the sign they occupy in this varga, whose dignity stands for theirs. */
  via?: Graha;
  dignity: string;
  /** In an enemy's sign or debilitation. */
  poor: boolean;
  /** Exalted, mulatrikona, own or a friend's sign. */
  good: boolean;
}

/** The vargas each level is read in (none set for the pratyantar). */
export const DEEPER_DASHA_VARGAS: Readonly<Record<DeeperDashaLevel, readonly VargaDivision[]>> = Object.freeze({
  pratyantar: [],
  sookshma: [16, 20, 24],
  prana: [1, 2, 3, 4, 7, 9, 10, 12],
});

/** A lord's sign and dignity in each varga given. */
export function getDeeperDashaVargas(facts: DashaLordFacts, lord: ReadoutBody, divisions: readonly VargaDivision[]): DeeperDashaVarga[] {
  const lonOf = (b: ReadoutBody) => facts.signs[b] * 30 + facts.degrees[b];
  return divisions.map((division) => {
    const own = getVarga(lonOf(lord), division);
    const isNode = lord === "rahu" || lord === "ketu";
    const self: Graha = isNode ? SIGN_LORDS[own.signIndex] : (lord as Graha);
    const v = isNode ? getVarga(lonOf(self), division) : own;
    const special = getDegreeDignity(self, v.signIndex * 30 + v.degree);
    const dignity = special ?? (SIGN_LORDS[v.signIndex] === self ? "own" : getNaturalRelationship(self, SIGN_LORDS[v.signIndex]));
    return {
      division,
      signIndex: own.signIndex,
      ...(isNode ? { via: self } : {}),
      dignity,
      poor: dignity === "enemy" || dignity === "debilitated",
      good: ["exalted", "mulatrikona", "own", "friend"].includes(dignity),
    };
  });
}

export interface DeeperDashaTextReading extends Omit<DeeperDashaText, "effects"> {
  effects: DeeperDashaEffectReading[];
  mitigation: DeeperDashaMitigation;
  /** The lord in the vargas of its level (`DEEPER_DASHA_VARGAS`). */
  vargas: DeeperDashaVarga[];
  /** The lower lord's distinctive effects (BPHS ch. 48). */
  distinctive: BhavaLordReading;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const GOOD = [1, 4, 5, 7, 9, 10];

/** The mitigation facts of a period's lord. */
export function getDeeperDashaMitigation(facts: DashaLordFacts, lord: ReadoutBody): DeeperDashaMitigation {
  const lagna = facts.signs.lagna;
  const sign = facts.signs[lord];
  const self: Graha = lord === "rahu" || lord === "ketu" ? SIGN_LORDS[sign] : (lord as Graha);
  const kendraTrikona = GOOD.includes(mod12(sign - lagna) + 1);
  const rulesKendraTrikona = GOOD.some((h) => SIGN_LORDS[mod12(lagna + h - 1)] === self);
  const s = facts.signs[self];
  const special = getDegreeDignity(self, s * 30 + facts.degrees[self]);
  const dignified = special ? special !== "debilitated" : SIGN_LORDS[s] === self || getNaturalRelationship(self, SIGN_LORDS[s]) === "friend";
  return { kendraTrikona, rulesKendraTrikona, dignified, mitigated: kendraTrikona || rulesKendraTrikona };
}

/**
 * Read the deeper levels of a chain (maha, antar, pratyantar, sookshma, prana): the text of each
 * level from the third down, its conditions, the mitigation of its lord and its ch. 48 reading.
 */
export function readDeeperDashaTexts(facts: DashaLordFacts, chain: readonly DashaTextLord[], extras?: DashaTextExtras): DeeperDashaTextReading[] {
  const out: DeeperDashaTextReading[] = [];
  for (let i = 2; i < chain.length && i < 5; i++) {
    const level = DEEPER_DASHA_LEVELS[i - 2];
    const text = getDeeperDashaText(level, chain[i - 1], chain[i]);
    const lord = chain[i];
    const effects = text.effects.map((effect): DeeperDashaEffectReading => {
      if (effect.when.length === 0) return { ...effect, holds: true };
      const groups = effect.when.map((group) => {
        const checks = group.map((c) => checkDashaCondition(c, { facts, lord, maha: chain[i - 1], extras }));
        return checks.includes(false) ? false : checks.includes(null) ? null : true;
      });
      return { ...effect, holds: groups.includes(true) ? true : groups.includes(null) ? null : false };
    });
    out.push({
      ...text,
      effects,
      mitigation: getDeeperDashaMitigation(facts, lord),
      vargas: getDeeperDashaVargas(facts, lord, DEEPER_DASHA_VARGAS[level]),
      distinctive: readBhavaLordDasha(facts, lord, extras),
    });
  }
  return out;
}
