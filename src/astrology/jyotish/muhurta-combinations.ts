import { TimelineError } from "../firdaria";
import { WEEKDAY_RULERS, type PlanetaryHourRuler } from "../planetary-hours";
import { NAKSHATRA_IDS, type NakshatraId } from "./nakshatra";
import { isSarvarthaSiddhi } from "./panchanga";

export const MUHURTA_RULES_METHOD = Object.freeze({
  source: "Ernst Wilhelm, Classical Muhurta (2003), chapters 4 and 7–9",
  combinationRules: "Chapter 9 prose, pp. 75–82. Where the summary tables disagree, the prose controls.",
  rikta: "Tithis 4, 9 and 14 of each paksha, from chapter 4 p. 25. The parenthesis on p. 78 lists 15 in place of 14.",
  interpretation: "Electional matches. Resolving competing factors requires the activity, Tara and the condition of the relevant lords.",
  strengthOrder: ["vara-tithi-nakshatra", "vara-nakshatra", "vara-tithi", "tithi-nakshatra"],
} as const);

const TITHI_CLASSES = ["nanda", "bhadra", "jaya", "rikta", "purna"] as const;
type TithiClass = (typeof TITHI_CLASSES)[number];
export type MuhurtaCombinationKind = "auspicious" | "inauspicious" | "mitigating" | "repetition";
type Factors = (typeof MUHURTA_RULES_METHOD.strengthOrder)[number];

interface CombinationInput {
  varaRuler: PlanetaryHourRuler;
  /** 1–30 across the lunar month; 16 is the first tithi of Krishna Paksha. */
  tithiNumber: number;
  moonNakshatra: NakshatraId;
}

interface RuleInput {
  weekday: number;
  pakshaNumber: number;
  tithiNumber: number;
  tithiClass: TithiClass;
  nakshatra: number;
  nakshatraId: NakshatraId;
}
type Match = (input: RuleInput) => boolean;
type WeekRows = readonly (readonly number[])[];
type TripleRows = readonly (readonly [readonly number[], readonly number[]])[];

const varaTithi = (rows: WeekRows): Match => ({ weekday, pakshaNumber }) => rows[weekday].includes(pakshaNumber);
const varaNakshatra = (rows: WeekRows): Match => ({ weekday, nakshatra }) => rows[weekday].includes(nakshatra);
const tithiNakshatra = (rows: Partial<Record<number, readonly number[]>>): Match =>
  ({ pakshaNumber, nakshatra }) => rows[pakshaNumber]?.includes(nakshatra) ?? false;
const triple = (rows: TripleRows): Match => ({ weekday, pakshaNumber, nakshatra }) => {
  const [tithis, nakshatras] = rows[weekday];
  return tithis.includes(pakshaNumber) && nakshatras.includes(nakshatra);
};

interface Rule {
  id: string;
  name: string;
  kind: MuhurtaCombinationKind;
  factors: Factors;
  description: { en: string; pt: string };
  matches: Match;
}
const rule = (id: string, name: string, kind: MuhurtaCombinationKind, factors: Factors, en: string, pt: string, matches: Match): Rule =>
  ({ id, name, kind, factors, description: { en, pt }, matches });

const NANDA = [1, 6, 11], BHADRA = [2, 7, 12], JAYA = [3, 8, 13], RIKTA = [4, 9, 14], PURNA = [5, 10, 15];
const NANDA_OR_BHADRA = [...NANDA, ...BHADRA];
const repeatOn = (nakshatras: readonly number[]): Match =>
  ({ weekday, tithiClass, nakshatra }) => [0, 2, 6].includes(weekday) && tithiClass === "bhadra" && nakshatras.includes(nakshatra);

