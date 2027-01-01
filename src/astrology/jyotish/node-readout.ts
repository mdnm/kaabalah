/**
 * Rahu and Ketu readout: what the nodes give through their lords and the grahas joined with them.
 * Pure: takes the same facts as the dasha-lord readout (`DashaLordFacts`), plus the Lajjitaadi states
 * when the caller has them. `getNodeReadout` in `node-readout-chart.ts` gathers both from the ephemeris.
 *
 * The nodes have no dignity and no friends or enemies of their own: they are points where two planes
 * meet, like the lagna. They give the results of their lord and of the grahas joined with them;
 * secondarily Rahu gives the results of Saturn and Ketu those of Mars. Ketu shows what is being
 * completed and Rahu what is being developed. The readout reports facts and rule ids, not prose.
 */

import type { PlanetLajjitadi } from "./avasthas";
import { getHousePlacement, readDashaLord, type CharaKarakaRole, type DashaLordFacts, type DashaLordOptions, type DashaLordReadout, type HousePlacement, type ReadoutDignity } from "./dasha-lord";
import { normalizeDegrees } from "./frames";
import { GRAHAS, SIGN_LORDS, getNaturalRelationship, type Graha } from "./relationships";
import { SUPPORTED_VARGAS, type VargaDivision } from "./vargas";

export type NodeBody = "rahu" | "ketu";

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const houseFrom = (from: number, sign: number) => mod12(sign - from) + 1;
const uniqueSorted = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

export const NODE_READOUT_METHOD = Object.freeze({
  nature:
    "Rahu and Ketu have no dignity and no natural or temporary relationships: like the lagna they are points where two planes meet. They give the results of the lord of the sign they occupy and of the grahas joined with them in the chart read; secondarily Rahu gives the results of Saturn and Ketu those of Mars. A node's lord is the ordinary sign lord (Saturn for Aquarius, Mars for Scorpio).",
  roles:
    "Ketu's house shows what is being completed and Rahu's what is being developed: as Ketu's karmas complete, Rahu's house develops. Ketu's lord shows through what agency the native has been establishing Ketu's house; Rahu's lord through what agency the native will develop Rahu's house.",
  emphasis:
    "Completion weighs more than development when Ketu's lord is with Ketu or Rahu's lord is with Ketu; development weighs more when Rahu's lord is with Rahu or Ketu's lord is with Rahu. With means the same sign.",
  lordFromNode:
    "The lord's sign counted from its node (the node taken as a lagna): 1st and 7th very focused development of one node at the expense of the other, 4th and 10th rapid but balanced development, 5th and 9th effortless, 6th delays and obstacles, 8th great and unexpected changes, 12th losses, sacrifices and expenses, 3rd effort, 11th planning, 2nd a greater responsibility. The lord's house from the lagna shows the stress or ease with which the node's matters manifest; its Lajjitaadi states decide whether the period is largely favourable or disappointing.",
  subPeriods:
    "Important sub-periods of a node's dasha: its lord's (the node gives the full effects of its sign; check every important varga), those of the grahas joined with it, Rahu/Saturn and Rahu/Venus (the latter can make or break a life), Ketu/Mars and Ketu/Jupiter (often enlightening and happy), and the other node's (in Rahu's dasha Ketu brings setbacks to Rahu's matters, from preferring Ketu's or from past karma to settle; in Ketu's dasha Rahu awakens desires that Ketu's unfinished matters keep from fruition). The other sub-periods keep the node's effects going as the grahas joining and aspecting it allow, with ups and downs from those grahas' dignities and rulerships from the lagna.",
  vargas:
    "Vargas to examine: those that relate to the bhava cusps the node joins and to its house from the lagna, the vargas whose karaka (`VARGA_KARAKAS`, as a graha or a chara karaka) it joins, and those that relate to the bhavas ruled (by cusp and by sign) by the grahas it joins; in Rahu's dasha always the D7 (children) and the D9 (marriage), in Ketu's the D4 (property). A varga relates first to the bhava of its number less multiples of twelve (D40: 4th) and secondarily to the bhavas of its number reduced to one digit, of the sum 1..n reduced, of its square root and of its square reduced.",
  harmony:
    "Rahu and Ketu work together more harmoniously when one lord is with the other node, when the lords are together or in signs of the same graha, or when they stand in signs of mutual natural friends. Grahas 4th and 10th from the nodes balance them.",
  halves:
    "The part of the circle a graha stands in, by ecliptic longitude and not by sign. Everything within 90 degrees of Ketu, before or after it, is Ketu's half: what is familiar and secure, available from early in life, and a reason to stay with Ketu. Everything within 90 degrees of Rahu is Rahu's half: what is reached by going into the new, given more after Rahu matures, and a reason to go there. The nearer the node, the stronger its influence. A graha exactly 90 degrees from both belongs to neither half (`dividing`). From 60 to 120 degrees from both nodes (`between`) the influence of either is very small: these grahas keep their half, can be used the most consciously and are the ones that best balance the two nodes. `leaning` is the half with more grahas.",
  approach:
    "The node that reaches a graha first, whichever half the graha stands in. The nodes move backwards through the zodiac, so Rahu approaches the grahas in the 180 degrees before it (from Ketu forwards to Rahu) and Ketu those in the 180 degrees before it (from Rahu forwards to Ketu). A graha Rahu approaches is to be transformed and seen in a new way; one Ketu approaches is to be resolved and completed. Only the longitudes count: the grahas' mean motion is forwards, towards the node that approaches them, and a retrograde graha, or a true node briefly direct, does not change the arc. A graha exactly on a node is `conjunct` and approached by neither. `leaning` is the node that approaches more grahas.",
  quadrants:
    "The two splits are independent and are read together. Ketu's half and approached by Ketu: completed within what is familiar. Rahu's half and approached by Rahu: comes alive only by going into Rahu's matters. Ketu's half and approached by Rahu: has given security and still has to be transformed. Rahu's half and approached by Ketu: has to be lived in a new way before it can be completed.",
  joined:
    "Joined means the same sign, as the dasha rules read the rasi chart; `distance` gives how close each graha is, for readings that ask for grahas close to a node.",
  varga: "Signs, degrees and cusps come from the chart read (the rasi by default), as in the dasha-lord readout. The halves and the approach are arcs of the sky, so they are always those of the rasi longitudes, whichever varga is read.",
});

