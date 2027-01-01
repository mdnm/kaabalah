/**
 * What each bhava stands for (BPHS 11.2-13, with a few additions marked as such), and which bhavas
 * to read for a matter that is spread over several. Texts are `{ en, pt }` in
 * `bhava-indications.json`. Pure, no ephemeris.
 */

import raw from "./bhava-indications.json";
import { freezeTextData, pickTextLanguage } from "../../localization";

const textLanguage = (language?: string): "en" | "pt" => (language?.startsWith("pt") ? "pt" : "en");

/** The bilingual texts: the twelve bhavas and the matters. */
export const BHAVA_INDICATIONS = freezeTextData(raw);

export type BhavaMatter = keyof typeof raw.matters;
/** The matters `getBhavasForMatter` knows. */
export const BHAVA_MATTERS: readonly BhavaMatter[] = Object.freeze(Object.keys(raw.matters) as BhavaMatter[]);

export const BHAVA_INDICATIONS_METHOD = Object.freeze({
  source:
    "`bphs`: named in BPHS 11, verses 2 to 13, one verse for each bhava. `added`: in common use but not in those verses. In 11.2's list for the 2nd the editions read friends or enemies; friends is used.",
  derivation: "Some meanings come from counting: the bhava is the `count`th from the bhava `from`, both ends included, such as the spouse's siblings, the 3rd from the 7th.",
  father: "The verses give the father to the 10th: the father as an individual. The 9th is the parents as a unit.",
  use: "An indication says what a bhava is about, not how it fares. For concrete events read the bhava cusp, not the sign counted from the lagna.",
});

export interface BhavaIndication {
  id: string;
  text: string;
  source: "bphs" | "added";
  /** Set when the meaning comes from counting bhavas. */
  derivation?: { from: number; count: number };
}

export interface BhavaIndications {
  bhava: number;
  language: "en" | "pt";
  title: string;
  /** The verse of BPHS ch. 11. */
  verse: string;
  indications: BhavaIndication[];
}

export const BHAVA_GOALS = ["dharma", "artha", "kama", "moksha"] as const;
export type BhavaGoal = (typeof BHAVA_GOALS)[number];
export const BHAVA_STRENGTHS = ["action", "security", "ability"] as const;
export type BhavaStrength = (typeof BHAVA_STRENGTHS)[number];

/** The inner side of a bhava: one of the four goals of life met by one of three kinds of strength. */
export interface BhavaPsychology {
  bhava: number;
  language: "en" | "pt";
  text: string;
  /** 1, 5, 9 dharma; 2, 6, 10 artha; 3, 7, 11 kama; 4, 8, 12 moksha. `lacking` is what shows when it is under strain. */
  goal: { id: BhavaGoal; name: string; text: string; lacking: string };
  /** Angles action; 2, 5, 8, 11 security; 3, 6, 9, 12 ability. */
  strength: { id: BhavaStrength; name: string; lacking: string };
}

export interface BhavaForMatter {
  bhava: number;
  /** What this bhava shows about the matter. */
  role: string;
}

const assertBhava = (n: number, name: string) => {
  if (!Number.isInteger(n) || n < 1 || n > 12) throw new Error(`${name} must be a bhava 1..12, got ${n}`);
};

/** What a bhava stands for. `pt` and `pt-BR` select Portuguese; any other language, or none, selects English. */
export function getBhavaIndications(bhava: number, language?: string): BhavaIndications {
  assertBhava(bhava, "bhava");
  const lang = textLanguage(language);
  const texts = pickTextLanguage(BHAVA_INDICATIONS.bhavas[String(bhava) as keyof typeof raw.bhavas], lang) as Pick<BhavaIndications, "title" | "indications">;
  return { bhava, language: lang, verse: `BPHS 11.${bhava + 1}`, ...texts };
}

/** All twelve, in order. */
export function listBhavaIndications(language?: string): BhavaIndications[] {
  return Array.from({ length: 12 }, (_, i) => getBhavaIndications(i + 1, language));
}

/** The psychological meaning of a bhava, from its goal and its kind of strength. A topic, not a verdict. */
export function getBhavaPsychology(bhava: number, language?: string): BhavaPsychology {
  assertBhava(bhava, "bhava");
  const lang = textLanguage(language);
  const { goals, strengths, bhavas } = BHAVA_INDICATIONS.psychology;
  const goal = BHAVA_GOALS[(bhava - 1) % 4];
  const strength = BHAVA_STRENGTHS[(bhava - 1) % 3];
  return {
    bhava,
    language: lang,
    text: bhavas[String(bhava) as keyof typeof bhavas][lang],
    goal: { id: goal, ...(pickTextLanguage(goals[goal], lang) as Omit<BhavaPsychology["goal"], "id">) },
    strength: { id: strength, ...(pickTextLanguage(strengths[strength], lang) as Omit<BhavaPsychology["strength"], "id">) },
  };
}

/** The bhavas to read together for a matter, each with its part in it. */
export function getBhavasForMatter(matter: BhavaMatter, language?: string): BhavaForMatter[] {
  if (!BHAVA_MATTERS.includes(matter)) throw new Error(`Unknown matter: ${String(matter)}. Valid: ${BHAVA_MATTERS.join(", ")}`);
  return pickTextLanguage(BHAVA_INDICATIONS.matters[matter].bhavas, textLanguage(language)) as BhavaForMatter[];
}

/** The `count`th bhava from `from`, both ends included: the 3rd from the 7th is the 9th. */
export function getDerivedBhava(from: number, count: number): number {
  assertBhava(from, "from");
  assertBhava(count, "count");
  return ((from + count - 2) % 12) + 1;
}