// Weekday rows are Sunday–Saturday. Nakshatra numbers are 1–27 starting with Ashwini.
const RULES = [
  rule(
    "siddha-vara-tithi", "Siddha", "auspicious", "vara-tithi",
    "Supports accomplishment.",
    "Favorece a realização.",
    varaTithi([[], [], JAYA, BHADRA, PURNA, NANDA, RIKTA]),
  ),
  rule(
    "amrita-vara-tithi", "Amrita", "auspicious", "vara-tithi",
    "Supports the longevity of an undertaking.",
    "Favorece a longevidade da iniciativa.",
    varaTithi([NANDA, BHADRA, NANDA, JAYA, RIKTA, BHADRA, PURNA]),
  ),
  rule(
    "krakacha", "Krakacha", "inauspicious", "vara-tithi",
    "A severe adverse combination for beginnings.",
    "Uma combinação adversa grave para começos.",
    ({ weekday, pakshaNumber }) => pakshaNumber === 12 - weekday,
  ),
  rule(
    "dagdha-vara-tithi", "Dagdha", "inauspicious", "vara-tithi",
    "The burning combination for this weekday and tithi.",
    "A combinação de queima para este Vara e tithi.",
    varaTithi([[12], [11], [5], [2,3], [6], [8], [9]]),
  ),
  rule(
    "hutasana", "Hutasana", "inauspicious", "vara-tithi",
    "A fire-related adverse combination for beginnings.",
    "Uma combinação adversa ligada ao fogo para começos.",
    varaTithi([[12], [6], [7], [8], [9], [10], [11]]),
  ),
  rule(
    "visha-vara-tithi", "Visha", "inauspicious", "vara-tithi",
    "A poison-named adverse combination.",
    "Uma combinação adversa cujo nome remete a veneno.",
    varaTithi([[4], [6], [7], [2], [8], [9], [7]]),
  ),
  rule(
    "samvartaka", "Samvartaka", "inauspicious", "vara-tithi",
    "A severe dissolution combination for undertakings begun then.",
    "Uma combinação grave de dissolução para iniciativas começadas nesse momento.",
    varaTithi([[7], [], [], [1], [], [], []]),
  ),
  rule(
    "asubha", "Asubha", "inauspicious", "tithi-nakshatra",
    "Unfavorable for beneficial activities.",
    "Desfavorável para atividades benéficas.",
    tithiNakshatra({1:[21],2:[17],3:[12,21,26],5:[10],6:[4],7:[13,19],8:[25],9:[3],11:[4],12:[9],13:[14,15]}),
  ),
  rule(
    "poor-luck-ten-months", "Poor Luck in Ten Months", "inauspicious", "tithi-nakshatra",
    "Wilhelm associates this combination with delayed adverse effects about ten months after a start.",
    "Wilhelm associa esta combinação a efeitos adversos tardios, cerca de dez meses após o início.",
    tithiNakshatra({2:[17],3:[12,21,26],5:[10,13],8:[4],13:[14,15]}),
  ),
  rule(
    "sarvartha-siddhi", "Sarvartha Siddhi", "auspicious", "vara-nakshatra",
    "Supports accomplishing the undertaking.",
    "Favorece a realização da iniciativa.",
    ({ weekday, nakshatraId }) => isSarvarthaSiddhi(weekday, nakshatraId),
  ),
  rule(
    "siddha-vara-nakshatra-first", "Siddha", "auspicious", "vara-nakshatra",
    "Supports accomplishment through the weekday and lunar mansion.",
    "Favorece a realização pela combinação entre Vara e nakshatra.",
    varaNakshatra([
      [12, 13, 19, 21, 22, 26, 27],
      [],
      [1, 12, 26, 27],
      [3, 11, 12, 17, 20, 21, 25],
      [],
      [12, 13, 14, 15, 17, 20, 21, 22, 23, 24, 25, 26],
      [],
    ]),
  ),
  rule(
    "siddha-vara-nakshatra-second", "Siddha", "auspicious", "vara-nakshatra",
    "A second weekday–nakshatra rule for accomplishment.",
    "Uma segunda regra de realização para Vara e nakshatra.",
    varaNakshatra([[19],[23],[26],[3],[7],[11],[15]]),
  ),
  rule(
    "amrita-vara-nakshatra", "Amrita", "auspicious", "vara-nakshatra",
    "Supports a lasting undertaking.",
    "Favorece uma iniciativa duradoura.",
    varaNakshatra([
      [],
      [4, 5, 7, 15, 22],
      [5, 7, 8, 9, 10, 11, 13, 14, 15],
      [6, 7, 8, 9, 10, 13, 14, 15, 16, 22],
      [1, 7, 8, 10, 15],
      [1, 2, 11, 27],
      [3, 4, 15, 24],
    ]),
  ),
  rule(
    "subha", "Subha", "auspicious", "vara-nakshatra",
    "Favorable for beginning beneficial activities.",
    "Favorece o início de atividades benéficas.",
    varaNakshatra([
      [],
      [],
      [],
      [4, 18, 24, 26],
      [2, 9, 16, 17, 18, 19, 20, 21, 22, 23],
      [],
      [1, 2, 5, 6, 8, 10, 12, 16, 17, 18, 19, 22, 23, 25, 26],
    ]),
  ),
  rule(
    "subha-madhyam", "Subha Madhyam", "auspicious", "vara-nakshatra",
    "Moderately favorable for beginnings.",
    "Moderadamente favorável para começos.",
    varaNakshatra([
      [2, 3, 4, 5, 6, 7, 9, 11, 14, 15, 20, 23, 24, 25],
      [],
      [2, 3, 4, 18, 19, 20, 22],
      [],
      [13, 14, 25, 26],
      [],
      [],
    ]),
  ),
  rule(
    "shobhana", "Shobhana", "auspicious", "vara-nakshatra",
    "A favorable weekday–nakshatra pairing.",
    "Uma combinação favorável de Vara e nakshatra.",
    varaNakshatra([[],[1,2,3,6,8,9,10,11,13,17,18,19,23,24,25,27],[],[],[],[],[]]),
  ),
  rule(
    "sri", "Sri", "auspicious", "vara-nakshatra",
    "Associated with prosperity and favor.",
    "Associada à prosperidade e ao favorecimento.",
    varaNakshatra([[],[],[],[],[],[2,3,5,6,7],[]]),
  ),
  rule(
    "dispels-difficulties", "Dispels Difficulties", "mitigating", "vara-nakshatra",
    "May alleviate obstacles. The book treats support for success as a separate consideration.",
    "Pode aliviar obstáculos. O livro avalia separadamente os fatores que sustentam o sucesso.",
    (input) => input.tithiClass !== "rikta" && dispelsDifficulties(input),
  ),
  rule(
    "dagdha-vara-nakshatra", "Dagdha", "inauspicious", "vara-nakshatra",
    "The burning combination for this weekday and nakshatra.",
    "A combinação de queima para este Vara e nakshatra.",
    varaNakshatra([[2],[14],[21],[23],[12],[18],[27]]),
  ),
  rule(
    "dagdha-jupiter", "Dagdha", "inauspicious", "vara-nakshatra",
    "A severe burning combination on Jupiter’s Vara.",
    "Uma combinação grave de queima no Vara de Júpiter.",
    varaNakshatra([[],[],[],[],[3,4,5,6,12,24],[],[]]),
  ),
  rule(
    "yamaghanta", "Yamaghanta", "inauspicious", "vara-nakshatra",
    "An adverse weekday–nakshatra pairing for beginnings.",
    "Uma combinação adversa de Vara e nakshatra para começos.",
    varaNakshatra([[10],[16],[6],[19],[3],[4],[13]]),
  ),
  rule(
    "utpata", "Utpata", "inauspicious", "vara-nakshatra",
    "Associated with disruption or uprooting in an undertaking.",
    "Associada à ruptura ou ao desenraizamento em uma iniciativa.",
    varaNakshatra([[16],[20],[23],[27],[4],[8],[12]]),
  ),
  rule(
    "mrityu-first", "Mrityu", "inauspicious", "vara-nakshatra",
    "An adverse pairing traditionally named for death.",
    "Uma combinação adversa cujo nome tradicional remete à morte.",
    varaNakshatra([[17],[21],[24],[1],[5],[9],[13]]),
  ),
  rule(
    "mrityu-second", "Mrityu", "inauspicious", "vara-nakshatra",
    "A second rule for this adverse electional pairing.",
    "Uma segunda regra para esta combinação eletiva adversa.",
    varaNakshatra([[16],[20],[23],[17],[5],[15,4],[22]]),
  ),
  rule(
    "kana", "Kana", "inauspicious", "vara-nakshatra",
    "The one-eyed weekday–nakshatra pairing.",
    "A combinação de um olho entre Vara e nakshatra.",
    varaNakshatra([[18],[22],[25],[2],[6],[10],[14]]),
  ),
  rule(
    "nasa", "Nasa", "inauspicious", "vara-nakshatra",
    "Associated with loss in electional timing.",
    "Associada à perda na escolha eletiva de horários.",
    varaNakshatra([
      [1, 10, 16, 17, 18],
      [3, 12, 14, 16, 20, 21, 26],
      [5, 6, 16, 21, 23, 24, 25],
      [1, 2, 19, 23, 27],
      [12],
      [4, 8, 9, 10, 16, 18],
      [27],
    ]),
  ),
  rule(
    "mrityu-saturn", "Mrityu", "inauspicious", "vara-nakshatra",
    "A further adverse pairing specific to Saturn’s Vara.",
    "Uma combinação adversa adicional específica do Vara de Saturno.",
    varaNakshatra([[],[],[],[],[],[],[7,9,11,13,14,20,21,27]]),
  ),
  rule(
    "suta", "Suta", "auspicious", "vara-tithi-nakshatra",
    "Favors prosperity when beginning an undertaking.",
    "Favorece a prosperidade ao iniciar uma atividade.",
    triple([
      [[5, 7], [8, 13, 19]],
      [[5, 7], [5, 15, 22]],
      [[5, 7], [1, 4, 12, 21, 25, 26]],
      [[5, 7], [1, 11, 20, 25]],
      [[13], [7, 20, 27]],
      [NANDA, [12, 15, 24]],
      [BHADRA, [4, 15, 23]],
    ]),
  ),
  rule(
    "siddha-triple", "Siddha", "auspicious", "vara-tithi-nakshatra",
    "Supports accomplishment through all three factors.",
    "Favorece a realização pela combinação dos três fatores.",
    triple([
      [[1, 4, 6, 7, 12], [8, 13, 12, 19, 21, 22, 26]],
      [BHADRA, [4, 5, 7, 14, 22, 23, 24, 25]],
      [NANDA_OR_BHADRA, [1, 5, 12, 14, 17, 19, 23, 25]],
      [[...BHADRA, ...JAYA], [4, 5, 6, 12, 17, 21]],
      [[4, 5, 7, 9, 13, 14], [1, 7, 8, 10, 15, 20, 25, 27]],
      [NANDA_OR_BHADRA, [1, 2, 6, 12, 14, 15, 20, 27]],
      [[...BHADRA, ...RIKTA], [4, 15, 16, 17, 23, 24]],
    ]),
  ),
  rule(
    "visha-triple", "Visha", "inauspicious", "vara-tithi-nakshatra",
    "A severe adverse combination across all three factors.",
    "Uma combinação adversa grave entre os três fatores.",
    (input) => input.weekday === 2 ? input.tithiNumber === 15 && input.nakshatra === 4 : vishaTriple(input),
  ),
  rule(
    "vinasa", "Vinasa", "inauspicious", "vara-tithi-nakshatra",
    "A destructive electional combination across all three factors.",
    "Uma combinação eletiva destrutiva entre os três fatores.",
    (input) => vinasa(input) || (input.weekday === 2 && input.tithiNumber === 15 && VINASA_MARS.includes(input.nakshatra)),
  ),
  rule(
    "tripushkara", "Tripushkara", "repetition", "vara-tithi-nakshatra",
    "Traditionally associated with repeating an action three times. Its suitability depends on whether repetition is wanted.",
    "Tradicionalmente associada a repetir uma ação três vezes. Sua adequação depende de desejar a repetição.",
    repeatOn([3,7,12,16,21,25]),
  ),
  rule(
    "dvipushkara", "Dvipushkara", "repetition", "vara-tithi-nakshatra",
    "Traditionally associated with repeating an action twice. Its suitability depends on whether repetition is wanted.",
    "Tradicionalmente associada a repetir uma ação duas vezes. Sua adequação depende de desejar a repetição.",
    repeatOn([5,14,23]),
  ),
];

