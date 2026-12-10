/**
 * Distinctive dasha effects (BPHS ch. 48): what the dasha of the lord of each bhava brings, and the
 * rules that turn a lord's period good or bad by its relation to the other bhava lords. Pure: reads
 * the rasi facts of a chart. Texts in our own words; the per-lord lines are BPHS 48.2-7, the rules
 * 48.9-20 and the strength rule of the Khemaraj recension (its verse 92 of the maha chapter).
 */

import data from "./bhava-lord-dasha-texts.json";
import { READOUT_BODIES, getHousePlacement, type DashaLordFacts, type HousePlacement, type ReadoutBody } from "./dasha-lord";
import { getSputaDrishti } from "./drishti";
import { SIGN_LORDS, getCompoundRelationship, getDegreeDignity, getNaturalRelationship, type Graha } from "./relationships";

export interface BhavaLordString {
  en: string;
  pt: string;
}

export interface BhavaLordText {
  verses: string;
  tone: "favorable" | "unfavorable" | "mixed";
  text: BhavaLordString;
  /** The other recension's reading, where it differs in substance. */
  variant?: BhavaLordString;
  /** How the period tends to unfold. */
  note?: BhavaLordString;
}

export type BhavaLordRuleId =
  | "strong-lord"
  | "weak-lord"
  | "tenth-with-fifth-lord"
  | "tenth-with-ninth-lord"
  | "with-fifth-lord"
  | "with-ninth-lord"
  | "ninth-with-fourth-lord"
  | "tenth-in-fifth"
  | "trine-lord-in-angle"
  | "angle-lord-in-trine"
  | "dusthana-lord-with-trine-lord"
  | "with-placed-lords"
  | "exchange-first-ninth"
  | "exchange-first-tenth"
  | "in-or-with-3-6-11"
  | "in-or-with-maraka-or-8"
  | "ninth-with-fifth-lord"
  | "fifth-with-tenth-lord"
  | "exchange-fourth-tenth"
  | "fourth-fifth-ninth-tenth-together"
  | "with-fourth-fifth-ninth-tenth"
  | "tenth-in-fourth"
  | "with-lords-in-fourth"
  | "fifth-in-tenth"
  | "ninth-in-tenth"
  | "sixth-seventh-lord-in-tenth"
  | "with-sixth-seventh-lord-in-tenth"
  | "with-second-seventh-lord-in-fourth"
  | "fourth-with-tenth-lord"
  | "tenth-with-fourth-lord"
  | "fifth-in-lagna";

export interface BhavaLordRule {
  verses: string;
  tone: "favorable" | "unfavorable";
  /** The text says "very" (ati-, parama-) or "surely". */
  very?: boolean;
  /** A rule only the Khemaraj recension has (verses of its maha chapter, "K"). */
  recension?: "khemaraj";
  /** Printed only in the Khemaraj prints, not in the shorter Ganesh Datta text of that recension. */
  printsOnly?: boolean;
  /** The reading needs a one-letter emendation of the printed text. */
  emended?: boolean;
  /** Rules of the other recension that can hold at the same time and pull the other way; both stand. */
  counter?: BhavaLordRuleId[];
  note?: BhavaLordString;
  text: BhavaLordString;
}

const DATA = data as unknown as {
  chapter: number;
  lords: Record<string, BhavaLordText>;
  rules: Record<BhavaLordRuleId, BhavaLordRule>;
};