// ---------------------------------------------------------------------------
// Vargas and bhavas
// ---------------------------------------------------------------------------

export type VargaBhavaRelation = "primary" | "reduction" | "addition" | "square-root" | "square";

/** Repeated digit sum of a positive integer, 1..9. */
const reduceDigits = (n: number): number => {
  let x = n;
  while (x > 9) x = String(x).split("").reduce((s, d) => s + Number(d), 0);
  return x;
};

/**
 * The bhavas a varga relates to: primarily the bhava of its number less multiples of twelve, then
 * the bhavas of its number reduced to one digit (two or more digits only), of the sum 1..n reduced,
 * of its square root (perfect squares only) and of its square reduced.
 */
export function getVargaBhavas(division: number): { division: number; primary: number; reduction: number | null; addition: number; squareRoot: number | null; square: number } {
  if (!Number.isInteger(division) || division < 1) throw new Error(`Varga division must be a positive integer, got ${division}`);
  const root = Math.sqrt(division);
  return {
    division,
    primary: mod12(division - 1) + 1,
    reduction: division > 9 ? reduceDigits(division) : null,
    addition: reduceDigits((division * (division + 1)) / 2),
    squareRoot: Number.isInteger(root) ? root : null,
    square: reduceDigits(division * division),
  };
}

export interface VargaForBhava {
  varga: VargaDivision;
  relations: VargaBhavaRelation[];
}

/** The supported vargas that relate to a bhava, primary relations first. */
export function getVargasForBhava(house: number): VargaForBhava[] {
  if (!Number.isInteger(house) || house < 1 || house > 12) throw new Error(`House must be 1..12, got ${house}`);
  const out: VargaForBhava[] = [];
  for (const varga of SUPPORTED_VARGAS) {
    const b = getVargaBhavas(varga);
    const relations: VargaBhavaRelation[] = [];
    if (b.primary === house) relations.push("primary");
    if (b.reduction === house) relations.push("reduction");
    if (b.addition === house) relations.push("addition");
    if (b.squareRoot === house) relations.push("square-root");
    if (b.square === house) relations.push("square");
    if (relations.length > 0) out.push({ varga, relations });
  }
  return out.sort((a, b) => Number(b.relations[0] === "primary") - Number(a.relations[0] === "primary") || a.varga - b.varga);
}

export type VargaKaraka = Graha | "rahu" | "ketu" | CharaKarakaRole;