const dispelsDifficulties = varaNakshatra([[2,12,19,21,22,27],[4,5,7,15,22],[1,4,12,13,17,26],[3,5,11,12,17,20,21,25],[1,7,8,10,15],[1,2,19,27],[3,4,15,24]]);
const vishaTriple = triple([[[5],[3]],[[2],[14]],[[],[]],[[7],[2]],[[13],[17]],[[6],[22]],[[8],[27]]]);
const VINASA_MARS = [6,7,20,21,22,23,24,18];
const vinasa = triple([[[3,4,8,9,13,14],[2,5,9,16,17,18,23]],[[6,7,11],[3,2,10,17,20,21,26]],[[1,2,7,8,10],VINASA_MARS],[[2,3,8,9],[1,2,8,9,10,19,23,25]],[[6,8,9,12,13],[3,4,5,6,12,17,16,24]],[[2,3,6,8,10,11],[4,7,10,16,17,18,22,23]],[[3,7,9,11],[2,7,8,11,12,13,20,22,21]]]);

const SARVARTHA_RESTRICTED_PAIRS: Partial<Record<number, number>> = { 2: 1, 4: 8, 6: 4 };

/** Chapter 9 rule matches for already-computed factors. Multiple rules can share a yoga name. */
export function evaluateMuhurtaCombinations({ varaRuler, tithiNumber, moonNakshatra }: CombinationInput) {
  const weekday = WEEKDAY_RULERS.indexOf(varaRuler);
  const nakshatra = NAKSHATRA_IDS.indexOf(moonNakshatra) + 1;
  if (weekday < 0 || !nakshatra || !Number.isInteger(tithiNumber) || tithiNumber < 1 || tithiNumber > 30) {
    throw new TimelineError("INVALID_INPUT", "A Vara ruler, canonical Moon nakshatra and tithi number from 1 to 30 are required.");
  }
  const pakshaNumber = (tithiNumber - 1) % 15 + 1;
  const tithiClass = muhurtaTithiClass(pakshaNumber);
  const input = { weekday, tithiNumber, pakshaNumber, tithiClass, nakshatra, nakshatraId: moonNakshatra };
  return RULES.filter(({ matches }) => matches(input)).map(({ matches: _, ...match }) => ({
    ...match,
    activityExclusions: match.id === "sarvartha-siddhi" && SARVARTHA_RESTRICTED_PAIRS[weekday] === nakshatra
      ? ["marriage", "travel", "entering-new-home"] as const : [],
  }));
}

export function muhurtaTithiClass(pakshaNumber: number): TithiClass {
  return TITHI_CLASSES[(pakshaNumber - 1) % 5];
}
