/**
 * Texts for the Vimshottari periods: what each maha dasha lord brings (BPHS ch. 47), what each
 * maha/antar pair brings with the remedies given for it (BPHS chs. 52-60), and the eight yoginis.
 * The texts are our own wording; each effect keeps its verses and the conditions the text attaches
 * to it, so a chart can say which effects hold (`readDashaTexts`). Pure: no ephemeris.
 */

import mahadashaData from "./mahadasha-texts.json";
import antardashaData from "./antardasha-texts.json";
import yoginiData from "./yogini-names.json";
import pairNotes from "./dasha-pair-notes.json";
import { YOGINI_LORDS, YOGINI_YEARS } from "./dasha";
import { READOUT_BODIES, YOGINI_PLANETS, readDashaLord, type DashaLordFacts, type ReadoutBody } from "./dasha-lord";
import { readBhavaLordDasha, type BhavaLordReading } from "./dasha-bhava-lords";
import type { DeeperDashaTextReading } from "./dasha-deeper-texts";
import { hasGrahaDrishti } from "./drishti";
import { isYogakaraka } from "./jaimini";
import { NASHTA_ORBS } from "./prime-vertical";
import { getVarga } from "./vargas";
import {
  GRAHAS,
  SIGN_LORDS,
  getCompoundRelationship,
  getDegreeDignity,
  getNaturalRelationship,
  isDebilitationSign,
  isExaltationSign,
  isNaturalBenefic,
  type CompoundRelationship,
  type Graha,
  type NaturalRelationship,
} from "./relationships";

const SIGN_NAMES = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces"];

export interface DashaTextString {
  en: string;
  pt: string;
}

export type YoginiLord = (typeof YOGINI_LORDS)[number];

/** The planets that rule Vimshottari periods. */
export type DashaTextLord = ReadoutBody;

export const DASHA_TEXT_CONDITION_IDS = [
  "kendra-trikona",
  "in-house",
  "upachaya",
  "dusthana",
  "exalted",
  "own-sign",
  "mulatrikona",
  "friend-sign",
  "own-varga",
  "benefic-navamsa",
  "debilitated",
  "enemy-sign",
  "strong",
  "weak",
  "combust",
  "with-malefics",
  "with-benefics",
  "aspected-by-malefics",
  "aspected-by-benefics",
  "lord-of",
  "with-lord-of",
  "with-yogakaraka",
  "from-maha",
  "well-placed-from-maha",
  "benefics-from-maha",
  "moon-waxing",
  "moon-waning",
  "moon-full",
  "maha-strong",
  "maha-weak",
  "in-sign",
  "malefic-sign",
  "with-bodies",
  "aspected-by-bodies",
  "with-or-aspected-by-bodies",
  "aspected-by-lord-of",
  "not-aspected-by-benefics",
  "is-yogakaraka",
  "with-friend",
  "with-debilitated",
  "own-navamsa",
  "exalted-navamsa",
  "debilitated-navamsa",
  "friend-navamsa",
  "malefic-navamsa",
  "dignified",
  "related-to-lord-of",
  "related-to-yogakaraka",
  "with-combust",
  "transit-favorable",
] as const;
export type DashaTextConditionId = (typeof DASHA_TEXT_CONDITION_IDS)[number];

/**
 * A condition on the period's lord (the maha lord in a maha text, the antar lord in a pair text).
 * `houses` qualifies `in-house`, `lord-of`, `with-lord-of`, `aspected-by-lord-of`,
 * `related-to-lord-of`, `from-maha` and `benefics-from-maha`; `signs` (lowercase English names)
 * qualifies `in-sign`; `bodies` (any of them) qualifies `with-bodies`, `aspected-by-bodies`,
 * `with-or-aspected-by-bodies` and `transit-favorable`. `not` negates the condition.
 */
export interface DashaTextCondition {
  id: DashaTextConditionId;
  houses?: readonly number[];
  signs?: readonly string[];
  bodies?: readonly ReadoutBody[];
  not?: boolean;
}

export type DashaTextTone = "favorable" | "unfavorable" | "mixed";

export interface DashaTextEffect {
  tone: DashaTextTone;
  verses: string;
  /** The part of the period the text places the effect in, when it does. */
  timing?: string;
  /**
   * Alternatives: the effect follows when every condition of any one group holds (the text's "if X
   * or Y"). Empty: the effect is unconditional.
   */
  when: readonly (readonly DashaTextCondition[])[];
  text: DashaTextString;
}

export const DASHA_REMEDY_KINDS = ["japa", "recitation", "dana", "worship", "homa", "rite"] as const;
export type DashaRemedyKind = (typeof DASHA_REMEDY_KINDS)[number];

export interface DashaRemedy {
  /** Japa (a mantra repeated), recitation (of a text), dana (a gift in charity), worship (of a deity), homa (a fire offering), rite (another prescribed act). */
  kind: DashaRemedyKind;
  /** Kebab-case ids of what is recited, given or worshipped, e.g. "mrityunjaya-japa", "black-cow", "durga". */
  items: readonly string[];
  verses: string;
  /** Indexes (into `effects`) of the effects the remedy answers, when the text ties it to some of them; else every unfavorable effect. */
  for?: readonly number[];
  text: DashaTextString;
  /** Where Santhanam's English translation names a different remedy from the Sanskrit this one follows: what it gives instead. */
  translationNote?: DashaTextString;
}

export interface DashaRemedyReading extends DashaRemedy {
  /** One of the effects it answers holds (true), none can (false), or none holds but one is open (null). */
  indicated: boolean | null;
  /** Not in the text: the general remedy (propitiating the sub-period's lord) given when the pair has none. */
  fallback?: true;
}

