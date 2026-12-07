/**
 * The Aditya circle: one Aditya per 30-degree sign, each travelling with a Rishi, a Gandharva, an
 * Apsara, a Naga, a Yaksha and a Rakshasa (Srimad Bhagavatam 12.11.32-44). Pure lookups on a
 * longitude, an ephemeris wrapper for a birth moment, and an optional heuristic for the main Aditya.
 */

import profiles from "./aditya-profiles.json";
import { getLajjitadiAvasthas, type LajjitadiAvastha, type LajjitadiContribution, type LajjitadiResult } from "./avasthas";
import type { EphemerisUsage, JyotishEphemeris, NodeConvention } from "./bodies";
import { normalizeDegrees } from "./frames";
import { getFrameLongitudes, getJyotishChart, getKarakasInFrame, type VargaFrame } from "./index";
import type { KarakaBody, KarakaScheme } from "./karakas";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import { EXALTATION, GRAHAS, MULATRIKONA, SIGN_LORDS, type Graha } from "./relationships";

export type AdityaFrame = VargaFrame;
export const ADITYA_FRAMES: readonly AdityaFrame[] = ["tropical", "lahiri", "dhruva"];
export type AdityaRole = "aditya" | "rishi" | "gandharva" | "apsara" | "naga" | "yaksha" | "rakshasa";
export const ADITYA_ROLES: readonly AdityaRole[] = ["aditya", "rishi", "gandharva", "apsara", "naga", "yaksha", "rakshasa"];
export type AdityaRetinueRole = Exclude<AdityaRole, "aditya" | "rishi">;

/**
 * A name in standard IAST (`name`) and as printed in the reference table (`printed`; the source
 * text's spelling for a being that table lacks). `bhagavatam` is the being the verse puts in this
 * role, when the circle follows another reading.
 */
