import { TimelineError } from "../firdaria";
import { dateToJd } from "../root-solver";
import { CalcFlag, Planet } from "../swisseph";
import { EphemerisTracker, ephemerisFlags } from "./bodies";
import { dhruvaPlacementFromRightAscension, getDhruvaOrigin } from "./dhruva";
import type { NakshatraFrame } from "./index";
import { calculateSiderealPositions } from "./lahiri";
import { NAKSHATRA_IDS, nakshatraFromPosition } from "./nakshatra";
import { normalizeDegrees } from "./frames";
import { evaluateMuhurtaCombinations, MUHURTA_RULES_METHOD, muhurtaTithiClass } from "./muhurta-combinations";
import { NITYA_YOGA_WIDTH_DEGREES, type NityaYogaName, type PanchangaOptions, type PanchangaYogaPlacement, type TithiPlacement } from "./panchanga";
import type { PlanetaryHourRuler } from "../planetary-hours";

export type MuhurtaVara = "both" | "local" | "yamakoti";

export interface CurrentElectionalOptions extends PanchangaOptions {
  /** Weekday conventions for the combination rules. Defaults to both. */
  vara?: MuhurtaVara;
  /** Sun and Moon nakshatra frame for rules based on their nakshatra. Defaults to Dhruva. */
  nakshatraFrame?: NakshatraFrame;
}

interface VaraFacts {
  ruler: PlanetaryHourRuler;
  sunrise: Date;
  nextSunrise: Date;
}

export function assertMuhurtaOptions({ vara = "both", nakshatraFrame = "dhruva" }: CurrentElectionalOptions): void {
  if (vara !== "both" && vara !== "local" && vara !== "yamakoti") {
    throw new TimelineError("INVALID_INPUT", 'vara must be "both", "local" or "yamakoti".');
  }
  if (nakshatraFrame !== "dhruva" && nakshatraFrame !== "lahiri") {
    throw new TimelineError("INVALID_INPUT", 'nakshatraFrame must be "dhruva" or "lahiri".');
  }
}

function luminaryNakshatras({ date, ephemeris = "swiss", strictEphemeris, nakshatraFrame = "dhruva" }: CurrentElectionalOptions) {
  const jd = dateToJd(date);
  const tracker = new EphemerisTracker(ephemeris, strictEphemeris);
  if (nakshatraFrame === "lahiri") {
    const [sun, moon] = calculateSiderealPositions(jd, [Planet.SUN, Planet.MOON], ephemeris, tracker);
    return { sun: nakshatraFromPosition(sun.longitude), moon: nakshatraFromPosition(moon.longitude), ephemerisUsage: tracker.usage() };
  }
  const flags = ephemerisFlags(ephemeris) | CalcFlag.EQUATORIAL;
  const origin = getDhruvaOrigin(jd);
  const sun = dhruvaPlacementFromRightAscension(tracker.calc(jd, Planet.SUN, flags).longitude, origin);
  const moon = dhruvaPlacementFromRightAscension(tracker.calc(jd, Planet.MOON, flags).longitude, origin);
  return { sun, moon, ephemerisUsage: tracker.usage() };
}

const NAKSHATRA_COUNT = NAKSHATRA_IDS.length;
const SOLAR_NAKSHATRA_RULES = [
  { id: "ravi", name: "Ravi", kind: "auspicious", counts: [4, 6, 10, 13, 20] },
  { id: "vidyut", name: "Vidyut", kind: "inauspicious", counts: [5] },
  { id: "bhukampa", name: "Bhukampa", kind: "inauspicious", counts: [7] },
  { id: "sula", name: "Sula", kind: "inauspicious", counts: [8] },
  { id: "ulka", name: "Ulka", kind: "conditional", counts: [10] },
  { id: "nirghata", name: "Nirghata", kind: "inauspicious", counts: [14] },
  { id: "brahma-dhanda", name: "Brahma Dhanda", kind: "inauspicious", counts: [15] },
] as const;
const DINA_MRITYU = [["Dhanishtha", "Hasta"], ["Ardra", "Vishakha"], ["Ashlesha", "Uttara_Bhadrapada"], ["Bharani", "Mula"]];
const DINA_ROGA = [["Ashlesha", "Uttara_Bhadrapada"], ["Bharani", "Mula"], ["Uttara_Phalguni", "Shravana"], ["Swati", "Mrigashira"]];
const BLIND_PADA_ORIGIN = NAKSHATRA_IDS.indexOf("Purva_Bhadrapada") * 4;

