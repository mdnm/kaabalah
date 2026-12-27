/**
 * Dasha-lord readout: what a dasha lord carries into its period and how able it is to deliver it.
 * Pure: takes the chart's signs and degrees, the bhava cusps, the chara karakas and the
 * prime-vertical facts (combustion and planetary war) gathered by `getDashaLordReadouts` in
 * `dasha-lord-chart.ts`.
 *
 * The readout reports facts and rule ids, not prose: the agenda (houses the lord stands for), the
 * house it occupies and its quality, the welfare of every rasi and bhava it rules (its own influence,
 * the Subha influences and the separating ones) and the conditions that let a bhava be kept or lost
 * (Jagradadi, Baladi, Nashta, Piidita, joined lords, the 10th house). A lower level lord is also read
 * from its upper lord: its house from the upper lord, the houses it rules counted from there, and
 * the influence each lord casts on the other.
 */

import { getRasiDrishti } from "./jaimini";
import { getSputaDrishti, hasGrahaDrishti } from "./drishti";
import type { NashtaFact, PlanetaryWar, PrimeVerticalConditions } from "./prime-vertical";
import { getBaladiAvastha, BALADI_RESULTS, type BaladiState, type JagradadiState } from "./avasthas";
import { evaluateNeechaBhanga } from "./neecha-bhanga";
import { GRAHAS, SIGN_LORDS, getCompoundRelationship, getDegreeDignity, getDignity, getNaturalRelationship, isNaturalBenefic, type Graha } from "./relationships";

export type ReadoutBody = Graha | "rahu" | "ketu";
export const READOUT_BODIES: readonly ReadoutBody[] = Object.freeze([...GRAHAS, "rahu", "ketu"]);

const mod12 = (n: number) => ((n % 12) + 12) % 12;
/** House of `sign` counted from `from` (the reference sign is house 1). */
const houseFrom = (from: number, sign: number) => mod12(sign - from) + 1;
const HOUSES = Array.from({ length: 12 }, (_, i) => i + 1);

// ---------------------------------------------------------------------------
// Method
// ---------------------------------------------------------------------------

/**
 * Natural (naisargika) karakas of the bhavas, from the Jaimini Upadesa Sutras view of the karakas and
 * the commonly used bhava karakas: the planet produces that bhava's matter. The 8th and 12th have
 * none in the rasi.
 */
export const NATURAL_KARAKAS: Readonly<Record<number, readonly Graha[]>> = Object.freeze({
  1: ["sun", "moon"],
  2: ["moon"],
  3: ["mars"],
  4: ["mercury", "venus", "moon", "mars"],
  5: ["jupiter"],
  6: ["saturn", "mars"],
  7: ["jupiter", "venus"],
  8: ["saturn"],
  9: ["venus"],
  10: ["saturn", "sun"],
  11: ["jupiter"],
});

export type CharaKarakaRole = "AK" | "AmK" | "BK" | "MK" | "PuK" | "PiK" | "GK" | "DK";

/** The bhava each chara karaka stands for: self, wealth, siblings, mother, children, father, the 8th's disruptions, partner. */
export const CHARA_KARAKA_BHAVAS: Readonly<Record<CharaKarakaRole, number>> = Object.freeze({
  AK: 1, AmK: 2, BK: 3, MK: 4, PuK: 5, PiK: 10, GK: 8, DK: 7,
});

export type InfluenceKind = "manifesting" | "separating" | "growth" | "inner-growth" | "stress";

/** Angles and trines are smooth; `effort` (2, 3, 11) is extra work, neither hard nor smooth; `dusthana` (6, 8, 12) is challenging. */
export type HouseQuality = "angle" | "trine" | "effort" | "dusthana";

/** Share of a planet's benefit by dignity (the Vimshopaka grades: 20, 18, 15, 10, 7, 5 and 0 of 20). */
export const DIGNITY_SHARE: Readonly<Record<ReadoutDignity, number>> = Object.freeze({
  exalted: 1, mulatrikona: 1, own: 1, "great-friend": 0.9, friend: 0.75, neutral: 0.5, enemy: 0.35, "great-enemy": 0.25, debilitated: 0,
});

/** Base weight of a Subha influence: Mercury and Jupiter full, the waxing Moon and Venus a quarter. */
export const SUBHA_WEIGHTS: Readonly<Record<"mercury" | "jupiter" | "moon" | "venus", number>> = Object.freeze({
  mercury: 1, jupiter: 1, moon: 0.25, venus: 0.25,
});