export interface AdityaName {
  name: string;
  printed: string;
  bhagavatam?: string;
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

type Seed = [sign: number, month: [string, string, string], verse: number, ...beings: ([string, string] | [string, string, string])[]];

// [IAST, printed, verse's being when different] for aditya, rishi, gandharva, apsara, naga, yaksha, rakshasa.
const SEEDS: Seed[] = [
  [11, ["Madhu", "Madhu", "Caitra"], 33, ["Dhātā", "Dhaataa"], ["Pulastya", "Pulastya"], ["Tumburu", "Tumburu"], ["Kṛtasthalī", "Kritashali"], ["Vāsuki", "Vaasuki"], ["Rathakṛt", "Rathakrit"], ["Heti", "Hetih"]],
  [0, ["Mādhava", "Madhava", "Vaiśākha"], 34, ["Aryamā", "Aryamaa"], ["Pulaha", "Pulaha"], ["Nārada", "Naarada"], ["Puñjikasthalī", "Punjikastali"], ["Kacchanīra", "Kacchanira"], ["Athaujā", "Athaujaa"], ["Praheti", "Praheti"]],
  [1, ["Śukra", "Shukra", "Jyaiṣṭha"], 35, ["Mitra", "Mitra"], ["Atri", "Atri"], ["Hāhā", "Hahaa"], ["Menakā", "Menakaa"], ["Takṣaka", "Takshaka"], ["Rathasvana", "Rathasvana"], ["Pauruṣeya", "Puarusheya"]],
  [2, ["Śuci", "Shuci", "Āṣāḍha"], 36, ["Varuṇa", "Varuna"], ["Vasiṣṭha", "Vasishtha"], ["Hūhū", "Huhuu"], ["Sahajanyā", "Sahajanya", "Rambhā"], ["Śukra", "Shukra"], ["Rathacitra", "Rathacitra", "Citrasvana"], ["Citrasvana", "Citrasvana", "Sahajanya"]],
  [3, ["Nabhas", "Nabhas", "Śrāvaṇa"], 37, ["Indra", "Indra"], ["Aṅgirā", "Angiras"], ["Viśvāvasu", "Vishvaavasu"], ["Pramlocā", "Pramlocaa"], ["Elāpatra", "Elaapatra"], ["Śrotā", "Shrotaa"], ["Varya", "Varya"]],
  [4, ["Nabhasya", "Nabhasya", "Bhādra"], 38, ["Vivasvān", "Vivasvaan"], ["Bhṛgu", "Bhrigu"], ["Ugrasena", "Ugrasena"], ["Anumlocā", "Anumloca"], ["Śaṅkhapāla", "Shaghhapaala"], ["Āsāraṇa", "Aasaarana"], ["Vyāghra", "Vyaaghra"]],
  [5, ["Iṣa", "Isha", "Āśvina"], 43, ["Tvaṣṭā", "Tvasta"], ["Jamadagni", "Jamadagni"], ["Dhṛtarāṣṭra", "Dhritaraashtra"], ["Tilottamā", "Tilottamaa"], ["Kambala", "Kambala"], ["Śatajit", "Shatajit"], ["Brahmāpeta", "Brahmaapeta"]],
  [6, ["Ūrja", "Urja", "Kārttika"], 44, ["Viṣṇu", "Vishnu"], ["Viśvāmitra", "Vishvaamitra"], ["Sūryavarcā", "Suuryavarcas"], ["Rambhā", "Rambhaa"], ["Aśvatara", "Aashvatara"], ["Satyajit", "Satyajit"], ["Makhāpeta", "Makhaapeta"]],
  [7, ["Sahas", "Saha", "Mārgaśīrṣa"], 41, ["Aṁśu", "Amshu"], ["Kaśyapa", "Kashayapa"], ["Ṛtasena", "Ritasena"], ["Urvaśī", "Urvashi"], ["Mahāśaṅkha", "Mahaashankha"], ["Tārkṣya", "Taarkshya"], ["Vidyucchatru", "Vidyucchatru"]],
  [8, ["Puṣya", "Pushya", "Pauṣa"], 42, ["Bhaga", "Bhaga"], ["Āyur", "Aayu"], ["Ūrṇa", "Uurna", "Ariṣṭanemi"], ["Pūrvacitti", "Puurvacitti"], ["Karkoṭaka", "Karkotaka"], ["Ariṣṭanemi", "AriShtanemi", "Ūrṇa"], ["Sphūrja", "Sphuurja"]],
  [9, ["Tapas", "Tapas", "Māgha"], 39, ["Pūṣā", "Puusa"], ["Gautama", "Guatama"], ["Suruci", "Surici", "Suṣeṇa"], ["Ghṛtācī", "Ghritaaci"], ["Dhanañjaya", "Dhananjaya"], ["Suṣeṇa", "Sushena", "Suruci"], ["Vāta", "Vaata"]],
  [10, ["Tapasya", "Tapasya", "Phālguna"], 40, ["Parjanya", "Parjanya"], ["Bharadvāja", "Bharadvaaja"], ["Viśvāvasu", "Vishva", "Viśva"], ["Viśvācī", "Visvaci", "Senajit"], ["Airāvata", "Airaavata"], ["Senajit", "Senajit", "Ṛtu"], ["Varcā", "Varcaa"]],
];

/** Common variant spellings beyond the plain ASCII form (stem forms and the English rendering). */
const EXTRA_ALIASES: Readonly<Record<string, readonly string[]>> = {
  Dhātā: ["Dhatri"],
  Aryamā: ["Aryaman"],
  Tvaṣṭā: ["Tvashtri"],
  Vivasvān: ["Vivasvat"],
  Pūṣā: ["Pushan"],
  Aṅgirā: ["Angiras"],
  Āyur: ["Ayu", "Kratu"],
  Viśvāvasu: ["Vishva"],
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
    const names: AdityaName[] = beings.map(([name, printed, bhagavatam]) => (bhagavatam ? { name, printed, bhagavatam } : { name, printed }));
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
  /** Roles still unsettled (none since the source's own lists were checked). */
  provisional: [] as readonly AdityaRole[],
  importance:
    "The Aditya and the Rishi carry most of the weight; the other five travel with the Aditya and are minor. All seven follow the source's lists; in four months these differ from the verses (see `companionReadings`).",
  roles: "The Sanskrit verses list the seven names without labels; the roles follow the source's lists, which agree with the standard translation of the verses except in the four months of `companionReadings`.",
  companionReadings: [
    "Shuci (Gemini): Sahajanya is the Apsara, Rathacitra the Yaksha and Citrasvana the Rakshasa. The verse (12.11.36) names Rambha, Sahajanya and Citrasvana, which gives Rambha to two months (also Urja, 12.11.44); Sahajanya as Shuci's Apsara and Rathacitra, paired with Rathasvana as the two summer months (Shatapatha Brahmana 8.6.1.17), follow the other Puranic lists.",
    "Pushya (Sagittarius): Urna is the Gandharva and Arishtanemi the Yaksha; the verse's translation (12.11.42) gives the reverse.",
    "Tapas (Capricorn): Sushena is the Yaksha and Suruci the Gandharva; the verse's translation (12.11.39) gives the reverse.",
    "Tapasya (Aquarius): Vishvavasu (the verse's Vishva) is the Gandharva, Vishvaci the Apsara and Senajit the Yaksha. The verse (12.11.40) has Senajit as the Apsara and Ritu (Kratu in another reading) as the Yaksha; Kratu is taken as the Rishi of Pushya (Vishnu Purana), of whom Ayu is a rarer name.",
  ],
  names:
    "`name` is the standard IAST spelling; `printed` keeps the spelling of the reference table (or of the source text for a being that table lacks); `bhagavatam` names the being the verse puts in that role where the circle differs; `aliases` adds the plain ASCII spelling and common variants.",
  printedDifferences: [
    "Shuci (Gemini): the reference table keeps the verse's Rambha as the Apsara and lists Sahajanya as the Yaksha and Citrasvana as the Rakshasa.",
    "Pushya, Tapas and Tapasya: the reference table keeps the verse's beings and roles (with Kratu as Tapasya's Yaksha).",
    "Isha (Virgo): the Naga is Kambala in the verse (12.11.43); the translation renders it Kambalashva.",
  ],
});

