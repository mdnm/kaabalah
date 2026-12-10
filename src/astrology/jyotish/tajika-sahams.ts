/**
 * Tajika Sahams (sensitive points) of a Varshaphala chart, with their Mudda dasa activators.
 *
 * Every Saham is point - minus + plus, adding 30 degrees when `plus` does not lie on the way from
 * `minus` to `point` (zodiacally, ends included). At night point and minus swap, except for the
 * Sahams marked `sameDayNight`. Cusps are the caller's (Campanus in `getVarshaphala` by default) and a cusp's lord is
 * the lord of the sign it falls in. Pure: the caller supplies longitudes and cusps in one frame.
 */

import { normalizeDegrees } from "./frames";
import { getVarga } from "./vargas";
import { SIGN_LORDS, type Graha } from "./relationships";
import { getHaddaLord, getTajikaAspect } from "./tajika";

const signOf = (longitude: number) => Math.min(11, Math.floor(normalizeDegrees(longitude) / 30));
const mod12 = (n: number) => ((n % 12) + 12) % 12;

export const SAHAM_IDS = [
  "punya", "guru", "jnana", "yasha", "mitra", "mahatmya", "asha", "samarthya", "bhratri", "gaurava",
  "pitri", "raja", "matri", "putra", "jeeva", "karma", "roga", "kali", "shastra", "bandhu",
  "mrityu", "paradesa", "artha", "paradara", "anyakarma", "vanika", "karyasiddhi", "vivaha", "prasava", "santaapa",
  "shraddha", "preeti", "jadya", "vyapara", "shatru", "jalapatha", "bandhana", "upaya", "duhita", "mandya",
  "manmatha", "kshama", "daridrata", "guruta", "ashwa", "ambu", "shaurya", "tanu", "bandhaka", "bala",
  "paniyapatana", "labha",
] as const;
export type SahamId = (typeof SAHAM_IDS)[number];

/** A term of a Saham formula: a graha, the lagna, another Saham, a cusp, a cusp's sign lord or a fixed degree. */
export type SahamTerm =
  | { graha: Graha }
  | { lagna: true }
  | { lagnaLord: true }
  | { saham: SahamId }
  | { cusp: number }
  | { cuspLord: number }
  | { lordOfSignOf: Graha }
  | { degree: number };

export interface SahamDefinition {
  id: SahamId;
  name: string;
  english: { en: string; pt: string };
  /** The house the Saham signifies. Null when the table leaves it open. */
  bhava: number | null;
  point: SahamTerm;
  minus: SahamTerm;
  plus: SahamTerm;
  /** Same formula by day and night. */
  sameDayNight?: boolean;
  /** Formula used at night instead of reversing the day one. */
  night?: { point: SahamTerm; minus: SahamTerm; plus: SahamTerm };
  /** Formula used when the lagna lord is the given graha, day and night. */
  whenLagnaLord?: { graha: Graha; point: SahamTerm; minus: SahamTerm; plus: SahamTerm };
  /** Another Saham this one equals. */
  sameAs?: SahamId;
  /**
   * Where the definition comes from: `nilakanthi` (the fifty of Tajika Nilakanthi) or `later` (a name
   * found only in later Saham tables: Roga, and Labha as Hayanaratna gives it; see `SAHAM_METHOD`).
   */
  source: "nilakanthi" | "later";
}

const g = (graha: Graha): SahamTerm => ({ graha });
const LG: SahamTerm = { lagna: true };
const s = (saham: SahamId): SahamTerm => ({ saham });
const def = (
  id: SahamId,
  name: string,
  en: string,
  pt: string,
  bhava: number | null,
  point: SahamTerm,
  minus: SahamTerm,
  plus: SahamTerm,
  extra: Partial<SahamDefinition> = {}
): SahamDefinition => ({ id, name, english: { en, pt }, bhava, point, minus, plus, source: "nilakanthi", ...extra });