export const DASHA_LORD_METHOD = Object.freeze({
  karakaScheme:
    "Seven chara karakas by default (Sun to Saturn ranked by degree in the rasi sign: AK, AmK, BK, MK and PuK together, PiK, GK, DK). With eight factors the lagna is the eighth, ranked by its degree like the planets (AK, AmK, BK, MK, PiK, PuK, GK, DK); a role it holds is counted from the lagna.",
  agenda:
    "A lord stands for: the houses it rules by sign from the lagna and the bhavas whose cusp falls in a sign it rules, with their bhavat bhavam (the lord of the Nth from the Nth also carries the Nth); the bhavas it produces as a natural karaka (1 Sun and Moon, 2 Moon, 3 Mars, 4 Mercury, Venus, the Moon and Mars, 5 Jupiter, 6 Saturn and Mars, 7 Jupiter and Venus, 8 Saturn, 9 Venus, 10 Saturn and the Sun, 11 Jupiter) and as a chara karaka (AK 1, AmK 2, BK 3, MK 4, PuK 5, PiK 10, GK 8, DK 7; with seven karakas the PuK is the MK); the houses counted from those karakas as full signs (the lord of the Nth, and of its bhavat bhavam, from a karaka of the Nth); what the bodies in its signs stand for (as their dispositor, one step); and the rasis it joins or aspects. Rahu and Ketu rule no sign: each carries the bhava whose cusp falls in its sign, the rasi it occupies and what the bodies joined with it stand for.",
  influence:
    "Jupiter and Mercury manifest what they join or aspect; the Sun, Saturn and Rahu separate it (it declines while they pursue their own rasis), as does the 12th lord from a rasi; Venus and the waxing Moon add growth and fulfilment; the waning Moon gives inner growth through a lack of outer progress; Mars and Ketu bring stress.",
  aspects:
    "Concrete matters (the agenda, a rasi joined or aspected) use rasi drishti: movable signs aspect the fixed signs except the next one, fixed signs the movable signs except the previous one, dual signs the other dual signs; joined means the same sign. `aspects: \"graha\"` uses whole-sign graha drishti instead (Rahu and Ketu then cast none). Influence on a bhava cusp is the exact graha drishti (sputa drishti, 0 to 60 virupas) from the rasi longitudes onto the cusp degree, carried into every varga.",
  houses:
    "Three groups of houses. Angles (1, 4, 7, 10) and trines (1, 5, 9) are smooth: a planet there meets the least resistance doing its work (`fortunate`). The 2nd, 3rd and 11th are houses of effort: not difficult, but not smooth either (the 3rd and 11th are the 8th from the 8th and the 12th from the 12th). The 6th, 8th and 12th are dusthanas, the challenging houses. The 10th lets a bhava lord deliver its bhava by itself.",
  welfare:
    "A rasi fares well when its lord joins or aspects it (as much as the lord's dignity allows; a debilitated lord is a low point), and when Subha planets join or aspect it: Mercury and Jupiter in full, the waxing Moon and Venus a quarter, each scaled by its dignity (exalted, mulatrikona or own 1, great friend 0.9, friend 0.75, neutral 0.5, enemy 0.35, great enemy 0.25, debilitated 0 and a low point). A bhava cusp is read the same way with the exact aspect in virupas (benefit = virupas / 60 x weight x share). The Sun, Saturn, Rahu and the 12th lord from the rasi joining or aspecting it are reported as separating. The lord being Yuva or Kumara, Jagrat, or in the 10th also keeps its rasis.",
  lost:
    "A rasi can be lost when its lord does not join or aspect it, is Nashta (combust), Piidita (beaten in planetary war), joined (same sign) with the lord of the 6th, 8th or 12th, Sushupti, Vriddha or Mrita. Joining the lord of the 3rd (more effort), the 11th (long-term focus) or the 2nd (more responsibility) is reported but does not by itself lose the rasi.",
  dignity:
    "Exaltation, mulatrikona, own sign and debilitation by the planet's sign and degree; the Moon is exalted only in 0-3 Taurus and debilitated only in 0-3 Scorpio, Mercury exalted only in 0-15 Virgo and debilitated only in 0-15 Pisces (their mulatrikona shares the exaltation sign; `PARTIAL_EXALTATION`). Otherwise the compound relationship to the sign lord, whose temporary part always comes from the rasi chart. Jagradadi reads the same dignity (natural relationships for the rest).",
  nashta:
    "Combustion (asta, setting) is measured by the difference between the setting of the planet and of the Sun, in degrees of oblique descension at the place of birth, not along the ecliptic (`COMBUSTION_METHOD`; `combustion: \"prime-vertical\"` measures it there instead), within the classical orbs: Moon 12, Mars 17, Mercury 14, Jupiter 11, Venus 10, Saturn 15. Retrograde Mercury and Venus, between the Sun and the Earth, are not Nashta.",
  piidita:
    "Planetary war: two of Mars, Mercury, Jupiter, Venus and Saturn within 1 degree on the prime vertical. Venus always wins; otherwise the usually dimmer planet (in the order Saturn, Mars, Mercury, Jupiter) wins while it is in fact the fainter one, and the more northern declination decides when it is not. `warWinner` north reads the declination alone; `warBrightness` (or `warWinner` brighter) lets the usually dimmer planet win when it is in fact the brighter one: plain magnitudes call it far more often than the rare case the sources describe. The loser is Piidita in every varga; the Shad Bala it loses (the difference of the two totals) and its strength left over the required show how badly.",
  jagradadi: "Jagrat in own sign or exaltation, Svapna in a natural friend's or neutral's sign, Sushupti in a natural enemy's sign or debilitation.",
  baladi: "Six-degree bands Bala, Kumara, Yuva, Vriddha, Mrita in odd signs, reversed in even signs (BPHS 45).",
  timing:
    "BPHS 47.3-4: a lord in the first drekkana of its sign gives its effects at the beginning of its period, in the second in the middle, in the third at the end; reversed when the lord is retrograde, and always reversed for Rahu and Ketu.",
  levels:
    "A lower level lord is also read from its upper lord: its house counted from the upper lord's sign, the houses it rules counted from there (with their bhavat bhavam), the influence each casts on the other, and whether either is a lord of the 6th, 8th or 12th joined with the other (a difficult time for the other's agenda). Agenda houses held by every level are the shared agenda; the core agenda (houses ruled by sign or cusp, produced as a karaka, or occupied; a node's cusp and rasi) gives the narrower shared set.",
  varga: "Signs, degrees and cusps come from the chosen varga (the rasi by default); combustion, planetary war and the exact aspects come from the rasi and hold in every varga.",
});

// ---------------------------------------------------------------------------
// Facts
// ---------------------------------------------------------------------------

export interface DashaLordFacts {
  /** Sign index 0..11 of every body and of the lagna, in the chart read (rasi or a varga). */
  signs: Readonly<Record<ReadoutBody | "lagna", number>>;
  /** Degree inside the sign, [0, 30), for Baladi, dignity and the drekkana. */
  degrees: Readonly<Record<ReadoutBody, number>>;
  /** Signs of the grahas in the rasi chart, for the temporary relationships. Default: `signs`. */
  rasiSigns?: Readonly<Record<Graha, number>>;
  /** Sign index of each bhava cusp in the chart read, house 1 first. Omit to leave the cusp agenda out. */
  cuspSigns?: readonly number[];
  /** Rasi longitudes of the grahas and of the bhava cusps (house 1 first), for the exact aspects on the cusps. */
  rasiLongitudes?: Readonly<Record<Graha, number>>;
  cuspLongitudes?: readonly number[];
  /**
   * Chara karakas by role. With seven karakas give the MK and leave the PuK out (it is the MK). In the
   * eight-factor scheme the lagna is the eighth factor and can hold a role: houses are then counted
   * from the lagna for that role.
   */
  charaKarakas?: Readonly<Partial<Record<CharaKarakaRole, Graha | "lagna">>>;
  moonWaxing: boolean;
  retrograde: Readonly<Record<Graha, boolean>>;
  /** Combustion and prime-vertical war. Omit when not computed: Nashta and Piidita are then null. */
  primeVertical?: PrimeVerticalConditions;
}

