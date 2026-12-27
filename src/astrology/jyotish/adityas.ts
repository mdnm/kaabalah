/**
 * The Aditya circle: one Aditya per 30-degree sign, each travelling with a Rishi, a Gandharva, an
 * Apsara, a Naga, a Yaksha and a Rakshasa (Srimad Bhagavatam 12.11.32-44). Pure lookups on a
 * longitude, an ephemeris wrapper for a birth moment, and the lagna Aditya and a reading of the occupied Adityas.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import directions from "./aditya-directions.json";
import profiles from "./aditya-profiles.json";
import { getAvasthas } from "./avastha-chart";
import { getLajjitadiAvasthas, type LajjitadiAvastha, type LajjitadiContribution, type LajjitadiEnemyWaterSign, type LajjitadiResult, type LajjitadiRules, type PlanetLajjitadi } from "./avasthas";
import type { EphemerisUsage, JyotishEphemeris, NodeConvention } from "./bodies";
import { normalizeDegrees } from "./frames";
import { getFrameLongitudes, getJyotishChart, getKarakasInFrame, type VargaFrame } from "./index";
import type { KarakaBody, KarakaScheme } from "./karakas";
import { TROPICAL_SIGNS, type SignName } from "./nakshatra";
import { EXALTATION, GRAHAS, MULATRIKONA, SIGN_LORDS, type Graha } from "./relationships";
import { compareFirstStrength, rankSignsByFirstStrength, type FirstStrengthStep, type FirstStrengthTier } from "./jaimini-strength";

/**
 * Zodiac the longitudes are read in. "aditya" is the circle frame: the tropical longitude plus 30
 * degrees, so that the n-th Aditya sits on the n-th rasi from Aries and every property of a sign
 * (odd or even, lord, hora, trimsamsa, Lajjitaadi) is read on that rasi.
 */
export type AdityaFrame = VargaFrame | "aditya";
export const ADITYA_FRAMES: readonly AdityaFrame[] = ["tropical", "lahiri", "dhruva", "aditya"];