export const BHAVA_LORD_DASHA_METHOD = Object.freeze({
  source:
    "BPHS ch. 48 (Santhanam's numbering; the Sanskrit of 48.1-20 checked against the Khemaraj recension, which has these lines inside the maha chapter): 48.2-7 the dasha of the lord of each bhava, 48.8 the placement as the period opens (read by the dasha-start readout), 48.9-20 the relations that make a lord's period good or bad. The strength rule (a strong lord gives its houses' results in full, one in an enemy's sign or debilitation the adverse side) is the Khemaraj recension's, and so are the rules marked `recension: \"khemaraj\"` (its maha chapter, K 94-108: the 9th lord with the 5th lord, the 5th with the 10th, the 4th/10th exchange, the lords of the 4th, 5th, 9th and 10th together, the 10th lord in the 4th and the planets it and the 5th lord reach there, the 5th and 9th lords in the 10th, and two rules on a single lord of the 6th and 7th in the 10th or of the 2nd and 7th in the 4th, `printsOnly`). It also gives the 4th and 10th lords joined (good in either lord's period; the 10th lord's form reads a one-letter emendation, `emended`) and the 5th lord in the 1st. They are listed by default (`khemaraj: false` leaves them out). Where one of them meets a rule of the other recension that pulls the other way (`counter`: the 2nd/7th and 3rd/6th/11th rules) both are listed: the recensions never rank the two, and the dasha texts themselves let a good period and the 2nd/7th lords' harm stand together. The recension's sign-dasha verse (a lord in or aspecting its own sign) belongs to the sign dashas and is not read here. `variant` gives that recension's reading of a lord's line where it differs in substance. Texts in our own words.",
  lords:
    "A lord's houses are the signs it rules counted from the lagna (whole signs). Rahu and Ketu rule nothing: by default they give the results of the houses their sign lord rules (`nodeDignity: \"sign-lord\"`); with `\"bphs\"` Rahu stands for Aquarius and Ketu for Scorpio, which BPHS gives them as co-lords.",
  rules:
    "Joined is the same sign; the joined planet must be another graha. Trine lords are the lords of the 5th and 9th, angle lords those of the 4th, 7th and 10th (the lagna lord has its own rules: the exchanges with the 9th and 10th lords). The angles are the 1st, 4th, 7th and 10th, the trines the 1st, 5th and 9th. 48.15: joined with, or aspected (sputa drishti of 40 virupas or more) by, a trine lord standing in an angle or an angle lord standing in a trine. 48.18: standing in the 3rd, 6th or 11th, or joined with their lords, is adverse even for a natural benefic. 48.19-20: standing in the 2nd, 7th or 8th, or joined with the lords of the 2nd or 7th, is unfavourable. Every rule that holds is listed: none is netted against another.",
  grade:
    "Dignity against house: a good dignity (exalted, mulatrikona, own or a friend's sign) in a good house (an angle or trine) is the best case, a poor dignity (an enemy's sign or debilitation) in a bad house (the 3rd, 6th, 8th, 11th or 12th) the worst, and a good dignity in a bad house or a poor dignity in a good house still works out; a good lord needs strength to give its good results and a strong lord overcomes its bad ones.",
});

export interface BhavaLordLordship extends BhavaLordText {
  house: number;
}

export interface BhavaLordRuleReading extends BhavaLordRule {
  id: BhavaLordRuleId;
  /** The other grahas the rule involves (the lord joined or aspecting, the exchange partner). */
  with?: Graha[];
}

export interface BhavaLordReading {
  lord: ReadoutBody;
  /** Rahu and Ketu in "sign-lord" mode: the graha whose lordships and dignity they take. */
  via?: Graha;
  /** Whole-sign house the lord occupies. */
  placement: HousePlacement;
  dignity: string;
  grade: "best" | "good-dignity-bad-house" | "good-house-poor-dignity" | "worst" | "middling";
  /** The houses the lord rules, each with its BPHS 48.2-7 text. */
  lordships: BhavaLordLordship[];
  /** The ch. 48 rules that hold for this lord. */
  rules: BhavaLordRuleReading[];
}