export interface DashaLordOptions {
  /** Sign aspects ("rasi", default) or whole-sign graha drishti ("graha") for the concrete matters. */
  aspects?: "rasi" | "graha";
}

// ---------------------------------------------------------------------------
// Readout types
// ---------------------------------------------------------------------------

export type ReadoutDignity =
  | "exalted" | "mulatrikona" | "own" | "great-friend" | "friend" | "neutral" | "enemy" | "great-enemy" | "debilitated";

export interface HousePlacement {
  house: number;
  /** Every quality the house has (the 1st is both an angle and a trine). */
  qualities: HouseQuality[];
  fortunate: boolean;
}

export type AgendaSource =
  | "rules-rasi"
  | "rules-cusp"
  | "bhavat-bhavam-rasi"
  | "bhavat-bhavam-cusp"
  | "natural-karaka"
  | "chara-karaka"
  | "from-karaka"
  | "bhavat-bhavam-from-karaka"
  | "dispositor"
  | "joins"
  | "aspects"
  | "node-cusp"
  | "node-rasi"
  | "node-joined";

export interface AgendaItem {
  house: number;
  source: AgendaSource;
  /** The body through which the agenda comes (the karaka counted from, the disposited body, the body joined with a node). */
  via?: ReadoutBody | "lagna";
  /** For `chara-karaka` and the counts from a chara karaka: the role. */
  role?: CharaKarakaRole;
  /** For `dispositor` and `node-joined`: the source of the item for `via`. */
  viaSource?: AgendaSource;
}

export interface RasiInfluence {
  house: number;
  signIndex: number;
  relation: "joins" | "aspects";
  /** Bodies in that rasi (the lord excluded). */
  contents: ReadoutBody[];
}

export type SubhaBody = "mercury" | "jupiter" | "moon" | "venus";

export interface SubhaInfluence {
  body: SubhaBody;
  relation: "joins" | "aspects";
  dignity: ReadoutDignity;
  weight: number;
  share: number;
  /** weight x share. */
  benefit: number;
  /** Debilitated: a low point for the rasi. */
  lowPoint: boolean;
}

export interface SeparatingInfluence {
  body: Graha | "rahu";
  relation: "joins" | "aspects";
  /** "twelfth-lord": the lord of the 12th from the rasi; otherwise the Sun, Saturn or Rahu. */
  reason: "sun" | "saturn" | "rahu" | "twelfth-lord";
}

export interface RasiWelfare {
  house: number;
  signIndex: number;
  /** How the lord itself reaches its rasi (null when it neither joins nor aspects it). */
  lordRelation: "joins" | "aspects" | null;
  /** The lord's dignity share when it reaches the rasi, else 0. */
  lordShare: number;
  /** The lord reaches the rasi while debilitated: a low point that brings it down. */
  lordLowPoint: boolean;
  subha: SubhaInfluence[];
  /** Sum of the Subha benefits (the lord's own influence is separate). */
  subhaBenefit: number;
  separating: SeparatingInfluence[];
}

export interface CuspAspect {
  body: Graha;
  /** Exact aspect in virupas, 0..60 (0 when the body is in the cusp's sign: see `joins`). */
  virupas: number;
  /** The body is in the cusp's sign. */
  joins: boolean;
  dignity: ReadoutDignity;
  weight: number;
  share: number;
  /** virupas / 60 x weight x share (joins counts as 60 virupas). */
  benefit: number;
}

export interface BhavaWelfare {
  house: number;
  cuspLongitude: number;
  signIndex: number;
  /** The lord's own exact aspect (or presence) on the cusp. */
  lord: CuspAspect;
  /** Mercury, Jupiter, the waxing Moon and Venus. */
  subha: CuspAspect[];
  subhaBenefit: number;
}

export type WelfaringFactor = "lord-influence" | "subha-influence" | "yuva" | "kumara" | "jagrat" | "in-tenth";
export type LostFactor = "lord-not-influencing" | "nashta" | "piidita" | "joined-trik-lord" | "sushupti" | "vriddha" | "mrita";

export interface JoinedLord {
  body: Graha;
  /** Houses (from the reference) it rules among 2, 3, 6, 8, 11, 12. */
  houses: number[];
}

export interface LordCondition {
  dignity: ReadoutDignity;
  jagradadi: JagradadiState;
  baladi: { state: BaladiState; results: (typeof BALADI_RESULTS)[BaladiState] };
  /** Null when the prime-vertical facts were not computed. */
  nashta: NashtaFact | null;
  /** The planetary war the lord lost (null: none or not computed; see `primeVerticalComputed`). */
  piidita: PlanetaryWar | null;
  /** The planetary war the lord won. */
  warWon: PlanetaryWar | null;
  primeVerticalComputed: boolean;
  /** Lords of the 6th, 8th or 12th in the same sign. */
  trikLordsJoined: JoinedLord[];
  /** Lords of the 2nd, 3rd or 11th in the same sign (not trik lords of another house). */
  otherLordsJoined: JoinedLord[];
  inTenth: boolean;
  retrograde: boolean;
  /** Debilitated: the neecha bhanga rules that hold (Phaladeepika 7.26-30); null when not debilitated. */
  neechaBhanga: { cancelled: boolean; rules: string[] } | null;
  /** Sign exchange partner (parivartana). */
  parivartana: Graha | null;
}