const PLANET_PT: Record<string, string> = {
  sun: "o Sol", moon: "a Lua", mars: "Marte", mercury: "Mercúrio", jupiter: "Júpiter", venus: "Vênus", saturn: "Saturno", rahu: "Rahu", ketu: "Ketu",
};
const PLANET_EN: Record<string, string> = {
  sun: "the Sun", moon: "the Moon", mars: "Mars", mercury: "Mercury", jupiter: "Jupiter", venus: "Venus", saturn: "Saturn", rahu: "Rahu", ketu: "Ketu",
};

/** The general remedy for a sub-period whose pair text gives none: propitiate its lord. */
function fallbackRemedy(antar: DashaTextLord, effects: readonly { tone: string; holds: boolean | null }[]): DashaRemedyReading {
  const bad = effects.filter((e) => e.tone === "unfavorable");
  return {
    kind: "worship",
    items: [`${antar}-propitiation`],
    verses: "",
    text: {
      en: `Propitiate ${PLANET_EN[antar]}, the lord of the sub-period, with its worship and charity.`,
      pt: `Propiciar ${PLANET_PT[antar]}, senhor do subperíodo, com o seu culto e caridade.`,
    },
    indicated: bad.some((e) => e.holds === true) ? true : bad.some((e) => e.holds === null) ? null : false,
    fallback: true,
  };
}

export interface DashaText {
  /** BPHS chapter (Santhanam's numbering). */
  chapter: number;
  verses: string;
  /** The gist of the period (for a pair, the maha and antar read together). */
  summary: DashaTextString;
  effects: readonly DashaTextEffect[];
  remedies: readonly DashaRemedy[];
}

export interface MahadashaText extends DashaText {
  lord: DashaTextLord;
}

export interface DashaPairNote {
  basis: "rule" | "anecdote";
  text: DashaTextString;
}

export interface AntardashaText extends DashaText {
  maha: DashaTextLord;
  antar: DashaTextLord;
  /** A fixed note for the pair, where one exists (the same notes the Mudda readout carries). */
  note?: DashaPairNote;
  /** The two lords' natural relationship, both ways. */
  relationship: DashaPairRelationship;
}

export interface YoginiProfile {
  yogini: YoginiLord;
  /** The planet born of the yogini (BPHS 46.195-199). */
  planet: DashaTextLord;
  years: number;
  iast: string;
  /** What the name means. */
  meaning: DashaTextString;
  /** The planet's maha dasha text. */
  dasha: MahadashaText;
}

/** BPHS chapter of the antar dashas inside each maha dasha. */
export const ANTARDASHA_CHAPTERS: Readonly<Record<DashaTextLord, number>> = Object.freeze({
  sun: 52,
  moon: 53,
  mars: 54,
  rahu: 55,
  jupiter: 56,
  saturn: 57,
  mercury: 58,
  ketu: 59,
  venus: 60,
});

export type DashaNodeDignity = "sign-lord" | "bphs";
export type DashaTextRelationships = "natural" | "compound";
export type DashaTextStrength = "dignity" | "shadbala";
export const DASHA_TEXT_DEFAULTS = Object.freeze({
  nodeDignity: "sign-lord" as DashaNodeDignity,
  relationships: "natural" as DashaTextRelationships,
  strength: "dignity" as DashaTextStrength,
  sunAfflictsMercury: false,
});

