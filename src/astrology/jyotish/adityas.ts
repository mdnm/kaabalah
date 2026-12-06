/**
 * The Aditya circle: one Aditya per 30-degree sign, each travelling with a Rishi, a Gandharva, an
 * Apsara, a Naga, a Yaksha and a Rakshasa (Srimad Bhagavatam 12.11.32-44). Pure lookups on a
 * longitude, an ephemeris wrapper for a birth moment, and an optional heuristic for the main Aditya.
 */

import { getLajjitadiAvasthas, type LajjitadiAvastha, type LajjitadiContribution, type LajjitadiResult } from "./avasthas";
import type { EphemerisUsage, JyotishEphemeris, NodeConvention } from "./bodies";
import { normalizeDegrees } from "./frames";
import { getFrameLongitudes, getJyotishChart, getKarakasInFrame, type VargaFrame } from "./index";
import type { KarakaBody, KarakaScheme } from "./karakas";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import { GRAHAS, type Graha } from "./relationships";

export type AdityaFrame = VargaFrame;
export const ADITYA_FRAMES: readonly AdityaFrame[] = ["tropical", "lahiri", "dhruva"];
export type AdityaRole = "aditya" | "rishi" | "gandharva" | "apsara" | "naga" | "yaksha" | "rakshasa";
export const ADITYA_ROLES: readonly AdityaRole[] = ["aditya", "rishi", "gandharva", "apsara", "naga", "yaksha", "rakshasa"];
export type AdityaRetinueRole = Exclude<AdityaRole, "aditya" | "rishi">;

/** A name in standard IAST (`name`) and as printed in the reference table (`printed`). */
export interface AdityaName {
  name: string;
  printed: string;
}

export interface AdityaRow {
  sign: SignName;
  /** 0 = Aries ... 11 = Pisces. */
  signIndex: number;
  /** Place in the circle: 1 = Pisces (the month Madhu) ... 12 = Aquarius. */
  number: number;
  /** The solar month: its name in the text, as printed, and the lunar month it is identified with. */
  month: AdityaName & { calendar: string };
  /** Verse of Srimad Bhagavatam 12.11 that lists the month's seven. */
  verse: string;
  aditya: AdityaName;
  rishi: AdityaName;
  retinue: Record<AdityaRetinueRole, AdityaName>;
  /** Other spellings of each name: plain ASCII and common variants. */
  aliases: Record<AdityaRole, string[]>;
}

type Seed = [sign: number, month: [string, string, string], verse: number, ...beings: [string, string][]];

