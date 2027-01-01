import { TimelineError } from "../firdaria";
import { dateToJd } from "../root-solver";
import { CalcFlag, Planet } from "../swisseph";
import { EphemerisTracker, ephemerisFlags, type JyotishEphemeris } from "./bodies";
import { findLunations } from "../lunations";
import { dhruvaPlacementFromRightAscension, getDhruvaOrigin } from "./dhruva";
import type { NakshatraFrame } from "./index";
import { calculateSiderealPositions } from "./lahiri";
import { NAKSHATRA_IDS, nakshatraFromPosition, type NakshatraId, type NakshatraPlacement } from "./nakshatra";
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

type RuleBody = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn" | "rahu";
const RULE_BODIES: Record<RuleBody, Planet> = {
  sun: Planet.SUN, moon: Planet.MOON, mars: Planet.MARS, mercury: Planet.MERCURY,
  jupiter: Planet.JUPITER, venus: Planet.VENUS, saturn: Planet.SATURN, rahu: Planet.TRUE_NODE,
};

function nakshatrasAt(jd: number, nakshatraFrame: NakshatraFrame, ephemeris: JyotishEphemeris, tracker: EphemerisTracker, bodies: readonly RuleBody[]) {
  const out = {} as Record<RuleBody, NakshatraPlacement>;
  if (nakshatraFrame === "lahiri") {
    const positions = calculateSiderealPositions(jd, bodies.map((b) => RULE_BODIES[b]), ephemeris, tracker);
    bodies.forEach((b, i) => (out[b] = nakshatraFromPosition(positions[i].longitude)));
    return out;
  }
  const flags = ephemerisFlags(ephemeris) | CalcFlag.EQUATORIAL;
  const origin = getDhruvaOrigin(jd, { tracker });
  // The node has ecliptic latitude 0, as in the Dhruva chart.
  for (const b of bodies) out[b] = dhruvaPlacementFromRightAscension(tracker.calc(jd, RULE_BODIES[b], flags).longitude, origin);
  return out;
}