// ---------------------------------------------------------------------------
// Rasi structure
// ---------------------------------------------------------------------------

export const ADITYA_RASI_STRUCTURE_METHOD = Object.freeze({
  basis:
    "The structure of the n-th Aditya is read from the n-th rasi counted from Aries (Dhata, the first, reads Aries; Aryama Taurus; ... Parjanya Pisces), while the Aditya itself sits one sign earlier in the sky (Dhata on tropical Pisces).",
  steps: [
    "1. The lord of the rasi and its nature.",
    "2. The other rasi the lord rules, as a house counted from the rasi (the Sun and the Moon rule one rasi only).",
    "3. The rasi where the lord is exalted, as a house from the rasi.",
    "4. The rasi where the lord is debilitated, as a house from the rasi.",
    "5. The graha exalted in the rasi, if any: how many houses the rasi is from that graha's mulatrikona, then how many houses it is from the rasi to that graha's own rasis.",
    "6. The graha debilitated in the rasi, if any: the same two counts.",
  ],
  counting: "Houses are counted inclusively by sign (the rasi itself is 1). The seven grahas only; Rahu and Ketu are left out.",
});

export interface AdityaStructureSign {
  signIndex: number;
  sign: SignName;
  /** House counted from the rasi in question (itself 1). */
  house: number;
}

export interface AdityaDignityGraha {
  planet: Graha;
  /** The graha's mulatrikona rasi, and how many houses the rasi in question is from it. */
  mulatrikona: { signIndex: number; sign: SignName; housesToRasi: number };
  /** The graha's own rasis, as houses from the rasi in question. */
  own: AdityaStructureSign[];
}

