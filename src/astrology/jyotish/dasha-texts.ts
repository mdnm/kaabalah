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
import { hasGrahaDrishti } from "./drishti";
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
}

export interface DashaRemedyReading extends DashaRemedy {
  /** One of the effects it answers holds (true), none can (false), or none holds but one is open (null). */
  indicated: boolean | null;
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

export const DASHA_TEXT_METHOD = Object.freeze({
  source:
    "Maha dasha effects from BPHS ch. 47; maha/antar effects and remedies from chs. 52-60 (Santhanam's chapter and verse numbers), in our own words, checked verse by verse against the Sanskrit; where editions differ the data follows the reading the evidence supports (meter, the author's parallel formulas, grammar and sense, and what the rest of the text says), not the count of editions. Summaries fold in what a 2/12 or 6/8 position usually brings; the lords' friendship is data (`relationship`), not prose.",
  conditions:
    "Every effect lists the conditions the text attaches to it as alternative groups: the effect follows when every condition of one group holds; `not` negates a condition. The lord is the period's own lord: the maha lord in a maha text, the antar lord in a pair text. Houses are whole signs from the lagna; `from-maha` counts from the maha lord's sign.",
  evaluation:
    "readDashaTexts checks every condition on the rasi facts. Dignity as in the dasha-lord readout (degree dignity for the Moon and Mercury, else the compound relationship to the sign lord); friend and enemy signs include the great ones; `dignified` is exalted, mulatrikona, own or a friend's sign. Rahu and Ketu are read with the signs BPHS 47.35-36 gives them (Rahu exalted Taurus, debilitated Scorpio, mulatrikona Gemini, own Aquarius; Ketu exalted Scorpio, debilitated Taurus, mulatrikona Sagittarius, own Scorpio; `NODE_SIGN_DIGNITY`), only to check these texts; they have no friends or enemies, so friend and enemy conditions are false for them. Joined is the same sign; aspects are whole-sign graha drishti (the nodes cast none); related is joined, an aspect either way, or a sign exchange. Benefics are Jupiter, Venus, the waxing Moon and Mercury unless it joins a malefic; malefics the Sun, Mars, Saturn, Rahu, Ketu and the waning Moon; a malefic sign or navamsa is ruled by the Sun, Mars or Saturn, a benefic navamsa by the others. The full Moon is the Purnima tithi (168 to 180 degrees from the Sun). Combust is the prime-vertical Nashta when the facts carry it, else the same orbs on the ecliptic (retrograde Mercury and Venus exempt); the nodes are never combust. A yogakaraka rules an angle and a trine other than the lagna. A node rules the house of its own sign (`lord-of` only): Rahu Aquarius and Ketu Scorpio, which BPHS gives them as co-lords with Saturn and Mars. Navamsa conditions read the D9 sign; `own-varga` is the own sign in the D2, D3, D9, D12 or D30. Strong is a Shad Bala total at or above the required minimum (a node takes its sign lord's), weak below it, from `extras.shadBalaRatio`; `transit-favorable` reads `extras.transitFavorable` (gochara from the natal Moon, favourable and unobstructed). Without those facts, or without the maha lord for `from-maha`, a check stays open (null).",
  relationship:
    "`relationship` gives the two lords' natural relationship both ways (BPHS ch. 3) and its kind: friends (friendly at least one way and hostile neither way: the antar lord helps the maha lord's aims), enemies (hostile at least one way and friendly neither way: it works against them, the stronger one's matters prevailing), mixed, or neutral; null for the same lord and for the nodes. In a chart it adds the compound relationships, the antar lord's house from the maha lord with the 2/12 (limits and delays) or 6/8 (crisis and change) position, and the antar lord's relationship to the lagna lord (an enemy hinders the life's purpose).",
  remedies:
    "Remedies are listed for the pair as the text gives them. `for` names (by index) the effects a remedy answers when the text ties it to them, most often the effect of the antar lord ruling the 2nd or 7th; without `for` it answers every unfavorable effect. A remedy's `indicated` is true when one of those effects holds, null when one could not be checked and none holds.",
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
  /** 2/12: limits, delays and inertia; 6/8: crisis, conflict and change. Null otherwise or for the same lord. */
  position: "2/12" | "6/8" | null;
  /** The antar lord's compound relationship toward the lagna lord (an enemy hinders the life's purpose). */
  antarTowardLagnaLord: CompoundRelationship | null;
}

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

/** The relationship in a chart: compound relationships, the antar's house from the maha and the 2/12 or 6/8 position. */
export function getDashaPairChartRelationship(facts: DashaLordFacts, maha: DashaTextLord, antar: DashaTextLord): DashaPairChartRelationship {
  const natural = getDashaPairRelationship(maha, antar);
  const temporal = facts.rasiSigns ?? (Object.fromEntries(GRAHAS.map((g) => [g, facts.signs[g]])) as Record<Graha, number>);
  const both = maha !== antar && isGraha(maha) && isGraha(antar);
  const compound = both
    ? { antarTowardMaha: getCompoundRelationship(antar as Graha, maha as Graha, temporal), mahaTowardAntar: getCompoundRelationship(maha as Graha, antar as Graha, temporal) }
    : null;
  const antarFromMaha = houseFrom(facts.signs[maha], facts.signs[antar]);
  const position = maha === antar ? null : [2, 12].includes(antarFromMaha) ? "2/12" : [6, 8].includes(antarFromMaha) ? "6/8" : null;
  const lagnaLord = SIGN_LORDS[facts.signs.lagna];
  return {
    ...natural,
    compound,
    compoundKind: compound ? kindOf(compound.antarTowardMaha, compound.mahaTowardAntar) : null,
    antarFromMaha,
    position,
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
}

export interface DashaTextsReading {
  maha: DashaTextReading;
  /** The antar dasha read inside the maha, when an antar lord is given. */
  antar?: DashaTextReading;
  method: typeof DASHA_TEXT_METHOD;
}

/** Facts beyond the rasi that some conditions need. */
export interface DashaTextExtras {
  /** Shad Bala total over the required minimum, per graha: 1 or more is strong. */
  shadBalaRatio?: Readonly<Partial<Record<Graha, number>>>;
  /** Gochara from the natal Moon on the date read: true when the planet's transit is favourable and unobstructed. */
  transitFavorable?: Readonly<Partial<Record<Graha, boolean>>>;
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

function isBenefic(body: ReadoutBody, facts: DashaLordFacts): boolean {
  if (isNodeBody(body)) return false;
  if (body === "moon") return facts.moonWaxing;
  return isNaturalBenefic(body, { longitudes: longitudes(facts) });
}

function isMalefic(body: ReadoutBody, facts: DashaLordFacts): boolean {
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

function isYogakaraka(planet: Graha, lagna: number): boolean {
  const ruled = rulesHouses(planet, lagna);
  return ruled.some((h) => KENDRAS.includes(h) && h !== 1) && ruled.some((h) => TRIKONAS.includes(h) && h !== 1);
}

/** Combust: the prime-vertical Nashta when the facts carry it, else the same orbs on the ecliptic. */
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

/** The sign dignity a condition reads: the readout's for grahas, BPHS 47.35-36 for the nodes. */
function signState(body: ReadoutBody, facts: DashaLordFacts): string {
  if (isNodeBody(body)) {
    const t = NODE_SIGN_DIGNITY[body];
    const s = facts.signs[body];
    return s === t.exalted ? "exalted" : s === t.debilitated ? "debilitated" : t.mulatrikona.includes(s) ? "mulatrikona" : s === t.own ? "own" : "none";
  }
  return readDashaLord(facts, body).condition?.dignity ?? "neutral";
}

function ownsSign(body: ReadoutBody, sign: number): boolean {
  return isNodeBody(body) ? NODE_SIGN_DIGNITY[body].own === sign : SIGN_LORDS[sign] === body;
}

/** Shad Bala ratio of a body; a node reads its sign lord's. */
function strength(body: ReadoutBody, facts: DashaLordFacts, extras?: DashaTextExtras): number | null {
  const graha = isNodeBody(body) ? SIGN_LORDS[facts.signs[body]] : body;
  return extras?.shadBalaRatio?.[graha] ?? null;
}

function checkPositive(condition: DashaTextCondition, context: EvalContext): boolean | null {
  const { facts, lord, maha, extras } = context;
  const lagna = facts.signs.lagna;
  const sign = facts.signs[lord];
  const house = houseFrom(lagna, sign);
  const isNode = isNodeBody(lord);
  const houses = condition.houses ?? [];
  const bodies = condition.bodies ?? [];
  const joined = others(lord).filter((b) => facts.signs[b] === sign);
  const aspecting = others(lord).filter((b) => aspects(b, facts, sign));
  const state = () => signState(lord, facts);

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
      return isNode ? sign === NODE_SIGN_DIGNITY[lord].exalted : state() === "exalted";
    case "own-sign":
      return isNode ? sign === NODE_SIGN_DIGNITY[lord].own : state() === "own";
    case "mulatrikona":
      return isNode ? NODE_SIGN_DIGNITY[lord].mulatrikona.includes(sign) : state() === "mulatrikona";
    case "debilitated":
      return isNode ? sign === NODE_SIGN_DIGNITY[lord].debilitated : state() === "debilitated";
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
      return joined.some((b) => isMalefic(b, facts));
    case "with-benefics":
      return joined.some((b) => isBenefic(b, facts));
    case "aspected-by-malefics":
      return aspecting.some((b) => isMalefic(b, facts));
    case "aspected-by-benefics":
      return aspecting.some((b) => isBenefic(b, facts));
    case "not-aspected-by-benefics":
      return !aspecting.some((b) => isBenefic(b, facts));
    case "lord-of":
      // A node rules the house of its own sign (Rahu Aquarius, Ketu Scorpio), as co-lord with Saturn or Mars.
      return isNode ? houses.includes(houseFrom(lagna, NODE_SIGN_DIGNITY[lord].own)) : rulesHouses(lord, lagna).some((h) => houses.includes(h));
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
      return isNode ? false : isYogakaraka(lord, lagna);
    case "from-maha":
      return maha === undefined ? null : houses.includes(houseFrom(facts.signs[maha], sign));
    case "well-placed-from-maha":
      return maha === undefined ? null : [1, 4, 5, 7, 9, 10, 11].includes(houseFrom(facts.signs[maha], sign));
    case "benefics-from-maha": {
      if (maha === undefined) return null;
      const ref = facts.signs[maha];
      return others(maha).some((b) => isBenefic(b, facts) && houses.includes(houseFrom(ref, facts.signs[b])));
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
      return isNode ? false : joined.some((b) => !isNodeBody(b) && getNaturalRelationship(lord, b) === "friend");
    case "with-debilitated":
      return joined.some((b) => signState(b, facts) === "debilitated");
    case "own-navamsa":
      return ownsSign(lord, navamsaSign(lord, facts));
    case "own-varga":
      return OWN_VARGA_DIVISIONS.some((n) => ownsSign(lord, navamsaSign(lord, facts, n)));
    case "exalted-navamsa": {
      const n = navamsaSign(lord, facts);
      return isNode ? n === NODE_SIGN_DIGNITY[lord].exalted : isExaltationSign(lord, n);
    }
    case "debilitated-navamsa": {
      const n = navamsaSign(lord, facts);
      return isNode ? n === NODE_SIGN_DIGNITY[lord].debilitated : isDebilitationSign(lord, n);
    }
    case "friend-navamsa": {
      const ruler = SIGN_LORDS[navamsaSign(lord, facts)];
      return isNode || ruler === lord ? false : getNaturalRelationship(lord, ruler) === "friend";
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
      return r === null ? null : r < 1;
    }
    case "maha-strong":
    case "maha-weak": {
      if (maha === undefined) return null;
      const r = strength(maha, facts, extras);
      return r === null ? null : condition.id === "maha-strong" ? r >= 1 : r < 1;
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

function readText(text: DashaText, context: EvalContext): Omit<DashaTextReading, "lord" | "maha" | "note" | "relationship"> {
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
    maha: { lord: maha, ...readText(mahaText, { facts, lord: maha, extras }) },
    method: DASHA_TEXT_METHOD,
  };
  if (antar !== undefined) {
    const pair = getAntardashaText(maha, antar);
    reading.antar = {
      lord: antar,
      maha,
      ...readText(pair, { facts, lord: antar, maha, extras }),
      ...(pair.note ? { note: pair.note } : {}),
      relationship: getDashaPairChartRelationship(facts, maha, antar),
    };
  }
  return reading;
}
