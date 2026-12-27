/**
 * Each person's own capacity for relationship, read from one chart before the two are compared:
 * the feminine half (Moon and lagna in even signs, the 4th from them), the masculine half (Sun and
 * lagna in odd signs, the 10th from them), Mahabhagya and its reverse, sexual passion and the
 * yogas that colour married life. A good capacity lets a person use a good compatibility; a poor
 * one caps it. Also the Jataka Tattva rules on fidelity, the partner's nature, the number and timing
 * of marriages and, for a feminine chart, the women's chapter (trimsamsa character and the husband).
 * Pure on sidereal longitudes; `getRelationshipCapacity` reads them from a chart.
 */

import { getSputaDrishti, hasGrahaDrishti, type DrishtiBody } from "./drishti";
import { getNaturalRelationship, isDebilitationSign, isExaltationSign, isNaturalBenefic, isOwnSign, SIGN_LORDS, type Graha } from "./relationships";
import { getVarga } from "./vargas";
import { COMBUSTION_ORBS } from "./avasthas";
import { julianDayOf } from "./bodies";
import { getPrimeVerticalFacts } from "./prime-vertical";
import { getJyotishChart, type JyotishChart } from "./index";
import { dayPartOfPlanet, getPanchanga } from "./panchanga";
import { computeSect } from "../sect";

export type CapacityBody = Graha | "rahu" | "ketu";
export type CapacityLongitudes = Readonly<Record<CapacityBody | "lagna", number>>;
export type RelationshipRole = "masculine" | "feminine";