/** The fifty Sahams of Tajika Nilakanthi plus Roga and Labha from later tables, in dependency order (a Saham used in another comes first). */
export const SAHAM_DEFINITIONS: readonly SahamDefinition[] = Object.freeze([
  def("punya", "Punya", "Merit", "Mérito", 1, g("moon"), g("sun"), LG),
  def("guru", "Guru", "Teacher", "Mestre", 9, g("sun"), g("moon"), LG),
  def("jnana", "Jnana", "Wisdom", "Sabedoria", 5, g("sun"), g("moon"), LG),
  def("yasha", "Yasha", "Fame", "Fama", 10, g("jupiter"), s("punya"), LG),
  def("mitra", "Mitra", "Friends", "Amigos", 2, s("guru"), s("punya"), g("venus")),
  def("mahatmya", "Mahatmya", "Fruits of virtue", "Frutos da virtude", 9, s("punya"), g("mars"), LG),
  def("asha", "Asha", "Anticipation", "Expectativa", 11, g("saturn"), g("venus"), LG),
  def("samarthya", "Samarthya", "Capability", "Capacidade", 1, g("mars"), { lagnaLord: true }, LG, {
    whenLagnaLord: { graha: "mars", point: g("jupiter"), minus: g("mars"), plus: LG },
  }),
  def("bhratri", "Bhratri", "Siblings", "Irmãos", 3, g("jupiter"), g("saturn"), LG, { sameDayNight: true }),
  def("gaurava", "Gaurava", "Dignity", "Dignidade", 5, g("jupiter"), g("moon"), g("sun"), {
    night: { point: g("jupiter"), minus: g("sun"), plus: g("moon") },
  }),
  def("pitri", "Pitri", "Father", "Pai", 9, g("saturn"), g("sun"), LG),
  def("raja", "Raja", "Royalty", "Realeza", 10, g("saturn"), g("sun"), LG),
  def("matri", "Matri", "Mother", "Mãe", 4, g("moon"), g("venus"), LG),
  def("putra", "Putra", "Progeny", "Filhos", 5, g("jupiter"), g("moon"), LG, { sameDayNight: true }),
  def("jeeva", "Jeeva", "Life", "Vida", 1, g("saturn"), g("jupiter"), LG),
  def("karma", "Karma", "Profession", "Profissão", 10, g("mars"), g("mercury"), LG),
  def("roga", "Roga", "Disease", "Doença", 6, g("saturn"), g("moon"), LG, { source: "later" }),
  def("kali", "Kali", "Strife", "Conflito", 8, g("jupiter"), g("mars"), LG),
  def("shastra", "Shastra", "Scriptures and sciences", "Escrituras e ciências", 5, g("jupiter"), g("saturn"), LG),
  def("bandhu", "Bandhu", "Relatives", "Parentes", 4, g("mercury"), g("moon"), LG, { sameDayNight: true }),
  def("mrityu", "Mrityu", "Death", "Morte", 8, { cusp: 8 }, g("moon"), g("saturn"), { sameDayNight: true }),
  def("paradesa", "Paradesa", "Distant travels", "Viagens distantes", 7, { cusp: 9 }, { cuspLord: 9 }, LG, { sameDayNight: true }),
  def("artha", "Artha", "Finance", "Finanças", 2, { cusp: 2 }, { cuspLord: 2 }, LG, { sameDayNight: true }),
  def("paradara", "Paradara", "Adultery", "Adultério", 7, g("venus"), g("sun"), LG, { sameDayNight: true }),
  def("anyakarma", "AnyaKarma", "Other work", "Outro trabalho", 10, g("moon"), g("saturn"), LG),
  def("vanika", "Vanika", "Trade", "Comércio", 7, g("moon"), g("mercury"), LG, { sameDayNight: true }),
  def("karyasiddhi", "KaryaSiddhi", "Success", "Êxito", 11, g("saturn"), g("sun"), { lordOfSignOf: "sun" }, {
    night: { point: g("saturn"), minus: g("moon"), plus: { lordOfSignOf: "moon" } },
    whenLagnaLord: { graha: "mars", point: g("jupiter"), minus: g("mars"), plus: LG },
  }),
  def("vivaha", "Vivaha", "Marriage", "Casamento", 7, g("venus"), g("saturn"), LG, { sameDayNight: true }),
  def("prasava", "Prasava", "Child delivery", "Parto", 5, g("jupiter"), g("mercury"), LG),
  def("santaapa", "Santaapa", "Sorrow", "Tristeza", 12, g("saturn"), g("moon"), { cusp: 6 }, { sameDayNight: true }),
  def("shraddha", "Shraddha", "Devotion", "Devoção", 5, g("venus"), g("mars"), LG, { sameDayNight: true }),
  def("preeti", "Preeti", "Love", "Amor", 5, s("jnana"), s("punya"), LG, { sameDayNight: true }),
  def("jadya", "Jadya", "Stupidity", "Torpor", 6, g("mars"), g("saturn"), g("mercury")),
  def("vyapara", "Vyapara", "Business", "Negócios", 7, g("mars"), g("mercury"), LG, { sameDayNight: true }),
  def("shatru", "Shatru", "Enemies", "Inimigos", 6, g("mars"), g("saturn"), LG),
  def("jalapatha", "Jalapatha", "Sea voyage", "Viagem por mar", 7, { degree: 105 }, g("saturn"), LG),
  def("bandhana", "Bandhana", "Imprisonment", "Prisão", 12, s("punya"), g("saturn"), LG),
  def("upaya", "Upaya", "Strategy", "Estratégia", 3, g("saturn"), g("jupiter"), LG),
  def("duhita", "Duhita", "Daughter", "Filha", 5, g("venus"), g("moon"), LG, { sameDayNight: true }),
  def("mandya", "Mandya", "Indolence", "Indolência", 12, LG, g("moon"), LG, { sameDayNight: true }),
  def("manmatha", "Manmatha", "Infatuation", "Paixão", 5, g("moon"), { lagnaLord: true }, LG, {
    whenLagnaLord: { graha: "moon", point: g("sun"), minus: g("moon"), plus: LG },
  }),
  def("kshama", "Kshama", "Forgiveness", "Perdão", 12, g("jupiter"), g("mars"), LG),
  def("daridrata", "Daridrata", "Poverty", "Pobreza", 6, s("punya"), g("mercury"), g("mercury")),
  def("guruta", "Guruta", "Weight", "Peso", null, { degree: 10 }, g("sun"), LG, {
    night: { point: { degree: 33 }, minus: g("moon"), plus: LG },
  }),
  def("bandhaka", "Bandhaka", "Bondage", "Vínculo", null, g("moon"), g("mercury"), LG),
  def("bala", "Bala", "Strength", "Força", null, g("jupiter"), s("punya"), LG, { sameAs: "yasha" }),
  def("paniyapatana", "Paniya Patana", "Falling into water", "Queda na água", null, g("saturn"), g("moon"), LG),
  def("labha", "Labha", "Gains", "Ganhos", 11, { cusp: 11 }, { cuspLord: 11 }, LG, { sameDayNight: true, source: "later" }),
  def("ashwa", "Ashwa", "Horse (vehicles)", "Cavalo (veículos)", 4, s("punya"), g("sun"), { cusp: 11 }),
  def("ambu", "Ambu", "Water", "Água", null, g("moon"), g("venus"), LG, { sameAs: "matri" }),
  def("shaurya", "Shaurya", "Valour", "Coragem", 3, s("punya"), g("mars"), LG, { sameAs: "mahatmya" }),
  def("tanu", "Tanu", "Body", "Corpo", 1, g("jupiter"), s("punya"), LG, { sameAs: "yasha" }),
]);

