import { normalizeDegrees } from "./frames";
import { getRasiDrishti } from "./jaimini";
import { getJaiminiSign, type JaiminiCounting } from "./jaimini-counting";
import { getArudhaPada, type TwelveCuspSigns } from "./padas";
import { GRAHAS, getMercuryNature, MERCURY_RULES, type MercuryRule, isNaturalBenefic, KRURA_GRAHAS, SIGN_LORDS, type Graha } from "./relationships";
import { getVarga } from "./vargas";

type Body = Graha | "rahu" | "ketu";
type RasiLongitudes = Readonly<Record<Graha | "rahu" | "ketu", number>>;
type FocalLongitudes = Readonly<Record<Graha, number>>;
const BODIES = [...GRAHAS, "rahu", "ketu"] as const;

export const JAIMINI_KEMADRUMA_METHOD = Object.freeze({
  rule: "1.2.119–121: the second and eighth signs must contain equal positive numbers of malefics, with every occupant in the yoga's malefic set.",
  malefics: "Sun, Mars, Saturn, Rahu, Ketu and the waning Moon. Read lunar phase and conditional Mercury from D1. The fixed-list option excludes Mercury.",
  moonAspect: "Report the Moon's sign aspect to each of the two occupied signs as intensifying evidence.",
  natal: "Read the D1 lagna, its pada and the Atmakaraka, and the same Atmakaraka in D9 (svamsa).",
  dasha: "Read a supplied dasha sign in the natal D1 and report whether a natal check also found the yoga.",
});

export interface JaiminiKemadrumaOptions {
  lagnaSignIndex: number;
  /** Atmakaraka already determined from the natal chart. */
  atmakaraka: Graha;
  /** Defaults to the arudha pada of the D1 lagna. */
  padaSignIndex?: number;
  /** A sign period to read against natal placements. */
  dashaSignIndex?: number;
  /** Defaults to odd-even sign counting. */
  counting?: JaiminiCounting;
  mercury?: MercuryRule | "fixed-list";
}

export interface KemadrumaPlace {
  signIndex: number;
  occupants: Body[];
  malefics: Body[];
  otherOccupants: Body[];
  moonAspects: boolean;
}

export interface KemadrumaCheck {
  reference: "lagna" | "pada" | "atmakaraka" | "svamsa" | "dasha";
  division: 1 | 9;
  signIndex: number;
  second: KemadrumaPlace;
  eighth: KemadrumaPlace;
  present: boolean;
  /** Aspect coverage when the yoga forms. */
  moonAspect: "none" | "one-side" | "both-sides" | null;
}

function signIndexOf(longitude: number): number {
  return Math.min(11, Math.floor(normalizeDegrees(longitude) / 30));
}

function validatePlacements(longitudes: FocalLongitudes, atmakaraka: Graha): void {
  if (!GRAHAS.includes(atmakaraka)) throw new RangeError("Invalid Atmakaraka");
  for (const body of GRAHAS) {
    if (!Number.isFinite(longitudes[body])) throw new RangeError(`${body} longitude must be finite`);
  }
}

