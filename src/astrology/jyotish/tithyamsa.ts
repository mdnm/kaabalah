import { TimelineError } from "../firdaria";
import { dateToJd, findAngularRoots } from "../root-solver";
import { Planet } from "../swisseph";
import { EphemerisTracker, ephemerisFlags, type EphemerisCheckOptions, type JyotishEphemeris } from "./bodies";
import { NAKSHATRA_IDS, VIMSHOTTARI_LORDS, type NakshatraId } from "./nakshatra";
import { TITHI_WIDTH_DEGREES, tithiFromElongation } from "./panchanga";

const COUNT = 30;
const WIDTH = TITHI_WIDTH_DEGREES / COUNT;

export const TITHYAMSA_METHOD = Object.freeze({
  division: "30 parts per tithi, 24 arcminutes of Moon–Sun elongation each",
  coordinates: "geocentric apparent ecliptic longitude of date",
  source: "Ernst Wilhelm, Classical Muhurta (2003), Tithyamsa pp. 111–114",
} as const);

export const TITHYAMSA_INTERPRETATION = {
  en: "The tithi describes how an event is experienced. The Tithyamsa points to circumstances that may give cause for happiness or unhappiness. Consider the activities associated with its corresponding nakshatra and the ruler’s strength, placement and house rulerships.",
  pt: "O tithi descreve como o evento é vivido. A Tithyamsa indica circunstâncias que podem dar motivo para felicidade ou infelicidade. Considere as atividades associadas ao nakshatra correspondente e a força, a posição e as regências de casas do seu regente.",
} as const;

const ROWS = [
  ["Rudra", "Ardra", "Howling", "Uivo"],
  ["Ahi", "Ashlesha", "Serpent", "Serpente"],
  ["Mitra", "Anuradha", "Friendship", "Amizade"],
  ["Pitri", "Magha", "Ancestors", "Ancestrais"],
  ["Vasu", "Dhanishtha", "Beneficence", "Benevolência"],
  ["Ambu", "Purva_Ashadha", "Water", "Água"],
  ["Visvadeva", "Uttara_Ashadha", "Divinity in all things", "Divindade presente em tudo"],
  ["Abhijit / Vidhi", "Abhijit", "Victory and creation", "Vitória e criação"],
  ["Vidhata / Satamukhi", "Rohini", "Creator with many mouths", "Criador de muitas bocas"],
  ["Puruhuta", "Jyeshtha", "Indra invoked repeatedly", "Indra invocado repetidamente"],
  ["Indragni / Vahni", "Vishakha", "Lightning and fire", "Relâmpago e fogo"],
  ["Nirriti / Naktancara", "Mula", "Destruction and night roaming", "Destruição e deslocamento noturno"],
  ["Varuna / Udakanatha", "Shatabhisha", "Sky and waters", "Céu e águas"],
  ["Aryaman", "Uttara_Phalguni", "Close friendship", "Amizade íntima"],
  ["Bhaga", "Purva_Phalguni", "Patronage and distribution", "Patrocínio e distribuição"],
  ["Girisa", "Ardra", "Shiva of the mountains", "Shiva das montanhas"],
  ["Ajapada", "Purva_Bhadrapada", "Goat-footed Marut", "Marut de pés caprinos"],
  ["Ahirbudhnya", "Uttara_Bhadrapada", "Serpent of the depths", "Serpente das profundezas"],
  ["Pushan", "Revati", "Growth", "Crescimento"],
  ["Asvi", "Ashwini", "Horse riders", "Cavaleiros"],
  ["Yama", "Bharani", "Restraint", "Contenção"],
  ["Agni", "Krittika", "Fire", "Fogo"],
  ["Vidhatri", "Rohini", "Creation and distribution", "Criação e distribuição"],
  ["Chanda", "Mrigashira", "Moon", "Lua"],
  ["Aditi", "Punarvasu", "Freedom from bounds", "Ausência de limites"],
  ["Jiiva", "Pushya", "Brihaspati and the living soul", "Brihaspati e a alma vivente"],
  ["Vishnu", "Shravana", "Presence everywhere", "Presença em toda parte"],
  ["Arka", "Hasta", "Sun and its rays", "Sol e seus raios"],
  ["Tvashtri", "Chitra", "Divine craftsmanship", "Artesanato divino"],
  ["Maruta", "Swati", "Wind", "Vento"],
] as const satisfies readonly (readonly [string, NakshatraId | "Abhijit", string, string])[];

const UNFAVORABLE = new Set([1, 2, 4, 10, 11, 12, 15, 16, 17, 21, 22]);