/**
 * The karakas of each varga: the graha of the varga's rank in the BPHS list for the vargas 1-12 (Sun,
 * Moon, Mars, Mercury, Jupiter, Venus, Saturn, then Rahu and Ketu), with the chara karakas and the
 * other grahas named for the matter each varga covers; in the D60 every graha is a karaka.
 */
export const VARGA_KARAKAS: Readonly<Record<VargaDivision, readonly VargaKaraka[]>> = Object.freeze({
  1: ["sun", "AK"],
  2: ["moon", "AmK"],
  3: ["mars", "BK"],
  4: ["mercury", "mars"],
  7: ["jupiter", "DK", "PuK"],
  9: ["venus", "DK"],
  10: ["saturn", "sun"],
  12: ["rahu", "ketu", "moon", "MK", "sun", "PiK"],
  16: ["venus"],
  20: ["jupiter"],
  24: ["mercury"],
  27: ["mars", "moon"],
  30: ["saturn"],
  40: ["moon"],
  45: ["sun"],
  60: ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"],
});

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type NodeLordFromNode =
  | "exclusive-focus"
  | "balanced-focus"
  | "effortless"
  | "delays"
  | "sudden-changes"
  | "losses"
  | "effort"
  | "planning"
  | "responsibility";

const LORD_FROM_NODE: Readonly<Record<number, NodeLordFromNode>> = Object.freeze({
  1: "exclusive-focus",
  7: "exclusive-focus",
  4: "balanced-focus",
  10: "balanced-focus",
  5: "effortless",
  9: "effortless",
  6: "delays",
  8: "sudden-changes",
  12: "losses",
  3: "effort",
  11: "planning",
  2: "responsibility",
});

export interface NodeGraha {
  body: Graha;
  /** House from the lagna. */
  house: number;
  dignity: ReadoutDignity;
  /** Whole-sign houses it rules from the lagna. */
  rules: number[];
  /** Bhavas whose cusp falls in a sign it rules. */
  rulesCusps: number[];
  /** Bhavas it produces as a natural karaka and as a chara karaka. */
  karakaHouses: number[];
  /** Lajjitaadi states, when given. */
  lajjitadi: PlanetLajjitadi | null;
}

export interface NodeJoined extends NodeGraha {
  /** Degrees between the graha and the node inside the sign (chart read). */
  distance: number;
}

export type ImportantSubPeriodReason = "node-lord" | "joined" | "rahu-gives-saturn" | "life-changing" | "ketu-gives-mars" | "enlightening" | "other-node";

export interface ImportantSubPeriod {
  lord: Graha | NodeBody;
  reasons: ImportantSubPeriodReason[];
}

export type NodeVargaReason = "cusp" | "rasi" | "cusp-lord" | "rasi-lord";

export interface NodeVargaEntry {
  varga: VargaDivision;
  /** The bhavas that bring the varga in, each with how the varga relates to it. */
  bhavas: { house: number; relations: VargaBhavaRelation[]; reasons: NodeVargaReason[]; via: Graha[] }[];
  /** Joined grahas that are karakas of this varga, as a graha or through a chara karaka role. */
  karakas: { body: Graha; as: VargaKaraka }[];
  /** Rahu: D7 (children) and D9 (marriage); Ketu: D4 (property). */
  always: boolean;
  /** Always examined, a karaka of the varga joins the node, or a primary relation to one of the bhavas. */
  primary: boolean;
}

export interface NodeReading {
  node: NodeBody;
  role: "develops" | "completes";
  signIndex: number;
  degree: number;
  /** House from the lagna. */
  placement: HousePlacement;
  /** Bhavas whose cusp falls in the node's sign. */
  cusps: number[];
  lord: NodeGraha;
  /** The lord's house from the lagna, with its quality. */
  lordFromLagna: HousePlacement;
  /** The lord's sign counted from the node's sign. */
  lordFromNode: { house: number; meaning: NodeLordFromNode };
  lordWithNode: boolean;
  /** The lord is in the other node's sign. */
  lordWithOtherNode: boolean;
  /** Grahas in the node's sign. */
  joined: NodeJoined[];
  /** Saturn for Rahu, Mars for Ketu. */
  secondary: NodeGraha;
  /** Grahas 4th and 10th from the node. */
  balancing: { house: 4 | 10; bodies: Graha[] }[];
  /** The bhavas the node acts for, from the dasha-lord readout (cusp, rasi and joined grahas' agendas). */
  agenda: DashaLordReadout;
  importantSubPeriods: ImportantSubPeriod[];
  vargas: NodeVargaEntry[];
}