export const SAHAM_METHOD = Object.freeze({
  formula:
    "point - minus + plus; add 30 degrees when plus does not lie on the way from minus to point (zodiacally, both ends included). At night point and minus swap, except where the Saham is the same by day and night.",
  cusps:
    "The 2nd, 6th, 8th, 9th and 11th are the Campanus cusps of the annual chart by default; `sahamCusps: \"sripati\"` uses the Sripati bhava madhyas instead (the quadrant arcs from the ascendant to the IC and the MC divided in three, as the classical commentaries compute them). A cusp's lord is the lord of the sign it falls in. `sahamCusps: \"equal\"` puts them every 30 degrees from the ascendant's degree. The choice moves only these five cusp Sahams, so name it when comparing with another calculation.",
  source:
    "Tajika Nilakanthi (Sahams verses 1-24 with the translator's worked rules): fifty Sahams. Later tables add Labha, call Paniya Patana 'Roga' and some leave out Bandhaka, Bala and Paniya Patana. Where a later table and the text differ, the text is followed.",
  table: "Ambu equals Matri, Shaurya equals Mahatmya, Bala and Tanu equal Yasha; Roga (a later name) has Paniya Patana's formula.",
  divergences: {
    labha: "Not among Nilakanthi's fifty; later tables list it. Hayanaratna gives it as the 11th cusp - its lord + lagna, by day and night.",
    guruta: "Nilakanthi 22: by day the Sun's exaltation point (10 Aries) - Sun + lagna; by night the Moon's exaltation point (3 Taurus, 33 degrees) - Moon + lagna.",
    gaurava: "Nilakanthi 10: by day Jupiter - Moon + Sun, by night Jupiter - Sun + Moon (some tables write Sun - Moon + Jupiter: the same sum, but the 30-degree test runs between other points).",
    manmatha: "Nilakanthi: Moon - lagna lord + lagna by day, reversed at night; Sun - Moon + lagna always when the Moon rules the lagna. (Some tables mark it the same by day and night.)",
    vanika: "Nilakanthi 16: always the day formula of Bandhaka, Moon - Mercury + lagna. (Some tables reverse it at night.)",
    preeti: "Vidya (Guru) - Punya + lagna, day and night.",
    karyasiddhi: "By day Saturn - Sun + the lord of the Sun's sign, by night Saturn - Moon + the lord of the Moon's sign; Jupiter - Mars + lagna when Mars rules the lagna.",
    samarthya: "Mars - lagna lord + lagna, reversed at night; Jupiter - Mars + lagna, day and night, when Mars rules the lagna.",
  },
  activators:
    "A Saham gives its fruit in the Mudda dasa of the lord of its Shashtiamsa (D60) sign, in the antar of the lord of its Akshavedamsa (D45) or Khavedamsa (D40) sign; also of those lords' dispositors in the same varga, and of the lord of the pertinent house counted from the Saham in each varga and its dispositor.",
});