const ADVERSE_YOGA_PREFIX_NADIS: Partial<Record<NityaYogaName, number>> = {
  Vishkambha: 3, Atiganda: 6, Shula: 5, Ganda: 6, Vyaghata: 9, Vajra: 3, Parigha: 30,
};
const ADVERSE_YOGAS = new Set<NityaYogaName>([
  "Vishkambha", "Atiganda", "Shula", "Ganda", "Vyaghata", "Vajra", "Vyatipata", "Parigha", "Vaidhriti",
]);
const DINA_GUIDANCE = {
  en: "For an undertaking, Wilhelm weighs the condition of the yoga lord alongside the yoga’s classification.",
  pt: "Para uma iniciativa, Wilhelm considera a condição do regente do yoga junto com a classificação do yoga.",
};

export function describeDinaYoga(value: PanchangaYogaPlacement) {
  const particularlyUnfavorableNadis = ADVERSE_YOGA_PREFIX_NADIS[value.name] ?? null;
  const particularlyUnfavorableFraction = particularlyUnfavorableNadis === null ? null : particularlyUnfavorableNadis / 60;
  const unfavorableForBeneficialActivities = ADVERSE_YOGAS.has(value.name);
  return {
    ...value,
    sunMoonSumWithPushyaOffset: normalizeDegrees((value.index + value.elapsedFraction + 7) * NITYA_YOGA_WIDTH_DEGREES),
    unfavorableForBeneficialActivities,
    particularlyUnfavorableNadis,
    particularlyUnfavorableFraction,
    particularlyUnfavorableNow: particularlyUnfavorableFraction === null ? null : value.elapsedFraction < particularlyUnfavorableFraction,
    guidance: DINA_GUIDANCE,
  };
}

export function buildMuhurtaFactors(
  options: CurrentElectionalOptions,
  tithi: TithiPlacement,
  localVara: VaraFacts | null,
  yamakotiVara: VaraFacts,
  daylight: boolean | null,
) {
  const { vara = "both", nakshatraFrame = "dhruva" } = options;
  const { sun, moon, ephemerisUsage } = luminaryNakshatras(options);
  const run = (facts: VaraFacts | null) => facts && ({
    ...facts,
    matches: evaluateMuhurtaCombinations({ varaRuler: facts.ruler, tithiNumber: tithi.number, moonNakshatra: moon.nakshatraId }),
  });
  const fromSun = (moon.nakshatraIndex - sun.nakshatraIndex + NAKSHATRA_COUNT) % NAKSHATRA_COUNT + 1;
  const solarNakshatraYogas = SOLAR_NAKSHATRA_RULES.filter(({ counts }) => (counts as readonly number[]).includes(fromSun))
    .map(({ counts: _, ...match }) => match);
  const moonPada = moon.nakshatraIndex * 4 + moon.pada - 1;
  const count = (moonPada - BLIND_PADA_ORIGIN + NAKSHATRA_COUNT * 4) % (NAKSHATRA_COUNT * 4) + 1;
  const remainder = (count - 1) % NAKSHATRA_COUNT + 1;
  const tithiSet = Math.ceil(tithi.pakshaNumber / 5);
  const rotatingSet = tithi.paksha === "krishna" ? 4 - tithiSet : tithiSet;
  const dinaMrityuPada = DINA_MRITYU[moon.pada - 1].includes(moon.nakshatraId);
  const dinaRogaPada = DINA_ROGA[moon.pada - 1].includes(moon.nakshatraId);

  return {
    vara,
    nakshatraFrame,
    tithi: {
      ...tithi,
      class: muhurtaTithiClass(tithi.pakshaNumber),
      pakshaSet: tithiSet,
      setAssessment: rotatingSet === 3 ? "most-favorable" : rotatingSet === 2 ? "middling" : "least-favorable",
    },
    sunNakshatra: sun.nakshatraId,
    moonNakshatra: moon.nakshatraId,
    moonPada: moon.pada,
    ...(vara !== "yamakoti" ? { local: run(localVara) } : {}),
    ...(vara !== "local" ? { yamakoti: run(yamakotiVara) } : {}),
    nakshatraRules: {
      fromSun,
      solarNakshatraYogas,
      daylight,
      dinaMrityuPada,
      dinaRogaPada,
      dinaMrityu: dinaMrityuPada ? daylight : false,
      dinaRoga: dinaRogaPada ? daylight : false,
      blindPada: { count, remainder, classification: remainder <= 6 ? "blind" : remainder <= 15 ? "one-eyed" : "two-eyed" },
    },
    method: MUHURTA_RULES_METHOD,
    ephemerisUsage,
  };
}