function ruleNakshatras({ date, ephemeris = "swiss", strictEphemeris, nakshatraFrame = "dhruva" }: CurrentElectionalOptions) {
  const jd = dateToJd(date);
  const tracker = new EphemerisTracker(ephemeris, strictEphemeris);
  const now = nakshatrasAt(jd, nakshatraFrame, ephemeris, tracker, Object.keys(RULE_BODIES) as RuleBody[]);
  // Asiivisha counts from the nakshatra where the Sun and Moon last joined (the last new Moon).
  const { lunations } = findLunations({ start: new Date(date.getTime() - 31 * 86_400_000), end: date, phases: ["new"] });
  const newMoon = lunations[lunations.length - 1];
  const conjunction = newMoon ? { instant: newMoon.instant, ...nakshatrasAt(newMoon.jd, nakshatraFrame, ephemeris, tracker, ["moon"]).moon } : null;
  return { ...now, conjunction, ephemerisUsage: tracker.usage() };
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
/** Classical Muhurta pp. 64-65: the Moon's count from another planet's nakshatra (that nakshatra = 1). */
const PLANET_NAKSHATRA_RULES = [
  { id: "jvalita", name: "Jvalita", from: "mars", counts: [5, 7, 10, 14, 16, 25], effect: "inauspicious" },
  { id: "parigha", name: "Parigha", from: "mars", counts: [5, 7, 16, 24, 25], effect: "inauspicious" },
  { id: "from-mercury", name: "From Mercury", from: "mercury", counts: [8, 18, 24], effect: "unfavorable" },
  { id: "dhvajadanda", name: "Dhvajadanda", from: "jupiter", counts: [9], effect: "inauspicious" },
  { id: "samahata", name: "Samahata", from: "jupiter", counts: [7, 9], effect: "unfavorable-for-enjoyable-events" },
  { id: "samahata", name: "Samahata", from: "venus", counts: [10, 15], effect: "unfavorable-for-enjoyable-events" },
  { id: "samahata", name: "Samahata", from: "saturn", counts: [6, 10, 11, 20], effect: "unfavorable-for-enjoyable-events" },
  { id: "from-rahu", name: "From Rahu", from: "rahu", counts: [5, 11, 13], effect: "unfavorable" },
] as const;
/** Asiivisha: counts from the nakshatra of the last Sun-Moon conjunction (p. 65). */
const ASIIVISHA_COUNTS = [2, 6, 9, 11, 13, 18, 27];
const ASIIVISHA_EXEMPT: readonly NakshatraId[] = [
  "Rohini", "Mrigashira", "Pushya", "Uttara_Phalguni", "Hasta", "Anuradha", "Uttara_Ashadha", "Shravana", "Uttara_Bhadrapada",
];
const MULA = NAKSHATRA_IDS.indexOf("Mula");

export const PLANET_NAKSHATRA_RULES_METHOD = Object.freeze({
  source: "Classical Muhurta (2003), pp. 63-65.",
  counting: "The Moon's nakshatra counted from the planet's (that nakshatra = 1), all in the chosen nakshatra frame; Rahu is the true node.",
  sthula: "Count from the Sun to Mula, then the same count from Mula; Kantaka the same from Mars; Kantaka Sthula counts the sum of both from Mula.",
  asiivisha: "Counted from the Moon's nakshatra at the last new Moon (Sun-Moon conjunction); exempt when the Moon is in Rohini, Mrigashira, Pushya, Uttara Phalguni, Hasta, Anuradha, Uttara Ashadha, Shravana or Uttara Bhadrapada.",
  notEvaluated:
    "Exceptions that need aspects, dignity or vargas (Ulka dispelled by a strong Jupiter or Venus in the lagna, Kantaka for a planet in its own varga or exaltation aspected by a benefic, the Asiivisha exceptions with Jupiter's aspect or a waxing Moon in a friendly navamsa) are left to the reader.",
});
type NakshatraIndexOnly = Pick<NakshatraPlacement, "nakshatraIndex" | "nakshatraId">;

/**
 * Classical Muhurta pp. 63-65: the Moon's nakshatra counted from other planets, Sthula and
 * Kantaka, and Asiivisha. Pure; every placement in one nakshatra frame.
 */
export function evaluatePlanetNakshatraRules(
  positions: Record<RuleBody, NakshatraIndexOnly> & { conjunction: (NakshatraIndexOnly & { instant: Date }) | null }
) {
  const { sun, moon } = positions;
  const countFrom = (from: number) => ((moon.nakshatraIndex - from + NAKSHATRA_COUNT) % NAKSHATRA_COUNT) + 1;
  const planetNakshatraRules = PLANET_NAKSHATRA_RULES.filter(({ from, counts }) => (counts as readonly number[]).includes(countFrom(positions[from].nakshatraIndex)))
    .map(({ counts: _, ...rule }) => ({ ...rule, count: countFrom(positions[rule.from].nakshatraIndex) }));
  const toMula = (index: number) => ((MULA - index + NAKSHATRA_COUNT) % NAKSHATRA_COUNT) + 1;
  const fromMula = (count: number) => NAKSHATRA_IDS[(MULA + count - 1) % NAKSHATRA_COUNT];
  const sthula = fromMula(toMula(sun.nakshatraIndex));
  const kantaka = fromMula(toMula(positions.mars.nakshatraIndex));
  const kantakaSthula = fromMula(toMula(sun.nakshatraIndex) + toMula(positions.mars.nakshatraIndex));
  const asiivishaCount = positions.conjunction ? countFrom(positions.conjunction.nakshatraIndex) : null;
  const asiivishaPresent = asiivishaCount !== null && ASIIVISHA_COUNTS.includes(asiivishaCount);
  return {
    planetNakshatras: Object.fromEntries(
      (["mars", "mercury", "jupiter", "venus", "saturn", "rahu"] as const).map((b) => [b, positions[b].nakshatraId])
    ),
    planetNakshatraRules,
    planetNakshatraRulesMethod: PLANET_NAKSHATRA_RULES_METHOD,
    sthula: { nakshatra: sthula, present: moon.nakshatraId === sthula },
    kantaka: { nakshatra: kantaka, present: moon.nakshatraId === kantaka },
    kantakaSthula: { nakshatra: kantakaSthula, present: moon.nakshatraId === kantakaSthula },
    asiivisha: positions.conjunction
      ? {
          conjunction: positions.conjunction.instant,
          conjunctionNakshatra: positions.conjunction.nakshatraId,
          count: asiivishaCount,
          present: asiivishaPresent,
          exempt: asiivishaPresent && ASIIVISHA_EXEMPT.includes(moon.nakshatraId),
        }
      : null,
  };
}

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
  en: "For an undertaking, weigh the condition of the yoga lord alongside the yoga’s classification.",
  pt: "Para uma iniciativa, considere a condição do regente do yoga junto com a classificação do yoga.",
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
  const positions = ruleNakshatras(options);
  const { sun, moon, ephemerisUsage } = positions;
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
      ...evaluatePlanetNakshatraRules(positions),
    },
    method: MUHURTA_RULES_METHOD,
    ephemerisUsage,
  };
}