const BODIES: readonly CapacityBody[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "rahu", "ketu"];
const ASPECTING: readonly Graha[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn"];
/** Cruel planets by how hard they press on the 4th (or 10th): Rahu and Saturn are the painful ones. */
export const CRUEL_SEVERITY: readonly CapacityBody[] = ["rahu", "saturn", "mars", "ketu", "sun"];
const MALEFICS: readonly CapacityBody[] = ["sun", "mars", "saturn", "rahu", "ketu"];
const MARS_SIGNS = [0, 7];
const VENUS_SIGNS = [1, 6];
const SATURN_SIGNS = [9, 10];
const ANGLES = [1, 4, 7, 10];

const sign = (lon: number) => Math.floor((((lon % 360) + 360) % 360) / 30);
const houseFrom = (fromSign: number, toSign: number) => ((toSign - fromSign + 12) % 12) + 1;
const isOddSign = (s: number) => s % 2 === 0; // Aries (0) is the first, odd sign

export interface Influence {
  /** Sputa drishti (virupas) from gentle planets plus 60 for each gentle planet in the same sign. */
  gentle: number;
  /** The same from cruel planets (a waning Moon counts as cruel, at full value). */
  cruel: number;
  gentleConjunct: CapacityBody[];
  cruelConjunct: CapacityBody[];
  balance: "gentle" | "cruel" | "even";
}

export interface KeyHouse {
  /** 4 for the feminine half, 10 for the masculine. */
  house: 4 | 10;
  from: "lagna" | "moon" | "sun";
  cruel: CapacityBody[];
  gentle: CapacityBody[];
  /** The hardest cruel planet there, by Rahu, Saturn, Mars, Ketu, Sun. */
  worst: CapacityBody | null;
  /** Rahu or Saturn there. */
  painful: boolean;
}

export interface HalfReading {
  role: RelationshipRole;
  /** The Moon (feminine) or the Sun (masculine). */
  luminary: "moon" | "sun";
  /** Both in the role's own signs (even for feminine, odd for masculine), both in the other kind, or one of each. */
  parity: "aligned" | "reversed" | "mixed";
  influence: { luminary: Influence; lagna: Influence };
  keyHouses: KeyHouse[];
  /** Cruel planets in the key house from the lagna or the luminary. */
  afflicted: boolean;
  /** Masculine only: planets in the Sun's sign. */
  sunCompanions?: { body: CapacityBody; effect: "insecure" | "overcompensates" | "lowSelfEsteem" | "selfCritical" | "forceful" | "supportive" }[];
}

export interface PassionReading {
  chart: "D1" | "D9";
  /** Venus in a Mars sign and Mars in a Venus sign. */
  exchange: boolean;
  /** In the same sign or in angles from each other. */
  conjunctOrAngular: boolean;
  /** One of them in the other's sign (weaker). */
  oneInOthersSign: boolean;
  /** Either in the 7th, with the 7th lord, or itself the 7th lord. */
  seventhLink: boolean;
  score: number;
}

export type CapacityYoga =
  | "littleMaritalHappiness" | "bondingFear" | "erratic" | "moonAfflicted" | "wrongPartners" | "venusMercuryIn7th"
  | "lateMarriage" | "lagnaLordIn6th" | "seventhLordDebilitated" | "marsVenusConjunction" | "sunIn1st" | "sunIn8th";

export interface RelationshipCapacity {
  role: RelationshipRole | null;
  feminine: HalfReading;
  masculine: HalfReading;
  /** The half that applies to the role (null without a role). */
  half: HalfReading | null;
  mahabhagya: {
    /** Sun above the horizon (in the 7th to 12th by ecliptic degree from the lagna). */
    day: boolean;
    /** Day with lagna, Sun and Moon in odd signs; night with all three in even signs. */
    pattern: "day-odd" | "night-even" | null;
    /** For the role: the yoga (masculine day-odd, feminine night-even) or its reverse. */
    status: "present" | "reverse" | null;
  };
  passion: { D1: PassionReading; D9: PassionReading; level: "strong" | "moderate" | "low" };
  yogas: { id: CapacityYoga; inRelationship?: boolean }[];
  /**
   * Sexual-nature indicators, judged per chart and compared between the two. `urge` marks how early
   * the urge overrides reason. `moderators` temper (Jupiter, Ketu, Venus) or excite (Rahu, Saturn).
   */
  sexualNature: {
    oral: string[];
    oralNullified: boolean;
    /** Venus or Rahu in the 7th: desire continues while the partner is pregnant. */
    duringPregnancy: boolean;
    urge: string[];
    moderators: { tempers: string[]; excites: string[] };
  };
  /** Jataka Tattva III (Prakirna) K 12-27 and 46-54: profligacy and adultery yogas, each with its verse. */
  fidelity: FidelityHit[];
  /** Jataka Tattva III K 88-118: the partner's nature, each with the verses that gave it. */
  partner: VerseHit<PartnerNature>[];
  /** Jataka Tattva III K 51, 64-86, 98, 121-128: number of marriages, an early or distant marriage, and the partner counts. */
  marriages: MarriageReading;
  /** Jataka Tattva IV (Stri Jataka) S 6-46, for a chart read as feminine; null for other roles. */
  striJataka: StriJatakaReading | null;
}

/** A rule that fired, with the Jataka Tattva verse numbers (section III "K", section IV "S"). */
export interface VerseHit<T extends string> {
  id: T;
  verses: string[];
}

export type FidelityYoga =
  | "venusMercuryIn10th7thOr8th" | "marsVenusIn10thAnd7th" | "fourthAndTenthLordsVenusMars"
  | "venus10thFromMoonSaturn10thFromVenus" | "mercuryVenusSaturnIn7thOr10thVenusSign" | "sixthLordIn6th8thOr12th"
  | "seventhSecondTenthLordsIn10th" | "seventhLordWithNodeAspectedByMalefic" | "venusInMarsOrSaturnNavamsaAspected"
  | "venusMars12thFromKarakamsha" | "ketu9thFromKarakamsha" | "secondLordIn3rdOr4th" | "seventhLordIn1stOr7th"
  | "seventhLordIn12thOr2nd" | "venusTouchedByMarsSaturnOrIn7th" | "moonMarsSaturnIn7th" | "lagnaAndSixthLordsWithMalefics"
  | "waningMoonWithMaleficIn7th" | "eighthAndNinthLordsTogether" | "seventhLordWithMalefic" | "moonMarsSaturnTogether"
  | "mercuryIn7th" | "venusJupiterWithMaleficIn2nd6thOr7th" | "lagnaLordWithMalefic" | "lagnaLordInLagna";

export interface FidelityHit extends VerseHit<FidelityYoga> {
  /** The verse speaks of both partners. */
  bothPartners?: boolean;
}

export type PartnerNature =
  | "devoted" | "goodLooking" | "faithful" | "difficultNature" | "unfaithfulPartner" | "sicklyAngry"
  | "previouslyMarried" | "beautiful" | "older" | "physicalMark" | "artistic" | "modestStanding";

export type MarriageIndicator =
  | "singleMarriage" | "secondMarriage" | "twoMarriages" | "threeMarriages" | "severalMarriages"
  | "earlyMarriage" | "marriageFarAway";

export interface MarriageReading {
  indicators: VerseHit<MarriageIndicator>[];
  /** K 98: the number of the navamsa (1-9 within its sign) the 7th lord occupies. */
  partnersByNavamsa: number;
  /** K 64: strong planets in the 7th aspected by its lord plus strong planets in the 8th aspected by its lord. */
  partnersByStrongPlanets: number;
}

export type TrimsamsaLord = "mars" | "saturn" | "jupiter" | "mercury" | "venus";
export type TrimsamsaQuality =
  | "illBehaved" | "deceitful" | "virtuous" | "illNatured" | "subordinate" | "renowned" | "artistic" | "remarries"
  | "faithful" | "sensual" | "lowDesire" | "unfaithful" | "masculine" | "eminentHusband" | "troublesFamily"
  | "worldlyWise" | "fewChildren";

export type HusbandIndicator =
  | "seventhEmptyWeak" | "mercurySaturnIn7th" | "movableLagna" | "sunIn7th" | "saturnIn7thAfflicted" | "mixedIn7th"
  | "weakMaleficIn7th" | "marsVenusNavamsaExchange" | "openArrangement" | "renunciation"
  | "beneficsIn7thOne" | "beneficsIn7thTwo" | "beneficsIn7thThree" | "rahuIn7th";

export type FeminineTrait =
  | "venusMoonInLagna" | "mercuryMoonInLagna" | "mercuryVenusInLagna" | "threeBeneficsInLagna" | "masculineStrength" | "learned";

export interface StriJatakaReading {
  /** S 6: the stronger of lagna and Moon (see `RELATIONSHIP_CAPACITY_METHOD.striJataka`); a tie goes to the lagna. */
  stronger: "lagna" | "moon";
  strength: { lagna: number; moon: number };
  trimsamsa: {
    /** Lord of the stronger one's sign: S 7-13 read Cancer (Moon) and Leo (Sun) apart. */
    signLord: Graha;
    /** Lord of its Parasari trimsamsa (D30). */
    lord: TrimsamsaLord;
    /** The character S 7-13 give for that pair; null for the two pairs kept out of the library. */
    quality: TrimsamsaQuality | null;
  };
  /** S 28-34: the husband's nature from the lord of the 7th sign and of the 7th navamsa. */
  husbandNature: { bySign: Graha; byNavamsa: Graha };
  /** S 15-24, 43, 45, 46. */
  husband: VerseHit<HusbandIndicator>[];
  /** S 35-38, 41, 42. */
  traits: VerseHit<FeminineTrait>[];
}

function classify(body: CapacityBody, lons: CapacityLongitudes): { gentle: boolean } {
  if (body === "rahu" || body === "ketu") return { gentle: false };
  const gentle = isNaturalBenefic(body, { longitudes: lons });
  // A waning Moon is cruel, and its aspect counts at full value like any other.
  return { gentle };
}

function influenceOn(target: "lagna" | Graha, lons: CapacityLongitudes): Influence {
  const t = lons[target];
  const out: Influence = { gentle: 0, cruel: 0, gentleConjunct: [], cruelConjunct: [], balance: "even" };
  for (const body of BODIES) {
    if (body === target) continue;
    const { gentle } = classify(body, lons);
    let v = 0;
    if (sign(lons[body]) === sign(t)) {
      v = 60;
      (gentle ? out.gentleConjunct : out.cruelConjunct).push(body);
    } else if ((ASPECTING as readonly string[]).includes(body)) {
      v = getSputaDrishti(lons[body], t, body as DrishtiBody).value;
    }
    if (gentle) out.gentle += v;
    else out.cruel += v;
  }
  out.balance = Math.abs(out.gentle - out.cruel) < 5 ? "even" : out.gentle > out.cruel ? "gentle" : "cruel";
  return out;
}

function keyHouse(house: 4 | 10, from: "lagna" | "moon" | "sun", lons: CapacityLongitudes): KeyHouse {
  const target = (sign(lons[from]) + house - 1) % 12;
  const cruel: CapacityBody[] = [];
  const gentle: CapacityBody[] = [];
  for (const body of BODIES) {
    if (body === from || sign(lons[body]) !== target) continue;
    // The Sun is the one cruel planet acceptable in the 10th, when not debilitated.
    if (house === 10 && body === "sun" && !isDebilitationSign("sun", target)) continue;
    (classify(body, lons).gentle ? gentle : cruel).push(body);
  }
  const worst = CRUEL_SEVERITY.find((b) => cruel.includes(b)) ?? null;
  return { house, from, cruel, gentle, worst, painful: cruel.includes("rahu") || cruel.includes("saturn") };
}

function half(role: RelationshipRole, lons: CapacityLongitudes): HalfReading {
  const luminary = role === "feminine" ? "moon" : "sun";
  const wantOdd = role === "masculine";
  const own = [lons.lagna, lons[luminary]].map((l) => isOddSign(sign(l)) === wantOdd);
  const parity = own.every(Boolean) ? "aligned" : own.some(Boolean) ? "mixed" : "reversed";
  const house = role === "feminine" ? 4 : 10;
  const keyHouses = [keyHouse(house, "lagna", lons), keyHouse(house, luminary, lons)];
  const reading: HalfReading = {
    role,
    luminary,
    parity,
    influence: { luminary: influenceOn(luminary, lons), lagna: influenceOn("lagna", lons) },
    keyHouses,
    afflicted: keyHouses.some((k) => k.cruel.length > 0),
  };
  if (role === "masculine") {
    const sunSign = sign(lons.sun);
    const even = !isOddSign(sunSign);
    reading.sunCompanions = BODIES.filter((b) => b !== "sun" && sign(lons[b]) === sunSign).map((body) => ({
      body,
      effect:
        body === "ketu" ? "insecure"
        : body === "rahu" ? "overcompensates"
        : body === "saturn" ? "lowSelfEsteem"
        : body === "mars" ? (even ? "selfCritical" : "forceful")
        : "supportive",
    }));
  }
  return reading;
}

function passion(chart: "D1" | "D9", s: Record<CapacityBody | "lagna", number>): PassionReading {
  const m = s.mars;
  const v = s.venus;
  const exchange = MARS_SIGNS.includes(v) && VENUS_SIGNS.includes(m);
  const conjunctOrAngular = ANGLES.includes(houseFrom(m, v));
  const oneInOthersSign = !exchange && (MARS_SIGNS.includes(v) || VENUS_SIGNS.includes(m));
  const seventh = (s.lagna + 6) % 12;
  const lord7 = SIGN_LORDS[seventh];
  const seventhLink = m === seventh || v === seventh || lord7 === "mars" || lord7 === "venus" || s[lord7] === m || s[lord7] === v;
  let score = (exchange ? 2 : 0) + (conjunctOrAngular ? 2 : 0) + (oneInOthersSign ? 1 : 0);
  if (score > 0 && seventhLink) score += 1;
  return { chart, exchange, conjunctOrAngular, oneInOthersSign, seventhLink, score };
}

/**
 * Capacity for relationship from sidereal longitudes (lagna included). `role` picks the half that
 * applies; both halves are always computed.
 */
export function evaluateRelationshipCapacity(
  lons: CapacityLongitudes,
  role: RelationshipRole | null = null,
  /** Born by day (Sun above the horizon). Omitted: the Sun 180 degrees or more ahead of the lagna, an ecliptic approximation. */
  dayBirth?: boolean,
  /** Sidereal longitude of Gulika (see `getGulikaLongitude`). Omitted: the Gulika rules are skipped. */
  gulika?: number,
  /** Combust planets, judged from the place of birth (`getPrimeVerticalFacts`). Omitted: the orbs on the ecliptic. */
  combustion?: Combustion
): RelationshipCapacity {
  const s = Object.fromEntries([...BODIES, "lagna"].map((b) => [b, sign(lons[b as CapacityBody])])) as Record<CapacityBody | "lagna", number>;
  const d9 = Object.fromEntries([...BODIES, "lagna"].map((b) => [b, getVarga(lons[b as CapacityBody], 9).signIndex])) as Record<CapacityBody | "lagna", number>;
  const house = (b: CapacityBody) => houseFrom(s.lagna, s[b]);
  const lordOf = (h: number) => SIGN_LORDS[(s.lagna + h - 1) % 12];
  const joins = (a: CapacityBody, b: CapacityBody) => s[a] === s[b];
  const aspects = (from: CapacityBody, toSign: number) => from !== "rahu" && from !== "ketu" && hasGrahaDrishti(from, s[from], toSign);
  const influencedBy = (b: CapacityBody, by: CapacityBody) => joins(b, by) || aspects(by, s[b]);
  const benefic = (b: CapacityBody) => classify(b, lons).gentle;

  const feminine = half("feminine", lons);
  const masculine = half("masculine", lons);

  // Mahabhagya.
  const day = dayBirth ?? (((lons.sun - lons.lagna) % 360) + 360) % 360 >= 180;
  const odd = [s.lagna, s.sun, s.moon].map(isOddSign);
  const pattern = day && odd.every(Boolean) ? "day-odd" : !day && odd.every((x) => !x) ? "night-even" : null;
  const status = !role || !pattern ? null : (role === "masculine") === (pattern === "day-odd") ? "present" : "reverse";

  // Passion.
  const p1 = passion("D1", s);
  const p9 = passion("D9", d9);
  const total = p1.score + p9.score;
  const level = total >= 4 ? "strong" : total >= 2 ? "moderate" : "low";

  // Yogas.
  const yogas: RelationshipCapacity["yogas"] = [];
  const cruelInAngles = MALEFICS.filter((b) => ANGLES.includes(house(b)));
  if (cruelInAngles.length >= 3) yogas.push({ id: "littleMaritalHappiness" });
  const lord7 = lordOf(7);
  if ((house("moon") === 7 && influencedBy("moon", "saturn")) || (lord7 === "saturn" && influencedBy("moon", "saturn"))) yogas.push({ id: "bondingFear" });
  const mutualAngles = (a: CapacityBody, b: CapacityBody) => ANGLES.includes(houseFrom(s[a], s[b]));
  if (mutualAngles("sun", "moon") && mutualAngles("sun", "saturn") && mutualAngles("moon", "saturn")) {
    yogas.push({ id: "erratic", inRelationship: [house("sun"), house("moon"), house("saturn")].includes(7) });
  }
  const moonInf = feminine.influence.luminary;
  if (moonInf.balance === "cruel" || moonInf.cruelConjunct.length > 0) yogas.push({ id: "moonAfflicted" });
  if (joins("jupiter", "rahu")) yogas.push({ id: "wrongPartners", inRelationship: house("jupiter") === 7 });
  if (house("venus") === 7 && house("mercury") === 7) {
    yogas.push({ id: aspects("jupiter", (s.lagna + 6) % 12) ? "lateMarriage" : "venusMercuryIn7th" });
  }
  if (house(lordOf(1)) === 6) yogas.push({ id: "lagnaLordIn6th" });
  if (isDebilitationSign(lord7, s[lord7])) yogas.push({ id: "seventhLordDebilitated" });
  if (joins("mars", "venus")) yogas.push({ id: "marsVenusConjunction" });
  if (house("sun") === 1) yogas.push({ id: "sunIn1st" });
  if (house("sun") === 8) yogas.push({ id: "sunIn8th" });

  // Sexual nature.
  const oral: string[] = [];
  const lord10 = lordOf(10);
  // The 7th or the 2nd lord joined with or aspected by Venus, or in a sign of Venus; or the 10th
  // lord in the 7th with Venus.
  const venusLinked = (b: CapacityBody) => b !== "venus" && (joins(b, "venus") || aspects("venus", s[b]) || VENUS_SIGNS.includes(s[b]));
  if (venusLinked(lord7)) oral.push("seventhLordWithVenus");
  if (venusLinked(lordOf(2))) oral.push("secondLordWithVenus");
  if (house(lord10) === 7 && lord10 !== "venus" && joins(lord10, "venus")) oral.push("tenthLordIn7thWithVenus");
  // The 10th lord with Venus, in a sign of Mars and aspected by Saturn: all three together.
  if (lord10 !== "venus" && lord10 !== "saturn" && joins(lord10, "venus") && MARS_SIGNS.includes(s[lord10]) && aspects("saturn", s[lord10])) {
    oral.push("tenthLordWithVenusInMarsSignAspectedBySaturn");
  }
  if (MARS_SIGNS.includes(s.venus) && MARS_SIGNS.includes(s[lord7])) oral.push("venusAndSeventhLordInMarsSign");
  if (MARS_SIGNS.includes(s.venus) || MARS_SIGNS.includes(d9.venus) || influencedBy("venus", "mars")) oral.push("venusWithMars");
  if (SATURN_SIGNS.includes(s.venus) || SATURN_SIGNS.includes(d9.venus) || influencedBy("venus", "saturn")) oral.push("venusWithSaturn");
  const debilitated = (b: Graha) => isDebilitationSign(b, s[b]) || isDebilitationSign(b, d9[b]);
  if (debilitated(lordOf(1)) || debilitated(lordOf(2))) oral.push("lagnaOrSecondLordDebilitated");
  const oralNullified = house("jupiter") === 2;

  const urge: string[] = [];
  if (MARS_SIGNS.includes(s[lord7]) && aspects("venus", s[lord7])) urge.push("seventhLordInMarsSignAspectedByVenus");
  const anglesWithCruel = new Set(cruelInAngles.map(house));
  if (anglesWithCruel.size >= 3) urge.push("cruelInThreeAngles");
  if (["sun", "saturn", "mars"].every((b) => house(b as CapacityBody) === 4)) urge.push("sunSaturnMarsIn4th");
  if (MALEFICS.every((b) => [1, 4, 5, 7, 9, 10].includes(house(b)))) urge.push("cruelOnlyInAnglesAndTrines");
  if ((house("sun") === 7 || house("rahu") === 7) && house("mars") === 4) urge.push("sunOrRahuIn7thMarsIn4th");
  if (MALEFICS.every((b) => ANGLES.includes(house(b)))) urge.push("allCruelInAngles");
  const gulikaSign = gulika === undefined ? null : sign(gulika);
  const gulikaHouse = gulikaSign === null ? null : houseFrom(s.lagna, gulikaSign);
  if (MALEFICS.some((b) => b !== "saturn" && joins("saturn", b)) || gulikaSign === s.saturn) urge.push("saturnWithMalefic");
  if (gulikaHouse === 7 && MALEFICS.some((b) => house(b) === 7)) urge.push("gulikaWithMaleficIn7th");
  if (gulikaHouse === 7 && house("saturn") === 7) urge.push("saturnAndGulikaIn7th");
  if (gulikaSign !== null && SIGN_LORDS[gulikaSign] === "venus" && [4, 10].includes(house("venus"))) urge.push("venusLordsGulikaIn4thOr10th");
  if (MARS_SIGNS.includes(s[lord7]) && MALEFICS.some((b) => b !== lord7 && influencedBy(lord7, b))) urge.push("seventhLordInMarsSignWithMalefic");
  const jupiterInAngle = ANGLES.includes(house("jupiter"));
  if (["mars", "mercury", "venus"].every((b) => house(b as CapacityBody) === 7) && !BODIES.some((b) => benefic(b) && b !== "venus" && b !== "mercury" && aspects(b, (s.lagna + 6) % 12)) && !jupiterInAngle) {
    urge.push("marsMercuryVenusIn7th");
  }

  const duringPregnancy = house("venus") === 7 || house("rahu") === 7;

  const tempers: string[] = [];
  const excites: string[] = [];
  const seventhSign = (s.lagna + 6) % 12;
  const touches = (b: CapacityBody) => s[b] === seventhSign || joins(b, "venus") || aspects(b, seventhSign) || aspects(b, s.venus);
  if (touches("jupiter")) tempers.push("jupiter");
  if (jupiterInAngle) tempers.push("jupiterInAngle");
  if (s.ketu === seventhSign || joins("ketu", "venus")) tempers.push("ketu");
  if (s.venus === seventhSign) tempers.push("venus");
  if (s.rahu === seventhSign || joins("rahu", "venus")) excites.push("rahu");
  if (touches("saturn")) excites.push("saturn");

  return {
    role,
    feminine,
    masculine,
    half: role === "feminine" ? feminine : role === "masculine" ? masculine : null,
    mahabhagya: { day, pattern, status },
    passion: { D1: p1, D9: p9, level },
    yogas,
    sexualNature: { oral, oralNullified, urge, duringPregnancy, moderators: { tempers, excites } },
    ...evaluateJatakaTattva(lons, role, combustion),
  };
}

// ---------------------------------------------------------------------------
// Jataka Tattva: fidelity, the partner, marriages and the women's chapter
// ---------------------------------------------------------------------------

/** The ten vargas counted for Vaiseshikamsa: Gopura is 4 own vargas, Paravata 6. */
const DASAVARGA = [1, 2, 3, 7, 9, 10, 12, 16, 30, 60] as const;
/** K 125-126: "close" and "near" read as within this many degrees. */
export const EARLY_MARRIAGE_ORB = 12;
const KENDRAS = [1, 4, 7, 10];
const KONAS = [1, 5, 9];
const MALEFIC_LORDS: readonly Graha[] = ["sun", "mars", "saturn"];

/** S 7-13: character by the sign lord of the stronger of lagna and Moon (rows) and its trimsamsa lord. */
export const TRIMSAMSA_QUALITIES: Readonly<Record<Graha, Readonly<Record<TrimsamsaLord, TrimsamsaQuality | null>>>> = Object.freeze({
  mars: { mars: "illBehaved", mercury: "deceitful", jupiter: "virtuous", venus: "illNatured", saturn: "subordinate" },
  venus: { venus: "renowned", mercury: "artistic", jupiter: "virtuous", saturn: "remarries", mars: "illNatured" },
  mercury: { mars: "deceitful", mercury: "virtuous", jupiter: "faithful", venus: "sensual", saturn: "lowDesire" },
  moon: { mars: "unfaithful", mercury: "artistic", jupiter: "virtuous", venus: "unfaithful", saturn: null },
  sun: { mars: "masculine", mercury: "masculine", jupiter: "eminentHusband", venus: null, saturn: "troublesFamily" },
  jupiter: { mars: "virtuous", mercury: "worldlyWise", jupiter: "virtuous", venus: "faithful", saturn: "unfaithful" },
  saturn: { mars: "subordinate", mercury: "illNatured", jupiter: "faithful", venus: "fewChildren", saturn: "unfaithful" },
});

const angularDistance = (a: number, b: number) => {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
};

type Combustion = Readonly<Partial<Record<Graha, boolean>>>;

function evaluateJatakaTattva(
  lons: CapacityLongitudes,
  role: RelationshipRole | null,
  combustion?: Combustion
): Pick<RelationshipCapacity, "fidelity" | "partner" | "marriages" | "striJataka"> {
  const all = [...BODIES, "lagna"] as const;
  const s = Object.fromEntries(all.map((b) => [b, sign(lons[b])])) as Record<CapacityBody | "lagna", number>;
  const d9 = Object.fromEntries(all.map((b) => [b, getVarga(lons[b], 9).signIndex])) as Record<CapacityBody | "lagna", number>;
  const isGraha = (b: CapacityBody): b is Graha => b !== "rahu" && b !== "ketu";
  const house = (b: CapacityBody) => houseFrom(s.lagna, s[b]);
  const signOfHouse = (h: number) => (s.lagna + h - 1) % 12;
  const lordOf = (h: number) => SIGN_LORDS[signOfHouse(h)];
  const joins = (a: CapacityBody, b: CapacityBody) => a !== b && s[a] === s[b];
  const aspects = (from: CapacityBody, toSign: number) => isGraha(from) && hasGrahaDrishti(from, s[from], toSign);
  const benefic = (b: CapacityBody) => classify(b, lons).gentle;
  const malefic = (b: CapacityBody) => !benefic(b);
  const withMalefic = (b: CapacityBody) => BODIES.some((x) => joins(b, x) && malefic(x));
  const withBenefic = (b: CapacityBody) => BODIES.some((x) => joins(b, x) && benefic(x));
  const aspectedByMalefic = (b: CapacityBody) => ASPECTING.some((x) => x !== b && malefic(x) && aspects(x, s[b]));
  const aspectedByBenefic = (b: CapacityBody) => ASPECTING.some((x) => x !== b && benefic(x) && aspects(x, s[b]));
  const inHouse = (h: number) => BODIES.filter((b) => house(b) === h);
  const maleficsIn = (h: number) => inHouse(h).filter(malefic).length;
  const signAfflicted = (sg: number) => BODIES.some((b) => malefic(b) && (s[b] === sg || aspects(b, sg)));

  const combust = (p: Graha) => p !== "sun" && (combustion?.[p] ?? angularDistance(lons[p], lons.sun) <= COMBUSTION_ORBS[p].direct);
  const dignified = (p: Graha, sg: number) => isExaltationSign(p, sg) || isOwnSign(p, sg);
  const enemyLord = (p: Graha, sg: number) => getNaturalRelationship(p, SIGN_LORDS[sg]) === "enemy";
  const debilitated = (p: Graha) => isDebilitationSign(p, s[p]);
  const strong = (p: CapacityBody) =>
    isGraha(p) && !combust(p) && !debilitated(p) && (dignified(p, s[p]) || dignified(p, d9[p]));
  const weak = (p: Graha) =>
    !strong(p) && (debilitated(p) || isDebilitationSign(p, d9[p]) || combust(p) || enemyLord(p, s[p]));
  /** Debilitated, enemy's or combust ("eclipsed") navamsa. */
  const badNavamsa = (p: Graha) => isDebilitationSign(p, d9[p]) || enemyLord(p, d9[p]) || combust(p);
  const ownVargas = (p: Graha) =>
    DASAVARGA.filter((d) => {
      const vs = getVarga(lons[p], d).signIndex;
      return SIGN_LORDS[vs] === p || isExaltationSign(p, vs);
    }).length;

  // Atmakaraka: the highest degree in its sign among the seven planets; Karakamsha its navamsa.
  const ak = ASPECTING.reduce((best, p) => (lons[p] % 30 > lons[best] % 30 ? p : best), ASPECTING[0]);
  const fromKarakamsha = (b: CapacityBody) => houseFrom(d9[ak], d9[b]);

  const l1 = lordOf(1);
  const l2 = lordOf(2);
  const l7 = lordOf(7);
  const l8 = lordOf(8);
  const seventh = signOfHouse(7);

  // Fidelity.
  const fidelity: FidelityHit[] = [];
  const fid = (cond: boolean, id: FidelityYoga, verse: string, bothPartners = false) => {
    if (cond) fidelity.push(bothPartners ? { id, verses: [verse], bothPartners } : { id, verses: [verse] });
  };
  fid(joins("venus", "mercury") && [7, 8, 10].includes(house("venus")), "venusMercuryIn10th7thOr8th", "K 12");
  fid((house("mars") === 10 && house("venus") === 7) || (house("mars") === 7 && house("venus") === 10), "marsVenusIn10thAnd7th", "K 13");
  fid([lordOf(4), lordOf(10)].sort().join() === "mars,venus", "fourthAndTenthLordsVenusMars", "K 14");
  fid(houseFrom(s.moon, s.venus) === 10 && houseFrom(s.venus, s.saturn) === 10, "venus10thFromMoonSaturn10thFromVenus", "K 15");
  fid(
    joins("mercury", "venus") && joins("venus", "saturn") && [7, 10].includes(house("venus")) && VENUS_SIGNS.includes(s.venus),
    "mercuryVenusSaturnIn7thOr10thVenusSign", "K 16"
  );
  fid([6, 8, 12].includes(house(lordOf(6))), "sixthLordIn6th8thOr12th", "K 17");
  fid([l7, l2, lordOf(10)].every((l) => house(l) === 10), "seventhSecondTenthLordsIn10th", "K 18");
  fid((joins(l7, "rahu") || joins(l7, "ketu")) && aspectedByMalefic(l7), "seventhLordWithNodeAspectedByMalefic", "K 19");
  fid(
    (SATURN_SIGNS.includes(d9.venus) && aspects("mars", s.venus)) || (MARS_SIGNS.includes(d9.venus) && aspects("saturn", s.venus)),
    "venusInMarsOrSaturnNavamsaAspected", "K 20"
  );
  fid(fromKarakamsha("venus") === 12 && fromKarakamsha("mars") === 12, "venusMars12thFromKarakamsha", "K 21");
  fid(fromKarakamsha("ketu") === 9, "ketu9thFromKarakamsha", "K 22");
  fid([3, 4].includes(house(l2)), "secondLordIn3rdOr4th", "K 23");
  fid([1, 7].includes(house(l7)), "seventhLordIn1stOr7th", "K 24");
  fid([12, 2].includes(house(l7)), "seventhLordIn12thOr2nd", "K 25");
  const marsOrSaturnSign = (sg: number) => MARS_SIGNS.includes(sg) || SATURN_SIGNS.includes(sg);
  fid(
    marsOrSaturnSign(s.venus) || marsOrSaturnSign(d9.venus) || house("venus") === 7 || aspects("mars", s.venus) || aspects("saturn", s.venus),
    "venusTouchedByMarsSaturnOrIn7th", "K 26"
  );
  fid(["moon", "mars", "saturn"].every((b) => house(b as CapacityBody) === 7), "moonMarsSaturnIn7th", "K 27", true);
  fid(withMalefic(l1) && withMalefic(lordOf(6)), "lagnaAndSixthLordsWithMalefics", "K 46");
  fid(house("moon") === 7 && !benefic("moon") && withMalefic("moon"), "waningMoonWithMaleficIn7th", "K 47");
  fid(joins(l8, lordOf(9)), "eighthAndNinthLordsTogether", "K 47");
  fid(withMalefic(l7), "seventhLordWithMalefic", "K 48");
  fid(joins("moon", "mars") && joins("mars", "saturn"), "moonMarsSaturnTogether", "K 49", true);
  fid(house("mercury") === 7, "mercuryIn7th", "K 50");
  fid(joins("venus", "jupiter") && [2, 6, 7].includes(house("venus")) && withMalefic("venus"), "venusJupiterWithMaleficIn2nd6thOr7th", "K 52");
  fid(withMalefic(l1), "lagnaLordWithMalefic", "K 53");
  fid(house(l1) === 1, "lagnaLordInLagna", "K 54");

  // The partner.
  const partnerMap = new Map<PartnerNature, string[]>();
  const pn = (cond: boolean, id: PartnerNature, verse: string) => {
    if (!cond) return;
    partnerMap.set(id, [...(partnerMap.get(id) ?? []), verse]);
  };
  const hemmedByBenefics = (b: CapacityBody) =>
    BODIES.some((x) => benefic(x) && s[x] === (s[b] + 1) % 12) && BODIES.some((x) => benefic(x) && s[x] === (s[b] + 11) % 12);
  pn(fromKarakamsha("jupiter") === 7 && fromKarakamsha("moon") === 7, "beautiful", "K 88");
  pn(fromKarakamsha("saturn") === 7, "older", "K 89");
  pn(fromKarakamsha("mars") === 7, "physicalMark", "K 90");
  pn(fromKarakamsha("mercury") === 7, "artistic", "K 91");
  pn([4, 10].includes(house(l7)), "devoted", "K 94");
  pn(house(l7) === 8, "sicklyAngry", "K 95");
  pn(house("saturn") === 7 && house("mercury") === 7, "previouslyMarried", "K 96");
  pn(house("moon") === 7 && house("saturn") === 7, "previouslyMarried", "K 97");
  pn(([l7, "venus"] as Graha[]).some((b) => withBenefic(b) || aspectedByBenefic(b) || hemmedByBenefics(b)), "goodLooking", "K 99");
  pn(house("jupiter") === 7, "devoted", "K 100");
  const seventhLord = SIGN_LORDS[seventh];
  pn(["jupiter", "venus", "mercury"].includes(seventhLord) || (seventhLord === "moon" && benefic("moon")), "goodLooking", "K 101");
  pn(dignified("venus", s.venus) || isOwnSign("venus", d9.venus) || ownVargas("venus") >= 4, "goodLooking", "K 102");
  pn(([l7, "venus"] as Graha[]).some((b) => b !== "jupiter" && (joins(b, "jupiter") || aspects("jupiter", s[b])) && strong(b)), "devoted", "K 103");
  pn(l7 === "sun" && aspectedByBenefic("sun"), "devoted", "K 104");
  pn(l7 === "venus" && aspectedByBenefic("venus"), "devoted", "K 105");
  pn(house("jupiter") === 7, "devoted", "K 106");
  pn(KENDRAS.includes(house(l7)) && ["jupiter", "venus", "mercury", "moon"].includes(SIGN_LORDS[d9[l7]]) && (withBenefic(l7) || aspectedByBenefic(l7)), "devoted", "K 107");
  pn(aspects("jupiter", seventh), "faithful", "K 108");
  pn([6, 8, 9].every((h) => withMalefic(lordOf(h)) && aspectedByMalefic(lordOf(h))), "unfaithfulPartner", "K 110");
  pn(house(l8) === 8, "unfaithfulPartner", "K 111");
  pn(house("saturn") === 7, "difficultNature", "K 112");
  pn(MALEFIC_LORDS.includes(SIGN_LORDS[d9[l7]]), "difficultNature", "K 113");
  pn(([l7, "venus"] as Graha[]).some((b) => debilitated(b) || isDebilitationSign(b, d9[b])), "difficultNature", "K 115");
  const maleficOwned = (sg: number) => MALEFIC_LORDS.includes(SIGN_LORDS[sg]);
  pn(l7 === "sun" && (maleficOwned(s.sun) || maleficOwned(d9.sun)) && (withMalefic("sun") || aspectedByMalefic("sun")), "difficultNature", "K 116");
  pn(l7 === "moon" && (maleficOwned(s.moon) || maleficOwned(d9.moon)), "difficultNature", "K 117");
  pn(house("moon") === 7, "modestStanding", "K 118");
  const partner = [...partnerMap].map(([id, verses]) => ({ id, verses }));

  // Marriages.
  const marriageMap = new Map<MarriageIndicator, string[]>();
  const mi = (cond: boolean, id: MarriageIndicator, verse: string | string[]) => {
    if (!cond) return;
    marriageMap.set(id, [...(marriageMap.get(id) ?? []), ...[verse].flat()]);
  };
  const beneficIn = (houses: number[]) => ASPECTING.some((p) => benefic(p) && houses.includes(house(p)));
  mi(debilitated(l7) && debilitated(l2) && beneficIn(KENDRAS) && beneficIn(KONAS), "singleMarriage", "K 65");
  mi((["jupiter", "mercury"] as Graha[]).every((p) => [0, 4, 7].includes(d9[p])), "singleMarriage", "K 66");
  mi(house("mercury") === 7 && [8, 11].includes(d9.mercury), "singleMarriage", "K 67");
  mi(badNavamsa(l1) || badNavamsa(l7), "secondMarriage", ["K 51", "K 124"]);
  mi(weak(l7) && signAfflicted(seventh), "secondMarriage", "K 121");
  mi(weak(l2) && signAfflicted(signOfHouse(2)), "secondMarriage", "K 122");
  mi(maleficsIn(7) > 0 && maleficsIn(8) > 0 && house("mars") === 12, "secondMarriage", "K 123");
  mi(house(l1) === 1, "twoMarriages", "K 54");
  mi([1, 7].includes(house(l8)), "twoMarriages", "K 68");
  mi(house(l1) === 6, "twoMarriages", "K 69");
  mi(house(l2) === 6 && maleficsIn(7) > 0, "twoMarriages", "K 70");
  mi(withBenefic(l7) && (enemyLord(l7, s[l7]) || debilitated(l7)) && maleficsIn(7) > 0, "twoMarriages", "K 71");
  mi(withMalefic("venus") || badNavamsa("venus"), "twoMarriages", "K 72");
  mi(maleficsIn(7) >= 3, "twoMarriages", "K 73");
  mi(maleficsIn(2) >= 3 && !aspects(l2, signOfHouse(2)), "threeMarriages", "K 74");
  mi(maleficsIn(7) >= 3 && !aspects(l7, seventh), "threeMarriages", "K 75");
  mi(
    [1, 2, 7].every((h) => maleficsIn(h) > 0) && house(l7) === 1 && (debilitated(l7) || enemyLord(l7, s[l7]) || combust(l7)),
    "threeMarriages", "K 76"
  );
  mi(ASPECTING.some((p) => house(p) === 1 && isExaltationSign(p, s[p])) || isExaltationSign(l1, s[l1]), "severalMarriages", "K 77");
  mi(joins("moon", "venus") && strong("moon") && strong("venus"), "severalMarriages", "K 78");
  mi(aspects("venus", seventh) && strong("venus"), "severalMarriages", "K 79");
  mi([l1, l2, lordOf(6)].every((l) => house(l) === 7 && withMalefic(l)), "severalMarriages", "K 80");
  mi(l7 === "saturn" && withMalefic("saturn"), "severalMarriages", "K 81");
  mi(houseFrom(s[l7], s.moon) === 3 && strong("moon"), "severalMarriages", "K 82");
  const l9 = lordOf(9);
  const l12 = lordOf(12);
  mi(
    [l2, l12].every((l) => house(l) === 3 && ((l !== "jupiter" && aspects("jupiter", s[l])) || (l !== l9 && aspects(l9, s[l])))),
    "severalMarriages", "K 83"
  );
  mi(
    strong(l7) && [...KENDRAS, 5, 9].includes(house(l7)) && ["jupiter", "venus", "mercury", "moon"].includes(SIGN_LORDS[d9[l7]]) && aspects(lordOf(10), s[l7]),
    "severalMarriages", "K 84"
  );
  const l11 = lordOf(11);
  mi(joins(l7, l11) || (aspects(l7, s[l11]) && aspects(l11, s[l7])), "severalMarriages", "K 85");
  mi(strong(l7) && strong(l11) && KONAS.includes(house(l7)) && KONAS.includes(house(l11)), "severalMarriages", "K 86");
  mi(angularDistance(lons[l1], lons[l7]) <= EARLY_MARRIAGE_ORB, "earlyMarriage", "K 125");
  mi(
    ASPECTING.some((p) => benefic(p) && Math.min(angularDistance(lons[p], lons.lagna), angularDistance(lons[p], lons.lagna + 180)) <= EARLY_MARRIAGE_ORB),
    "earlyMarriage", "K 126"
  );
  mi([l7, l2].some((l) => strong(l) && ownVargas(l) >= 6), "earlyMarriage", "K 127");
  mi(([l7, "venus"] as Graha[]).some((b) => KONAS.includes(house(b)) && withMalefic(b)), "marriageFarAway", "K 128");
  const partnersByNavamsa = Math.min(9, Math.floor((((lons[l7] % 30) + 30) % 30) / (30 / 9)) + 1);
  const partnersByStrongPlanets = ASPECTING.filter(
    (p) => strong(p) && ((house(p) === 7 && aspects(l7, s[p])) || (house(p) === 8 && aspects(l8, s[p])))
  ).length;
  const marriages: MarriageReading = {
    indicators: [...marriageMap].map(([id, verses]) => ({ id, verses })),
    partnersByNavamsa,
    partnersByStrongPlanets,
  };

  // Stri Jataka: the women's chapter.
  let striJataka: StriJatakaReading | null = null;
  if (role === "feminine") {
    const signStrength = (sg: number, self?: CapacityBody) => {
      let n = 0;
      for (const b of BODIES) {
        if (b === self || !(s[b] === sg || aspects(b, sg))) continue;
        n += benefic(b) ? 1 : -1;
      }
      const lord = SIGN_LORDS[sg];
      if (lord !== self && (s[lord] === sg || aspects(lord, sg))) n += 1;
      return n;
    };
    const strength = { lagna: signStrength(s.lagna), moon: signStrength(s.moon, "moon") };
    const stronger = strength.moon > strength.lagna ? "moon" : "lagna";
    const signLord = SIGN_LORDS[s[stronger]];
    const lord = SIGN_LORDS[getVarga(lons[stronger], 30, { d30: "parasari" }).signIndex] as TrimsamsaLord;
    const husbandMap = new Map<HusbandIndicator, string[]>();
    const hu = (cond: boolean, id: HusbandIndicator, verse: string) => {
      if (cond) husbandMap.set(id, [...(husbandMap.get(id) ?? []), verse]);
    };
    const in7 = inHouse(7);
    hu(in7.length === 0 && !strong(l7) && !ASPECTING.some((b) => benefic(b) && aspects(b, seventh)), "seventhEmptyWeak", "S 15");
    hu(house("mercury") === 7 && house("saturn") === 7, "mercurySaturnIn7th", "S 16");
    hu(s.lagna % 3 === 0, "movableLagna", "S 17");
    hu(house("sun") === 7, "sunIn7th", "S 18");
    hu(house("saturn") === 7 && aspectedByMalefic("saturn"), "saturnIn7thAfflicted", "S 20");
    hu(in7.some(benefic) && in7.some(malefic), "mixedIn7th", "S 21");
    hu(in7.some((b) => isGraha(b) && malefic(b) && weak(b) && aspectedByBenefic(b)), "weakMaleficIn7th", "S 22");
    hu(SIGN_LORDS[d9.mars] === "venus" && SIGN_LORDS[d9.venus] === "mars", "marsVenusNavamsaExchange", "S 23");
    hu(
      (["moon", "mars", "venus"] as Graha[]).every((b) => house(b) === 7) || (house("sun") === 7 && house("moon") === 7),
      "openArrangement", "S 24"
    );
    hu(maleficsIn(7) > 0, "renunciation", "S 43");
    const beneficsIn7 = in7.filter((b) => isGraha(b) && benefic(b)).length;
    hu(beneficsIn7 === 1, "beneficsIn7thOne", "S 45");
    hu(beneficsIn7 === 2, "beneficsIn7thTwo", "S 45");
    hu(beneficsIn7 >= 3, "beneficsIn7thThree", "S 45");
    hu(house("rahu") === 7, "rahuIn7th", "S 46");

    const traits: VerseHit<FeminineTrait>[] = [];
    const tr = (cond: boolean, id: FeminineTrait, verse: string) => {
      if (cond) traits.push({ id, verses: [verse] });
    };
    const inLagna = (bs: Graha[]) => bs.every((b) => house(b) === 1);
    tr(inLagna(["venus", "moon"]), "venusMoonInLagna", "S 35");
    tr(inLagna(["mercury", "moon"]), "mercuryMoonInLagna", "S 36");
    tr(inLagna(["mercury", "venus"]), "mercuryVenusInLagna", "S 37");
    tr(inLagna(["jupiter", "venus", "mercury"]), "threeBeneficsInLagna", "S 38");
    tr(
      isOddSign(s.lagna) && (["sun", "mars", "jupiter"] as Graha[]).every(strong) && !strong("saturn") && !weak("saturn") &&
        !(["moon", "mercury", "venus"] as Graha[]).some(strong),
      "masculineStrength", "S 41"
    );
    tr(!isOddSign(s.lagna) && (["mercury", "mars", "jupiter", "venus"] as Graha[]).every(strong), "learned", "S 42");

    striJataka = {
      stronger,
      strength,
      trimsamsa: { signLord, lord, quality: TRIMSAMSA_QUALITIES[signLord][lord] },
      husbandNature: { bySign: SIGN_LORDS[seventh], byNavamsa: SIGN_LORDS[(d9.lagna + 6) % 12] },
      husband: [...husbandMap].map(([id, verses]) => ({ id, verses })),
      traits,
    };
  }

  return { fidelity, partner, marriages, striJataka };
}

/** The Lahiri sidereal longitudes of the lagna and the nine bodies; null for an untimed chart. */
export function getCapacityLongitudes(chart: JyotishChart): CapacityLongitudes | null {
  const asc = chart.lahiri.ascendant;
  if (!asc) return null;
  const lons = { lagna: asc.longitude } as Record<CapacityBody | "lagna", number>;
  for (const b of BODIES) {
    const p = chart.lahiri.points[b];
    if (!p) return null;
    lons[b] = p.longitude;
  }
  return lons;
}

/** Capacity from a timed Jyotish chart, on Lahiri sidereal longitudes. Untimed charts return null. */
export function getRelationshipCapacity(
  chart: JyotishChart,
  role: RelationshipRole | null = null,
  /** The birth moment: day or night is then read from the Sun's geometric altitude (`computeSect`), as for sect, and combustion by setting (`COMBUSTION_METHOD`). Requires Swiss Ephemeris. */
  moment?: { date: Date; latitude: number; longitude: number }
): RelationshipCapacity | null {
  const lons = getCapacityLongitudes(chart);
  if (!lons) return null;
  const sun = chart.lahiri.points.sun!;
  const day = moment
    ? computeSect(moment.date, moment.latitude, moment.longitude, { longitude: sun.tropicalLongitude, latitude: sun.latitude }).sect === "diurnal"
    : undefined;
  const gulika = moment ? getGulikaLongitude(moment) : undefined;
  const combustion = moment
    ? Object.fromEntries(Object.entries(getPrimeVerticalFacts(julianDayOf(moment.date), moment.latitude, moment.longitude).conditions.nashta).map(([g, fact]) => [g, fact.nashta]))
    : undefined;
  return evaluateRelationshipCapacity(lons, role, day, gulika ?? undefined, combustion);
}

/**
 * Gulika: the sidereal (Lahiri) ascendant at the start of Saturn's eighth of the day or night of
 * birth. By day the eight parts run from sunrise, the first to the weekday's lord; by night from
 * sunset, the first to the lord of the fifth weekday from it. Null where the Sun does not rise or
 * set. Requires Swiss Ephemeris.
 */
export function getGulikaLongitude(moment: { date: Date; latitude: number; longitude: number }): number | null {
  const p = getPanchanga({ date: moment.date, latitude: moment.latitude, longitude: moment.longitude });
  if (!p.available) return null;
  const t = moment.date.getTime();
  const sunrise = p.vara.sunrise.getTime();
  const sunset = p.sunset.getTime();
  const next = p.vara.nextSunrise.getTime();
  const SATURN = 6;
  let start: number;
  if (t < sunset) {
    const part = dayPartOfPlanet(p.vara.weekday, SATURN);
    start = sunrise + ((part - 1) * (sunset - sunrise)) / 8;
  } else {
    const part = dayPartOfPlanet((p.vara.weekday + 4) % 7, SATURN);
    start = sunset + ((part - 1) * (next - sunset)) / 8;
  }
  const chart = getJyotishChart({ date: new Date(start), latitude: moment.latitude, longitude: moment.longitude });
  return chart.lahiri.ascendant?.longitude ?? null;
}

export const RELATIONSHIP_CAPACITY_METHOD = Object.freeze({
  influence: "Sputa drishti in virupas from gentle (Jupiter, Venus, unafflicted Mercury, waxing Moon) and cruel planets (Sun, Mars, Saturn, Rahu, Ketu; a waning Moon at full value) on the luminary and the lagna, plus 60 for each planet in the same sign. Nodes cast no aspect.",
  keyHouse: "Planets by sign in the 4th (feminine) or 10th (masculine) from the lagna and from the Moon or Sun; the Sun in the 10th is not counted unless debilitated. Severity Rahu, Saturn, Mars, Ketu, Sun; only Rahu and Saturn are painful.",
  day: "Day when the Sun's centre is geometrically above the horizon (computeSect, the same rule as sect). Without the birth moment: the Sun 180 degrees or more ahead of the lagna in ecliptic longitude.",
  passion: "Per chart (D1 and D9): Venus-Mars exchange 2, conjunction or angles 2, one in the other's sign 1, plus 1 for a link to the 7th house or lord. D1 + D9 total: 4 or more strong, 2 or 3 moderate.",
  aspects: "Yes/no aspects are whole-sign graha drishti (Mars 4, 7, 8; Jupiter 5, 7, 9; Saturn 3, 7, 10; others 7).",
  gulika: "Gulika is the sidereal ascendant at the start of Saturn's eighth of the day (from sunrise, first part to the weekday lord) or of the night (from sunset, first part to the lord of the fifth weekday). Its rules: with a malefic in the 7th; with Saturn; Saturn and Gulika in the 7th; Venus as Gulika's sign lord in the 4th or 10th.",
  jatakaTattva:
    "Fidelity, partner, marriages and striJataka follow Jataka Tattva (tr. Sastri), section III Prakirna K 12-128 and section IV Stri Jataka S 6-46; verse numbers are the numerals printed before each verse in the scan. The text is written for male charts; S 1 applies the male rules to women, so fidelity, partner and marriages are read for whoever the chart is, and the partner is the other person.",
  jatakaTattvaTerms:
    "Houses are whole signs from the lagna; aspects are whole-sign graha drishti (nodes cast none); joined means the same sign. Benefic and malefic follow the influence rule above (waning Moon and afflicted Mercury malefic, nodes malefic). Strong: not combust, not debilitated in the rasi, and exalted or in own sign in the rasi or navamsa. Weak: not strong and debilitated in rasi or navamsa, combust, or in a natural enemy's sign. An 'eclipsed' planet is combust: with the birth moment by setting (COMBUSTION_METHOD, retrograde Mercury and Venus exempt), without it by the direct orbs of COMBUSTION_ORBS in longitude; an inimical navamsa is owned by a natural enemy. Vaiseshikamsa counts own or exaltation signs among the Dasavarga (D1, D2, D3, D7, D9, D10, D12, D16, D30, D60): Gopura 4, Paravata 6. A benefic sign or navamsa is owned by Jupiter, Venus, Mercury or the Moon (K 101: the Moon only while waxing). Karaka of the 7th: Venus.",
  karakamsha:
    "Atmakaraka: the highest degree in its sign among the seven planets (no Rahu). Karakamsha: its navamsa sign; houses from it are counted with navamsa placements (as housesFromKarakamsha). K 88 needs Jupiter and the Moon both in its 7th.",
  fidelity:
    "Each verse is its own id. Readings of ambiguous verses: K 12 Venus and Mercury together in one of the 10th, 7th or 8th; K 13 Mars and Venus one in the 10th and the other in the 7th, either way; K 16 all three together in whichever of the 7th or 10th is a Venus sign; K 20 Venus in a navamsa of Saturn aspected by Mars, or of Mars aspected by Saturn (aspects in the rasi); K 26 Venus in a Mars or Saturn sign or navamsa, in the 7th, or aspected by Mars or Saturn; K 47 the 8th and 9th lords must be two different planets; K 52 Venus and Jupiter together in the 2nd, 6th or 7th with a malefic. K 27 and K 49 are flagged bothPartners. Left out: K 28-45 (incest, the teacher's bed, the partner's caste or type), K 55-60 (kept under sexualNature) and K 87.",
  partner:
    "Ids by the nature the verses give, each with its verses. Devoted: K 94, 100, 103-107; goodLooking: K 99 (the 7th lord or Venus joined with, aspected by or hemmed between benefics), K 101, K 102 (Venus exalted, in own sign or navamsa, or Gopura); faithful: K 108; difficultNature: K 112, 113, 115-117; unfaithfulPartner: K 110, 111; sicklyAngry: K 95; previouslyMarried: K 96-97; from the Karakamsha's 7th: beautiful K 88, older K 89, physicalMark K 90, artistic K 91; modestStanding: K 118. Not encoded: K 92-93 and 119-120 (bodily), K 109 (widowhood), K 114 (Shashtyamsa) and K 129-136 (anatomical).",
  marriages:
    "Indicators: singleMarriage K 65-67 (K 65: 7th and 2nd lords debilitated, a benefic in an angle and one in a trine); secondMarriage, the first partner living, K 51 = K 124, K 121-123 (K 123 read as malefics in the 7th and 8th with Mars in the 12th); twoMarriages K 54, 68-73; threeMarriages K 74-76; severalMarriages K 77-86 (K 83: each of the 2nd and 12th lords in the 3rd aspected by Jupiter or the 9th lord). Several can fire together; they are not reconciled. earlyMarriage K 125-127 ('close' and 'near' within EARLY_MARRIAGE_ORB degrees of the lagna or the 7th cusp, K 127 strong with Paravata); marriageFarAway K 128 (the 7th lord or Venus with a malefic in the 1st, 5th or 9th). partnersByNavamsa K 98; partnersByStrongPlanets K 64.",
  striJataka:
    "Only for role 'feminine'. Stronger of lagna and Moon (S 6): for each sign, +1 for every benefic and -1 for every malefic in it or aspecting it, +1 if its lord is in it or aspects it (the Moon itself is not counted for its own sign); higher wins, a tie goes to the lagna. Trimsamsa: Parasari D30 of the stronger one's longitude (odd signs Mars 0-5, Saturn 5-10, Jupiter 10-18, Mercury 18-25, Venus 25-30; even signs Venus 0-5, Mercury 5-12, Jupiter 12-20, Saturn 20-25, Mars 25-30), read in TRIMSAMSA_QUALITIES by the sign lord (S 7 Mars, S 8 Venus, S 9 Mercury, S 10 Cancer, S 11 Leo, S 12 Jupiter, S 13 Saturn); the Cancer-Saturn and Leo-Venus verses are not in the library (quality null). Husband: nature by the lords of the 7th sign and of the 7th navamsa (S 28-34); S 15 (7th empty, its lord not strong, no benefic aspect), S 16-18, S 20 (Saturn in the 7th aspected by a malefic), S 21-24, S 43 (any malefic in the 7th), S 45 (count of benefic planets in the 7th), S 46. Traits: S 35-38, S 41 (odd lagna, Sun, Mars and Jupiter strong, Saturn neither strong nor weak, Moon, Mercury and Venus not strong), S 42. Not encoded: S 14, S 19, S 25-27, S 39-40, S 44 and S 47 onwards (widowhood, bodily or sexual).",
  sexualNature: "Oral inclination: Venus and the 7th lord in a Mars sign; the 10th lord with Venus, in a Mars sign and aspected by Saturn (all three); the 1st or 2nd lord debilitated in sign or navamsa (no passion implied); the 7th or 2nd lord joined with or aspected by Venus, or in a Venus sign; the 10th lord in the 7th with Venus; Venus joined with, aspected by, or in a sign of Mars or Saturn (rasi or navamsa). Desire through pregnancy: Venus or Rahu in the 7th.",
});