function referenceAt(index: number) {
  const [name, nakshatraId, en, pt] = ROWS[index];
  const number = index + 1;
  return {
    number,
    name,
    nakshatraId,
    lord: nakshatraId === "Abhijit" ? "moon" as const : VIMSHOTTARI_LORDS[NAKSHATRA_IDS.indexOf(nakshatraId) % VIMSHOTTARI_LORDS.length],
    theme: { en, pt },
    unfavorableForBeneficialActivities: UNFAVORABLE.has(number),
    description: number === 8 ? {
      en: "The middle of the first karana is given special weight when choosing a time, even amid difficult factors. Wilhelm excludes Mercury’s Vara when using Abhijit as a fallback.",
      pt: "O meio do primeiro karana tem valor especial na escolha do horário, mesmo com fatores difíceis. Wilhelm exclui o Vara de Mercúrio quando Abhijit é usado como recurso de última escolha.",
    } : number === 23 ? {
      en: "The middle of the second karana. Some astrologers give it the same electional status as Abhijit.",
      pt: "O meio do segundo karana. Alguns astrólogos lhe atribuem o mesmo valor eletivo de Abhijit.",
    } : null,
  };
}

export function getTithyamsaReferenceTable() {
  return ROWS.map((_, index) => referenceAt(index));
}

/** Classify the subdivision of an already-computed Moon–Sun elongation. */
export function tithyamsaFromElongation(elongation: number) {
  if (!Number.isFinite(elongation)) throw new TimelineError("INVALID_INPUT", "Elongation must be finite.");
  const tithi = tithiFromElongation(elongation);
  const parts = tithi.elapsedFraction * COUNT;
  const index = Math.min(COUNT - 1, Math.floor(parts + 1e-12));
  return { tithi, ...referenceAt(index), elapsedFraction: Math.max(0, parts - index) };
}

export interface TithyamsaOptions extends EphemerisCheckOptions {
  date: Date;
  ephemeris?: JyotishEphemeris;
}

/** All subdivisions of the tithi containing an absolute instant, with solved UTC boundaries. */
export function getTithyamsa({ date, ephemeris = "swiss", strictEphemeris }: TithyamsaOptions) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) {
    throw new TimelineError("INVALID_INPUT", "date must be a valid Date instant.");
  }
  if (ephemeris !== "swiss" && ephemeris !== "moshier") {
    throw new TimelineError("INVALID_INPUT", 'ephemeris must be "swiss" or "moshier".');
  }
  const tracker = new EphemerisTracker(ephemeris, strictEphemeris);
  const flags = ephemerisFlags(ephemeris);
  const cache = new Map<number, { elongation: number; speed: number }>();
  const sample = (jd: number) => {
    let value = cache.get(jd);
    if (!value) {
      const sun = tracker.calc(jd, Planet.SUN, flags);
      const moon = tracker.calc(jd, Planet.MOON, flags);
      value = { elongation: moon.longitude - sun.longitude, speed: (moon.longitudeSpeed ?? 0) - (sun.longitudeSpeed ?? 0) };
      cache.set(jd, value);
    }
    return value;
  };

  const instant = dateToJd(date);
  const anchor = Math.floor(instant);
  const elongation = sample(instant).elongation;
  let tithi = tithiFromElongation(elongation);
  const boundary = (target: number) => {
    const { roots } = findAngularRoots({
      longitude: (jd) => sample(jd).elongation,
      speed: (jd) => sample(jd).speed,
      target,
      start: anchor - 3,
      end: anchor + 3,
      stepDays: 0.25,
    });
    const root = roots.find((root) => root.direction === "direct");
    if (!root) throw new TimelineError("UNAVAILABLE_INPUT", "A Tithyamsa boundary could not be calculated.");
    return root.instant;
  };
  let start = boundary(tithi.index * TITHI_WIDTH_DEGREES);
  let end = boundary((tithi.index + 1) * TITHI_WIDTH_DEGREES);
  // Prefer the rounded, half-open schedule at the millisecond of a tithi transition.
  if (date.getTime() < start.getTime()) {
    tithi = { ...tithiFromElongation((tithi.index - 1) * TITHI_WIDTH_DEGREES), elapsedFraction: 1 - Number.EPSILON };
    end = start;
    start = boundary(tithi.index * TITHI_WIDTH_DEGREES);
  } else if (date.getTime() >= end.getTime()) {
    tithi = tithiFromElongation((tithi.index + 1) * TITHI_WIDTH_DEGREES);
    start = end;
    end = boundary((tithi.index + 1) * TITHI_WIDTH_DEGREES);
  }

  const tithiStartAngle = tithi.index * TITHI_WIDTH_DEGREES;
  const boundaries = [start, ...Array.from({ length: COUNT - 1 }, (_, index) => boundary(tithiStartAngle + (index + 1) * WIDTH)), end];
  const tithyamsas = ROWS.map((_, index) => ({ ...referenceAt(index), start: boundaries[index], end: boundaries[index + 1] }));
  const current = tithyamsas.find(({ start, end }) => date >= start && date < end)!;
  return { date, tithi: { ...tithi, start, end }, tithyamsas, current, interpretation: TITHYAMSA_INTERPRETATION, method: TITHYAMSA_METHOD, ephemerisUsage: tracker.usage() };
}