export const DASHA_TEXT_METHOD = Object.freeze({
  source:
    "Maha dasha effects from BPHS ch. 47; maha/antar effects and remedies from chs. 52-60 (Santhanam's chapter and verse numbers), in our own words, checked verse by verse against the Sanskrit; where editions differ the data follows the reading the evidence supports (meter, the author's parallel formulas, grammar and sense, and what the rest of the text says), not the count of editions. Summaries fold in what a 2/12 or 6/8 position usually brings; the lords' friendship is data (`relationship`), not prose.",
  conditions:
    "Every effect lists the conditions the text attaches to it as alternative groups: the effect follows when every condition of one group holds; `not` negates a condition. The lord is the period's own lord: the maha lord in a maha text, the antar lord in a pair text. Houses are whole signs from the lagna; `from-maha` counts from the maha lord's sign.",
  evaluation:
    "readDashaTexts checks every condition on the rasi facts. Exaltation, mulatrikona, own sign and debilitation by sign and degree (the Moon and Mercury only in part of their signs, `getDegreeDignity`); otherwise the natural relationship to the sign lord (`relationships: \"compound\"` uses the compound one, as the dasha-lord readout does): for interpreting dashas the natural friendship counts. Friend and enemy signs include the great ones; `dignified` is exalted, mulatrikona, own or a friend's sign. Rahu and Ketu have no dignity of their own: by default (`nodeDignity: \"sign-lord\"`) a node is read through the lord of its sign, whose dignity, lordships and varga positions stand for the node's (so 'Rahu exalted' holds when Rahu's sign lord is exalted). `nodeDignity: \"bphs\"` reads the signs BPHS 47.35-36 gives them instead (Rahu exalted Taurus, debilitated Scorpio, mulatrikona Gemini, own Aquarius; Ketu exalted Scorpio, debilitated Taurus, mulatrikona Sagittarius, own Scorpio; `NODE_SIGN_DIGNITY`), with the co-lordship of Aquarius and Scorpio for `lord-of`. The nodes have no friends, so `with-friend` is false for them. Joined is the same sign; aspects are whole-sign graha drishti (the nodes cast none); related is joined, an aspect either way, or a sign exchange. Benefics are Jupiter, Venus, the waxing Moon and Mercury unless it joins a malefic; malefics the Sun, Mars, Saturn, Rahu, Ketu and the waning Moon; a malefic sign or navamsa is ruled by the Sun, Mars or Saturn, a benefic navamsa by the others. The Sun is no malefic to Mercury: Mercury with the Sun stays benefic and the Sun's company or aspect does not afflict it (`sunAfflictsMercury: true` follows BPHS ch. 3 instead). The full Moon is the Purnima tithi (168 to 180 degrees from the Sun). Combust is the Nashta of the facts (by setting, `COMBUSTION_METHOD`) when they carry it, else the same orbs on the ecliptic (retrograde Mercury and Venus exempt); the nodes are never combust. A yogakaraka is one by lordship (`isYogakaraka`): it rules an angle and a trine other than the lagna (BPHS 34.13), or the verses of the lagna name it, alone or in a pair (34.19-44). BPHS 58.27 calls the Moon one by the house it rules, and the Moon rules one sign only, so the first rule alone could never hold for it. Its own placement and the pair's link are not asked, since these verses list placement as a separate alternative. Navamsa conditions read the D9 sign; `own-varga` is the own sign in the D2, D3, D9, D12 or D30. Strong and weak are read from dignity by default: strong in exaltation, mulatrikona, own or a friend's sign, weak in an enemy's sign or debilitation (a node takes its sign lord's); `strength: \"shadbala\"` reads a Shad Bala total at or above the required minimum as strong and below it as weak, from `extras.shadBalaRatio`; `transit-favorable` reads `extras.transitFavorable` (gochara from the natal Moon, favourable and unobstructed). Without those facts, or without the maha lord for `from-maha`, a check stays open (null).",
  defaults: DASHA_TEXT_DEFAULTS,
  relationship:
    "`relationship` gives the two lords' natural relationship both ways (BPHS ch. 3) and its kind: friends (friendly at least one way and hostile neither way: the antar lord helps the maha lord's aims), enemies (hostile at least one way and friendly neither way: it works against them, the stronger one's matters prevailing), mixed, or neutral; null for the same lord and for the nodes. In a chart it adds the compound relationships, the antar lord's house from the maha lord and what that place brings (`position`, `positionEffect`): from the maha lord the 6th obstructs and delays, the 8th brings a sudden change one is not ready for, the two together (6/8) change or breaks, the 12th loss, completion and letting go, while the 2nd and 11th support the period; the 2nd and the 12th are not read as a pair, and the antar lord's relationship to the lagna lord (an enemy hinders the life's purpose).",
  remedies:
    "Remedies are listed for the pair as the text gives them; where a pair gives none, a reading carries the general remedy of propitiating the sub-period's lord (`fallback`). `for` names (by index) the effects a remedy answers when the text ties it to them, most often the effect of the antar lord ruling the 2nd or 7th; without `for` it answers every unfavorable effect. A remedy's `indicated` is true when one of those effects holds, null when one could not be checked and none holds. Remedies follow the Sanskrit; where Santhanam's English names a different remedy (a Durga text read where the Sanskrit gives a Durga japa), `translationNote` says what it gives.",
  yogini:
    "The yoginis and their planets and years follow BPHS 46.195-199. A yogini's period reads as its planet's maha dasha; the meanings gloss the names.",
});

const MAHA = mahadashaData as unknown as Record<DashaTextLord, DashaText>;
const PAIRS = antardashaData as unknown as Record<string, DashaText>;
const YOGINI_NAMES = yoginiData as unknown as Record<YoginiLord, { iast: string; meaning: DashaTextString }>;
const NOTES = pairNotes as unknown as Record<string, DashaPairNote>;

function assertLord(lord: string): asserts lord is DashaTextLord {
  if (!(READOUT_BODIES as readonly string[]).includes(lord)) {
    throw new RangeError(`Unknown dasha lord: ${lord}. Use one of ${READOUT_BODIES.join(", ")}.`);
  }
}

/** What the maha dasha of a planet brings (BPHS ch. 47). */
export function getMahadashaText(lord: DashaTextLord): MahadashaText {
  assertLord(lord);
  return { lord, ...MAHA[lord] };
}

/** What the antar dasha of `antar` inside the maha dasha of `maha` brings, with its remedies (BPHS chs. 52-60). */
export function getAntardashaText(maha: DashaTextLord, antar: DashaTextLord): AntardashaText {
  assertLord(maha);
  assertLord(antar);
  const key = `${maha}/${antar}`;
  const entry = PAIRS[key];
  if (!entry) throw new RangeError(`No text for the ${key} sub-period.`);
  const note = NOTES[key];
  return { maha, antar, ...entry, ...(note ? { note } : {}), relationship: getDashaPairRelationship(maha, antar) };
}

/** Every maha/antar text, maha in Vimshottari order and antars in the order each chapter gives them. */
export function listAntardashaTexts(): AntardashaText[] {
  return Object.keys(PAIRS).map((key) => {
    const [maha, antar] = key.split("/") as [DashaTextLord, DashaTextLord];
    return getAntardashaText(maha, antar);
  });
}

/** A yogini: its planet, years, name and the planet's maha dasha text. */
export function getYoginiProfile(yogini: YoginiLord): YoginiProfile {
  const index = YOGINI_LORDS.indexOf(yogini);
  if (index < 0) throw new RangeError(`Unknown yogini: ${yogini}. Use one of ${YOGINI_LORDS.join(", ")}.`);
  const planet = YOGINI_PLANETS[yogini];
  return { yogini, planet, years: YOGINI_YEARS[index], ...YOGINI_NAMES[yogini], dasha: getMahadashaText(planet) };
}