export interface AdityaRasiStructure {
  number: number;
  aditya: AdityaName;
  basis: "number";
  /** The rasi whose structure is read (the n-th from Aries). */
  rasi: { signIndex: number; sign: SignName };
  lord: Graha;
  lordOtherSign: AdityaStructureSign | null;
  lordExaltation: AdityaStructureSign;
  lordDebilitation: AdityaStructureSign;
  exalted: AdityaDignityGraha | null;
  debilitated: AdityaDignityGraha | null;
  method: typeof ADITYA_RASI_STRUCTURE_METHOD;
}

const houseFromSign = (from: number, to: number) => ((to - from + 12) % 12) + 1;
const ownSigns = (g: Graha) => SIGN_LORDS.map((lord, i) => (lord === g ? i : -1)).filter((i) => i >= 0);

function dignityGraha(planet: Graha, rasi: number): AdityaDignityGraha {
  const mt = MULATRIKONA[planet].signIndex;
  return {
    planet,
    mulatrikona: { signIndex: mt, sign: TROPICAL_SIGNS[mt], housesToRasi: houseFromSign(mt, rasi) },
    own: ownSigns(planet).map((s) => ({ signIndex: s, sign: TROPICAL_SIGNS[s], house: houseFromSign(rasi, s) })),
  };
}