export interface DashaLordReadout {
  lord: ReadoutBody;
  signIndex: number;
  degree: number;
  /** House from the reference sign and its quality. */
  placement: HousePlacement;
  influence: InfluenceKind;
  /** Whole-sign houses ruled from the reference. */
  rules: number[];
  /** Bhavas whose cusp falls in a sign it rules (empty without cusps). */
  rulesCusps: number[];
  /** Bhavas it produces as a natural karaka. */
  naturalKaraka: number[];
  /** Its chara karaka roles. */
  charaKaraka: CharaKarakaRole[];
  agenda: AgendaItem[];
  /** Distinct agenda houses, ascending. */
  agendaHouses: number[];
  /** The narrower agenda: houses ruled (by sign or cusp), produced as a karaka, or occupied; for a node its cusp and rasi. */
  coreHouses: number[];
  /** Rasis the lord joins or aspects, with what they hold. */
  influences: RasiInfluence[];
  /** Grahas only. */
  condition: LordCondition | null;
  /** One entry per rasi the lord rules. */
  rasis: RasiWelfare[];
  /** One entry per bhava cusp the lord rules (needs the rasi and cusp longitudes). */
  bhavas: BhavaWelfare[];
  welfaring: WelfaringFactor[];
  lost: LostFactor[];
  /** BPHS 47.3-4. */
  effectsTiming: "beginning" | "middle" | "end";
}

export interface DashaLordRelation {
  upper: ReadoutBody;
  lower: ReadoutBody;
  /** House of the lower lord counted from the upper lord's sign. */
  lowerFromUpper: HousePlacement;
  /** Houses the lower lord rules counted from the upper lord's sign (grahas only). */
  lowerRulesFromUpper: number[];
  /** Their bhavat bhavam: houses counted from the upper lord the lower one also carries. */
  lowerBhavatBhavamFromUpper: number[];
  lowerOnUpper: { relation: "joins" | "aspects" | null; influence: InfluenceKind };
  upperOnLower: { relation: "joins" | "aspects" | null; influence: InfluenceKind };
  /** The lower lord rules the 6th, 8th or 12th and joins the upper lord. */
  lowerTrikLordJoinsUpper: boolean;
  /** The upper lord rules the 6th, 8th or 12th and joins the lower lord. */
  upperTrikLordJoinsLower: boolean;
  /** The same lord on both levels: the relation fields are then null and false. */
  sameLord: boolean;
  /** Agenda houses (from the reference) both lords hold. */
  sharedHouses: number[];
  /** Core houses both lords hold. */
  sharedCoreHouses: number[];
}