export interface SahamChartInput {
  /** The seven grahas, one frame. */
  longitudes: Readonly<Record<Graha, number>>;
  /** Annual lagna. */
  lagna: number;
  /** The 12 cusps (house 1 first) of the annual chart: Campanus by default, or Sripati (Porphyry). */
  cusps: readonly number[];
  day: boolean;
}

export interface SahamVargaActivators {
  division: 60 | 45 | 40;
  sign: string;
  signIndex: number;
  /** Lord of the Saham's sign in this varga. */
  lord: Graha;
  /** Lord of the sign that lord occupies in this varga. */
  lordDispositor: Graha;
  /** Lord of the pertinent house counted from the Saham in this varga (null without a bhava). */
  bhavaLord: Graha | null;
  bhavaLordDispositor: Graha | null;
}

export interface Saham {
  id: SahamId;
  name: string;
  english: { en: string; pt: string };
  bhava: number | null;
  longitude: number;
  signIndex: number;
  degree: number;
  /** House from the annual lagna (whole sign). */
  house: number;
  lord: Graha;
  haddaLord: Graha;
  /** The Saham lord's Tajika aspect on the annual lagna (0-60). */
  lordAspectToLagna: number;
  /** Which formula ran: the day one, its night reversal, a fixed night formula, the lagna-lord case or a copy. */
  formula: "day" | "night-reversed" | "night" | "same-day-night" | "lagna-lord" | "same-as";
  sameAs?: SahamId;
  activators: { maha: SahamVargaActivators; antar: SahamVargaActivators[] };
}