export function listYoginiProfiles(): YoginiProfile[] {
  return YOGINI_LORDS.map(getYoginiProfile);
}

// ---------------------------------------------------------------------------
// The two lords' relationship
// ---------------------------------------------------------------------------

/**
 * `friends`: each is the other's friend, or one is and the other neutral (the antar lord helps the
 * maha lord's aims; a smoother time). `enemies`: each is the other's enemy, or one is and the
 * other neutral (the antar lord works against the maha lord's aims; friction, with the stronger
 * one's matters prevailing). `mixed`: a friend one way and an enemy the other. `neutral`: neither.
 */
export type DashaPairRelationshipKind = "friends" | "enemies" | "mixed" | "neutral";

export interface DashaPairRelationship {
  maha: DashaTextLord;
  antar: DashaTextLord;
  /** Null for the same lord on both levels and for Rahu and Ketu, which have no friends or enemies. */
  kind: DashaPairRelationshipKind | null;
  /** The antar lord's natural relationship toward the maha lord (BPHS ch. 3). */
  antarTowardMaha: NaturalRelationship | null;
  mahaTowardAntar: NaturalRelationship | null;
}

export interface DashaPairChartRelationship extends DashaPairRelationship {
  /** Compound relationships (natural plus temporary from the rasi). */
  compound: { antarTowardMaha: CompoundRelationship; mahaTowardAntar: CompoundRelationship } | null;
  /** The kind read on the compound relationships (great friend counts as friend). */
  compoundKind: DashaPairRelationshipKind | null;
  /** The antar lord's house counted from the maha lord's sign. */
  antarFromMaha: number;
  /**
   * The antar lord's place from the maha lord: "6/8" (the 6th or 8th: change or breaks), "12th"
   * (loss, completion, letting go) or "2nd/11th" (support). Null otherwise or for the same lord.
   */
  position: DashaPairPosition | null;
  /** What that place brings: the 6th obstruction and delay, the 8th a sudden change one is not ready for, the 12th loss, the 2nd and 11th support. */
  positionEffect: DashaPairPositionEffect | null;
  /** The antar lord's compound relationship toward the lagna lord (an enemy hinders the life's purpose). */
  antarTowardLagnaLord: CompoundRelationship | null;
}

export type DashaPairPosition = "6/8" | "12th" | "2nd/11th";
export type DashaPairPositionEffect = "obstruction" | "sudden-change" | "loss" | "support";
const POSITIONS: Record<number, [DashaPairPosition, DashaPairPositionEffect]> = {
  6: ["6/8", "obstruction"],
  8: ["6/8", "sudden-change"],
  12: ["12th", "loss"],
  2: ["2nd/11th", "support"],
  11: ["2nd/11th", "support"],
};

function kindOf(a: string | null, b: string | null): DashaPairRelationshipKind | null {
  if (a === null || b === null) return null;
  const f = (x: string) => (x.includes("friend") ? 1 : x.includes("enemy") ? -1 : 0);
  const [x, y] = [f(a), f(b)];
  if (x * y < 0) return "mixed";
  if (x + y > 0) return "friends";
  if (x + y < 0) return "enemies";
  return "neutral";
}

const isGraha = (b: ReadoutBody): b is Graha => b !== "rahu" && b !== "ketu";

/** The maha and antar lords' natural relationship, both ways, and its kind. */
export function getDashaPairRelationship(maha: DashaTextLord, antar: DashaTextLord): DashaPairRelationship {
  assertLord(maha);
  assertLord(antar);
  if (maha === antar || !isGraha(maha) || !isGraha(antar)) {
    return { maha, antar, kind: null, antarTowardMaha: null, mahaTowardAntar: null };
  }
  const antarTowardMaha = getNaturalRelationship(antar, maha);
  const mahaTowardAntar = getNaturalRelationship(maha, antar);
  return { maha, antar, kind: kindOf(antarTowardMaha, mahaTowardAntar), antarTowardMaha, mahaTowardAntar };
}

/** The relationship in a chart: compound relationships, the antar's house from the maha and what that place brings. */
export function getDashaPairChartRelationship(facts: DashaLordFacts, maha: DashaTextLord, antar: DashaTextLord): DashaPairChartRelationship {
  const natural = getDashaPairRelationship(maha, antar);
  const temporal = facts.rasiSigns ?? (Object.fromEntries(GRAHAS.map((g) => [g, facts.signs[g]])) as Record<Graha, number>);
  const both = maha !== antar && isGraha(maha) && isGraha(antar);
  const compound = both
    ? { antarTowardMaha: getCompoundRelationship(antar as Graha, maha as Graha, temporal), mahaTowardAntar: getCompoundRelationship(maha as Graha, antar as Graha, temporal) }
    : null;
  const antarFromMaha = houseFrom(facts.signs[maha], facts.signs[antar]);
  const place = maha === antar ? undefined : POSITIONS[antarFromMaha];
  const lagnaLord = SIGN_LORDS[facts.signs.lagna];
  return {
    ...natural,
    compound,
    compoundKind: compound ? kindOf(compound.antarTowardMaha, compound.mahaTowardAntar) : null,
    antarFromMaha,
    position: place ? place[0] : null,
    positionEffect: place ? place[1] : null,
    antarTowardLagnaLord: isGraha(antar) && antar !== lagnaLord ? getCompoundRelationship(antar, lagnaLord, temporal) : null,
  };
}

// ---------------------------------------------------------------------------
// Reading the texts against a chart
// ---------------------------------------------------------------------------