export interface DashaChainReadout {
  lords: DashaLordReadout[];
  /** Each lord read from the one above it. */
  relations: DashaLordRelation[];
  /** Agenda houses every level holds. */
  sharedHouses: number[];
  /** Core houses every level holds. */
  sharedCoreHouses: number[];
  aspects: "rasi" | "graha";
  method: typeof DASHA_LORD_METHOD;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const isGrahaBody = (b: ReadoutBody): b is Graha => b !== "rahu" && b !== "ketu";

export function getHousePlacement(house: number): HousePlacement {
  const qualities: HouseQuality[] = [];
  if ([1, 4, 7, 10].includes(house)) qualities.push("angle");
  if ([1, 5, 9].includes(house)) qualities.push("trine");
  if ([6, 8, 12].includes(house)) qualities.push("dusthana");
  if ([2, 3, 11].includes(house)) qualities.push("effort");
  return { house, qualities, fortunate: qualities.includes("angle") || qualities.includes("trine") };
}

/** The kind of influence a body casts on what it joins or aspects. */
export function getInfluenceKind(body: ReadoutBody, moonWaxing: boolean): InfluenceKind {
  switch (body) {
    case "jupiter":
    case "mercury":
      return "manifesting";
    case "sun":
    case "saturn":
    case "rahu":
      return "separating";
    case "venus":
      return "growth";
    case "moon":
      return moonWaxing ? "growth" : "inner-growth";
    default:
      return "stress";
  }
}

function aspectsSign(body: ReadoutBody, from: number, to: number, mode: "rasi" | "graha"): boolean {
  if (mode === "graha") return isGrahaBody(body) && hasGrahaDrishti(body, from, to);
  return getRasiDrishti(from).some((t) => t.signIndex === to);
}

function relationTo(body: ReadoutBody, from: number, to: number, mode: "rasi" | "graha"): "joins" | "aspects" | null {
  if (from === to) return "joins";
  return aspectsSign(body, from, to, mode) ? "aspects" : null;
}

function dignityOf(planet: Graha, facts: DashaLordFacts): ReadoutDignity {
  // The compound relationship toward the sign lord takes its temporary part from the rasi.
  const temporal = facts.rasiSigns ?? (Object.fromEntries(GRAHAS.map((g) => [g, facts.signs[g]])) as Record<Graha, number>);
  return getDignity(planet, facts.signs[planet] * 30 + facts.degrees[planet], temporal);
}

/** Whole-sign houses from `ref` ruled by `planet`. */
const rulesFrom = (planet: Graha, ref: number) => HOUSES.filter((h) => SIGN_LORDS[mod12(ref + h - 1)] === planet);

/** Houses h whose bhavat bhavam (the hth from the hth) is house `r`. */
const bhavatBhavamOf = (r: number) => HOUSES.filter((h) => mod12(2 * (h - 1)) === r - 1);

/** Karakas of each house with what they are: natural, or a chara karaka with its role. */
function karakasOf(facts: DashaLordFacts): { house: number; body: Graha | "lagna"; role?: CharaKarakaRole }[] {
  const out: { house: number; body: Graha | "lagna"; role?: CharaKarakaRole }[] = [];
  for (const h of HOUSES) for (const body of NATURAL_KARAKAS[h] ?? []) out.push({ house: h, body });
  const chara = facts.charaKarakas ?? {};
  const roles = { ...chara, ...(chara.PuK === undefined && chara.MK !== undefined ? { PuK: chara.MK } : {}) };
  for (const [role, body] of Object.entries(roles) as [CharaKarakaRole, Graha | "lagna"][]) {
    if (body) out.push({ house: CHARA_KARAKA_BHAVAS[role], body, role });
  }
  return out;
}

function directAgenda(body: Graha, facts: DashaLordFacts, ref: number): AgendaItem[] {
  const items: AgendaItem[] = [];
  for (const h of rulesFrom(body, ref)) {
    items.push({ house: h, source: "rules-rasi" });
    for (const b of bhavatBhavamOf(h)) items.push({ house: b, source: "bhavat-bhavam-rasi" });
  }
  facts.cuspSigns?.forEach((sign, i) => {
    if (SIGN_LORDS[sign] !== body) return;
    items.push({ house: i + 1, source: "rules-cusp" });
    for (const b of bhavatBhavamOf(i + 1)) items.push({ house: b, source: "bhavat-bhavam-cusp" });
  });
  for (const k of karakasOf(facts)) {
    if (k.body === body) items.push({ house: k.house, source: k.role ? "chara-karaka" : "natural-karaka", ...(k.role ? { role: k.role } : {}) });
    const ks = facts.signs[k.body];
    const tag = { via: k.body, ...(k.role ? { role: k.role } : {}) };
    if (SIGN_LORDS[mod12(ks + k.house - 1)] === body) items.push({ house: k.house, source: "from-karaka", ...tag });
    if (SIGN_LORDS[mod12(ks + 2 * (k.house - 1))] === body) items.push({ house: k.house, source: "bhavat-bhavam-from-karaka", ...tag });
  }
  return items;
}

const uniqueSorted = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

const CORE_SOURCES: readonly AgendaSource[] = ["rules-rasi", "rules-cusp", "natural-karaka", "chara-karaka", "joins", "node-cusp", "node-rasi"];

const intersectAll = (lists: readonly (readonly number[])[]) =>
  lists.slice(1).reduce<number[]>((acc, l) => acc.filter((h) => l.includes(h)), [...(lists[0] ?? [])]);

function cuspAspect(body: Graha, weight: number, cuspIndex: number, facts: DashaLordFacts): CuspAspect {
  const joins = facts.signs[body] === facts.cuspSigns![cuspIndex];
  const virupas = getSputaDrishti(facts.rasiLongitudes![body], facts.cuspLongitudes![cuspIndex], body).value;
  const dignity = dignityOf(body, facts);
  const share = DIGNITY_SHARE[dignity];
  return { body, virupas, joins, dignity, weight, share, benefit: ((joins ? 60 : virupas) / 60) * weight * share };
}

// ---------------------------------------------------------------------------
// Readout
// ---------------------------------------------------------------------------

/** The readout of one lord, with houses counted from the lagna. */
export function readDashaLord(facts: DashaLordFacts, lord: ReadoutBody, options: DashaLordOptions = {}): DashaLordReadout {
  const mode = options.aspects ?? "rasi";
  if (mode !== "rasi" && mode !== "graha") throw new Error('aspects must be "rasi" or "graha"');
  if (!READOUT_BODIES.includes(lord)) throw new Error(`Unknown dasha lord: ${lord}`);
  const ref = facts.signs.lagna;
  const sign = facts.signs[lord];
  const degree = facts.degrees[lord];
  const bodiesIn = (s: number) => READOUT_BODIES.filter((b) => b !== lord && facts.signs[b] === s);

  // Influences: rasis joined or aspected.
  const influences: RasiInfluence[] = [];
  for (let s = 0; s < 12; s++) {
    const relation = relationTo(lord, sign, s, mode);
    if (relation) influences.push({ house: houseFrom(ref, s), signIndex: s, relation, contents: bodiesIn(s) });
  }
  influences.sort((a, b) => a.house - b.house);

  // Agenda.
  const agenda: AgendaItem[] = [];
  if (isGrahaBody(lord)) {
    agenda.push(...directAgenda(lord, facts, ref));
    for (const b of READOUT_BODIES) {
      if (b === lord || !isGrahaBody(b) || SIGN_LORDS[facts.signs[b]] !== lord) continue;
      for (const item of directAgenda(b, facts, ref)) agenda.push({ house: item.house, source: "dispositor", via: b, viaSource: item.source });
    }
  } else {
    facts.cuspSigns?.forEach((s, i) => {
      if (s === sign) agenda.push({ house: i + 1, source: "node-cusp" });
    });
    agenda.push({ house: houseFrom(ref, sign), source: "node-rasi" });
    for (const b of bodiesIn(sign)) {
      if (!isGrahaBody(b)) continue;
      for (const item of directAgenda(b, facts, ref)) agenda.push({ house: item.house, source: "node-joined", via: b, viaSource: item.source });
    }
  }
  for (const inf of influences) agenda.push({ house: inf.house, source: inf.relation });

  const placement = getHousePlacement(houseFrom(ref, sign));
  const drekkana = Math.min(2, Math.floor(degree / 10));
  const reversed = !isGrahaBody(lord) || facts.retrograde[lord];
  const timing = (["beginning", "middle", "end"] as const)[reversed ? 2 - drekkana : drekkana];

  const base = {
    lord,
    signIndex: sign,
    degree,
    placement,
    influence: getInfluenceKind(lord, facts.moonWaxing),
    agenda,
    agendaHouses: uniqueSorted(agenda.map((a) => a.house)),
    coreHouses: uniqueSorted(agenda.filter((a) => CORE_SOURCES.includes(a.source)).map((a) => a.house)),
    influences,
    effectsTiming: timing,
  };
  if (!isGrahaBody(lord)) {
    return { ...base, rules: [], rulesCusps: [], naturalKaraka: [], charaKaraka: [], condition: null, rasis: [], bhavas: [], welfaring: [], lost: [] };
  }

  // Condition.
  const dignity = dignityOf(lord, facts);
  const longitude = sign * 30 + degree;
  // Jagradadi on the same degree dignity: own, mulatrikona or exaltation Jagrat; debilitation or a natural enemy's sign Sushupti.
  const degreeDignity = getDegreeDignity(lord, longitude);
  const jagradadi: JagradadiState =
    degreeDignity === "debilitated"
      ? "sushupti"
      : degreeDignity !== null
        ? "jagrat"
        : getNaturalRelationship(lord, SIGN_LORDS[sign]) === "enemy"
          ? "sushupti"
          : "svapna";
  const baladi = getBaladiAvastha(longitude);
  const pv = facts.primeVertical;
  const nashta = pv && lord !== "sun" ? pv.nashta[lord] : null;
  const piidita = pv?.wars.find((w) => w.loser === lord) ?? null;
  const warWon = pv?.wars.find((w) => w.winner === lord) ?? null;
  const joinedLords = GRAHAS.filter((g) => g !== lord && facts.signs[g] === sign).map((g) => ({ body: g, houses: rulesFrom(g, ref) }));
  const trikLordsJoined = joinedLords
    .filter((j) => j.houses.some((h) => [6, 8, 12].includes(h)))
    .map((j) => ({ body: j.body, houses: j.houses.filter((h) => [6, 8, 12].includes(h)) }));
  const otherLordsJoined = joinedLords
    .filter((j) => !j.houses.some((h) => [6, 8, 12].includes(h)) && j.houses.some((h) => [2, 3, 11].includes(h)))
    .map((j) => ({ body: j.body, houses: j.houses.filter((h) => [2, 3, 11].includes(h)) }));
  let neechaBhanga: LordCondition["neechaBhanga"] = null;
  if (dignity === "debilitated") {
    const signs = { ...Object.fromEntries(GRAHAS.map((g) => [g, facts.signs[g]])), lagna: ref } as Parameters<typeof evaluateNeechaBhanga>[0];
    const entry = evaluateNeechaBhanga(signs).entries.find((e) => e.planet === lord);
    if (entry) neechaBhanga = { cancelled: entry.cancelled, rules: entry.rules.filter((r) => r.holds).map((r) => r.id) };
  }
  const partner = SIGN_LORDS[sign];
  const parivartana = partner !== lord && SIGN_LORDS[facts.signs[partner]] === lord ? partner : null;
  const condition: LordCondition = {
    dignity,
    jagradadi,
    baladi: { state: baladi.state, results: baladi.results },
    nashta,
    piidita,
    warWon,
    primeVerticalComputed: pv !== undefined,
    trikLordsJoined,
    otherLordsJoined,
    inTenth: placement.house === 10,
    retrograde: facts.retrograde[lord],
    neechaBhanga,
    parivartana,
  };

  const subhaBodies = (["mercury", "jupiter", "moon", "venus"] as const).filter((b) => b !== lord && (b !== "moon" || facts.moonWaxing));

  // Welfare of each rasi ruled.
  const rules = rulesFrom(lord, ref);
  const rasis: RasiWelfare[] = rules.map((h) => {
    const target = mod12(ref + h - 1);
    const lordRelation = relationTo(lord, sign, target, mode);
    const subha: SubhaInfluence[] = [];
    for (const b of subhaBodies) {
      const relation = relationTo(b, facts.signs[b], target, mode);
      if (!relation) continue;
      const d = dignityOf(b, facts);
      const share = DIGNITY_SHARE[d];
      subha.push({ body: b, relation, dignity: d, weight: SUBHA_WEIGHTS[b], share, benefit: SUBHA_WEIGHTS[b] * share, lowPoint: d === "debilitated" });
    }
    const twelfthLord = SIGN_LORDS[mod12(target + 11)];
    const separating: SeparatingInfluence[] = [];
    for (const [body, reason] of [["sun", "sun"], ["saturn", "saturn"], ["rahu", "rahu"], [twelfthLord, "twelfth-lord"]] as const) {
      if (body === lord || separating.some((s) => s.body === body)) continue;
      const relation = relationTo(body, facts.signs[body], target, mode);
      if (relation) separating.push({ body, relation, reason });
    }
    return {
      house: h,
      signIndex: target,
      lordRelation,
      lordShare: lordRelation ? DIGNITY_SHARE[dignity] : 0,
      lordLowPoint: lordRelation !== null && dignity === "debilitated",
      subha,
      subhaBenefit: subha.reduce((sum, s) => sum + s.benefit, 0),
      separating,
    };
  });

  // Welfare of each bhava cusp ruled, by exact aspect.
  const rulesCusps = (facts.cuspSigns ?? []).flatMap((s, i) => (SIGN_LORDS[s] === lord ? [i + 1] : []));
  const bhavas: BhavaWelfare[] =
    facts.rasiLongitudes && facts.cuspLongitudes && facts.cuspSigns
      ? rulesCusps.map((h) => {
          const i = h - 1;
          const subha = subhaBodies.map((b) => cuspAspect(b, SUBHA_WEIGHTS[b], i, facts)).filter((a) => a.joins || a.virupas > 0);
          return {
            house: h,
            cuspLongitude: facts.cuspLongitudes![i],
            signIndex: facts.cuspSigns![i],
            lord: cuspAspect(lord, 1, i, facts),
            subha,
            subhaBenefit: subha.reduce((sum, s) => sum + s.benefit, 0),
          };
        })
      : [];

  const welfaring: WelfaringFactor[] = [];
  const lost: LostFactor[] = [];
  if (rasis.some((r) => r.lordRelation && !r.lordLowPoint)) welfaring.push("lord-influence");
  if (rasis.some((r) => r.subha.some((s) => s.benefit > 0))) welfaring.push("subha-influence");
  if (baladi.state === "yuva" || baladi.state === "kumara") welfaring.push(baladi.state);
  if (jagradadi === "jagrat") welfaring.push("jagrat");
  if (condition.inTenth) welfaring.push("in-tenth");
  if (rasis.some((r) => r.lordRelation === null)) lost.push("lord-not-influencing");
  if (nashta?.nashta) lost.push("nashta");
  if (piidita) lost.push("piidita");
  if (trikLordsJoined.length > 0) lost.push("joined-trik-lord");
  if (jagradadi === "sushupti") lost.push("sushupti");
  if (baladi.state === "vriddha" || baladi.state === "mrita") lost.push(baladi.state);

  const karakas = karakasOf(facts).filter((k) => k.body === lord);
  return {
    ...base,
    rules,
    rulesCusps,
    naturalKaraka: uniqueSorted(karakas.filter((k) => !k.role).map((k) => k.house)),
    charaKaraka: karakas.flatMap((k) => (k.role ? [k.role] : [])),
    condition,
    rasis,
    bhavas,
    welfaring,
    lost,
  };
}

/** How the lower lord stands from the upper one. */
export function relateDashaLords(
  facts: DashaLordFacts,
  upper: DashaLordReadout,
  lower: DashaLordReadout,
  options: DashaLordOptions = {}
): DashaLordRelation {
  const mode = options.aspects ?? "rasi";
  const us = facts.signs[upper.lord];
  const ls = facts.signs[lower.lord];
  const trikLord = (r: DashaLordReadout) => r.rules.some((h) => [6, 8, 12].includes(h));
  const sameLord = upper.lord === lower.lord;
  const rulesFromUpper = isGrahaBody(lower.lord) ? rulesFrom(lower.lord, us) : [];
  return {
    upper: upper.lord,
    lower: lower.lord,
    lowerFromUpper: getHousePlacement(houseFrom(us, ls)),
    lowerRulesFromUpper: rulesFromUpper,
    lowerBhavatBhavamFromUpper: uniqueSorted(rulesFromUpper.flatMap(bhavatBhavamOf)),
    lowerOnUpper: { relation: sameLord ? null : relationTo(lower.lord, ls, us, mode), influence: lower.influence },
    upperOnLower: { relation: sameLord ? null : relationTo(upper.lord, us, ls, mode), influence: upper.influence },
    lowerTrikLordJoinsUpper: !sameLord && trikLord(lower) && us === ls,
    upperTrikLordJoinsLower: !sameLord && trikLord(upper) && us === ls,
    sameLord,
    sharedHouses: intersectAll([upper.agendaHouses, lower.agendaHouses]),
    sharedCoreHouses: intersectAll([upper.coreHouses, lower.coreHouses]),
  };
}

/** Read a chain of lords (maha first) and each one from the lord above it. */
export function readDashaChain(facts: DashaLordFacts, lords: readonly ReadoutBody[], options: DashaLordOptions = {}): DashaChainReadout {
  if (lords.length === 0) throw new Error("At least one dasha lord is needed");
  const readouts = lords.map((l) => readDashaLord(facts, l, options));
  const relations = readouts.slice(1).map((r, i) => relateDashaLords(facts, readouts[i], r, options));
  return {
    lords: readouts,
    relations,
    sharedHouses: intersectAll(readouts.map((r) => r.agendaHouses)),
    sharedCoreHouses: intersectAll(readouts.map((r) => r.coreHouses)),
    aspects: options.aspects ?? "rasi",
    method: DASHA_LORD_METHOD,
  };
}

// ---------------------------------------------------------------------------
// The lord's transit when its period opens
// ---------------------------------------------------------------------------

export const DASHA_START_METHOD = Object.freeze({
  rule:
    "BPHS 48.8: a lord standing in a good place as its period opens gives good results, even a malefic; one in a bad place does not, even a benefic. The verse names no houses: the good places are read as the lagna, the angles and trines, the lord's exaltation, own sign or a friend's sign (47.5-6), the bad ones as the 6th, 8th and 12th, its debilitation or an enemy's sign; the 2nd, 3rd and 11th give a mixed, somewhat difficult start. An angle also makes the period eventful (`prominent`). The birth placement and the opening one are weighed together.",
  focus:
    "The period focuses on the bhava the transiting lord joins as it opens (the whole-sign house from the natal lagna, and the natal bhavas whose cusp is in that sign); an important time for that bhava is the sub-period of the lord of the sign the transiting lord occupies (`keySub`), whose own transit sign, house and dignity in the same chart add the detail (debilitated: a stressful but still important time). Planets joining the transiting lord shade the period: a malefic, above all Saturn or Rahu, brings problems to get through first, a benefic helps, and each one's own sub-period brings what it adds. A lord back in its natal sign gives more focus to that house; natal bodies in the transit sign tie the period to what they stand for (`natalJoined`). The sub-period of the lord's natal sign lord (`natalKeySubLord`) is also an important time. The same reading applies at every level and in the vargas.",
  dignity:
    "Exaltation, mulatrikona, own and debilitation by the transit sign and degree; otherwise the natural relationship toward the sign lord (`relationships: \"compound\"` adds the temporary part from the transit positions). Rahu and Ketu take the dignity of their transit sign lord, and Rahu does better in the 3rd, 6th, 10th and 11th from the lagna and from the Moon (`upachaya`).",
});

export interface DashaStartInput {
  lord: ReadoutBody;
  /** The transit positions when the period opens: sign index (in the chart read) and degree in the sign of every body. */
  transitSigns: Readonly<Record<ReadoutBody, number>>;
  transitDegrees: Readonly<Record<ReadoutBody, number>>;
  /** Temporary relationships of the transit (rasi signs of the transiting grahas), for `relationships: "compound"`. Default: `transitSigns`. */
  transitRasiSigns?: Readonly<Record<Graha, number>>;
  /** Natal lagna and cusps in the chart read. */
  natalLagnaSign: number;
  natalCuspSigns?: readonly number[];
  /** Natal signs (chart read) of the bodies: the natal Moon for Rahu's upachaya, the lord's own natal sign. */
  natalSigns?: Readonly<Partial<Record<ReadoutBody, number>>>;
  /** Friend and enemy signs: "natural" (default) or "compound". */
  relationships?: "natural" | "compound";
  /** Count the Sun as a malefic for Mercury. Default false. */
  sunAfflictsMercury?: boolean;
}

export type DashaStartFactor =
  | "in-lagna" | "exalted" | "own" | "friend" | "angle" | "trine" | "dusthana" | "debilitated" | "enemy" | "mixed-house"
  | "with-malefic" | "with-benefic";

export interface DashaStartPosition {
  body: ReadoutBody;
  signIndex: number;
  degree: number;
  /** Whole-sign house from the natal lagna. */
  placement: HousePlacement;
  /** A node's is its sign lord's. */
  dignity: ReadoutDignity;
}

export interface DashaStartReadout {
  lord: ReadoutBody;
  signIndex: number;
  degree: number;
  /** Whole-sign house from the natal lagna. */
  placement: HousePlacement;
  /** For Rahu and Ketu, the dignity of their sign lord in the transit. */
  dignity: ReadoutDignity;
  /** Rahu and Ketu: the sign lord whose dignity they take. */
  dignityVia?: Graha;
  favourable: DashaStartFactor[];
  unfavourable: DashaStartFactor[];
  /** Neither: the 2nd, 3rd or 11th from the lagna. */
  mixed: DashaStartFactor[];
  /** In an angle: an eventful period. */
  prominent: boolean;
  /** The bodies joining the lord in the transit sign, each benefic or malefic. */
  joined: { body: ReadoutBody; nature: "benefic" | "malefic" }[];
  /** The lord transits its own natal sign (needs `natalSigns`). */
  inNatalSign?: boolean;
  /** Natal bodies in the transit sign: the period connects with what they stand for (needs `natalSigns`). */
  natalJoined?: ReadoutBody[];
  /** Rahu only: in the 3rd, 6th, 10th or 11th from the natal lagna and from the natal Moon. */
  upachaya?: { fromLagna: boolean; fromMoon: boolean | null };
  /** The bhavas the period focuses on: the whole-sign house and the natal bhavas whose cusp is in the transit sign. */
  focusHouses: number[];
  /** The lord of the transit sign: its sub-period is an important time for the focus bhavas. */
  keySubLord: Graha;
  /** Where that lord stands in the same transit. */
  keySub: DashaStartPosition;
  /** The lord of the dasha lord's natal sign: its sub-period is an important time (needs `natalSigns`). */
  natalKeySubLord?: Graha;
}

function startDignity(body: Graha, input: DashaStartInput): ReadoutDignity {
  const sign = input.transitSigns[body];
  const special = getDegreeDignity(body, sign * 30 + input.transitDegrees[body]);
  if (special) return special;
  const lord = SIGN_LORDS[sign];
  if (lord === body) return "own";
  if ((input.relationships ?? "natural") === "compound") {
    const temporal = input.transitRasiSigns ?? (Object.fromEntries(GRAHAS.map((g) => [g, input.transitSigns[g]])) as Record<Graha, number>);
    return getCompoundRelationship(body, lord, temporal);
  }
  return getNaturalRelationship(body, lord);
}

/** The lord's transit position as its period opens (pure). */
export function readDashaStart(input: DashaStartInput): DashaStartReadout {
  const { lord } = input;
  if (!READOUT_BODIES.includes(lord)) throw new Error(`Unknown dasha lord: ${lord}`);
  const sign = input.transitSigns[lord];
  const degree = input.transitDegrees[lord];
  const placement = getHousePlacement(houseFrom(input.natalLagnaSign, sign));
  const signLord = SIGN_LORDS[sign];
  const dignity = startDignity(isGrahaBody(lord) ? lord : signLord, input);
  const favourable: DashaStartFactor[] = [];
  const unfavourable: DashaStartFactor[] = [];
  const mixed: DashaStartFactor[] = [];
  if (placement.house === 1) favourable.push("in-lagna");
  if (dignity === "exalted") favourable.push("exalted");
  if (dignity === "own" || dignity === "mulatrikona") favourable.push("own");
  if (dignity === "friend" || dignity === "great-friend") favourable.push("friend");
  if (placement.qualities.includes("angle")) favourable.push("angle");
  if (placement.qualities.includes("trine")) favourable.push("trine");
  if (placement.qualities.includes("dusthana")) unfavourable.push("dusthana");
  if ([2, 3, 11].includes(placement.house)) mixed.push("mixed-house");
  if (dignity === "debilitated") unfavourable.push("debilitated");
  if (dignity === "enemy" || dignity === "great-enemy") unfavourable.push("enemy");
  const longitudes = Object.fromEntries(READOUT_BODIES.map((b) => [b, input.transitSigns[b] * 30 + input.transitDegrees[b]]));
  const spare = !input.sunAfflictsMercury;
  const natureOf = (body: ReadoutBody): "benefic" | "malefic" => {
    if (!isGrahaBody(body)) return "malefic";
    // The Sun is no malefic to Mercury (and does not make Mercury one) unless asked.
    if (spare && body === "sun" && lord === "mercury") return "benefic";
    if (spare && body === "mercury") return isNaturalBenefic(body, { longitudes, sunVotes: false }) ? "benefic" : "malefic";
    return isNaturalBenefic(body, { longitudes }) ? "benefic" : "malefic";
  };
  const joined = READOUT_BODIES.filter((b) => b !== lord && input.transitSigns[b] === sign).map((body) => ({ body, nature: natureOf(body) }));
  if (joined.some((j) => j.nature === "malefic")) unfavourable.push("with-malefic");
  if (joined.some((j) => j.nature === "benefic")) favourable.push("with-benefic");
  const cuspHouses = (input.natalCuspSigns ?? []).flatMap((s, i) => (s === sign ? [i + 1] : []));
  const keySign = input.transitSigns[signLord];
  const natalSign = input.natalSigns?.[lord];
  const natalMoon = input.natalSigns?.moon;
  const upachayaFrom = (ref: number) => [3, 6, 10, 11].includes(houseFrom(ref, sign));
  return {
    lord,
    signIndex: sign,
    degree,
    placement,
    dignity,
    ...(isGrahaBody(lord) ? {} : { dignityVia: signLord }),
    favourable,
    unfavourable,
    mixed,
    prominent: placement.qualities.includes("angle"),
    joined,
    ...(natalSign === undefined ? {} : { inNatalSign: natalSign === sign }),
    ...(input.natalSigns ? { natalJoined: READOUT_BODIES.filter((b) => b !== lord && input.natalSigns![b] === sign) } : {}),
    ...(lord === "rahu" ? { upachaya: { fromLagna: upachayaFrom(input.natalLagnaSign), fromMoon: natalMoon === undefined ? null : upachayaFrom(natalMoon) } } : {}),
    focusHouses: uniqueSorted([placement.house, ...cuspHouses]),
    keySubLord: signLord,
    keySub: {
      body: signLord,
      signIndex: keySign,
      degree: input.transitDegrees[signLord],
      placement: getHousePlacement(houseFrom(input.natalLagnaSign, keySign)),
      dignity: startDignity(signLord, input),
    },
    ...(natalSign === undefined ? {} : { natalKeySubLord: SIGN_LORDS[natalSign] }),
  };
}

/** Yogini dasha lords and their planets (BPHS 46.195-199); Ketu has no yogini. */
export const YOGINI_PLANETS: Readonly<Record<string, ReadoutBody>> = Object.freeze({
  mangala: "moon",
  pingala: "sun",
  dhanya: "jupiter",
  bhramari: "mars",
  bhadrika: "mercury",
  ulka: "saturn",
  siddha: "venus",
  sankata: "rahu",
});