export type NodeEmphasis = "completion" | "development" | "both" | "even";
export type NodeEmphasisReason = "ketu-lord-with-ketu" | "rahu-lord-with-ketu" | "rahu-lord-with-rahu" | "ketu-lord-with-rahu";
export type NodeHarmonyFactor = "lord-with-other-node" | "lords-together" | "lords-in-signs-of-same-graha" | "lords-in-signs-of-mutual-friends";

/** The seven grahas by the node they stand within 90 degrees of (`NODE_READOUT_METHOD.halves`). */
export interface NodeHalves {
  rahu: Graha[];
  ketu: Graha[];
  /** Exactly 90 degrees from both nodes, in neither half. */
  dividing: Graha[];
  /** 60 to 120 degrees from both nodes, both limits included: little influence from either. They are also listed in their half. */
  between: Graha[];
  /** The half with more grahas. */
  leaning: NodeBody | "even";
  /** Degrees from each node along the ecliptic, 0..180. */
  distances: Record<Graha, { rahu: number; ketu: number }>;
}

/** The seven grahas by the node that moves towards them (`NODE_READOUT_METHOD.approach`). */
export interface NodeApproach {
  /** Grahas Rahu moves towards: in the 180 degrees before Rahu. */
  rahu: Graha[];
  /** Grahas Ketu moves towards: in the 180 degrees before Ketu. */
  ketu: Graha[];
  /** Exactly on a node, approached by neither. */
  conjunct: Graha[];
  /** The node that approaches more grahas. */
  leaning: NodeBody | "even";
}

export interface NodeReadout {
  rahu: NodeReading;
  ketu: NodeReading;
  emphasis: NodeEmphasis;
  emphasisReasons: NodeEmphasisReason[];
  harmony: NodeHarmonyFactor[];
  /** Where the grahas stand: within 90 degrees of Rahu or of Ketu. */
  halves: NodeHalves;
  /** Which backward-moving node reaches each graha first, whichever half it stands in. */
  approach: NodeApproach;
  method: typeof NODE_READOUT_METHOD;
}

export interface NodeReadoutOptions extends DashaLordOptions {
  /** Lajjitaadi states of the grahas (from `getAvasthas` or `getLajjitadiAvasthas`). */
  lajjitadi?: Readonly<Partial<Record<Graha, PlanetLajjitadi>>>;
  /**
   * Rasi longitudes of the grahas and of Rahu, for `halves` and `approach`. Default: the signs and
   * degrees of the facts. Give them when the facts are those of another varga.
   */
  longitudes?: Readonly<Record<Graha | "rahu", number>>;
}

// ---------------------------------------------------------------------------
// Readout
// ---------------------------------------------------------------------------

function grahaFacts(readouts: Readonly<Record<Graha, DashaLordReadout>>, body: Graha, options: NodeReadoutOptions): NodeGraha {
  const r = readouts[body];
  return {
    body,
    house: r.placement.house,
    dignity: r.condition!.dignity,
    rules: r.rules,
    rulesCusps: r.rulesCusps,
    karakaHouses: uniqueSorted(r.agenda.filter((a) => a.source === "natural-karaka" || a.source === "chara-karaka").map((a) => a.house)),
    lajjitadi: options.lajjitadi?.[body] ?? null,
  };
}