export interface DashaConditionCheck extends DashaTextCondition {
  /** null: the fact it needs was not given (Shad Bala for strength, transits, or the maha lord for `from-maha`). */
  holds: boolean | null;
}

export interface DashaEffectReading extends DashaTextEffect {
  /** The checks of each group of `when`, in order. */
  checks: DashaConditionCheck[][];
  /** True when some group holds in full, false when every group has a failing condition, else null (open). */
  holds: boolean | null;
}

export interface DashaTextReading {
  lord: DashaTextLord;
  maha?: DashaTextLord;
  summary: DashaTextString;
  chapter: number;
  verses: string;
  effects: DashaEffectReading[];
  remedies: DashaRemedyReading[];
  /** Some remedy is indicated (true), none is (false), or none is but one is open (null). */
  remediesIndicated: boolean | null;
  note?: DashaPairNote;
  /** For an antar: the two lords' relationship in the chart. */
  relationship?: DashaPairChartRelationship;
  /** The distinctive effects (BPHS ch. 48): the lord's lordships, grade and the relations that hold. */
  distinctive: BhavaLordReading;
}

export interface DashaTextsReading {
  maha: DashaTextReading;
  /** The antar dasha read inside the maha, when an antar lord is given. */
  antar?: DashaTextReading;
  /** The pratyantar, sookshma and prana texts of a longer chain (BPHS chs. 61-63). */
  deeper?: DeeperDashaTextReading[];
  method: typeof DASHA_TEXT_METHOD;
}

/** Facts beyond the rasi that some conditions need. */
export interface DashaTextExtras {
  /** Shad Bala total over the required minimum, per graha: 1 or more is strong. */
  shadBalaRatio?: Readonly<Partial<Record<Graha, number>>>;
  /** Gochara from the natal Moon on the date read: true when the planet's transit is favourable and unobstructed. */
  transitFavorable?: Readonly<Partial<Record<Graha, boolean>>>;
  /**
   * Rahu and Ketu's dignity: "sign-lord" (default) reads a node through the lord of its sign (its
   * dignity, the houses it rules, its vargas); "bphs" uses the node signs of BPHS 47.35-36
   * (`NODE_SIGN_DIGNITY`) and the co-lordship of Aquarius and Scorpio.
   */
  nodeDignity?: DashaNodeDignity;
  /** Friend and enemy signs: "natural" (default) or "compound" (natural plus temporary from the rasi). */
  relationships?: DashaTextRelationships;
  /** "strong" and "weak": "dignity" (default) or "shadbala" (needs `shadBalaRatio`). */
  strength?: DashaTextStrength;
  /** Count the Sun as a malefic for Mercury (BPHS ch. 3). Default false: Mercury with the Sun stays benefic and is not afflicted by it. */
  sunAfflictsMercury?: boolean;
}


/**
 * BPHS 47.35-36: the signs of Rahu and Ketu (0 = Aries); read only to check the texts' own
 * conditions. Mulatrikona Gemini and Sagittarius "in order"; own signs Aquarius and Scorpio, which
 * BPHS also gives where it makes Rahu co-lord of Aquarius with Saturn and Ketu co-lord of Scorpio
 * with Mars (the Virgo and Pisces some editions print here are the view the verse attributes to
 * "someone"). Debilitation is the sign opposite the exaltation.
 */
export const NODE_SIGN_DIGNITY: Readonly<
  Record<"rahu" | "ketu", Readonly<{ exalted: number; debilitated: number; mulatrikona: readonly number[]; own: number }>>
> = Object.freeze({
  rahu: { exalted: 1, debilitated: 7, mulatrikona: [2], own: 10 },
  ketu: { exalted: 7, debilitated: 1, mulatrikona: [8], own: 7 },
});

const MALEFIC_BODIES: readonly ReadoutBody[] = ["sun", "mars", "saturn", "rahu", "ketu"];
const NATURAL_MALEFIC_LORDS: readonly Graha[] = ["sun", "mars", "saturn"];
const KENDRAS = [1, 4, 7, 10];
const TRIKONAS = [1, 5, 9];
/** The shadvargas besides the rasi, for `own-varga`. */
const OWN_VARGA_DIVISIONS = [2, 3, 9, 12, 30];
const mod12 = (n: number) => ((n % 12) + 12) % 12;
const houseFrom = (ref: number, sign: number) => mod12(sign - ref) + 1;
const isNodeBody = (b: ReadoutBody): b is "rahu" | "ketu" => b === "rahu" || b === "ketu";

interface EvalContext {
  facts: DashaLordFacts;
  lord: ReadoutBody;
  maha?: ReadoutBody;
  extras?: DashaTextExtras;
}

function longitudes(facts: DashaLordFacts): Record<ReadoutBody, number> {
  return Object.fromEntries(READOUT_BODIES.map((b) => [b, facts.signs[b] * 30 + facts.degrees[b]])) as Record<ReadoutBody, number>;
}

const sunSpares = (extras?: DashaTextExtras) => !(extras?.sunAfflictsMercury ?? DASHA_TEXT_DEFAULTS.sunAfflictsMercury);

function isBenefic(body: ReadoutBody, facts: DashaLordFacts, extras?: DashaTextExtras): boolean {
  if (isNodeBody(body)) return false;
  if (body === "moon") return facts.moonWaxing;
  // The Sun does not make Mercury malefic by default; its longitude stays for the Moon's phase.
  return isNaturalBenefic(body, { longitudes: longitudes(facts), sunVotes: !sunSpares(extras), moonWaxing: facts.moonWaxing });
}