/** The rasi structure of the Aditya numbered `number` (1 = Dhata ... 12 = Parjanya). */
export function getAdityaRasiStructure(number: number): AdityaRasiStructure {
  if (!Number.isInteger(number) || number < 1 || number > 12) throw new Error("number must be an integer 1..12");
  const row = ADITYA_TABLE[number - 1];
  const rasi = number - 1;
  const at = (s: number): AdityaStructureSign => ({ signIndex: s, sign: TROPICAL_SIGNS[s], house: houseFromSign(rasi, s) });
  const lord = SIGN_LORDS[rasi];
  const other = ownSigns(lord).find((s) => s !== rasi);
  const exaltedIn = (s: number) => GRAHAS.find((g) => EXALTATION[g].signIndex === s);
  const ex = exaltedIn(rasi);
  const deb = exaltedIn((rasi + 6) % 12);
  return {
    number,
    aditya: row.aditya,
    basis: "number",
    rasi: { signIndex: rasi, sign: TROPICAL_SIGNS[rasi] },
    lord,
    lordOtherSign: other === undefined ? null : at(other),
    lordExaltation: at(EXALTATION[lord].signIndex),
    lordDebilitation: at((EXALTATION[lord].signIndex + 6) % 12),
    exalted: ex ? dignityGraha(ex, rasi) : null,
    debilitated: deb ? dignityGraha(deb, rasi) : null,
    method: ADITYA_RASI_STRUCTURE_METHOD,
  };
}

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
    "Further tie-break (configurable): 'states' adds +1 for each favourable Lajjitaadi state (Mudita, Garvita) and -1 for each unfavourable one (Kshudhita, Kshobhita, Lajjita, Trishita) of the planets in the Aditya, Svastha counting 0; 'net' sums their weighted-mode nets (Shad Bala net, or the balance net with virupa weights); 'none' skips it. Remaining ties fall to circle order and are flagged.",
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
  /** Virupa weights instead of Shad Bala. */
  weight?: number;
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
      const score = weighted ? Math.abs(c.shadBalaDelta ?? c.weight ?? 0) : sourceRank(c);
      if (best && score <= best.score) continue;
      best = {
        score,
        value: {
          by: c.planet,
          avastha: entry.avastha,
          source: c.source,
          favorable: FAVOURABLE.includes(entry.avastha),
          ...(c.shadBalaDelta !== undefined ? { shadBalaDelta: c.shadBalaDelta } : {}),
          ...(c.weight !== undefined ? { weight: c.weight } : {}),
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
function getAdityaLajjitadi(longitudes: MainAdityaChart["longitudes"]): LajjitadiResult {
  return getLajjitadiAvasthas(
    { longitudes, ascendant: longitudes.lagna },
    { mode: "bphs" }
  );
}

export function getMainAditya(chart: MainAdityaChart, options: MainAdityaOptions = {}): MainAdityaResult {
  const weights: MainAdityaWeights = { special: options.weights?.special ?? 2, other: options.weights?.other ?? 1 };
  for (const [k, v] of Object.entries(weights)) if (!Number.isFinite(v) || v < 0) throw new Error(`weights.${k} must be a non-negative number`);
  const health = options.health ?? "states";
  if (!["none", "states", "net"].includes(health)) throw new Error('health must be "none", "states" or "net"');
  const { longitudes } = chart;
  const lajjitadi = options.lajjitadi ?? getAdityaLajjitadi(longitudes);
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
    if (health === "net") return p.net?.value ?? p.balance?.net ?? 0;
    return p.avasthas.reduce((s, a) => s + (FAVOURABLE.includes(a.avastha) ? 1 : a.avastha === "svastha" ? 0 : -1), 0);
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

// ---------------------------------------------------------------------------
// The seven beings: their planets, places and responsibilities; their forces in the hora and trimsamsa
// ---------------------------------------------------------------------------

export interface AdityaText {
  en: string;
  pt: string;
}

export interface AdityaProfile {
  number: number;
  sign: SignName;
  aditya: AdityaName;
  rishi: AdityaName;
  love: AdityaText;
  law: AdityaText;
  healthy: AdityaText;
  afflicted: AdityaText;
}

/** Bilingual reading for a canonical circle number (1 = Pisces). */
export function getAdityaProfile(number: number): AdityaProfile {
  if (!Number.isInteger(number) || number < 1 || number > ADITYA_TABLE.length) throw new Error("number must be an integer 1..12");
  const { sign, aditya, rishi } = ADITYA_TABLE[number - 1];
  const { love, law, healthy, afflicted } = profiles[number - 1];
  return { number, sign, aditya, rishi, love: { ...love }, law: { ...law }, healthy: { ...healthy }, afflicted: { ...afflicted } };
}

/** Read the full circle with chart prominence and the underlying planetary condition evidence. */
export function getAdityaReading(chart: AdityaChart, options: MainAdityaOptions = {}) {
  const lajjitadi = options.lajjitadi ?? getAdityaLajjitadi(chart.longitudes);
  const prominence = getMainAditya(chart, { ...options, lajjitadi });
  const lagnaLord = SIGN_LORDS[chart.bodies.lagna.signIndex];

  const entries = ADITYA_TABLE.map(({ number, signIndex }) => {
    const bodies = chart.bySign.find((group) => group.signIndex === signIndex)?.bodies ?? [];
    const signLord = SIGN_LORDS[signIndex];
    return {
      profile: getAdityaProfile(number),
      bodies: [...bodies],
      includesLagnaLord: bodies.includes(lagnaLord),
      includesAtmakaraka: bodies.includes(chart.atmakaraka),
      placementConditions: GRAHAS.filter((planet) => bodies.includes(planet)).map((planet) => ({
        planet,
        condition: lajjitadi.planets[planet],
      })),
      signLord: { planet: signLord, condition: lajjitadi.planets[signLord] },
    };
  });

  return { frame: chart.frame, lagnaLord, atmakaraka: chart.atmakaraka, prominence, conditionMode: lajjitadi.mode, entries };
}

export interface AdityaBeingProfile {
  role: AdityaRole;
  /** The planet the being corresponds to (a correspondence, not a rulership). */
  planet: Graha;
  /** Where the being travels around the Sun's chariot. */
  place: AdityaText;
  /** What the being does for the chariot, and in a person. */
  responsibility: AdityaText;
}

/** Each being and its planet: Aditya Sun, Naga Moon, Gandharva Mars, Rakshasa Saturn, Rishi Jupiter, Yaksha Mercury, Apsara Venus. */
export const ADITYA_BEING_PLANET: Readonly<Record<AdityaRole, Graha>> = Object.freeze({
  aditya: "sun",
  naga: "moon",
  gandharva: "mars",
  rakshasa: "saturn",
  rishi: "jupiter",
  yaksha: "mercury",
  apsara: "venus",
});

const BEING_BY_PLANET = Object.freeze(
  Object.fromEntries(Object.entries(ADITYA_BEING_PLANET).map(([role, planet]) => [planet, role])) as Record<Graha, AdityaRole>
);

export const ADITYA_BEINGS: readonly AdityaBeingProfile[] = Object.freeze([
  {
    role: "aditya",
    planet: "sun",
    place: { en: "In the chariot itself.", pt: "No próprio carro." },
    responsibility: {
      en: "The Aditya is the particular kind of love a person is able to give. Given from inner fulfilment it asks nothing back, and people want to be near it; when planets in bad states corrupt the Aditya's sign, the love turns into need, and people pull away.",
      pt: "O Aditya é o tipo particular de amor que a pessoa é capaz de dar. Dado a partir da plenitude interior, não pede nada de volta, e as pessoas querem estar perto; quando planetas em estados ruins corrompem o signo do Aditya, o amor vira necessidade, e as pessoas se afastam.",
    },
  },
  {
    role: "rishi",
    planet: "jupiter",
    place: { en: "Right behind the Aditya, singing its praise.", pt: "Logo atrás do Aditya, cantando seu louvor." },
    responsibility: {
      en: "The Rishi knows and speaks the truth and keeps the law of the sign: the rule to live by there, so that life works and actions leave no bad karma. Followed with wisdom and with the Aditya's love it works; when the sign is troubled the person bends the law or looks for its loopholes.",
      pt: "O Rishi conhece e fala a verdade e guarda a lei do signo: a regra pela qual viver ali, para que a vida funcione e as ações não deixem karma ruim. Seguida com sabedoria e com o amor do Aditya, funciona; quando o signo está perturbado, a pessoa distorce a lei ou procura suas brechas.",
    },
  },
  {
    role: "gandharva",
    planet: "mars",
    place: { en: "In front of the chariot, in the setting direction.", pt: "À frente do carro, na direção do poente." },
    responsibility: {
      en: "The Gandharva is the song: the story of a person's own life and what is unique in it, fought for as the truth of the self. With the Apsara it is the most human of the beings; fallible, it learns through the trouble it gets into.",
      pt: "O Gandharva é a canção: a história da própria vida da pessoa e o que há de único nela, defendida como a verdade de si. Com a Apsara é o mais humano dos seres; falível, aprende pelos problemas em que se mete.",
    },
  },
  {
    role: "apsara",
    planet: "venus",
    place: { en: "Dancing in front of the Gandharva.", pt: "Dançando à frente do Gandharva." },
    responsibility: {
      en: "The Apsara is the vibration that the song of a life gives off and that others feel before they meet the person: what attracts and what one is attracted to. It also tests a person's worth, which reveals the truth.",
      pt: "A Apsara é a vibração que a canção de uma vida emite e que os outros sentem antes de conhecer a pessoa: o que atrai e aquilo por que a pessoa se sente atraída. Ela também testa o valor da pessoa, o que revela a verdade.",
    },
  },
  {
    role: "naga",
    planet: "moon",
    place: { en: "At the chariot, freeing it from its fetters.", pt: "Junto ao carro, livrando-o de suas amarras." },
    responsibility: {
      en: "The Naga is the life energy that must flow freely so the chariot can move: free to live one's story, follow what attracts and get away from trouble. When the energy is stuck, life stalls and health suffers; living the Naga well is a remedy for many ailments.",
      pt: "O Naga é a energia vital que precisa fluir livremente para o carro andar: livre para viver a própria história, seguir o que atrai e escapar dos problemas. Quando a energia trava, a vida para e a saúde sofre; viver bem o Naga é remédio para muitos males.",
    },
  },
  {
    role: "yaksha",
    planet: "mercury",
    place: { en: "At the chariot, harnessing it to the horses.", pt: "Junto ao carro, atrelando-o aos cavalos." },
    responsibility: {
      en: "The Yaksha is the nature spirit that harnesses the chariot so it can move: health, well-being and the material foundation of life. Its rule is reciprocity, taking care of whatever one benefits from; broken, what feeds us dries up.",
      pt: "O Yaksha é o espírito da natureza que atrela o carro para que ele ande: saúde, bem-estar e a base material da vida. Sua regra é a reciprocidade, cuidar daquilo de que se tira proveito; rompida, o que nos alimenta seca.",
    },
  },
  {
    role: "rakshasa",
    planet: "saturn",
    place: { en: "At the rear, pushing the chariot with its strength.", pt: "Atrás, empurrando o carro com sua força." },
    responsibility: {
      en: "The Rakshasa, in its destructive form, is the losses, crises and things falling apart that push a life forward. Together with the pull of the human beings in front, this pressure from behind moves a person along their evolution.",
      pt: "O Rakshasa, em sua forma destrutiva, são as perdas, as crises e as coisas que desmoronam e empurram a vida para a frente. Junto com a atração dos seres humanos à frente, essa pressão por trás leva a pessoa adiante em sua evolução.",
    },
  },
] satisfies AdityaBeingProfile[]);

export const ADITYA_FORCES_METHOD = Object.freeze({
  beings: "Each being corresponds to a planet: Aditya Sun, Naga Moon, Gandharva Mars, Rakshasa Saturn, Rishi Jupiter, Yaksha Mercury, Apsara Venus.",
  hora: "Hora deities: odd signs Sun 0-15 and Moon 15-30, even signs Moon then Sun. The Sun hora is the Aditya force, the Moon hora the Naga force.",
  trimsamsa:
    "Trimsamsa deities: odd signs Mars 0-5, Saturn 5-10, Jupiter 10-18, Mercury 18-25, Venus 25-30; even signs Venus 0-5, Mercury 5-12, Jupiter 12-20, Saturn 20-25, Mars 25-30. Each portion is the force of its planet's being (Gandharva, Rakshasa, Rishi, Yaksha, Apsara).",
  vargas: "In these two vargas the deities are planets; they are not the Adityas of the D2 or D30 signs, and the Adityas stay deities of the rasi.",
  counts: "The seven planets are counted in each layer (hora and trimsamsa separately); the lagna, Rahu and Ketu are reported but not counted.",
  frame: "The degree in the sign is read in whatever frame the longitudes are given (tropical by default in getAdityaChart).",
  condition: "Whether a force is lived well or badly follows the avasthas of the planet that carries it; with a Lajjitaadi result each planet carries its states (and balance) for reading. No verdict is computed.",
});

export type HoraDeity = "sun" | "moon";
export type TrimsamsaDeity = "mars" | "saturn" | "jupiter" | "mercury" | "venus";

const TRIMSAMSA_ODD_PORTIONS: ReadonlyArray<readonly [number, number, TrimsamsaDeity]> = [
  [0, 5, "mars"], [5, 10, "saturn"], [10, 18, "jupiter"], [18, 25, "mercury"], [25, 30, "venus"],
];
const TRIMSAMSA_EVEN_PORTIONS: ReadonlyArray<readonly [number, number, TrimsamsaDeity]> = [
  [0, 5, "venus"], [5, 12, "mercury"], [12, 20, "jupiter"], [20, 25, "saturn"], [25, 30, "mars"],
];

function signAndDegree(longitude: number): { signIndex: number; degree: number } {
  if (!Number.isFinite(longitude)) throw new Error("longitude must be finite");
  const lon = normalizeDegrees(longitude);
  const signIndex = Math.min(11, Math.floor(lon / 30));
  return { signIndex, degree: lon - signIndex * 30 };
}

/** Hora deity of a longitude: odd signs (Aries, Gemini, ...) Sun then Moon, even signs Moon then Sun. */
export function getHoraDeity(longitude: number): HoraDeity {
  const { signIndex, degree } = signAndDegree(longitude);
  const firstHalf = degree < 15;
  return signIndex % 2 === 0 ? (firstHalf ? "sun" : "moon") : firstHalf ? "moon" : "sun";
}

/** Trimsamsa deity of a longitude, with the portion's range in degrees of the sign. */
export function getTrimsamsaDeity(longitude: number): { deity: TrimsamsaDeity; from: number; to: number } {
  const { signIndex, degree } = signAndDegree(longitude);
  const table = signIndex % 2 === 0 ? TRIMSAMSA_ODD_PORTIONS : TRIMSAMSA_EVEN_PORTIONS;
  const [from, to, deity] = table.find(([, end]) => degree < end) ?? table[table.length - 1];
  return { deity, from, to };
}

export interface AdityaBodyForces {
  aditya: AdityaName;
  hora: { deity: HoraDeity; being: AdityaRole };
  trimsamsa: { deity: TrimsamsaDeity; being: AdityaRole; from: number; to: number };
  /** With a Lajjitaadi result, the planet's states and (weighted mode) balance net. */
  lajjitadi?: { states: LajjitadiAvastha[]; balanceNet?: number };
}

export interface AdityaForces {
  bodies: Partial<Record<AdityaBody, AdityaBodyForces>>;
  /** Planets (Sun..Saturn) per being, in each layer. */
  hora: Record<"aditya" | "naga", Graha[]>;
  trimsamsa: Record<"gandharva" | "rakshasa" | "rishi" | "yaksha" | "apsara", Graha[]>;
  /** The being(s) with the most planets in each layer (several when tied). */
  strongest: { hora: AdityaRole[]; trimsamsa: AdityaRole[] };
  method: typeof ADITYA_FORCES_METHOD;
}

export interface AdityaForcesOptions {
  /** Lajjitaadi result whose states are attached to each planet. */
  lajjitadi?: LajjitadiResult;
}

/**
 * The beings each body carries in the hora and the trimsamsa, and how many planets carry each.
 *
 * ```ts
 * const f = getAdityaForces(chart.longitudes);
 * f.bodies.sun?.hora.being; // "aditya" or "naga"
 * f.strongest.trimsamsa; // e.g. ["rishi"]
 * ```
 */
export function getAdityaForces(longitudes: Readonly<Partial<Record<AdityaBody, number>>>, options: AdityaForcesOptions = {}): AdityaForces {
  const bodies: AdityaForces["bodies"] = {};
  const hora: AdityaForces["hora"] = { aditya: [], naga: [] };
  const trimsamsa: AdityaForces["trimsamsa"] = { gandharva: [], rakshasa: [], rishi: [], yaksha: [], apsara: [] };
  for (const body of ADITYA_BODIES) {
    const lon = longitudes[body];
    if (lon === undefined) continue;
    const h = getHoraDeity(lon);
    const t = getTrimsamsaDeity(lon);
    const entry: AdityaBodyForces = {
      aditya: getAditya(lon).aditya,
      hora: { deity: h, being: BEING_BY_PLANET[h] },
      trimsamsa: { ...t, being: BEING_BY_PLANET[t.deity] },
    };
    const planet = (GRAHAS as readonly string[]).includes(body) ? (body as Graha) : null;
    if (planet) {
      (hora as Record<string, Graha[]>)[entry.hora.being].push(planet);
      (trimsamsa as Record<string, Graha[]>)[entry.trimsamsa.being].push(planet);
      const lj = options.lajjitadi?.planets[planet];
      if (lj) {
        entry.lajjitadi = {
          states: lj.avasthas.map((a) => a.avastha),
          ...(lj.balance ? { balanceNet: lj.balance.net } : {}),
        };
      }
    }
    bodies[body] = entry;
  }
  const strongest = (layer: Record<string, Graha[]>): AdityaRole[] => {
    const max = Math.max(...Object.values(layer).map((v) => v.length));
    return max > 0 ? (Object.keys(layer).filter((k) => layer[k].length === max) as AdityaRole[]) : [];
  };
  return { bodies, hora, trimsamsa, strongest: { hora: strongest(hora), trimsamsa: strongest(trimsamsa) }, method: ADITYA_FORCES_METHOD };
}