// [IAST, printed] for aditya, rishi, gandharva, apsara, naga, yaksha, rakshasa.
const SEEDS: Seed[] = [
  [11, ["Madhu", "Madhu", "Caitra"], 33, ["Dhātā", "Dhaataa"], ["Pulastya", "Pulastya"], ["Tumburu", "Tumburu"], ["Kṛtasthalī", "Kritashali"], ["Vāsuki", "Vaasuki"], ["Rathakṛt", "Rathakrit"], ["Heti", "Hetih"]],
  [0, ["Mādhava", "Madhava", "Vaiśākha"], 34, ["Aryamā", "Aryamaa"], ["Pulaha", "Pulaha"], ["Nārada", "Naarada"], ["Puñjikasthalī", "Punjikastali"], ["Kacchanīra", "Kacchanira"], ["Athaujā", "Athaujaa"], ["Praheti", "Praheti"]],
  [1, ["Śukra", "Shukra", "Jyaiṣṭha"], 35, ["Mitra", "Mitra"], ["Atri", "Atri"], ["Hāhā", "Hahaa"], ["Menakā", "Menakaa"], ["Takṣaka", "Takshaka"], ["Rathasvana", "Rathasvana"], ["Pauruṣeya", "Puarusheya"]],
  [2, ["Śuci", "Shuci", "Āṣāḍha"], 36, ["Varuṇa", "Varuna"], ["Vasiṣṭha", "Vasishtha"], ["Hūhū", "Huhuu"], ["Rambhā", "rambhaa"], ["Śukra", "Shukra"], ["Citrasvana", "Citrasvana"], ["Sahajanya", "Sahajanya"]],
  [3, ["Nabhas", "Nabhas", "Śrāvaṇa"], 37, ["Indra", "Indra"], ["Aṅgirā", "Angiras"], ["Viśvāvasu", "Vishvaavasu"], ["Pramlocā", "Pramlocaa"], ["Elāpatra", "Elaapatra"], ["Śrotā", "Shrotaa"], ["Varya", "Varya"]],
  [4, ["Nabhasya", "Nabhasya", "Bhādra"], 38, ["Vivasvān", "Vivasvaan"], ["Bhṛgu", "Bhrigu"], ["Ugrasena", "Ugrasena"], ["Anumlocā", "Anumloca"], ["Śaṅkhapāla", "Shaghhapaala"], ["Āsāraṇa", "Aasaarana"], ["Vyāghra", "Vyaaghra"]],
  [5, ["Iṣa", "Isha", "Āśvina"], 43, ["Tvaṣṭā", "Tvasta"], ["Jamadagni", "Jamadagni"], ["Dhṛtarāṣṭra", "Dhritaraashtra"], ["Tilottamā", "Tilottamaa"], ["Kambala", "Kambala"], ["Śatajit", "Shatajit"], ["Brahmāpeta", "Brahmaapeta"]],
  [6, ["Ūrja", "Urja", "Kārttika"], 44, ["Viṣṇu", "Vishnu"], ["Viśvāmitra", "Vishvaamitra"], ["Sūryavarcā", "Suuryavarcas"], ["Rambhā", "Rambhaa"], ["Aśvatara", "Aashvatara"], ["Satyajit", "Satyajit"], ["Makhāpeta", "Makhaapeta"]],
  [7, ["Sahas", "Saha", "Mārgaśīrṣa"], 41, ["Aṁśu", "Amshu"], ["Kaśyapa", "Kashayapa"], ["Ṛtasena", "Ritasena"], ["Urvaśī", "Urvashi"], ["Mahāśaṅkha", "Mahaashankha"], ["Tārkṣya", "Taarkshya"], ["Vidyucchatru", "Vidyucchatru"]],
  [8, ["Puṣya", "Pushya", "Pauṣa"], 42, ["Bhaga", "Bhaga"], ["Āyur", "Aayu"], ["Ariṣṭanemi", "AriShtanemi"], ["Pūrvacitti", "Puurvacitti"], ["Karkoṭaka", "Karkotaka"], ["Ūrṇa", "Uurna"], ["Sphūrja", "Sphuurja"]],
  [9, ["Tapas", "Tapas", "Māgha"], 39, ["Pūṣā", "Puusa"], ["Gautama", "Guatama"], ["Suṣeṇa", "Sushena"], ["Ghṛtācī", "Ghritaaci"], ["Dhanañjaya", "Dhananjaya"], ["Suruci", "Surici"], ["Vāta", "Vaata"]],
  [10, ["Tapasya", "Tapasya", "Phālguna"], 40, ["Parjanya", "Parjanya"], ["Bharadvāja", "Bharadvaaja"], ["Viśva", "Vishva"], ["Senajit", "Senajit"], ["Airāvata", "Airaavata"], ["Ṛtu", "Kratu"], ["Varcā", "Varcaa"]],
];

/** Common variant spellings beyond the plain ASCII form (stem forms and the English rendering). */
const EXTRA_ALIASES: Readonly<Record<string, readonly string[]>> = {
  Dhātā: ["Dhatri"],
  Aryamā: ["Aryaman"],
  Tvaṣṭā: ["Tvashtri"],
  Vivasvān: ["Vivasvat"],
  Pūṣā: ["Pushan"],
  Aṅgirā: ["Angiras"],
  Āyur: ["Ayu"],
  Kambala: ["Kambalashva"],
  Sūryavarcā: ["Suryavarcas"],
};