/** Malefic toward `toward`: the Sun is no malefic to Mercury by default. */
function isMalefic(body: ReadoutBody, facts: DashaLordFacts, toward?: ReadoutBody, extras?: DashaTextExtras): boolean {
  if (body === "sun" && toward === "mercury" && sunSpares(extras)) return false;
  if (MALEFIC_BODIES.includes(body)) return true;
  if (body === "moon") return !facts.moonWaxing;
  return false;
}

const others = (lord: ReadoutBody) => READOUT_BODIES.filter((b) => b !== lord);

/** Graha drishti onto a sign; the nodes cast none. */
function aspects(body: ReadoutBody, facts: DashaLordFacts, toSign: number): boolean {
  if (isNodeBody(body)) return false;
  return facts.signs[body] !== toSign && hasGrahaDrishti(body, facts.signs[body], toSign);
}

function rulesHouses(planet: Graha, lagna: number): number[] {
  const out: number[] = [];
  for (let h = 1; h <= 12; h++) if (SIGN_LORDS[mod12(lagna + h - 1)] === planet) out.push(h);
  return out;
}

function lordsOf(houses: readonly number[], lagna: number): Graha[] {
  return [...new Set(houses.map((h) => SIGN_LORDS[mod12(lagna + h - 1)]))];
}

/** Combust: the Nashta of the facts when they carry it, else the same orbs on the ecliptic. */
function isCombust(body: ReadoutBody, facts: DashaLordFacts): boolean {
  if (isNodeBody(body) || body === "sun") return false;
  if (facts.primeVertical) return facts.primeVertical.nashta[body].nashta;
  if ((body === "mercury" || body === "venus") && facts.retrograde[body]) return false;
  const lon = longitudes(facts);
  const d = Math.abs((((lon[body] - lon.sun) % 360) + 540) % 360 - 180);
  return d <= NASHTA_ORBS[body];
}

/** Joined, either one aspecting the other, or a sign exchange. */
function related(a: ReadoutBody, b: ReadoutBody, facts: DashaLordFacts): boolean {
  if (a === b) return false;
  const [sa, sb] = [facts.signs[a], facts.signs[b]];
  if (sa === sb || aspects(a, facts, sb) || aspects(b, facts, sa)) return true;
  return !isNodeBody(a) && !isNodeBody(b) && SIGN_LORDS[sa] === b && SIGN_LORDS[sb] === a;
}

function navamsaSign(body: ReadoutBody, facts: DashaLordFacts, division = 9): number {
  return getVarga(longitudes(facts)[body], division).signIndex;
}

const nodeMode = (extras?: DashaTextExtras) => extras?.nodeDignity ?? DASHA_TEXT_DEFAULTS.nodeDignity;
/** The graha a body is read as: itself, or for a node in "sign-lord" mode the lord of its sign. */
const proxyOf = (body: ReadoutBody, facts: DashaLordFacts, extras?: DashaTextExtras): ReadoutBody =>
  isNodeBody(body) && nodeMode(extras) === "sign-lord" ? SIGN_LORDS[facts.signs[body]] : body;

/**
 * The sign dignity a condition reads: exaltation, mulatrikona, own and debilitation by sign and
 * degree (`getDegreeDignity`), else the natural (default) or compound relationship to the sign lord.
 * A node reads its sign lord's ("sign-lord") or the signs of BPHS 47.35-36 ("bphs").
 */
function signState(body: ReadoutBody, facts: DashaLordFacts, extras?: DashaTextExtras): string {
  if (isNodeBody(body)) {
    if (nodeMode(extras) === "sign-lord") return signState(SIGN_LORDS[facts.signs[body]], facts, extras);
    const t = NODE_SIGN_DIGNITY[body];
    const s = facts.signs[body];
    return s === t.exalted ? "exalted" : s === t.debilitated ? "debilitated" : t.mulatrikona.includes(s) ? "mulatrikona" : s === t.own ? "own" : "none";
  }
  if ((extras?.relationships ?? DASHA_TEXT_DEFAULTS.relationships) === "compound") return readDashaLord(facts, body).condition?.dignity ?? "neutral";
  const sign = facts.signs[body];
  return getDegreeDignity(body, sign * 30 + facts.degrees[body]) ?? (SIGN_LORDS[sign] === body ? "own" : getNaturalRelationship(body, SIGN_LORDS[sign]));
}

function ownsSign(body: ReadoutBody, sign: number): boolean {
  return isNodeBody(body) ? NODE_SIGN_DIGNITY[body].own === sign : SIGN_LORDS[sign] === body;
}

/**
 * Strength: "dignity" (default) is 1 for exalted, mulatrikona, own or a friend's sign, 0 for an
 * enemy's sign or debilitation, 0.5 otherwise; "shadbala" is the Shad Bala ratio (null without it).
 * A node reads its sign lord's.
 */
function strength(body: ReadoutBody, facts: DashaLordFacts, extras?: DashaTextExtras): number | null {
  if ((extras?.strength ?? DASHA_TEXT_DEFAULTS.strength) === "dignity") {
    const state = signState(isNodeBody(body) ? SIGN_LORDS[facts.signs[body]] : body, facts, extras);
    return ["exalted", "mulatrikona", "own", "great-friend", "friend"].includes(state) ? 1 : ["enemy", "great-enemy", "debilitated"].includes(state) ? 0 : 0.5;
  }
  const graha = isNodeBody(body) ? SIGN_LORDS[facts.signs[body]] : body;
  return extras?.shadBalaRatio?.[graha] ?? null;
}

/** Below this strength a lord is weak: an enemy's sign or debilitation by dignity, under the minimum by Shad Bala. */
const weakBelow = (extras?: DashaTextExtras) => ((extras?.strength ?? DASHA_TEXT_DEFAULTS.strength) === "dignity" ? 0.5 : 1);