/** A tropical longitude in the circle frame (30 degrees on, so tropical Pisces reads as Aries). */
export function toAdityaFrame(tropicalLongitude: number): number {
  if (!Number.isFinite(tropicalLongitude)) throw new Error("longitude must be finite");
  return normalizeDegrees(tropicalLongitude + 30);
}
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
  month: AdityaName & { lunarApprox: string; note: string };
  direction: "northward" | "southward";
  cardinal: { point: "vernal-equinox" | "summer-solstice" | "autumnal-equinox" | "winter-solstice"; side: "before" | "after" } | null;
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
  Athaujā: ["Rathauja"],
  Vidyucchatru: ["Vidyut"],
  Ūrṇa: ["Urnayu"],
  Śatajit: ["Ritajit"],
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
  SEEDS.map(([signIndex, [month, printedMonth, lunarApprox], verse, ...beings], i): AdityaRow => {
    const names: AdityaName[] = beings.map(([name, printed, bhagavatam]) => (bhagavatam ? { name, printed, bhagavatam } : { name, printed }));
    const [aditya, rishi, gandharva, apsara, naga, yaksha, rakshasa] = names;
    return {
      sign: TROPICAL_SIGNS[signIndex],
      signIndex,
      number: i + 1,
      month: { name: month, printed: printedMonth, lunarApprox, note: "Approximate lunar month often substituted in translations. It is a label with no astrological or computational role." },
      ...(directions.bySign[signIndex] as Pick<AdityaRow, "direction" | "cardinal">),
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
  directionSource: { source: directions.source, confidence: directions.confidence },
  direction: "The sign fixes the direction and turning point for both hemispheres. The summary counts the seven classical planets.",
  months:
    "The verses list the months as Madhu, Madhava, Shukra, Shuci, Nabhas, Nabhasya, Tapas, Tapasya, Sahas, Pushya, Isha, Urja; the circle runs in calendar order (Isha on Virgo, Urja on Libra, Sahas on Scorpio, Pushya on Sagittarius, Tapas on Capricorn, Tapasya on Aquarius).",
  frame:
    "getAdityaChart reads the circle frame by default (`aditya`: tropical longitude plus 30 degrees), so the n-th Aditya is on the n-th rasi from Aries and every property of the sign (odd or even, lord, hora, trimsamsa, Lajjitaadi, houses) is read on that rasi; the Aditya itself is still the one of the tropical sign (Dhata on tropical Pisces, read as Aries). tropical, lahiri and dhruva read the signs of that zodiac as they stand. getAditya reads a longitude already in the chosen frame and converts nothing (toAdityaFrame does the shift); each placement echoes the sign read as `rasi`. The weighted Lajjitaadi in the circle frame takes the Shad Bala of the real (tropical) sky and the relationships of the shifted signs.",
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
  /** Longitude in `frame`. */
  longitude: number;
  degreeInSign: number;
  /** The sign read for the body's properties in `frame` (in the circle frame the Aditya's sign plus one). */
  rasi: { signIndex: number; sign: SignName };
}

export interface AdityaOptions {
  /** Frame the longitude is in. In "aditya" sign n (0 = Aries) holds the Aditya numbered n + 1. Default "tropical". */
  frame?: AdityaFrame;
}

/** The rasi index (0 = Aries) read for the Aditya numbered `number` in a frame. */
function rasiOfNumber(frame: AdityaFrame, number: number): number {
  return frame === "aditya" ? number - 1 : ADITYA_TABLE[number - 1].signIndex;
}

function assertFrame(frame: string): asserts frame is AdityaFrame {
  if (!(ADITYA_FRAMES as readonly string[]).includes(frame)) throw new Error('frame must be "tropical", "lahiri", "dhruva" or "aditya"');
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
  const row = frame === "aditya" ? ADITYA_TABLE[signIndex] : getAdityaForSign(signIndex);
  return { ...row, frame, longitude: lon, degreeInSign: lon - signIndex * 30, rasi: { signIndex, sign: TROPICAL_SIGNS[signIndex] } };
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
  /** The sign read for the group's properties (see AdityaPlacement.rasi). */
  rasi: { signIndex: number; sign: SignName };
  bodies: AdityaBody[];
}

export interface AdityaChartInput {
  /** UT instant of birth. */
  date: Date;
  latitude: number;
  longitude: number;
  /** Zodiac of the longitudes. Default "tropical" here; getAdityaChart takes AdityaCircleInput, whose default is the circle frame. */
  frame?: VargaFrame;
  /** Rahu/Ketu convention. Default "true". */
  node?: NodeConvention;
  /** Chara karaka scheme for the Atmakaraka (used to order the reading). Default 7. */
  karakaScheme?: KarakaScheme;
  ephemeris?: JyotishEphemeris;
  strictEphemeris?: boolean;
}

/** Input of getAdityaChart: as AdityaChartInput, with the circle frame (tropical plus 30 degrees) as an option and the default. */
export interface AdityaCircleInput extends Omit<AdityaChartInput, "frame"> {
  frame?: AdityaFrame;
}

export interface AdityaChart {
  frame: AdityaFrame;
  node: NodeConvention;
  /** Longitudes in the chosen frame. */
  longitudes: Record<AdityaBody, number>;
  bodies: Record<AdityaBody, AdityaPlacement>;
  /** Occupied Adityas in circle order, with the bodies that share each. */
  bySign: AdityaGroup[];
  summary: Record<AdityaRow["direction"], number>;
  /** Atmakaraka ranked on the chosen frame's degrees. */
  atmakaraka: KarakaBody;
  karakaScheme: KarakaScheme;
  /** The Adityas ranked by the seven grahas they hold (see STRONGEST_ADITYA_METHOD): a focus, not a verdict. */
  strongest: StrongestAditya;
  method: typeof ADITYA_METHOD;
  ephemerisUsage: EphemerisUsage;
}

/** Group bodies by the Aditya of their sign, in circle order. */
export function groupByAditya<B extends string>(placements: Readonly<Partial<Record<B, Pick<AdityaPlacement, "number" | "rasi">>>>, order: readonly B[]) {
  const groups = new Map<number, { row: AdityaRow; rasi: AdityaPlacement["rasi"]; bodies: B[] }>();
  for (const body of order) {
    const p = placements[body];
    if (!p) continue;
    const g = groups.get(p.number) ?? { row: ADITYA_TABLE[p.number - 1], rasi: p.rasi, bodies: [] };
    g.bodies.push(body);
    groups.set(p.number, g);
  }
  return [...groups.values()]
    .sort((a, b) => a.row.number - b.row.number)
    .map(({ row, rasi, bodies }): Omit<AdityaGroup, "bodies"> & { bodies: B[] } => ({
      number: row.number,
      sign: row.sign,
      signIndex: row.signIndex,
      aditya: row.aditya,
      rishi: row.rishi,
      rasi,
      bodies,
    }));
}

/** The Aditya of the lagna, the seven planets, Rahu and Ketu at a birth moment. Requires Swiss Ephemeris. */
export function getAdityaChart(input: AdityaCircleInput): AdityaChart {
  const frame = input.frame ?? "aditya";
  assertFrame(frame);
  const node = input.node ?? DEFAULT_NODE_CONVENTION;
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
  const baseFrame: VargaFrame = frame === "aditya" ? "tropical" : frame;
  const all = getFrameLongitudes(chart, baseFrame);
  const longitudes = {} as Record<AdityaBody, number>;
  const bodies = {} as Record<AdityaBody, AdityaPlacement>;
  for (const body of ADITYA_BODIES) {
    if (all[body] === undefined) throw new Error(`Missing point ${body}`);
    longitudes[body] = frame === "aditya" ? toAdityaFrame(all[body]) : all[body];
    bodies[body] = getAditya(longitudes[body], { frame });
  }
  const summary = { northward: 0, southward: 0 };
  for (const planet of GRAHAS) summary[bodies[planet].direction]++;
  // The circle frame moves whole signs, so the degrees in the sign (the Atmakaraka's ranking) are the tropical ones.
  const atmakaraka = getKarakasInFrame(chart, baseFrame, karakaScheme).entries.find((e) => e.rank === 1)!.body;
  const result: AdityaChart = {
    frame,
    node,
    longitudes,
    bodies,
    bySign: groupByAditya(bodies, ADITYA_BODIES),
    summary,
    atmakaraka,
    karakaScheme,
    strongest: getStrongestAditya({ frame, longitudes, atmakaraka }),
    method: ADITYA_METHOD,
    ephemerisUsage: chart.ephemerisUsage,
  };
  BIRTH_MOMENTS.set(result, { ...input, frame, node });
  return result;
}

// ---------------------------------------------------------------------------
// The strongest Aditya: a count, not a verdict
// ---------------------------------------------------------------------------

export const STRONGEST_ADITYA_METHOD = Object.freeze({
  count:
    "The strongest Aditya is the one whose rasi holds the most of the seven grahas (Sun to Saturn), on the D1 in the chart's frame (the circle frame by default). Rahu, Ketu, the outer planets and the lagna never count; only occupied Adityas are ranked.",
  ties:
    "Ties go through Jaimini's First Source of Strength (Upadesa Sutras 2.3.6-11) on the same longitudes, with its default options: the count, then the dignity of the grahas (read on the frame's rasis), then modality, the lord's sign and the count to the lord. The count and dignity tiers are the ones stated for this ranking; the tiers after dignity follow the First Source text. When every tier ties, every tied Aditya is returned.",
  focus:
    "It marks where the chart's energy is focused, not whether that focus works: that comes from the avasthas of its planets (the planet and portion verdicts), and the strongest Aditya can hold the worst planets. The Sun, the Moon, the Atmakaraka and the lagna lord in it are flags, never weights; no 'best' Aditya is computed.",
});

export interface StrongestAdityaEntry {
  number: number;
  aditya: AdityaName;
  rishi: AdityaName;
  /** The rasi read for the Aditya in the frame. */
  rasi: { signIndex: number; sign: SignName };
  /** The seven grahas in it, in GRAHAS order. */
  grahas: Graha[];
  count: number;
  holdsSun: boolean;
  holdsMoon: boolean;
  holdsAtmakaraka: boolean;
  holdsLagnaLord: boolean;
}

export interface StrongestAditya {
  frame: AdityaFrame;
  /** Occupied Adityas from strongest to weakest; Adityas in one group tie on every tier. */
  ranking: StrongestAdityaEntry[][];
  /** The first group: one Aditya, or every Aditya tied on every tier. */
  strongest: StrongestAdityaEntry[];
  /** The tier that put the strongest group above the next one; null when no other Aditya is occupied. */
  decidedBy: FirstStrengthTier | null;
  /** The First Source steps of that comparison (strongest against the runner-up), the deciding one last. */
  steps: FirstStrengthStep[];
  /** When the strongest group holds several Adityas: the steps of the first two, all equal. */
  tieSteps?: FirstStrengthStep[];
  method: typeof STRONGEST_ADITYA_METHOD;
}

/**
 * The Adityas ranked by how many of the seven grahas they hold, ties settled by the First Source of
 * Strength, with flags for the Sun, Moon, Atmakaraka and lagna lord. A focus, not a verdict.
 */
export function getStrongestAditya(chart: Pick<AdityaChart, "frame" | "longitudes" | "atmakaraka">): StrongestAditya {
  const frame = chart.frame;
  assertFrame(frame);
  const lon = chart.longitudes;
  const nine = Object.fromEntries([...GRAHAS, "rahu", "ketu"].map((b) => [b, lon[b as AdityaBody]])) as Record<Graha | "rahu" | "ketu", number>;
  const rasiOfLon = (l: number) => signAndDegree(l).signIndex;
  const lagnaLord = SIGN_LORDS[rasiOfLon(lon.lagna)];
  const occupied = [...new Set(GRAHAS.map((g) => rasiOfLon(lon[g])))];
  const entry = (rasi: number): StrongestAdityaEntry => {
    const row = frame === "aditya" ? ADITYA_TABLE[rasi] : getAdityaForSign(rasi);
    const grahas = GRAHAS.filter((g) => rasiOfLon(lon[g]) === rasi);
    const ak = chart.atmakaraka as AdityaBody;
    return {
      number: row.number,
      aditya: row.aditya,
      rishi: row.rishi,
      rasi: { signIndex: rasi, sign: TROPICAL_SIGNS[rasi] },
      grahas,
      count: grahas.length,
      holdsSun: grahas.includes("sun"),
      holdsMoon: grahas.includes("moon"),
      holdsAtmakaraka: lon[ak] !== undefined && rasiOfLon(lon[ak]) === rasi,
      holdsLagnaLord: grahas.includes(lagnaLord),
    };
  };
  const groups = rankSignsByFirstStrength(nine, occupied).groups;
  const ranking = groups.map((g) => g.map(entry));
  const top = groups[0];
  const next = groups[1];
  const decision = next ? compareFirstStrength(top[0], next[0], nine) : null;
  const tie = top.length > 1 ? compareFirstStrength(top[0], top[1], nine) : null;
  return {
    frame,
    ranking,
    strongest: ranking[0],
    decidedBy: decision?.decidedBy ?? null,
    steps: decision?.steps ?? [],
    ...(tie ? { tieSteps: tie.steps } : {}),
    method: STRONGEST_ADITYA_METHOD,
  };
}

/** The birth moment behind each chart from getAdityaChart, so the weighted Lajjitaadi can be computed on demand. */
const BIRTH_MOMENTS = new WeakMap<object, AdityaCircleInput & { frame: AdityaFrame; node: NodeConvention }>();

export interface AdityaWeightedLajjitadi {
  lajjitadi: LajjitadiResult;
  /** Why the weighted result could not be computed (the BPHS result is returned then). */
  fallback?: string;
}

/**
 * The weighted Lajjitaadi (Shad Bala weights, natural relationships, the rasi) for a chart built by
 * getAdityaChart in the circle (default), tropical or lahiri frame. Otherwise the BPHS result, with the reason in
 * `fallback`: Shad Bala has no Dhruva frame, and a hand-built chart has no birth moment. Two rasis of one lord
 * never count as joined here (`sameLord` false).
 */
export function getAdityaLajjitadi(
  chart: AdityaLajjitadiChart,
  rules?: LajjitadiRules,
  options: { enemyWaterSign?: LajjitadiEnemyWaterSign } = {}
): AdityaWeightedLajjitadi {
  const birth = BIRTH_MOMENTS.get(chart);
  if (!birth) return { lajjitadi: getBphsLajjitadi(chart.longitudes), fallback: "No birth moment (the chart was not built by getAdityaChart), so no Shad Bala: BPHS Lajjitaadi." };
  if (birth.frame === "dhruva") return { lajjitadi: getBphsLajjitadi(chart.longitudes), fallback: "Shad Bala has no Dhruva frame: BPHS Lajjitaadi." };
  const avasthas = getAvasthas({
    date: birth.date,
    latitude: birth.latitude,
    longitude: birth.longitude,
    frame: birth.frame === "aditya" ? "tropical" : birth.frame,
    node: birth.node,
    ephemeris: birth.ephemeris,
    strictEphemeris: birth.strictEphemeris,
    mode: "weighted",
    lajjitadiRules: rules,
    enemyWaterSign: options.enemyWaterSign,
    sameLord: false,
  });
  if (birth.frame !== "aditya") return { lajjitadi: avasthas.lajjitadi };
  // Circle frame: the Shad Bala is that of the real sky; the signs, lords, relationships and aspects are those of the shifted rasis.
  const totals = Object.fromEntries(GRAHAS.map((g) => [g, avasthas.shadBala.planets[g].total])) as Record<Graha, number>;
  const shifted: typeof avasthas.chart = {
    ...avasthas.chart,
    longitudes: Object.fromEntries(Object.entries(avasthas.chart.longitudes).map(([k, v]) => [k, toAdityaFrame(v)])) as typeof avasthas.chart.longitudes,
    ascendant: toAdityaFrame(avasthas.chart.ascendant),
  };
  return { lajjitadi: getLajjitadiAvasthas(shifted, { mode: "weighted", rules, enemyWaterSign: options.enemyWaterSign, sameLord: false, shadBala: totals }) };
}

export interface LagnaAditya {
  number: number;
  sign: SignName;
  signIndex: number;
  aditya: AdityaName;
  rishi: AdityaName;
  /** The sign read for the lagna (see AdityaPlacement.rasi). */
  rasi: { signIndex: number; sign: SignName };
  /** Bodies in the lagna's sign, the lagna left out. */
  bodies: AdityaBody[];
  lagnaLord: { planet: Graha; number: number; sign: SignName; signIndex: number; aditya: AdityaName; rishi: AdityaName };
  /** The hora and trimsamsa portions the lagna falls in: their lords (deities), beings and the houses those lords rule from the lagna's rasi. */
  portions: { hora: AdityaPortion; trimsamsa: AdityaPortion };
  /**
   * The lagna is not a producer: it is judged by the lagna lord, the lord of its hora and the lord of its
   * trimsamsa, each with its verdict (null works without a weighted Lajjitaadi result). `working` counts
   * those that work; a planet that is two judges counts once per role.
   */
  judges: { role: "lord" | "hora" | "trimsamsa"; planet: Graha; net?: number; works: boolean | null; shamed: boolean }[];
  working: number;
}

/**
 * The Aditya and Rishi of the lagna's sign, the bodies there, the Aditya of the lagna lord, the lagna's
 * own hora and trimsamsa lords, and the three judges of the lagna (verdicts from `lajjitadi`).
 */
export function getLagnaAditya(chart: Pick<AdityaChart, "bodies">, lajjitadi?: LajjitadiResult): LagnaAditya {
  const lagna = chart.bodies.lagna;
  const planet = SIGN_LORDS[lagna.rasi.signIndex];
  const lord = chart.bodies[planet];
  const bodies = ADITYA_BODIES.filter((b) => b !== "lagna" && chart.bodies[b]?.number === lagna.number);
  const hora = getAdityaPortion(lagna.longitude, "hora", { frame: lagna.frame });
  const trimsamsa = getAdityaPortion(lagna.longitude, "trimsamsa", { frame: lagna.frame });
  const judges = ([["lord", planet], ["hora", hora.deity], ["trimsamsa", trimsamsa.deity]] as const).map(([role, p]) => ({ role, planet: p, ...getAdityaPlanetVerdict(lajjitadi, p) }));
  return {
    number: lagna.number,
    sign: lagna.sign,
    signIndex: lagna.signIndex,
    aditya: lagna.aditya,
    rishi: lagna.rishi,
    rasi: lagna.rasi,
    bodies,
    lagnaLord: { planet, number: lord.number, sign: lord.sign, signIndex: lord.signIndex, aditya: lord.aditya, rishi: lord.rishi },
    portions: { hora, trimsamsa },
    judges,
    working: judges.filter((j) => j.works === true).length,
  };
}

// ---------------------------------------------------------------------------
// Lajjitaadi condition of the planets in an Aditya
// ---------------------------------------------------------------------------

const FAVOURABLE: readonly LajjitadiAvastha[] = ["mudita", "garvita"];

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

/** The longitudes (lagna included) and Atmakaraka of an Aditya chart. */
export type AdityaLajjitadiChart = Pick<AdityaChart, "longitudes" | "atmakaraka">;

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

function getBphsLajjitadi(longitudes: AdityaLajjitadiChart["longitudes"]): LajjitadiResult {
  return getLajjitadiAvasthas(
    { longitudes, ascendant: longitudes.lagna },
    { mode: "bphs" }
  );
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

/** Why an entry is in the reading; "rahu" marks the Aditya of struggle and learning, "ketu" the Aditya of security. */
export type AdityaReadingRole = "lagna" | "lagnaLord" | "atmakaraka" | "sun" | "moon" | "rahu" | "ketu";

export interface AdityaReadingOptions {
  /** Lajjitaadi result to read instead of computing one. */
  lajjitadi?: LajjitadiResult;
  /** Weighted Lajjitaadi rule set when the result is computed here. Default "masters". */
  lajjitadiRules?: LajjitadiRules;
  /** What an enemy's water sign gives when the result is computed here. Default "kshudhita". */
  enemyWaterSign?: LajjitadiEnemyWaterSign;
  /** "weighted" (default): Shad Bala-weighted Lajjitaadi; "bphs": presence only. Ignored when `lajjitadi` is supplied. */
  conditionMode?: "weighted" | "bphs";
  /** Add the empty Adityas after the occupied ones, in circle order. Default false. */
  includeEmpty?: boolean;
}

export interface AdityaPlanetCondition {
  planet: Graha;
  /** Weighted mode: favourable minus unfavourable (the balance net); absent in BPHS mode. */
  net?: number;
  states: LajjitadiAvastha[];
  /** The other body's contribution that weighs most (see ADITYA_READING_METHOD.influences). */
  dominantInfluence: AdityaInfluence | null;
  condition: PlanetLajjitadi;
}

export const ADITYA_READING_METHOD = Object.freeze({
  order:
    "The lagna's Aditya first; then the Aditya of the Atmakaraka, of the Sun and of the Moon (each once); then the other occupied Adityas in circle order; the empty ones only with includeEmpty. The order is not a ranking of strength: the strongest Aditya, a count of grahas, is AdityaChart.strongest (STRONGEST_ADITYA_METHOD).",
  roles:
    "Each entry's `roles` say why it comes where it does: lagna, lagnaLord, atmakaraka, sun, moon; and rahu (the Aditya where the person struggles and has to learn, its difficulty set by the sign lord and the planets with Rahu) or ketu (the Aditya of the person's sense of security). The nodes' roles do not change the order.",
  conditions:
    "Weighted Lajjitaadi by default (Shad Bala weights, natural relationships, the rasi) for a circle, tropical or lahiri chart from getAdityaChart; BPHS presence otherwise or with conditionMode 'bphs', with the reason in notes. Each entry also lists its occupied hora and trimsamsa portions, with the houses their lords rule from the portion's rasi and, with a weighted result, whether the portion works (see ADITYA_FORCES_METHOD.verdict), and the verdict of the Aditya's own lord (`signLordVerdict`): a failing lord weighs on every planet in its rasi. The lagna is judged by its three judges (LagnaAditya.judges); `houses` is the per-house roll-up of getAdityaForces.",
  influences:
    "For each planet, its dominant influence: the Lajjitaadi contribution of another body with the largest Shad Bala change (weighted mode) or, in BPHS mode, conjunction over aspect (by strength) over sign lord; favourable when it comes from Mudita or Garvita.",
});

/** Read the occupied Adityas, lagna first, with the planets' conditions and the evidence behind them. */
export function getAdityaReading(chart: AdityaChart, options: AdityaReadingOptions = {}) {
  const notes: string[] = [];
  const lajjitadi = ((): LajjitadiResult => {
    if (options.lajjitadi) return options.lajjitadi;
    if (options.conditionMode === "bphs") return getBphsLajjitadi(chart.longitudes);
    const computed = getAdityaLajjitadi(chart, options.lajjitadiRules, { enemyWaterSign: options.enemyWaterSign });
    if (computed.fallback) notes.push(computed.fallback);
    return computed.lajjitadi;
  })();
  const lagnaLord = SIGN_LORDS[chart.bodies.lagna.rasi.signIndex];
  const lagnaAditya = getLagnaAditya(chart, lajjitadi);
  const forces = getAdityaForces(chart.longitudes, { lajjitadi, frame: chart.frame });

  // Entries are keyed by the Aditya's circle number; the sign read for its properties comes from the frame.
  const signOf = (b: AdityaBody) => chart.bodies[b].number;
  const order: number[] = [];
  const add = (number: number) => {
    if (!order.includes(number)) order.push(number);
  };
  add(signOf("lagna"));
  add(signOf(chart.atmakaraka as AdityaBody));
  add(signOf("sun"));
  add(signOf("moon"));
  for (const g of chart.bySign) add(g.number);
  if (options.includeEmpty) for (const row of ADITYA_TABLE) add(row.number);

  const conditionOf = (planet: Graha): AdityaPlanetCondition => {
    const condition = lajjitadi.planets[planet];
    return {
      planet,
      ...(condition.balance ? { net: condition.balance.net } : {}),
      states: condition.avasthas.map((a) => a.avastha),
      dominantInfluence: dominantInfluence(lajjitadi, planet),
      condition,
    };
  };

  const entries = order.map((number) => {
    const row = ADITYA_TABLE[number - 1];
    const rasiIndex = rasiOfNumber(chart.frame, number);
    const bodies = chart.bySign.find((group) => group.number === number)?.bodies ?? [];
    const roles: AdityaReadingRole[] = [];
    if (signOf("lagna") === number) roles.push("lagna");
    if (signOf(lagnaLord) === number) roles.push("lagnaLord");
    if (signOf(chart.atmakaraka as AdityaBody) === number) roles.push("atmakaraka");
    if (signOf("sun") === number) roles.push("sun");
    if (signOf("moon") === number) roles.push("moon");
    if (signOf("rahu") === number) roles.push("rahu");
    if (signOf("ketu") === number) roles.push("ketu");
    const signLord = SIGN_LORDS[rasiIndex];
    return {
      profile: getAdityaProfile(row.number),
      rasi: { signIndex: rasiIndex, sign: TROPICAL_SIGNS[rasiIndex] },
      roles,
      bodies: [...bodies],
      /** The occupied hora and trimsamsa portions of this Aditya, with the houses their lords rule and the verdict. */
      portions: forces.portions.filter((p) => p.number === number),
      includesLagnaLord: bodies.includes(lagnaLord),
      includesAtmakaraka: bodies.includes(chart.atmakaraka),
      placementConditions: GRAHAS.filter((planet) => bodies.includes(planet)).map(conditionOf),
      signLord: conditionOf(signLord),
      signLordVerdict: getAdityaPlanetVerdict(lajjitadi, signLord),
    };
  });

  return {
    frame: chart.frame,
    lagnaLord,
    atmakaraka: chart.atmakaraka,
    lagnaAditya,
    conditionMode: lajjitadi.mode,
    ...(lajjitadi.rules ? { lajjitadiRules: lajjitadi.rules } : {}),
    ...(lajjitadi.enemyWaterSign ? { enemyWaterSign: lajjitadi.enemyWaterSign } : {}),
    method: ADITYA_READING_METHOD,
    notes,
    entries,
    houses: forces.houses,
  };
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
  counts:
    "The seven planets and the nodes are counted in each layer (hora and trimsamsa separately), since the nodes also activate the Adityas and their beings; `countNodes: false` leaves them out. The lagna is reported but not counted.",
  frame:
    "The sign (odd or even) and the degree in it are read in the frame the longitudes are given in: pass the chart's own longitudes and `frame: chart.frame` (the circle frame by default in getAdityaChart; the default here is tropical, a plain reading of the longitudes).",
  houses:
    "Each portion's lord rules houses counted from the rasi that holds the portion, the Aditya's own rasi (the Sun and the Moon one, the other planets two), and the portion lights the native's houses of those numbers for whoever stands in it; for the lagna's own portions this is the same as counting from the lagna. `houses` gathers, house by house, every planet and node lighting it with that body's verdict (the lagna, not a producer, is left out). `getAdityaHouseIndex` lists every portion of the circle by the house it lights.",
  condition: "Whether a force is lived well or badly follows the avasthas of the planet that carries it; with a Lajjitaadi result each planet carries its states (and balance) for reading.",
  verdict:
    "With a weighted Lajjitaadi result a planet works when its balance net is above zero and it is not Lajjita: shame decides against it even when the arithmetic is positive. Rahu and Ketu have no Lajjitaadi and take the verdict of the lord of the rasi they are in (`via`). A portion's `net`, `favourable` and `unfavourable` sum its planets' balances (its nodes' sign lords when it holds only nodes), and it `works` when the net is above zero and none of those planets is Lajjita; a net of zero or less does not work, and a near-even balance is a weak verdict, so read `favourable` against `unfavourable`. Without a weighted result the verdict is null. The verdict is per portion, not per Aditya; the strongest Aditya (AdityaChart.strongest) is a count, not a verdict.",
  focus: "Two or more bodies in one portion make its being a focus of the life, judged as a whole (`focus`).",
  lords:
    "Each portion carries its lord's own verdict (`lord`) and each body the verdict of the lord of its rasi (`signLord`). A Garvita planet whose rasi lord fails is flagged `dignityHeldBack`: the dignity struggles to deliver.",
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

/** Hora deity of a longitude, with the half's range in degrees of the sign. */
export function getHoraPortion(longitude: number): { deity: HoraDeity; from: number; to: number } {
  const { degree } = signAndDegree(longitude);
  return { deity: getHoraDeity(longitude), from: degree < 15 ? 0 : 15, to: degree < 15 ? 15 : 30 };
}

export type AdityaLayer = "hora" | "trimsamsa";
/** The planets and nodes a portion can hold. */
export type AdityaCounted = Graha | "rahu" | "ketu";

/** A hora or trimsamsa portion of an Aditya's sign: its lord, the being of that lord and the houses the lord rules from the portion's own rasi. */
export interface AdityaPortion {
  /** Circle number of the Aditya whose sign holds the portion. */
  number: number;
  layer: AdityaLayer;
  /** The portion's lord, a planet. */
  deity: Graha;
  being: AdityaRole;
  /** Range in degrees of the sign. */
  from: number;
  to: number;
  /** Houses the lord rules, counted from the rasi that holds the portion (the Aditya's own rasi in the frame); the portion lights the native's houses of these numbers. */
  houses: number[];
}

export interface AdityaPortionOptions {
  /** Frame the longitudes are in. Default "tropical". */
  frame?: AdityaFrame;
}

function housesRuledFrom(deity: Graha, rasiIndex: number): number[] {
  return ownSigns(deity)
    .map((s) => houseFromSign(rasiIndex, s))
    .sort((a, b) => a - b);
}

/** The portion of a layer that a longitude falls in. */
export function getAdityaPortion(longitude: number, layer: AdityaLayer, options: AdityaPortionOptions = {}): AdityaPortion {
  const frame = options.frame ?? "tropical";
  assertFrame(frame);
  const { signIndex } = signAndDegree(longitude);
  const number = (frame === "aditya" ? ADITYA_TABLE[signIndex] : getAdityaForSign(signIndex)).number;
  const part = layer === "hora" ? getHoraPortion(longitude) : getTrimsamsaDeity(longitude);
  const deity = part.deity as Graha;
  return { number, layer, deity, being: BEING_BY_PLANET[deity], from: part.from, to: part.to, houses: housesRuledFrom(deity, signIndex) };
}

/** The seven portions (two hora, five trimsamsa) of a rasi, in degree order within each layer. */
function portionsOfRasi(rasiIndex: number): { layer: AdityaLayer; probe: number }[] {
  const base = rasiIndex * 30;
  const table = rasiIndex % 2 === 0 ? TRIMSAMSA_ODD_PORTIONS : TRIMSAMSA_EVEN_PORTIONS;
  return [
    { layer: "hora", probe: base + 7.5 },
    { layer: "hora", probe: base + 22.5 },
    ...table.map(([from]) => ({ layer: "trimsamsa" as const, probe: base + from + 0.01 })),
  ];
}

export interface AdityaHouseIndexEntry {
  house: number;
  /** Every portion of the circle whose lord rules this house counted from the portion's own rasi, in circle order. */
  portions: AdityaPortion[];
}

/**
 * Every hora and trimsamsa portion of the twelve Adityas, listed under each house its lord rules
 * from the portion's own rasi. The same for every lagna, since the houses are counted from the
 * Aditya's rasi. Default frame "aditya": the n-th Aditya reads the n-th rasi from Aries.
 */
export function getAdityaHouseIndex(options: { frame?: AdityaFrame } = {}): AdityaHouseIndexEntry[] {
  const frame = options.frame ?? "aditya";
  assertFrame(frame);
  const index: AdityaHouseIndexEntry[] = Array.from({ length: 12 }, (_, i) => ({ house: i + 1, portions: [] }));
  for (const row of ADITYA_TABLE) {
    const rasi = rasiOfNumber(frame, row.number);
    for (const { layer, probe } of portionsOfRasi(rasi)) {
      const portion = getAdityaPortion(probe, layer, { frame: "tropical" });
      const placed: AdityaPortion = { ...portion, number: row.number };
      for (const house of portion.houses) index[house - 1].portions.push(placed);
    }
  }
  return index;
}

/** Whether a planet's (or, through its sign lord, a node's) Lajjitaadi says its portions work. */
export interface AdityaVerdict {
  /** Weighted mode: the balance net that decides (for a node, its sign lord's). */
  net?: number;
  /** True when the net is above zero and the planet is not Lajjita; null without a weighted result. */
  works: boolean | null;
  /** The planet is Lajjita: shame decides against it whatever the net (see ADITYA_FORCES_METHOD.verdict). */
  shamed: boolean;
  /** Rahu and Ketu: the sign lord whose condition is read for them. */
  via?: Graha;
}

export interface AdityaOccupiedPortion extends AdityaPortion {
  /** Planets and nodes in the portion (the lagna is not counted). */
  bodies: AdityaCounted[];
  /** Weighted result only: the sum of the balance nets of the planets in the portion (of the nodes' sign lords when only nodes are in it). */
  net?: number;
  /** Weighted result only: the favourable and unfavourable sides summed over the same planets. */
  favourable?: number;
  unfavourable?: number;
  /** The portion works when `net` is above zero and no planet in it is Lajjita; null without a weighted result. */
  works: boolean | null;
  /** Lajjita planets in the portion (they decide against it). */
  shamed: Graha[];
  /** Two or more bodies in one being: the being becomes a focus of the life and is judged as a whole. */
  focus: boolean;
  /** A portion holding only nodes takes the verdict of their sign lords. */
  via?: Graha[];
  /** The portion's lord (the being's planet) and its own verdict. */
  lord: { planet: Graha } & AdityaVerdict;
}

export interface AdityaBodyForces {
  aditya: AdityaName;
  hora: { deity: HoraDeity; being: AdityaRole; houses: number[] };
  trimsamsa: { deity: TrimsamsaDeity; being: AdityaRole; from: number; to: number; houses: number[] };
  /** With a Lajjitaadi result, the planet's states and (weighted mode) balance net. */
  lajjitadi?: { states: LajjitadiAvastha[]; balanceNet?: number };
  /** Planets and nodes: whether this body's portions work (nodes through their sign lord). Absent for the lagna. */
  verdict?: AdityaVerdict;
  /** Lord of the rasi the body is in, and its verdict. */
  signLord: { planet: Graha } & AdityaVerdict;
  /** Garvita (exalted or mulatrikona) in a rasi whose lord does not work: the dignity is held back (true), or not (false); null when either side has no verdict. Absent when not Garvita or when the planet rules the rasi. */
  dignityHeldBack?: boolean | null;
}

/** A body whose portion lights a house. */
export interface AdityaHouseLight {
  body: AdityaCounted;
  layer: AdityaLayer;
  number: number;
  deity: Graha;
  being: AdityaRole;
  works: boolean | null;
}

export interface AdityaForces {
  bodies: Partial<Record<AdityaBody, AdityaBodyForces>>;
  /** Planets (and, by default, nodes) per being, in each layer. */
  hora: Record<"aditya" | "naga", AdityaCounted[]>;
  trimsamsa: Record<"gandharva" | "rakshasa" | "rishi" | "yaksha" | "apsara", AdityaCounted[]>;
  /** The being(s) with the most planets in each layer (several when tied). */
  strongest: { hora: AdityaRole[]; trimsamsa: AdityaRole[] };
  /** The occupied portions, in circle order then hora before trimsamsa, with houses and verdict. */
  portions: AdityaOccupiedPortion[];
  /** Houses 1-12: every planet and node whose hora or trimsamsa lord rules the house (counted from its own rasi), with that body's verdict. The lagna is not a producer and is left out. */
  houses: { house: number; lights: AdityaHouseLight[] }[];
  method: typeof ADITYA_FORCES_METHOD;
}

export interface AdityaForcesOptions {
  /** Lajjitaadi result whose states are attached to each planet and whose balance nets give the verdicts. */
  lajjitadi?: LajjitadiResult;
  /** Frame the longitudes are in. Default "tropical" (the longitudes read as they are). */
  frame?: AdityaFrame;
  /** Count Rahu and Ketu in the layers. Default true. */
  countNodes?: boolean;
}

const isGraha = (b: string): b is Graha => (GRAHAS as readonly string[]).includes(b);

/** A planet's verdict from a Lajjitaadi result: works when its balance net is above zero and it is not Lajjita. */
export function getAdityaPlanetVerdict(lajjitadi: LajjitadiResult | undefined, planet: Graha): AdityaVerdict {
  const lj = lajjitadi?.planets[planet];
  const shamed = lj?.avasthas.some((a) => a.avastha === "lajjita") ?? false;
  const net = lj?.balance?.net;
  if (net === undefined) return { works: null, shamed };
  return { net, works: !shamed && net > 0, shamed };
}

/** A body's verdict: a planet's own, or for Rahu and Ketu that of the lord of the rasi they are in. */
function bodyVerdict(lajjitadi: LajjitadiResult | undefined, body: AdityaCounted, rasiIndex: number): AdityaVerdict {
  if (isGraha(body)) return getAdityaPlanetVerdict(lajjitadi, body);
  const via = SIGN_LORDS[rasiIndex];
  return { ...getAdityaPlanetVerdict(lajjitadi, via), shamed: false, via };
}

/**
 * The beings each body carries in the hora and the trimsamsa, how many planets (and nodes) carry each,
 * the occupied portions with the houses their lords rule from their own rasi, a verdict per body and per
 * portion, and the houses each body lights.
 *
 * ```ts
 * const f = getAdityaForces(chart.longitudes, { frame: chart.frame, lajjitadi });
 * f.bodies.sun?.hora.being; // "aditya" or "naga"
 * f.strongest.trimsamsa; // e.g. ["rishi"]
 * f.portions[0].works; // true when the portion's net is above zero and nobody in it is Lajjita
 * f.houses[9].lights; // the bodies whose portions light the 10th house
 * ```
 */
export function getAdityaForces(longitudes: Readonly<Partial<Record<AdityaBody, number>>>, options: AdityaForcesOptions = {}): AdityaForces {
  const frame = options.frame ?? "tropical";
  assertFrame(frame);
  const countNodes = options.countNodes ?? true;
  const lj = options.lajjitadi;
  const bodies: AdityaForces["bodies"] = {};
  const hora: AdityaForces["hora"] = { aditya: [], naga: [] };
  const trimsamsa: AdityaForces["trimsamsa"] = { gandharva: [], rakshasa: [], rishi: [], yaksha: [], apsara: [] };
  const houses: AdityaForces["houses"] = Array.from({ length: 12 }, (_, i) => ({ house: i + 1, lights: [] }));
  const occupied = new Map<string, AdityaOccupiedPortion>();
  const rasiOf = new Map<AdityaCounted, number>();
  const occupy = (portion: AdityaPortion, body: AdityaCounted) => {
    const key = `${portion.number}:${portion.layer}:${portion.from}`;
    const entry = occupied.get(key) ?? { ...portion, bodies: [], works: null, shamed: [], focus: false, lord: { planet: portion.deity, ...getAdityaPlanetVerdict(lj, portion.deity) } };
    entry.bodies.push(body);
    occupied.set(key, entry);
  };
  for (const body of ADITYA_BODIES) {
    const lon = longitudes[body];
    if (lon === undefined) continue;
    const rasi = signAndDegree(lon).signIndex;
    const h = getAdityaPortion(lon, "hora", { frame });
    const t = getAdityaPortion(lon, "trimsamsa", { frame });
    const lordPlanet = SIGN_LORDS[rasi];
    const entry: AdityaBodyForces = {
      aditya: getAditya(lon, { frame }).aditya,
      hora: { deity: h.deity as HoraDeity, being: h.being, houses: h.houses },
      trimsamsa: { deity: t.deity as TrimsamsaDeity, being: t.being, from: t.from, to: t.to, houses: t.houses },
      signLord: { planet: lordPlanet, ...getAdityaPlanetVerdict(lj, lordPlanet) },
    };
    const planet = isGraha(body) ? body : null;
    const counted: AdityaCounted | null = planet ?? (countNodes && (body === "rahu" || body === "ketu") ? body : null);
    if (counted) {
      rasiOf.set(counted, rasi);
      entry.verdict = bodyVerdict(lj, counted, rasi);
      (hora as Record<string, AdityaCounted[]>)[entry.hora.being].push(counted);
      (trimsamsa as Record<string, AdityaCounted[]>)[entry.trimsamsa.being].push(counted);
      for (const portion of [h, t]) {
        occupy(portion, counted);
        for (const house of portion.houses) {
          houses[house - 1].lights.push({ body: counted, layer: portion.layer, number: portion.number, deity: portion.deity, being: portion.being, works: entry.verdict.works });
        }
      }
    }
    if (planet) {
      const own = lj?.planets[planet];
      if (own) {
        entry.lajjitadi = {
          states: own.avasthas.map((a) => a.avastha),
          ...(own.balance ? { balanceNet: own.balance.net } : {}),
        };
        if (own.avasthas.some((a) => a.avastha === "garvita") && lordPlanet !== planet) {
          const lordWorks = entry.signLord.works;
          entry.dignityHeldBack = lordWorks === null || entry.verdict?.works === null ? null : !lordWorks;
        }
      }
    }
    bodies[body] = entry;
  }
  const portions = [...occupied.values()].sort((a, b) => a.number - b.number || (a.layer === b.layer ? a.from - b.from : a.layer === "hora" ? -1 : 1));
  for (const portion of portions) {
    portion.focus = portion.bodies.length >= 2;
    const planets = portion.bodies.filter(isGraha);
    portion.shamed = planets.filter((p) => getAdityaPlanetVerdict(lj, p).shamed);
    // Only nodes: their sign lords decide (each lord once).
    const via = planets.length === 0 ? [...new Set(portion.bodies.map((b) => SIGN_LORDS[rasiOf.get(b)!]))] : undefined;
    const judged = via ?? planets;
    const balances = judged.flatMap((p) => (lj?.planets[p]?.balance ? [lj.planets[p].balance!] : []));
    if (via) portion.via = via;
    if (balances.length > 0) {
      portion.net = balances.reduce((a, b) => a + b.net, 0);
      portion.favourable = balances.reduce((a, b) => a + b.favourable, 0);
      portion.unfavourable = balances.reduce((a, b) => a + b.unfavourable, 0);
      const shamedJudge = judged.some((p) => getAdityaPlanetVerdict(lj, p).shamed);
      portion.works = !shamedJudge && portion.net > 0;
    }
  }
  const strongest = (layer: Record<string, AdityaCounted[]>): AdityaRole[] => {
    const max = Math.max(...Object.values(layer).map((v) => v.length));
    return max > 0 ? (Object.keys(layer).filter((k) => layer[k].length === max) as AdityaRole[]) : [];
  };
  return { bodies, hora, trimsamsa, strongest: { hora: strongest(hora), trimsamsa: strongest(trimsamsa) }, portions, houses, method: ADITYA_FORCES_METHOD };
}

// ---------------------------------------------------------------------------
// Planet groups: the relationship camps, the adult mind and what the Moon does to each planet
// ---------------------------------------------------------------------------

export const ADITYA_GROUPS_METHOD = Object.freeze({
  companion: "The Sun, Jupiter and Mars show whether the person can be a good companion.",
  choosing: "Saturn, Mercury and Venus show whether the person feels good about a companion and chooses well.",
  adultMind: "Mercury, Venus and Jupiter are the adult mind: the capacity to learn, value and judge beyond instinct.",
  moon:
    "The Moon's own contributions to every other planet's Lajjitaadi: `delights` lists the planets it gives Mudita (a favourable delta), `afflicts` those it gives Kshudhita, Trishita, Kshobhita or Lajjita, with the states. A Moon that delights one camp and afflicts the other often explains the split.",
  moonLord:
    "With the longitudes, `moon.lord` is the lord of the Moon's rasi (in the longitudes' frame) with its verdict: a failing Moon lord limits how far the person opens emotionally, even when the Moon itself works.",
  verdict: "Each planet carries the verdict of getAdityaPlanetVerdict (balance net above zero, not Lajjita).",
});

export interface AdityaGroupMember extends AdityaVerdict {
  planet: Graha;
}

export interface AdityaPlanetGroups {
  companion: AdityaGroupMember[];
  choosing: AdityaGroupMember[];
  adultMind: AdityaGroupMember[];
  moon: { delights: Graha[]; afflicts: { planet: Graha; avasthas: LajjitadiAvastha[] }[]; lord?: AdityaGroupMember };
  method: typeof ADITYA_GROUPS_METHOD;
}

/**
 * The relationship camps, the adult-mind planets and the Moon's effect on each planet, from a Lajjitaadi
 * result; with the chart's longitudes (same frame as the Lajjitaadi), also the Moon's lord and its verdict.
 */
export function getAdityaPlanetGroups(lajjitadi: LajjitadiResult, options: { longitudes?: Readonly<Partial<Record<AdityaBody, number>>> } = {}): AdityaPlanetGroups {
  const member = (planet: Graha): AdityaGroupMember => ({ planet, ...getAdityaPlanetVerdict(lajjitadi, planet) });
  const delights: Graha[] = [];
  const afflicts: AdityaPlanetGroups["moon"]["afflicts"] = [];
  for (const planet of GRAHAS) {
    if (planet === "moon") continue;
    const entries = lajjitadi.planets[planet].avasthas.filter((a) => a.contributions.some((c) => c.planet === "moon"));
    if (entries.some((a) => a.avastha === "mudita")) delights.push(planet);
    const bad = entries.filter((a) => !FAVOURABLE.includes(a.avastha) && a.avastha !== "svastha").map((a) => a.avastha);
    if (bad.length) afflicts.push({ planet, avasthas: bad });
  }
  return {
    companion: (["sun", "jupiter", "mars"] as const).map(member),
    choosing: (["saturn", "mercury", "venus"] as const).map(member),
    adultMind: (["mercury", "venus", "jupiter"] as const).map(member),
    moon: {
      delights,
      afflicts,
      ...(options.longitudes?.moon !== undefined ? { lord: member(SIGN_LORDS[signAndDegree(options.longitudes.moon).signIndex]) } : {}),
    },
    method: ADITYA_GROUPS_METHOD,
  };
}

// ---------------------------------------------------------------------------
// Elements and the element compatibility of two charts
// ---------------------------------------------------------------------------

export type AdityaElement = "fire" | "earth" | "air" | "water";
export const ADITYA_ELEMENTS: readonly AdityaElement[] = ["fire", "earth", "air", "water"];
export type AdityaElementRelation = "same" | "paired" | "contrary";

export const ADITYA_ELEMENTS_METHOD = Object.freeze({
  count: "The seven planets by the element of the rasi they are in (in the chart's frame); the lagna, Rahu and Ketu are left out.",
  health: "An element is healthy through the planets in it whose verdict works (getAdityaPlanetVerdict); `healthy` and `afflicted` count them, and a planet without a verdict counts in neither.",
  missing: "`missing`: no planet in the element. `withoutHealth`: no working planet in it (missing included).",
  relations:
    "Opposite elements are paired (fire with air, earth with water): complementary, the same aim from opposite ends. The same element is the trine relation, which builds. The other pairs are at right angles and contrary: they clash, can produce unexpected results, and keep poor long-term harmony.",
  supply:
    "Between two charts, one supplies an element the other lacks when it has at least one working planet in it (`supplies`); when its planets there all fail, the supply is unreliable (`unreliableSupply`): the other leans on it and is let down.",
  jupiter: "Jupiters are compared by rasi, element and verdict: similar Jupiters give the pair a common aim and belief.",
});

export interface AdityaElementPlanet extends AdityaVerdict {
  planet: Graha;
  rasi: { signIndex: number; sign: SignName };
  states?: LajjitadiAvastha[];
}

export interface AdityaElements {
  elements: Record<AdityaElement, { planets: AdityaElementPlanet[]; healthy: number; afflicted: number }>;
  /** Elements with the most planets (several when tied). */
  dominant: AdityaElement[];
  missing: AdityaElement[];
  withoutHealth: AdityaElement[];
  method: typeof ADITYA_ELEMENTS_METHOD;
}

/** The element of a rasi (0 = Aries). */
export function getAdityaElementOfRasi(rasiIndex: number): AdityaElement {
  if (!Number.isInteger(rasiIndex) || rasiIndex < 0 || rasiIndex > 11) throw new Error("rasiIndex must be an integer 0..11");
  return ADITYA_ELEMENTS[rasiIndex % 4];
}

/** The relation of two elements: same, paired (opposite) or contrary (at right angles). */
export function getAdityaElementRelation(a: AdityaElement, b: AdityaElement): AdityaElementRelation {
  if (a === b) return "same";
  const ia = ADITYA_ELEMENTS.indexOf(a);
  const ib = ADITYA_ELEMENTS.indexOf(b);
  return Math.abs(ia - ib) === 2 ? "paired" : "contrary";
}

/** The seven planets by element (rasi in the longitudes' own frame), with each planet's verdict. */
export function getAdityaElements(longitudes: Readonly<Partial<Record<AdityaBody, number>>>, options: { lajjitadi?: LajjitadiResult } = {}): AdityaElements {
  const elements = Object.fromEntries(ADITYA_ELEMENTS.map((e) => [e, { planets: [] as AdityaElementPlanet[], healthy: 0, afflicted: 0 }])) as AdityaElements["elements"];
  for (const planet of GRAHAS) {
    const lon = longitudes[planet];
    if (lon === undefined) continue;
    const signIndex = signAndDegree(lon).signIndex;
    const verdict = getAdityaPlanetVerdict(options.lajjitadi, planet);
    const states = options.lajjitadi?.planets[planet]?.avasthas.map((a) => a.avastha);
    const slot = elements[getAdityaElementOfRasi(signIndex)];
    slot.planets.push({ planet, rasi: { signIndex, sign: TROPICAL_SIGNS[signIndex] }, ...verdict, ...(states ? { states } : {}) });
    if (verdict.works === true) slot.healthy++;
    if (verdict.works === false) slot.afflicted++;
  }
  const max = Math.max(...ADITYA_ELEMENTS.map((e) => elements[e].planets.length));
  return {
    elements,
    dominant: ADITYA_ELEMENTS.filter((e) => elements[e].planets.length === max && max > 0),
    missing: ADITYA_ELEMENTS.filter((e) => elements[e].planets.length === 0),
    withoutHealth: ADITYA_ELEMENTS.filter((e) => elements[e].healthy === 0),
    method: ADITYA_ELEMENTS_METHOD,
  };
}

export interface AdityaElementCompatibility {
  /** Every pair of an element present in A with one present in B, with its relation and the working planets on each side. */
  relations: { a: AdityaElement; b: AdityaElement; relation: AdityaElementRelation; aHealthy: number; bHealthy: number }[];
  /** Elements one chart has no working planet in, which the other has working planets in. */
  supplies: { aToB: AdityaElement[]; bToA: AdityaElement[] };
  /** Elements one chart lacks working planets in, which the other holds only with failing planets. */
  unreliableSupply: { aToB: AdityaElement[]; bToA: AdityaElement[] };
  jupiter: { a: AdityaElementPlanet | null; b: AdityaElementPlanet | null; sameRasi: boolean; sameElement: boolean; bothWork: boolean | null };
  method: typeof ADITYA_ELEMENTS_METHOD;
}

/** Element compatibility of two charts from their getAdityaElements results. */
export function getAdityaElementCompatibility(a: AdityaElements, b: AdityaElements): AdityaElementCompatibility {
  const present = (x: AdityaElements) => ADITYA_ELEMENTS.filter((e) => x.elements[e].planets.length > 0);
  const relations: AdityaElementCompatibility["relations"] = [];
  for (const ea of present(a)) {
    for (const eb of present(b)) {
      relations.push({ a: ea, b: eb, relation: getAdityaElementRelation(ea, eb), aHealthy: a.elements[ea].healthy, bHealthy: b.elements[eb].healthy });
    }
  }
  const gives = (from: AdityaElements, to: AdityaElements) => to.withoutHealth.filter((e) => from.elements[e].healthy > 0);
  const unreliable = (from: AdityaElements, to: AdityaElements) =>
    to.withoutHealth.filter((e) => from.elements[e].healthy === 0 && from.elements[e].planets.length > 0);
  const jupiterOf = (x: AdityaElements) => ADITYA_ELEMENTS.flatMap((e) => x.elements[e].planets).find((p) => p.planet === "jupiter") ?? null;
  const ja = jupiterOf(a);
  const jb = jupiterOf(b);
  return {
    relations,
    supplies: { aToB: gives(a, b), bToA: gives(b, a) },
    unreliableSupply: { aToB: unreliable(a, b), bToA: unreliable(b, a) },
    jupiter: {
      a: ja,
      b: jb,
      sameRasi: !!ja && !!jb && ja.rasi.signIndex === jb.rasi.signIndex,
      sameElement: !!ja && !!jb && getAdityaElementOfRasi(ja.rasi.signIndex) === getAdityaElementOfRasi(jb.rasi.signIndex),
      bothWork: ja?.works == null || jb?.works == null ? null : ja.works && jb.works,
    },
    method: ADITYA_ELEMENTS_METHOD,
  };
}