/** Plain ASCII spelling of an IAST name (ś, ṣ -> sh; ṛ -> ri; long vowels and dots dropped). */
export function adityaAscii(iast: string): string {
  return iast
    .replace(/[ŚṢ]/g, "Sh")
    .replace(/[śṣ]/g, "sh")
    .replace(/Ṛ/g, "Ri")
    .replace(/ṛ/g, "ri")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function aliasesOf(name: AdityaName): string[] {
  const out = new Set<string>([adityaAscii(name.name), ...(EXTRA_ALIASES[name.name] ?? [])]);
  if (name.printed.toLowerCase() !== name.name.toLowerCase()) out.add(name.printed);
  out.delete(name.name);
  return [...out];
}

/** The twelve Adityas and their retinue, ordered by `number` (1 = Pisces). */
export const ADITYA_TABLE: readonly AdityaRow[] = Object.freeze(
  SEEDS.map(([signIndex, [month, printedMonth, calendar], verse, ...beings], i): AdityaRow => {
    const names = beings.map(([name, printed]) => ({ name, printed }));
    const [aditya, rishi, gandharva, apsara, naga, yaksha, rakshasa] = names;
    return {
      sign: TROPICAL_SIGNS[signIndex],
      signIndex,
      number: i + 1,
      month: { name: month, printed: printedMonth, calendar },
      verse: `12.11.${verse}`,
      aditya,
      rishi,
      retinue: { gandharva, apsara, naga, yaksha, rakshasa },
      aliases: Object.fromEntries(ADITYA_ROLES.map((role, k) => [role, aliasesOf(names[k])])) as Record<AdityaRole, string[]>,
    };
  })
);

const BY_SIGN: readonly AdityaRow[] = [...ADITYA_TABLE].sort((a, b) => a.signIndex - b.signIndex);

export const ADITYA_METHOD = Object.freeze({
  source:
    "Srimad Bhagavatam 12.11.32-44: the Lord as the sun travels through the twelve months beginning with Madhu, and in each month a different Aditya travels with a Rishi, a Gandharva, an Apsara, a Naga, a Yaksha and a Rakshasa. Other Puranas give other orders; this table follows the Bhagavatam, where Vishnu is the eighth.",
  signs:
    "One Aditya per 30-degree sign with hard boundaries: bodies share an Aditya only by being in the same sign. The month Madhu (the first, Dhata) is placed on Pisces, Madhava (Aryama) on Aries, and so on round the zodiac, so that Madhu is the month of the Sun in tropical Pisces.",
  months:
    "The verses list the months as Madhu, Madhava, Shukra, Shuci, Nabhas, Nabhasya, Tapas, Tapasya, Sahas, Pushya, Isha, Urja; the circle runs in calendar order (Isha on Virgo, Urja on Libra, Sahas on Scorpio, Pushya on Sagittarius, Tapas on Capricorn, Tapasya on Aquarius).",
  frame: "Tropical signs by default; lahiri and dhruva are options. getAditya reads a longitude already in the chosen frame and converts nothing.",
  layer: "Rasi (D1) only.",
  primary: ["aditya", "rishi"] as readonly AdityaRole[],
  provisional: ["gandharva", "apsara", "naga", "yaksha", "rakshasa"] as readonly AdityaRole[],
  provisionalNote:
    "The Aditya and the Rishi carry most of the weight and are taken as settled. The other five travel with the Aditya and are minor; the companion lists may hold one or two errors, not yet identified, so they are marked provisional.",
  roles: "The Sanskrit verses list the seven names without labels; the role of each companion follows the standard translation of the verses.",
  names:
    "`name` is the standard IAST spelling checked against the verse; `printed` keeps the spelling of the reference table; `aliases` adds the plain ASCII spelling and common variants.",
  printedDifferences: [
    "Shuci (Gemini): the reference table lists Sahajanya as the Yaksha and Citrasvana as the Rakshasa; the verse's translation (12.11.36) gives Citrasvana as the Yaksha and Sahajanya as the Rakshasa, which is followed here.",
    "Tapasya (Aquarius): the reference table prints the Yaksha as Kratu; the verse (12.11.40) reads Ritu.",
    "Isha (Virgo): the Naga is Kambala in the verse (12.11.43); the translation renders it Kambalashva.",
    "Rambha is the Apsara of both Shuci (12.11.36) and Urja (12.11.44) in the verses themselves.",
  ],
});

export interface AdityaPlacement extends AdityaRow {
  frame: AdityaFrame;
  longitude: number;
  degreeInSign: number;
}

export interface AdityaOptions {
  /** Frame the longitude is in (echoed only). Default "tropical". */
  frame?: AdityaFrame;
}

function assertFrame(frame: string): asserts frame is AdityaFrame {
  if (!(ADITYA_FRAMES as readonly string[]).includes(frame)) throw new Error('frame must be "tropical", "lahiri" or "dhruva"');
}

/** The row of a sign (0 = Aries ... 11 = Pisces). */
export function getAdityaForSign(signIndex: number): AdityaRow {
  if (!Number.isInteger(signIndex) || signIndex < 0 || signIndex > 11) throw new Error("signIndex must be an integer 0..11");
  return BY_SIGN[signIndex];
}

/** The Aditya and retinue of the sign that holds a longitude, already in the chosen frame. */
export function getAditya(longitude: number, options: AdityaOptions = {}): AdityaPlacement {
  const frame = options.frame ?? "tropical";
  assertFrame(frame);
  if (!Number.isFinite(longitude)) throw new Error("longitude must be finite");
  const lon = normalizeDegrees(longitude);
  const signIndex = Math.min(11, Math.floor(lon / 30));
  return { ...getAdityaForSign(signIndex), frame, longitude: lon, degreeInSign: lon - signIndex * 30 };
}

// ---------------------------------------------------------------------------
// Ephemeris wrapper
// ---------------------------------------------------------------------------

export const ADITYA_BODIES = ["lagna", "sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"] as const;
export type AdityaBody = (typeof ADITYA_BODIES)[number];

export interface AdityaGroup {
  number: number;
  sign: SignName;
  signIndex: number;
  aditya: AdityaName;
  rishi: AdityaName;
  bodies: AdityaBody[];
}

export interface AdityaChartInput {
  /** UT instant of birth. */
  date: Date;
  latitude: number;
  longitude: number;
  /** Default "tropical". */
  frame?: AdityaFrame;
  /** Rahu/Ketu convention. Default "mean". */
  node?: NodeConvention;
  /** Chara karaka scheme for the Atmakaraka (used by the main-Aditya heuristic). Default 7. */
  karakaScheme?: KarakaScheme;
  ephemeris?: JyotishEphemeris;
  strictEphemeris?: boolean;
}

export interface AdityaChart {
  frame: AdityaFrame;
  node: NodeConvention;
  /** Longitudes in the chosen frame. */
  longitudes: Record<AdityaBody, number>;
  bodies: Record<AdityaBody, AdityaPlacement>;
  /** Occupied Adityas in circle order, with the bodies that share each. */
  bySign: AdityaGroup[];
  /** Atmakaraka ranked on the chosen frame's degrees. */
  atmakaraka: KarakaBody;
  karakaScheme: KarakaScheme;
  method: typeof ADITYA_METHOD;
  ephemerisUsage: EphemerisUsage;
}

/** Group bodies by the Aditya of their sign, in circle order. */
export function groupByAditya<B extends string>(placements: Readonly<Partial<Record<B, Pick<AdityaPlacement, "signIndex">>>>, order: readonly B[]) {
  const groups = new Map<number, { row: AdityaRow; bodies: B[] }>();
  for (const body of order) {
    const p = placements[body];
    if (!p) continue;
    const row = getAdityaForSign(p.signIndex);
    const g = groups.get(row.number) ?? { row, bodies: [] };
    g.bodies.push(body);
    groups.set(row.number, g);
  }
  return [...groups.values()]
    .sort((a, b) => a.row.number - b.row.number)
    .map(({ row, bodies }) => ({ number: row.number, sign: row.sign, signIndex: row.signIndex, aditya: row.aditya, rishi: row.rishi, bodies }));
}

/** The Aditya of the lagna, the seven planets, Rahu and Ketu at a birth moment. Requires Swiss Ephemeris. */
export function getAdityaChart(input: AdityaChartInput): AdityaChart {
  const frame = input.frame ?? "tropical";
  assertFrame(frame);
  const node = input.node ?? "mean";
  const karakaScheme = input.karakaScheme ?? 7;
  const chart = getJyotishChart({
    date: input.date,
    latitude: input.latitude,
    longitude: input.longitude,
    node,
    karakaScheme,
    ephemeris: input.ephemeris,
    strictEphemeris: input.strictEphemeris,
  });
  const all = getFrameLongitudes(chart, frame);
  const longitudes = {} as Record<AdityaBody, number>;
  const bodies = {} as Record<AdityaBody, AdityaPlacement>;
  for (const body of ADITYA_BODIES) {
    if (all[body] === undefined) throw new Error(`Missing point ${body}`);
    longitudes[body] = all[body];
    bodies[body] = getAditya(all[body], { frame });
  }
  const atmakaraka = getKarakasInFrame(chart, frame, karakaScheme).entries.find((e) => e.rank === 1)!.body;
  return {
    frame,
    node,
    longitudes,
    bodies,
    bySign: groupByAditya(bodies, ADITYA_BODIES),
    atmakaraka,
    karakaScheme,
    method: ADITYA_METHOD,
    ephemerisUsage: chart.ephemerisUsage,
  };
}

// ---------------------------------------------------------------------------
// Main Aditya (heuristic)
// ---------------------------------------------------------------------------

export type MainAdityaHealth = "none" | "states" | "net";

export const MAIN_ADITYA_METHOD = Object.freeze({
  status: "Heuristic: a rule of thumb, not part of the source table.",
  count: "Count the seven planets (Sun to Saturn) in each Aditya, on the rasi layer.",
  nodes:
    "Rahu and Ketu are left out, unless a node makes the planet it joins Lajjita (read from the Lajjitaadi contributions that name the node); that node is then counted in its Aditya.",
  main: "The Aditya with the most planets is the main one.",
  weights:
    "Ties and the ranking use a weighted score: the Atmakaraka, the Sun and the Moon weigh `special` (default 2), the other counted bodies `other` (default 1); a body that is both (the Sun as Atmakaraka) counts once at the special weight.",
  health:
    "Further tie-break (configurable): 'states' adds +1 for each favourable Lajjitaadi state (Mudita, Garvita) and -1 for each unfavourable one (Kshudhita, Kshobhita, Lajjita, Trishita) of the planets in the Aditya; 'net' sums their weighted-mode Shad Bala nets; 'none' skips it. Remaining ties fall to circle order and are flagged.",
  influences:
    "For each planet, its dominant influence: the Lajjitaadi contribution of another body with the largest Shad Bala change (weighted mode) or, in BPHS mode, conjunction over aspect (by strength) over sign lord; favourable when it comes from Mudita or Garvita.",
  lajjitadi: "Lajjitaadi in BPHS mode on the rasi unless a result is supplied (for example the weighted one from getAvasthas).",
});

const FAVOURABLE: readonly LajjitadiAvastha[] = ["mudita", "garvita"];

export interface MainAdityaWeights {
  special: number;
  other: number;
}

export interface MainAdityaOptions {
  weights?: Partial<MainAdityaWeights>;
  /** Default "states". "net" needs a weighted Lajjitaadi result. */
  health?: MainAdityaHealth;
  /** Lajjitaadi result to read; default BPHS mode on the chart's longitudes. */
  lajjitadi?: LajjitadiResult;
}

export interface AdityaInfluence {
  /** The body that influences the planet. */
  by: Graha | "rahu" | "ketu";
  avastha: LajjitadiAvastha;
  source: LajjitadiContribution["source"];
  favorable: boolean;
  shadBalaDelta?: number;
}

export interface MainAdityaEntry {
  number: number;
  sign: SignName;
  signIndex: number;
  aditya: AdityaName;
  rishi: AdityaName;
  /** Counted bodies: planets, plus a node only when it shames a planet. */
  planets: (Graha | "rahu" | "ketu")[];
  count: number;
  weightedScore: number;
  health?: number;
  includesAK: boolean;
  includesSun: boolean;
  includesMoon: boolean;
  /** Dominant Lajjitaadi influence on each planet in this Aditya (null when none). */
  influences: Partial<Record<Graha, AdityaInfluence | null>>;
}

export interface MainAdityaResult {
  method: "heuristic";
  rule: typeof MAIN_ADITYA_METHOD;
  ranking: MainAdityaEntry[];
  main: MainAdityaEntry;
  /** True when the top two are equal on every criterion used. */
  tied: boolean;
  /** What decided the main Aditya over the runner-up. */
  decidedBy: "count" | "weightedScore" | "health" | "circleOrder" | "only";
  weights: MainAdityaWeights;
  health: MainAdityaHealth;
  /** True when neither node was counted. */
  nodesExcluded: boolean;
  nodesCounted: { node: "rahu" | "ketu"; shames: Graha[] }[];
  notes: string[];
}

export type MainAdityaChart = Pick<AdityaChart, "longitudes" | "atmakaraka">;

function sourceRank(c: LajjitadiContribution): number {
  if (c.source === "conjunction" || c.source === "node-conjunction") return 3;
  if (c.source === "same-lord") return 2.5;
  if (c.source === "aspect") return 1 + (c.aspect ?? 60) / 60;
  if (c.source === "sign") return 1;
  return 0;
}

function dominantInfluence(lajjitadi: LajjitadiResult, planet: Graha): AdityaInfluence | null {
  const weighted = lajjitadi.mode === "weighted";
  let best: { score: number; value: AdityaInfluence } | null = null;
  for (const entry of lajjitadi.planets[planet].avasthas) {
    for (const c of entry.contributions) {
      if (c.planet === planet) continue;
      const score = weighted ? Math.abs(c.shadBalaDelta ?? 0) : sourceRank(c);
      if (best && score <= best.score) continue;
      best = {
        score,
        value: {
          by: c.planet,
          avastha: entry.avastha,
          source: c.source,
          favorable: FAVOURABLE.includes(entry.avastha),
          ...(c.shadBalaDelta !== undefined ? { shadBalaDelta: c.shadBalaDelta } : {}),
        },
      };
    }
  }
  return best?.value ?? null;
}

/**
 * Ranks the Adityas by the planets they hold (heuristic). `chart` is an Aditya chart (or its
 * longitudes, lagna included, and Atmakaraka).
 */
export function getMainAditya(chart: MainAdityaChart, options: MainAdityaOptions = {}): MainAdityaResult {
  const weights: MainAdityaWeights = { special: options.weights?.special ?? 2, other: options.weights?.other ?? 1 };
  for (const [k, v] of Object.entries(weights)) if (!Number.isFinite(v) || v < 0) throw new Error(`weights.${k} must be a non-negative number`);
  const health = options.health ?? "states";
  if (!["none", "states", "net"].includes(health)) throw new Error('health must be "none", "states" or "net"');
  const { longitudes } = chart;
  const lajjitadi =
    options.lajjitadi ??
    getLajjitadiAvasthas(
      { longitudes: { ...Object.fromEntries(GRAHAS.map((g) => [g, longitudes[g]])), rahu: longitudes.rahu, ketu: longitudes.ketu } as never, ascendant: longitudes.lagna },
      { mode: "bphs" }
    );
  if (health === "net" && lajjitadi.mode !== "weighted") throw new Error('health "net" needs a weighted Lajjitaadi result');

  const shamed = new Map<"rahu" | "ketu", Graha[]>();
  for (const g of GRAHAS) {
    for (const entry of lajjitadi.planets[g].avasthas) {
      if (entry.avastha !== "lajjita") continue;
      for (const c of entry.contributions) {
        if (c.source === "node-conjunction" && (c.planet === "rahu" || c.planet === "ketu")) shamed.set(c.planet, [...(shamed.get(c.planet) ?? []), g]);
      }
    }
  }
  const nodesCounted = [...shamed.entries()].map(([node, shames]) => ({ node, shames: [...new Set(shames)] }));
  const counted: (Graha | "rahu" | "ketu")[] = [...GRAHAS, ...nodesCounted.map((n) => n.node)];

  const signOf = (lon: number) => Math.min(11, Math.floor(normalizeDegrees(lon) / 30));
  const special = (b: Graha | "rahu" | "ketu") => b === chart.atmakaraka || b === "sun" || b === "moon";
  const healthOf = (g: Graha): number => {
    const p = lajjitadi.planets[g];
    if (health === "net") return p.net?.value ?? 0;
    return p.avasthas.reduce((s, a) => s + (FAVOURABLE.includes(a.avastha) ? 1 : -1), 0);
  };

  const groups = new Map<number, (Graha | "rahu" | "ketu")[]>();
  for (const b of counted) {
    const s = signOf(longitudes[b]);
    groups.set(s, [...(groups.get(s) ?? []), b]);
  }
  const ranking: MainAdityaEntry[] = [...groups.entries()].map(([signIndex, planets]) => {
    const row = getAdityaForSign(signIndex);
    const grahas = planets.filter((p): p is Graha => (GRAHAS as readonly string[]).includes(p));
    const entry: MainAdityaEntry = {
      number: row.number,
      sign: row.sign,
      signIndex,
      aditya: row.aditya,
      rishi: row.rishi,
      planets,
      count: planets.length,
      weightedScore: planets.reduce((s, p) => s + (special(p) ? weights.special : weights.other), 0),
      includesAK: planets.includes(chart.atmakaraka),
      includesSun: planets.includes("sun"),
      includesMoon: planets.includes("moon"),
      influences: Object.fromEntries(grahas.map((g) => [g, dominantInfluence(lajjitadi, g)])),
    };
    if (health !== "none") entry.health = grahas.reduce((s, g) => s + healthOf(g), 0);
    return entry;
  });
  const criteria: ((e: MainAdityaEntry) => number)[] = [(e) => e.count, (e) => e.weightedScore, ...(health !== "none" ? [(e: MainAdityaEntry) => e.health!] : [])];
  ranking.sort((a, b) => {
    for (const f of criteria) if (f(a) !== f(b)) return f(b) - f(a);
    return a.number - b.number;
  });

  const [first, second] = ranking;
  const names = ["count", "weightedScore", "health"] as const;
  let decidedBy: MainAdityaResult["decidedBy"] = second ? "circleOrder" : "only";
  if (second) {
    const k = criteria.findIndex((f) => f(first) !== f(second));
    if (k >= 0) decidedBy = names[k];
  }
  const tied = decidedBy === "circleOrder";
  const notes: string[] = [];
  if (tied) notes.push(`${first.aditya.name} and ${second.aditya.name} are equal on every criterion; the first in circle order is listed as main.`);
  if (nodesCounted.length) notes.push(`Counted ${nodesCounted.map((n) => `${n.node} (shames ${n.shames.join(", ")})`).join("; ")}.`);

  return {
    method: "heuristic",
    rule: MAIN_ADITYA_METHOD,
    ranking,
    main: first,
    tied,
    decidedBy,
    weights,
    health,
    nodesExcluded: nodesCounted.length === 0,
    nodesCounted,
    notes,
  };
}