function checkPositive(condition: DashaTextCondition, context: EvalContext): boolean | null {
  const { facts, lord, maha, extras } = context;
  const lagna = facts.signs.lagna;
  const sign = facts.signs[lord];
  const house = houseFrom(lagna, sign);
  // In "sign-lord" mode a node is read through its sign lord for dignity, lordship and vargas.
  const isNode = isNodeBody(lord) && nodeMode(extras) === "bphs";
  const self = proxyOf(lord, facts, extras);
  const houses = condition.houses ?? [];
  const bodies = condition.bodies ?? [];
  const joined = others(lord).filter((b) => facts.signs[b] === sign);
  const aspecting = others(lord).filter((b) => aspects(b, facts, sign));
  const state = () => signState(lord, facts, extras);
  // A node in "sign-lord" mode takes, in a varga, the lord of the sign it occupies there.
  const vargaSelf = (division: number): ReadoutBody =>
    isNodeBody(lord) && !isNode ? SIGN_LORDS[navamsaSign(lord, facts, division)] : lord;

  switch (condition.id) {
    case "kendra-trikona":
      return KENDRAS.includes(house) || TRIKONAS.includes(house);
    case "in-house":
      return houses.includes(house);
    case "upachaya":
      return [3, 6, 10, 11].includes(house);
    case "dusthana":
      return [6, 8, 12].includes(house);
    case "exalted":
      return isNode ? sign === NODE_SIGN_DIGNITY[lord as "rahu" | "ketu"].exalted : state() === "exalted";
    case "own-sign":
      return isNode ? sign === NODE_SIGN_DIGNITY[lord as "rahu" | "ketu"].own : state() === "own";
    case "mulatrikona":
      return isNode ? NODE_SIGN_DIGNITY[lord as "rahu" | "ketu"].mulatrikona.includes(sign) : state() === "mulatrikona";
    case "debilitated":
      return isNode ? sign === NODE_SIGN_DIGNITY[lord as "rahu" | "ketu"].debilitated : state() === "debilitated";
    case "friend-sign":
      return ["friend", "great-friend"].includes(state());
    case "enemy-sign":
      return ["enemy", "great-enemy"].includes(state());
    case "dignified":
      return ["exalted", "mulatrikona", "own", "great-friend", "friend"].includes(state());
    case "combust":
      return isCombust(lord, facts);
    case "with-combust":
      return joined.some((b) => isCombust(b, facts));
    case "with-malefics":
      return joined.some((b) => isMalefic(b, facts, lord, extras));
    case "with-benefics":
      return joined.some((b) => isBenefic(b, facts, extras));
    case "aspected-by-malefics":
      return aspecting.some((b) => isMalefic(b, facts, lord, extras));
    case "aspected-by-benefics":
      return aspecting.some((b) => isBenefic(b, facts, extras));
    case "not-aspected-by-benefics":
      return !aspecting.some((b) => isBenefic(b, facts, extras));
    case "lord-of":
      // A node rules the house of its own sign (Rahu Aquarius, Ketu Scorpio), as co-lord with Saturn or Mars.
      if (isNode) return houses.includes(houseFrom(lagna, NODE_SIGN_DIGNITY[lord as "rahu" | "ketu"].own));
      return rulesHouses(self as Graha, lagna).some((h) => houses.includes(h));
    case "with-lord-of":
      return lordsOf(houses, lagna).some((g) => g !== lord && facts.signs[g] === sign);
    case "aspected-by-lord-of":
      return lordsOf(houses, lagna).some((g) => g !== lord && aspects(g, facts, sign));
    case "related-to-lord-of":
      return lordsOf(houses, lagna).some((g) => related(lord, g, facts));
    case "with-yogakaraka":
      return GRAHAS.some((g) => g !== lord && facts.signs[g] === sign && isYogakaraka(g, lagna));
    case "related-to-yogakaraka":
      return GRAHAS.some((g) => isYogakaraka(g, lagna) && related(lord, g, facts));
    case "is-yogakaraka":
      return isNode ? false : isYogakaraka(self as Graha, lagna);
    case "from-maha":
      return maha === undefined ? null : houses.includes(houseFrom(facts.signs[maha], sign));
    case "well-placed-from-maha":
      return maha === undefined ? null : [1, 4, 5, 7, 9, 10, 11].includes(houseFrom(facts.signs[maha], sign));
    case "benefics-from-maha": {
      if (maha === undefined) return null;
      const ref = facts.signs[maha];
      return others(maha).some((b) => isBenefic(b, facts, extras) && houses.includes(houseFrom(ref, facts.signs[b])));
    }
    case "moon-waxing":
      return facts.moonWaxing;
    case "moon-waning":
      return !facts.moonWaxing;
    case "moon-full": {
      // The Purnima tithi: the Moon 168 to 180 degrees ahead of the Sun.
      const lon = longitudes(facts);
      const elongation = (((lon.moon - lon.sun) % 360) + 360) % 360;
      return elongation >= 168 && elongation < 180;
    }
    case "in-sign":
      return (condition.signs ?? []).some((s) => SIGN_NAMES.indexOf(s) === sign);
    case "malefic-sign":
      return SIGN_LORDS[sign] !== lord && NATURAL_MALEFIC_LORDS.includes(SIGN_LORDS[sign]);
    case "with-bodies":
      return bodies.some((b) => b !== lord && facts.signs[b] === sign);
    case "aspected-by-bodies":
      return bodies.some((b) => b !== lord && aspects(b, facts, sign));
    case "with-or-aspected-by-bodies":
      return bodies.some((b) => b !== lord && (facts.signs[b] === sign || aspects(b, facts, sign)));
    case "with-friend":
      // Rahu and Ketu have no friends.
      return isNodeBody(lord) ? false : joined.some((b) => !isNodeBody(b) && getNaturalRelationship(lord, b) === "friend");
    case "with-debilitated":
      return joined.some((b) => signState(b, facts, extras) === "debilitated");
    case "own-navamsa":
      return ownsSign(vargaSelf(9), navamsaSign(vargaSelf(9), facts));
    case "own-varga":
      return OWN_VARGA_DIVISIONS.some((n) => ownsSign(vargaSelf(n), navamsaSign(vargaSelf(n), facts, n)));
    case "exalted-navamsa": {
      const body = vargaSelf(9);
      const n = navamsaSign(body, facts);
      return isNodeBody(body) ? n === NODE_SIGN_DIGNITY[body].exalted : isExaltationSign(body, n);
    }
    case "debilitated-navamsa": {
      const body = vargaSelf(9);
      const n = navamsaSign(body, facts);
      return isNodeBody(body) ? n === NODE_SIGN_DIGNITY[body].debilitated : isDebilitationSign(body, n);
    }
    case "friend-navamsa": {
      const body = vargaSelf(9);
      const ruler = SIGN_LORDS[navamsaSign(body, facts)];
      return isNodeBody(body) || ruler === body ? false : getNaturalRelationship(body, ruler) === "friend";
    }
    case "malefic-navamsa":
      return NATURAL_MALEFIC_LORDS.includes(SIGN_LORDS[navamsaSign(lord, facts)]);
    case "benefic-navamsa":
      return !NATURAL_MALEFIC_LORDS.includes(SIGN_LORDS[navamsaSign(lord, facts)]);
    case "strong": {
      const r = strength(lord, facts, extras);
      return r === null ? null : r >= 1;
    }
    case "weak": {
      const r = strength(lord, facts, extras);
      return r === null ? null : r < weakBelow(extras);
    }
    case "maha-strong":
    case "maha-weak": {
      if (maha === undefined) return null;
      const r = strength(maha, facts, extras);
      return r === null ? null : condition.id === "maha-strong" ? r >= 1 : r < weakBelow(extras);
    }
    case "transit-favorable": {
      const known = bodies.filter((b): b is Graha => !isNodeBody(b)).map((b) => extras?.transitFavorable?.[b]);
      return known.includes(true) ? true : known.some((k) => k === undefined) ? null : false;
    }
  }
}