function readNode(facts: DashaLordFacts, node: NodeBody, readouts: Readonly<Record<Graha, DashaLordReadout>>, options: NodeReadoutOptions): NodeReading {
  const other: NodeBody = node === "rahu" ? "ketu" : "rahu";
  const ref = facts.signs.lagna;
  const sign = facts.signs[node];
  const degree = facts.degrees[node];
  const lordBody = SIGN_LORDS[sign];
  const lordSign = facts.signs[lordBody];
  const cusps = (facts.cuspSigns ?? []).flatMap((s, i) => (s === sign ? [i + 1] : []));
  const lordFromNodeHouse = houseFrom(sign, lordSign);

  const joined: NodeJoined[] = GRAHAS.filter((g) => facts.signs[g] === sign).map((g) => ({
    ...grahaFacts(readouts, g, options),
    distance: Math.abs(facts.degrees[g] - degree),
  }));
  joined.sort((a, b) => a.distance - b.distance);

  const balancing = ([4, 10] as const).map((house) => ({ house, bodies: GRAHAS.filter((g) => houseFrom(sign, facts.signs[g]) === house) }));

  // Important sub-periods.
  const sub = new Map<Graha | NodeBody, ImportantSubPeriodReason[]>();
  const flag = (g: Graha | NodeBody, reason: ImportantSubPeriodReason) => sub.set(g, [...(sub.get(g) ?? []), reason]);
  flag(lordBody, "node-lord");
  for (const j of joined) flag(j.body, "joined");
  if (node === "rahu") {
    flag("saturn", "rahu-gives-saturn");
    flag("venus", "life-changing");
  } else {
    flag("mars", "ketu-gives-mars");
    flag("jupiter", "enlightening");
  }
  flag(other, "other-node");
  const importantSubPeriods = [...sub.entries()].map(([lord, reasons]) => ({ lord, reasons }));

  // Vargas: collect the bhavas with their reasons, then the vargas that relate to them.
  const bhavaReasons = new Map<number, { reasons: Set<NodeVargaReason>; via: Set<Graha> }>();
  const addBhava = (house: number, reason: NodeVargaReason, via?: Graha) => {
    const entry = bhavaReasons.get(house) ?? { reasons: new Set(), via: new Set() };
    entry.reasons.add(reason);
    if (via) entry.via.add(via);
    bhavaReasons.set(house, entry);
  };
  for (const h of cusps) addBhava(h, "cusp");
  addBhava(houseFrom(ref, sign), "rasi");
  for (const j of joined) {
    for (const h of j.rulesCusps) addBhava(h, "cusp-lord", j.body);
    for (const h of j.rules) addBhava(h, "rasi-lord", j.body);
  }
  const always: readonly VargaDivision[] = node === "rahu" ? [7, 9] : [4];
  const byVarga = new Map<VargaDivision, NodeVargaEntry>();
  const entryFor = (varga: VargaDivision) => {
    const e = byVarga.get(varga) ?? { varga, bhavas: [], karakas: [], always: always.includes(varga), primary: always.includes(varga) };
    byVarga.set(varga, e);
    return e;
  };
  for (const v of always) entryFor(v);
  // Karakas the node joins: the vargas whose karaka the joined graha is, as itself or by its chara role.
  const chara = facts.charaKarakas ?? {};
  const roles = { ...chara, ...(chara.PuK === undefined && chara.MK !== undefined ? { PuK: chara.MK } : {}) };
  for (const j of joined) {
    const as: VargaKaraka[] = [j.body, ...(Object.entries(roles) as [CharaKarakaRole, Graha | "lagna"][]).filter(([, b]) => b === j.body).map(([r]) => r)];
    for (const varga of SUPPORTED_VARGAS) {
      for (const k of as) {
        if (!VARGA_KARAKAS[varga].includes(k)) continue;
        const e = entryFor(varga);
        e.karakas.push({ body: j.body, as: k });
        e.primary = true;
      }
    }
  }
  for (const [house, { reasons, via }] of [...bhavaReasons.entries()].sort((a, b) => a[0] - b[0])) {
    for (const { varga, relations } of getVargasForBhava(house)) {
      const e = entryFor(varga);
      e.bhavas.push({ house, relations, reasons: [...reasons], via: [...via] });
      if (relations.includes("primary")) e.primary = true;
    }
  }
  const vargas = [...byVarga.values()].sort((a, b) => Number(b.primary) - Number(a.primary) || a.varga - b.varga);

  return {
    node,
    role: node === "rahu" ? "develops" : "completes",
    signIndex: sign,
    degree,
    placement: getHousePlacement(houseFrom(ref, sign)),
    cusps,
    lord: grahaFacts(readouts, lordBody, options),
    lordFromLagna: getHousePlacement(houseFrom(ref, lordSign)),
    lordFromNode: { house: lordFromNodeHouse, meaning: LORD_FROM_NODE[lordFromNodeHouse] },
    lordWithNode: lordSign === sign,
    lordWithOtherNode: lordSign === facts.signs[other],
    joined,
    secondary: grahaFacts(readouts, node === "rahu" ? "saturn" : "mars", options),
    balancing,
    agenda: readDashaLord(facts, node, options),
    importantSubPeriods,
    vargas,
  };
}

const chartLongitudes = (facts: DashaLordFacts) =>
  Object.fromEntries([...GRAHAS, "rahu" as const].map((b) => [b, facts.signs[b] * 30 + facts.degrees[b]])) as Record<Graha | "rahu", number>;