/** Check the natal references and, when supplied, a sign period. All input longitudes are D1. */
export function getJaiminiKemadruma(longitudes: RasiLongitudes, options: JaiminiKemadrumaOptions) {
  const { lagnaSignIndex, atmakaraka, dashaSignIndex, counting = "odd-even" } = options;
  validatePlacements(longitudes, atmakaraka);
  for (const node of ["rahu", "ketu"] as const) {
    if (!Number.isFinite(longitudes[node])) throw new RangeError(`${node} longitude must be finite`);
  }
  const lagnaLord = SIGN_LORDS[getJaiminiSign(lagnaSignIndex, 1, counting)]!;
  const padaSignIndex = options.padaSignIndex ??
    getArudhaPada(lagnaSignIndex, signIndexOf(longitudes[lagnaLord])).signIndex;
  const placements = BODIES.map((body) => ({
    body,
    d1: signIndexOf(longitudes[body]),
    d9: getVarga(longitudes[body], 9).signIndex,
  }));
  const mercury = options.mercury ?? "majority";
  if (mercury !== "fixed-list" && !MERCURY_RULES.includes(mercury)) throw new RangeError("Invalid Mercury rule");
  const mercuryNature = mercury === "fixed-list" ? null : getMercuryNature(longitudes, mercury);
  const moonWaning = !isNaturalBenefic("moon", { longitudes });
  const lunarElongation = normalizeDegrees(longitudes.moon - longitudes.sun);
  const malefics = new Set<Body>([...KRURA_GRAHAS, "rahu", "ketu"]);
  if (mercuryNature?.benefic === false) malefics.add("mercury");
  if (moonWaning) malefics.add("moon");

  const check = (reference: KemadrumaCheck["reference"], signIndex: number, division: 1 | 9): KemadrumaCheck => {
    const signKey = division === 1 ? "d1" : "d9";
    const moonSign = placements.find(({ body }) => body === "moon")![signKey];
    const moonAspects = getRasiDrishti(moonSign);
    const getPlace = (number: 2 | 8): KemadrumaPlace => {
      const placeSign = getJaiminiSign(signIndex, number, counting);
      const occupants = placements.filter((placement) => placement[signKey] === placeSign).map(({ body }) => body);
      return {
        signIndex: placeSign,
        occupants,
        malefics: occupants.filter((body) => malefics.has(body)),
        otherOccupants: occupants.filter((body) => !malefics.has(body)),
        moonAspects: moonAspects.some((target) => target.signIndex === placeSign),
      };
    };
    const second = getPlace(2);
    const eighth = getPlace(8);
    const present = second.malefics.length > 0 && second.malefics.length === eighth.malefics.length &&
      second.otherOccupants.length === 0 && eighth.otherOccupants.length === 0;
    let moonAspect: KemadrumaCheck["moonAspect"] = null;
    if (present) {
      if (second.moonAspects && eighth.moonAspects) moonAspect = "both-sides";
      else if (second.moonAspects || eighth.moonAspects) moonAspect = "one-side";
      else moonAspect = "none";
    }
    return { reference, division, signIndex, second, eighth, present, moonAspect };
  };

  const ak = placements.find(({ body }) => body === atmakaraka)!;
  const natal = [
    check("lagna", lagnaSignIndex, 1),
    check("pada", padaSignIndex, 1),
    check("atmakaraka", ak.d1, 1),
    check("svamsa", ak.d9, 9),
  ];
  const natalPresent = natal.some(({ present }) => present);
  const dasha = dashaSignIndex === undefined ? null : {
    ...check("dasha", dashaSignIndex, 1),
    natalPresent,
  };
  return {
    method: { ...JAIMINI_KEMADRUMA_METHOD, counting, mercury },
    mercuryNature,
    atmakaraka,
    lunarElongation,
    moonWaning,
    natal,
    natalPresent,
    dasha,
  };
}

export const FOCAL_BHAVAS_METHOD = Object.freeze({
  rule: "1.3.37–41: the lagna lord and Atmakaraka contact bhavas; bhava lords contact the lagna and Atmakaraka.",
  counting: "forward",
  aspects: "Rasi drishti from the planet's sign to the cusp sign or Atmakaraka sign.",
  bhavas: "A bhava is the sign its cusp falls in. One sign can hold two cusps, which gives its lord both houses, and a sign without a cusp holds no bhava.",
  conjunctions: "Whole-sign mode uses sign co-location. In cusp mode a planet in the sign of a cusp is with that cusp. Supplied conjunctions replace that rule, followed by supplied house occupancy or, if absent, co-location with the cusp sign as occupation. Contacts with the Atmakaraka use signs.",
  additional: "A distinct contact from a bhava lord to the lagna lord is shown separately, without assigning a weight.",
  counts: "One contact per role and target. The lagna lord's contact with the lagna is one contact. The role count retains both roles when the lagna lord is the Atmakaraka. The alternate count merges their contacts to each bhava.",
});

export type FocalBhavaGeometry =
  | { kind: "whole-sign"; lagnaSignIndex: number }
  | {
    kind: "cusps";
    cuspSignIndices: TwelveCuspSigns;
    /** One-based house occupied by each planet, independent of cusp contacts. */
    occupancy?: Readonly<Record<Graha, number>>;
    /** One-based cusp numbers for each graha by the caller's own rule. Default: the cusps in the planet's sign. */
    cuspConjunctions?: Readonly<Record<Graha, readonly number[]>>;
  };

export interface FocalBhavasOptions {
  /** Supply the same natal Atmakaraka when reading a varga. */
  atmakaraka: Graha;
  geometry: FocalBhavaGeometry;
}

export type FocalContact = {
  planet: Graha;
  kind: "conjunction" | "occupation" | "rasi-aspect";
  planetSignIndex: number;
  targetSignIndex: number;
  role: "lagna-lord-to-bhava" | "atmakaraka-to-bhava" | "bhava-lord-to-lagna" | "bhava-lord-to-atmakaraka" | "bhava-lord-to-lagna-lord";
};

const FOCAL_SUTRAS: Readonly<Partial<Record<number, string>>> = Object.freeze({
  1: "1.3.41",
  3: "1.3.37",
  4: "1.3.38",
  5: "1.3.37",
  6: "1.3.37",
  8: "1.3.39",
  12: "1.3.40",
});