/** Check one condition for the period's lord (`not` negates it; an open check stays open). */
export function checkDashaCondition(condition: DashaTextCondition, context: EvalContext): boolean | null {
  const result = checkPositive(condition, context);
  return result === null || !condition.not ? result : !result;
}

function readText(text: DashaText, context: EvalContext): Omit<DashaTextReading, "lord" | "maha" | "note" | "relationship" | "distinctive"> {
  const effects = text.effects.map((effect): DashaEffectReading => {
    const checks = effect.when.map((group) => group.map((c) => ({ ...c, holds: checkDashaCondition(c, context) })));
    const groupHolds = checks.map((group) =>
      group.some((c) => c.holds === false) ? false : group.some((c) => c.holds === null) ? null : true
    );
    const holds = checks.length === 0 || groupHolds.includes(true) ? true : groupHolds.includes(null) ? null : false;
    return { ...effect, checks, holds };
  });
  const anyHolds = (list: DashaEffectReading[]) => (list.some((e) => e.holds === true) ? true : list.some((e) => e.holds === null) ? null : false);
  const remedies = text.remedies.map((remedy): DashaRemedyReading => {
    const answered = remedy.for ? remedy.for.map((i) => effects[i]) : effects.filter((e) => e.tone === "unfavorable");
    return { ...remedy, indicated: anyHolds(answered) };
  });
  const flags = remedies.map((r) => r.indicated);
  const remediesIndicated = flags.includes(true) ? true : flags.includes(null) ? null : false;
  return { summary: text.summary, chapter: text.chapter, verses: text.verses, effects, remedies, remediesIndicated };
}

/**
 * Read the maha text of `maha` and, with `antar`, the pair text against the rasi facts of a chart.
 * Each effect reports whether its conditions hold (see `DASHA_TEXT_METHOD.evaluation`). Strength
 * needs `extras.shadBalaRatio` and transits `extras.transitFavorable`; without them those checks
 * stay open (null).
 */
export function readDashaTexts(facts: DashaLordFacts, maha: DashaTextLord, antar?: DashaTextLord, extras?: DashaTextExtras): DashaTextsReading {
  const mahaText = getMahadashaText(maha);
  const reading: DashaTextsReading = {
    maha: { lord: maha, ...readText(mahaText, { facts, lord: maha, extras }), distinctive: readBhavaLordDasha(facts, maha, extras) },
    method: DASHA_TEXT_METHOD,
  };
  if (antar !== undefined) {
    const pair = getAntardashaText(maha, antar);
    const read = readText(pair, { facts, lord: antar, maha, extras });
    if (read.remedies.length === 0) {
      read.remedies = [fallbackRemedy(antar, read.effects)];
      read.remediesIndicated = read.remedies[0].indicated;
    }
    reading.antar = {
      lord: antar,
      maha,
      ...read,
      ...(pair.note ? { note: pair.note } : {}),
      relationship: getDashaPairChartRelationship(facts, maha, antar),
      distinctive: readBhavaLordDasha(facts, antar, extras),
    };
  }
  return reading;
}