/** Absorbs floating-point error at the exact limits, in degrees. */
const LIMIT_TOLERANCE = 1e-9;

const leaningOf = (rahu: readonly Graha[], ketu: readonly Graha[]): NodeBody | "even" =>
  rahu.length > ketu.length ? "rahu" : ketu.length > rahu.length ? "ketu" : "even";

/** The two independent splits of the grahas by the nodal axis: where they stand and which node approaches. */
function splitByNodes(longitudes: Readonly<Record<Graha | "rahu", number>>): { halves: NodeHalves; approach: NodeApproach } {
  const halves: Omit<NodeHalves, "leaning"> = { rahu: [], ketu: [], dividing: [], between: [], distances: {} as NodeHalves["distances"] };
  const approach: Omit<NodeApproach, "leaning"> = { rahu: [], ketu: [], conjunct: [] };
  for (const g of GRAHAS) {
    // Degrees Rahu has to move backwards to reach the graha; Ketu is always opposite Rahu.
    const beforeRahu = normalizeDegrees(longitudes.rahu - longitudes[g]);
    const rahu = Math.min(beforeRahu, 360 - beforeRahu);
    const ketu = 180 - rahu;
    halves.distances[g] = { rahu, ketu };

    if (Math.abs(rahu - 90) <= LIMIT_TOLERANCE) halves.dividing.push(g);
    else halves[rahu < 90 ? "rahu" : "ketu"].push(g);
    if (Math.min(rahu, ketu) >= 60 - LIMIT_TOLERANCE) halves.between.push(g);

    if (Math.min(rahu, ketu) <= LIMIT_TOLERANCE) approach.conjunct.push(g);
    else approach[beforeRahu < 180 ? "rahu" : "ketu"].push(g);
  }
  return {
    halves: { ...halves, leaning: leaningOf(halves.rahu, halves.ketu) },
    approach: { ...approach, leaning: leaningOf(approach.rahu, approach.ketu) },
  };
}

/** Read Rahu and Ketu: their lords, the grahas with them, the sub-periods and vargas to examine, and how the pair balances. */
export function readNodes(facts: DashaLordFacts, options: NodeReadoutOptions = {}): NodeReadout {
  const readouts = Object.fromEntries(GRAHAS.map((g) => [g, readDashaLord(facts, g, options)])) as Record<Graha, DashaLordReadout>;
  const rahu = readNode(facts, "rahu", readouts, options);
  const ketu = readNode(facts, "ketu", readouts, options);

  const emphasisReasons: NodeEmphasisReason[] = [];
  if (ketu.lordWithNode) emphasisReasons.push("ketu-lord-with-ketu");
  if (rahu.lordWithOtherNode) emphasisReasons.push("rahu-lord-with-ketu");
  if (rahu.lordWithNode) emphasisReasons.push("rahu-lord-with-rahu");
  if (ketu.lordWithOtherNode) emphasisReasons.push("ketu-lord-with-rahu");
  const completion = emphasisReasons.some((r) => r === "ketu-lord-with-ketu" || r === "rahu-lord-with-ketu");
  const development = emphasisReasons.some((r) => r === "rahu-lord-with-rahu" || r === "ketu-lord-with-rahu");
  const emphasis: NodeEmphasis = completion && development ? "both" : completion ? "completion" : development ? "development" : "even";

  const harmony: NodeHarmonyFactor[] = [];
  const rl = rahu.lord.body;
  const kl = ketu.lord.body;
  if (rahu.lordWithOtherNode || ketu.lordWithOtherNode) harmony.push("lord-with-other-node");
  if (rl !== kl) {
    if (facts.signs[rl] === facts.signs[kl]) harmony.push("lords-together");
    const rd = SIGN_LORDS[facts.signs[rl]];
    const kd = SIGN_LORDS[facts.signs[kl]];
    if (rd === kd) harmony.push("lords-in-signs-of-same-graha");
    else if (getNaturalRelationship(rd, kd) === "friend" && getNaturalRelationship(kd, rd) === "friend") harmony.push("lords-in-signs-of-mutual-friends");
  } else {
    // Opposite signs never share a lord, but in an even varga both nodes can fall in one sign.
    harmony.push("lords-together");
  }

  return {
    rahu,
    ketu,
    emphasis,
    emphasisReasons,
    harmony,
    ...splitByNodes(options.longitudes ?? chartLongitudes(facts)),
    method: NODE_READOUT_METHOD,
  };
}