export interface BhavaLordReadOptions {
  nodeDignity?: "sign-lord" | "bphs";
  relationships?: "natural" | "compound";
  /** Also list the rules only the Khemaraj recension has. Default true. */
  khemaraj?: boolean;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const houseFrom = (from: number, sign: number) => mod12(sign - from) + 1;
const ANGLES = [1, 4, 7, 10];
const TRINES = [1, 5, 9];
const GOOD_DIGNITY = ["exalted", "mulatrikona", "own", "great-friend", "friend"];
const POOR_DIGNITY = ["enemy", "great-enemy", "debilitated"];
const NODE_OWN_SIGN = { rahu: 10, ketu: 7 } as const;
const GRAHA_LIST: readonly Graha[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];

/** The text of the dasha of the lord of `house` (BPHS 48.2-7). */
export function getBhavaLordText(house: number): BhavaLordText {
  const entry = DATA.lords[String(house)];
  if (!entry) throw new RangeError(`No bhava ${house}: use 1 to 12.`);
  return entry;
}

/** Every ch. 48 rule text, by id. */
export function listBhavaLordRules(): (BhavaLordRule & { id: BhavaLordRuleId })[] {
  return (Object.keys(DATA.rules) as BhavaLordRuleId[]).map((id) => ({ id, ...DATA.rules[id] }));
}

function dignityOf(planet: Graha, facts: DashaLordFacts, relationships: "natural" | "compound"): string {
  const sign = facts.signs[planet];
  const special = getDegreeDignity(planet, sign * 30 + facts.degrees[planet]);
  if (special) return special;
  const lord = SIGN_LORDS[sign];
  if (lord === planet) return "own";
  if (relationships === "compound") {
    const temporal = facts.rasiSigns ?? (Object.fromEntries(GRAHA_LIST.map((g) => [g, facts.signs[g]])) as Record<Graha, number>);
    return getCompoundRelationship(planet, lord, temporal);
  }
  return getNaturalRelationship(planet, lord);
}

/** The ch. 48 reading of one dasha lord: its lordships' texts, its grade and the rules that hold. */
export function readBhavaLordDasha(facts: DashaLordFacts, lord: ReadoutBody, options: BhavaLordReadOptions = {}): BhavaLordReading {
  if (!READOUT_BODIES.includes(lord)) throw new Error(`Unknown dasha lord: ${lord}`);
  const relationships = options.relationships ?? "natural";
  const nodeMode = options.nodeDignity ?? "sign-lord";
  const lagna = facts.signs.lagna;
  const sign = facts.signs[lord];
  const house = houseFrom(lagna, sign);
  const isNode = lord === "rahu" || lord === "ketu";
  const via = isNode ? SIGN_LORDS[sign] : undefined;
  const self: Graha = via ?? (lord as Graha);
  const lordOf = (h: number) => SIGN_LORDS[mod12(lagna + h - 1)];
  const houseOf = (g: ReadoutBody) => houseFrom(lagna, facts.signs[g]);
  const rules = (g: Graha) => Array.from({ length: 12 }, (_, i) => i + 1).filter((h) => lordOf(h) === g);
  const ruled = isNode && nodeMode === "bphs" ? [houseFrom(lagna, NODE_OWN_SIGN[lord as "rahu" | "ketu"])] : rules(self);
  const dignity = dignityOf(self, facts, relationships);

  const goodDignity = GOOD_DIGNITY.includes(dignity);
  const poorDignity = POOR_DIGNITY.includes(dignity);
  const goodHouse = ANGLES.includes(house) || TRINES.includes(house);
  const badHouse = [3, 6, 8, 11, 12].includes(house);
  const grade = goodDignity && goodHouse ? "best" : poorDignity && badHouse ? "worst" : goodDignity && badHouse ? "good-dignity-bad-house" : poorDignity && goodHouse ? "good-house-poor-dignity" : "middling";

  const joinedGrahas = GRAHA_LIST.filter((g) => g !== lord && facts.signs[g] === sign);
  const joinedLordOf = (...hs: number[]) => joinedGrahas.filter((g) => hs.some((h) => lordOf(h) === g) && (isNode || g !== lord));
  const rulesAny = (...hs: number[]) => hs.some((h) => ruled.includes(h));
  const trineLords = [...new Set([5, 9].map(lordOf))];
  const angleLords = [...new Set([4, 7, 10].map(lordOf))];
  const placedLords = GRAHA_LIST.filter(
    (g) => (trineLords.includes(g) && ANGLES.includes(houseOf(g))) || (angleLords.includes(g) && TRINES.includes(houseOf(g)))
  );
  const lon = (b: ReadoutBody) => facts.signs[b] * 30 + facts.degrees[b];

  const out: BhavaLordRuleReading[] = [];
  const add = (id: BhavaLordRuleId, withGrahas?: Graha[]) =>
    out.push({ id, ...DATA.rules[id], ...(withGrahas && withGrahas.length > 0 ? { with: withGrahas } : {}) });

  if (goodDignity) add("strong-lord");
  if (poorDignity) add("weak-lord");
  if (rulesAny(10)) {
    const w5 = joinedLordOf(5);
    if (w5.length) add("tenth-with-fifth-lord", w5);
    const w9 = joinedLordOf(9);
    if (w9.length) add("tenth-with-ninth-lord", w9);
    if (house === 5) add("tenth-in-fifth");
  } else {
    const w5 = joinedLordOf(5);
    if (w5.length) add("with-fifth-lord", w5);
    const w9 = joinedLordOf(9);
    if (w9.length) add("with-ninth-lord", w9);
  }
  if (rulesAny(9)) {
    const w4 = joinedLordOf(4);
    if (w4.length) add("ninth-with-fourth-lord", w4);
  }
  if (!isNode && rulesAny(5, 9) && ANGLES.includes(house)) add("trine-lord-in-angle");
  if (!isNode && rulesAny(4, 7, 10) && TRINES.includes(house)) add("angle-lord-in-trine");
  if (rulesAny(6, 8, 12)) {
    const wt = joinedLordOf(5, 9);
    if (wt.length) add("dusthana-lord-with-trine-lord", wt);
  }
  const helpers = placedLords.filter(
    (g) => g !== lord && (facts.signs[g] === sign || getSputaDrishti(lon(g), lon(lord), g).value >= 40)
  );
  if (helpers.length) add("with-placed-lords", helpers);
  if (!isNode) {
    const l1 = lordOf(1);
    for (const [other, id] of [[9, "exchange-first-ninth"], [10, "exchange-first-tenth"]] as const) {
      const lo = lordOf(other);
      if (l1 !== lo && (lord === l1 || lord === lo) && houseOf(l1) === other && houseOf(lo) === 1) add(id, [lord === l1 ? lo : l1]);
    }
  }
  const w3611 = joinedLordOf(3, 6, 11);
  if ([3, 6, 11].includes(house) || w3611.length) add("in-or-with-3-6-11", w3611);
  const wMaraka = joinedLordOf(2, 7);
  if ([2, 7, 8].includes(house) || wMaraka.length) add("in-or-with-maraka-or-8", wMaraka);

  // Rules only the Khemaraj recension has.
  if (options.khemaraj !== false) {
    const rulerOfBoth = (a: number, b: number) => (lordOf(a) === lordOf(b) ? lordOf(a) : undefined);
    if (rulesAny(9)) {
      const w5 = joinedLordOf(5);
      if (w5.length) add("ninth-with-fifth-lord", w5);
    }
    if (rulesAny(5)) {
      const w10 = joinedLordOf(10);
      if (w10.length) add("fifth-with-tenth-lord", w10);
    }
    if (!isNode && (lord === lordOf(4) || lord === lordOf(10)) && lordOf(4) !== lordOf(10) && houseOf(lordOf(4)) === 10 && houseOf(lordOf(10)) === 4) {
      add("exchange-fourth-tenth", [lord === lordOf(4) ? lordOf(10) : lordOf(4)]);
    }
    const four = [...new Set([4, 5, 9, 10].map(lordOf))];
    if (four.length > 1 && four.every((g) => facts.signs[g] === facts.signs[four[0]])) {
      if (!isNode && four.includes(lord as Graha)) add("fourth-fifth-ninth-tenth-together", four.filter((g) => g !== lord));
      else if (facts.signs[lord] === facts.signs[four[0]]) add("with-fourth-fifth-ninth-tenth", four);
    }
    if (!isNode && rulesAny(10) && house === 4) add("tenth-in-fourth");
    const inFourth = [...new Set([5, 10].map(lordOf))].filter((g) => houseOf(g) === 4 && g !== lord);
    const reaching = inFourth.filter((g) => facts.signs[g] === sign || getSputaDrishti(lon(g), lon(lord), g).value >= 40);
    if (reaching.length) add("with-lords-in-fourth", reaching);
    if (!isNode && rulesAny(5) && house === 10) add("fifth-in-tenth");
    if (!isNode && rulesAny(9) && house === 10) add("ninth-in-tenth");
    const sixSeven = rulerOfBoth(6, 7);
    if (sixSeven && houseOf(sixSeven) === 10) {
      if (!isNode && lord === sixSeven) add("sixth-seventh-lord-in-tenth");
      else if (facts.signs[lord] === facts.signs[sixSeven]) add("with-sixth-seventh-lord-in-tenth", [sixSeven]);
    }
    if (!isNode && rulesAny(4)) {
      const w10 = joinedLordOf(10);
      if (w10.length) add("fourth-with-tenth-lord", w10);
    }
    if (!isNode && rulesAny(10)) {
      const w4 = joinedLordOf(4);
      if (w4.length) add("tenth-with-fourth-lord", w4);
    }
    if (!isNode && rulesAny(5) && house === 1) add("fifth-in-lagna");
    const twoSeven = rulerOfBoth(2, 7);
    if (twoSeven && twoSeven !== lord && houseOf(twoSeven) === 4 && facts.signs[lord] === facts.signs[twoSeven]) {
      add("with-second-seventh-lord-in-fourth", [twoSeven]);
    }
  }

  return {
    lord,
    ...(via ? { via } : {}),
    placement: getHousePlacement(house),
    dignity,
    grade,
    lordships: ruled.map((h) => ({ house: h, ...getBhavaLordText(h) })),
    rules: out,
  };
}