/** Find occupation, sign aspect and lordship contacts for each numbered bhava of one chart. */
export function getFocalBhavas(longitudes: FocalLongitudes, { atmakaraka, geometry }: FocalBhavasOptions) {
  validatePlacements(longitudes, atmakaraka);
  const cuspSigns = geometry.kind === "cusps" ? geometry.cuspSignIndices :
    Array.from({ length: 12 }, (_, index) => getJaiminiSign(geometry.lagnaSignIndex, index + 1, "forward"));
  if (cuspSigns.length !== 12 || Array.from(cuspSigns).some((sign) => !Number.isInteger(sign) || sign < 0 || sign > 11)) {
    throw new RangeError("Expected 12 valid cusp sign indices");
  }
  if (geometry.kind === "cusps") {
    for (const planet of GRAHAS) {
      if (geometry.occupancy) {
        const house = geometry.occupancy[planet];
        if (!Number.isInteger(house) || house < 1 || house > 12) throw new RangeError("Invalid bhava occupancy");
      }
      const houses = geometry.cuspConjunctions?.[planet];
      if (geometry.cuspConjunctions && (!Array.isArray(houses) || Array.from(houses).some((house) => !Number.isInteger(house) || house < 1 || house > 12))) {
        throw new RangeError(`Invalid cusp conjunctions for ${planet}`);
      }
    }
  }

  const lagnaSignIndex = cuspSigns[0]!;
  const lagnaLord = SIGN_LORDS[lagnaSignIndex]!;
  const lagnaLordSignIndex = signIndexOf(longitudes[lagnaLord]);
  const akSignIndex = signIndexOf(longitudes[atmakaraka]);

  const bhavas = cuspSigns.map((signIndex, index) => {
    const house = index + 1;
    const lord = SIGN_LORDS[signIndex]!;
    const contacts: FocalContact[] = [];
    const addContact = (planet: Graha, targetSignIndex: number, role: FocalContact["role"], conjunct: boolean, targetHouse?: number) => {
      const planetSignIndex = signIndexOf(longitudes[planet]);
      if (conjunct) {
        contacts.push({ planet, planetSignIndex, targetSignIndex, role, kind: "conjunction" });
      } else if (geometry.kind === "cusps" && targetHouse !== undefined &&
        (geometry.occupancy ? geometry.occupancy[planet] === targetHouse : planetSignIndex === targetSignIndex)) {
        contacts.push({ planet, planetSignIndex, targetSignIndex, role, kind: "occupation" });
      } else if (getRasiDrishti(planetSignIndex).some((target) => target.signIndex === targetSignIndex)) {
        contacts.push({ planet, planetSignIndex, targetSignIndex, role, kind: "rasi-aspect" });
      }
    };
    const conjunctCusp = (planet: Graha, cuspHouse: number) => geometry.kind === "cusps" && geometry.cuspConjunctions
      ? geometry.cuspConjunctions[planet].includes(cuspHouse)
      : signIndexOf(longitudes[planet]) === cuspSigns[cuspHouse - 1];

    addContact(lagnaLord, signIndex, "lagna-lord-to-bhava", conjunctCusp(lagnaLord, house), house);
    addContact(atmakaraka, signIndex, "atmakaraka-to-bhava", conjunctCusp(atmakaraka, house), house);
    if (house !== 1) addContact(lord, lagnaSignIndex, "bhava-lord-to-lagna", conjunctCusp(lord, 1), 1);
    if (lord !== atmakaraka) {
      addContact(lord, akSignIndex, "bhava-lord-to-atmakaraka", signIndexOf(longitudes[lord]) === akSignIndex);
    }

    const shared = lagnaLord === atmakaraka && contacts.some(c => c.role === "atmakaraka-to-bhava");
    let lagnaLordContact: FocalContact | null = null;
    if (lord !== lagnaLord && lagnaLord !== atmakaraka) {
      const planetSignIndex = signIndexOf(longitudes[lord]);
      const joined = planetSignIndex === lagnaLordSignIndex;
      if (joined || getRasiDrishti(planetSignIndex).some(target => target.signIndex === lagnaLordSignIndex)) {
        lagnaLordContact = {
          planet: lord, planetSignIndex, targetSignIndex: lagnaLordSignIndex,
          role: "bhava-lord-to-lagna-lord", kind: joined ? "conjunction" : "rasi-aspect",
        };
      }
    }
    return {
      house, signIndex, lord, sutra: FOCAL_SUTRAS[house] ?? null, contacts,
      count: contacts.length, mergedRoleCount: contacts.length - Number(shared), lagnaLordContact,
    };
  });

  return { method: { ...FOCAL_BHAVAS_METHOD, geometry: geometry.kind,
    cuspConjunctions: geometry.kind === "cusps" && geometry.cuspConjunctions ? "supplied" : "sign",
    occupancy: geometry.kind === "cusps" && geometry.occupancy ? "supplied" : "sign" }, lagnaLord, atmakaraka, bhavas };
}