/** point - minus + plus, plus 30 when plus is not on the way from minus to point. */
export function sahamArithmetic(point: number, minus: number, plus: number): number {
  const p = normalizeDegrees(point);
  const m = normalizeDegrees(minus);
  const onTheWay = normalizeDegrees(plus - m) <= normalizeDegrees(p - m);
  return normalizeDegrees(p - m + plus + (onTheWay ? 0 : 30));
}

function vargaActivators(longitude: number, division: 60 | 45 | 40, bhava: number | null, longitudes: Readonly<Record<Graha, number>>): SahamVargaActivators {
  const v = getVarga(longitude, division);
  const vargaSign = (graha: Graha) => getVarga(longitudes[graha], division).signIndex;
  const lord = SIGN_LORDS[v.signIndex];
  const bhavaLord = bhava === null ? null : SIGN_LORDS[mod12(v.signIndex + bhava - 1)];
  return {
    division,
    sign: v.sign,
    signIndex: v.signIndex,
    lord,
    lordDispositor: SIGN_LORDS[vargaSign(lord)],
    bhavaLord,
    bhavaLordDispositor: bhavaLord === null ? null : SIGN_LORDS[vargaSign(bhavaLord)],
  };
}

/** All 49 Sahams of an annual chart. */
export function calculateSahams(input: SahamChartInput): Record<SahamId, Saham> {
  if (input.cusps.length !== 12) throw new Error("cusps must hold 12 longitudes");
  const lagnaSign = signOf(input.lagna);
  const lagnaLord = SIGN_LORDS[lagnaSign];
  const values = {} as Record<SahamId, number>;
  const term = (t: SahamTerm): number => {
    if ("graha" in t) return input.longitudes[t.graha];
    if ("lagna" in t) return input.lagna;
    if ("lagnaLord" in t) return input.longitudes[lagnaLord];
    if ("saham" in t) return values[t.saham];
    if ("cusp" in t) return input.cusps[t.cusp - 1];
    if ("cuspLord" in t) return input.longitudes[SIGN_LORDS[signOf(input.cusps[t.cuspLord - 1])]];
    if ("lordOfSignOf" in t) return input.longitudes[SIGN_LORDS[signOf(input.longitudes[t.lordOfSignOf])]];
    return t.degree;
  };
  const out = {} as Record<SahamId, Saham>;
  for (const d of SAHAM_DEFINITIONS) {
    let formula: Saham["formula"];
    let longitude: number;
    if (d.sameAs) {
      formula = "same-as";
      longitude = values[d.sameAs];
    } else if (d.whenLagnaLord && d.whenLagnaLord.graha === lagnaLord) {
      formula = "lagna-lord";
      longitude = sahamArithmetic(term(d.whenLagnaLord.point), term(d.whenLagnaLord.minus), term(d.whenLagnaLord.plus));
    } else if (input.day || d.sameDayNight) {
      formula = input.day ? "day" : "same-day-night";
      longitude = sahamArithmetic(term(d.point), term(d.minus), term(d.plus));
    } else if (d.night) {
      formula = "night";
      longitude = sahamArithmetic(term(d.night.point), term(d.night.minus), term(d.night.plus));
    } else {
      formula = "night-reversed";
      longitude = sahamArithmetic(term(d.minus), term(d.point), term(d.plus));
    }
    values[d.id] = longitude;
    const signIndex = signOf(longitude);
    const lord = SIGN_LORDS[signIndex];
    out[d.id] = {
      id: d.id,
      name: d.name,
      english: d.english,
      bhava: d.bhava,
      longitude,
      signIndex,
      degree: longitude - signIndex * 30,
      house: mod12(signIndex - lagnaSign) + 1,
      lord,
      haddaLord: getHaddaLord(longitude),
      lordAspectToLagna: getTajikaAspect(input.longitudes[lord], input.lagna),
      formula,
      ...(d.sameAs ? { sameAs: d.sameAs } : {}),
      activators: {
        maha: vargaActivators(longitude, 60, d.bhava, input.longitudes),
        antar: [vargaActivators(longitude, 45, d.bhava, input.longitudes), vargaActivators(longitude, 40, d.bhava, input.longitudes)],
      },
    };
  }
  return out;
}
