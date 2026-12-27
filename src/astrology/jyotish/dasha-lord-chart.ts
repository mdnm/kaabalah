/**
 * Ephemeris wrapper for the dasha-lord readout: gathers the signs, cusps, chara karakas, Moon phase,
 * retrograde flags and prime-vertical facts of a birth moment, then reads every lord and, on
 * request, the chain of lords running on given dates with each lord's transit as its period opens.
 * Requires Swiss Ephemeris.
 */

import { DEFAULT_NODE_CONVENTION } from "./frames";
import { HouseSystem, calculateHousesAtJulianDay } from "../swisseph";
import {
  EphemerisTracker,
  calculateGeocentricBodies,
  julianDayOf,
  mergeEphemerisUsage,
  type EphemerisUsage,
  type JyotishEphemeris,
  type NodeConvention,
} from "./bodies";
import {
  DASHA_LORD_METHOD,
  DASHA_START_METHOD,
  READOUT_BODIES,
  YOGINI_PLANETS,
  readDashaChain,
  readDashaLord,
  readDashaStart,
  type CharaKarakaRole,
  type DashaChainReadout,
  type DashaLordFacts,
  type DashaLordReadout,
  type DashaStartReadout,
  type ReadoutBody,
} from "./dasha-lord";
import { getDashasOnDates, type DashaLookupPeriod } from "./dasha-lookup";
import { readDashaTexts, type DashaTextExtras, type DashaTextsReading } from "./dasha-texts";
import { readDeeperDashaTexts } from "./dasha-deeper-texts";
import { rankAntardashas, type AntarRanking } from "./dasha-antar-ranking";
import type { DashaTextLord } from "./dasha-texts";
import { getGochara } from "./gochara";
import type { MuddaFirstPeriod } from "./mudda";
import type { DashaCastPoint, DashaDepth, DashaYearKind } from "./dasha";
import { normalizeDegrees } from "./frames";
import type { NakshatraFrame } from "./index";
import { calculateLahiriAyanamsa } from "./lahiri";
import { getPrimeVerticalFacts, type CombustionMethod, type PrimeVerticalFacts } from "./prime-vertical";
import type { WarWinnerRule } from "./brightness";
import { GRAHAS, type Graha } from "./relationships";
import { getShadBala } from "./shadbala";
import { getVarga, isSupportedVarga, type VargaDivision } from "./vargas";

export type DashaLordCusps = "campanus" | "sripati" | "none";

export interface DashaLordChartInput {
  /** UT instant of birth. */
  date: Date;
  latitude: number;
  longitude: number;
  /** Sign frame: "tropical" (default) or "lahiri". */
  frame?: "tropical" | "lahiri";
  node?: NodeConvention;
  /** Chart read: 1 (the rasi, default) or another varga. */
  varga?: VargaDivision;
  /** Bhava cusps: "campanus" (default), "sripati" (Porphyry) or "none". */
  cusps?: DashaLordCusps;
  /** Sign aspects ("rasi", default) or whole-sign graha drishti ("graha") for the concrete matters. */
  aspects?: "rasi" | "graha";
  /** Decide planetary wars by brightness first (see `getPrimeVerticalConditions`). Default false. */
  warBrightness?: boolean;
  /** Winner of a war without Venus: "dimmer" (default), "brighter" or "north" (see `WAR_WINNER_RULES`). */
  warWinner?: WarWinnerRule;
  /** Combustion by the setting of the planet and the Sun ("setting", default) or on the prime vertical. */
  combustion?: CombustionMethod;
  /** Chara karakas: 7 grahas (default) or 8 factors with the lagna as the eighth. */
  karakaScheme?: 7 | 8;
  ephemeris?: JyotishEphemeris;
  strictEphemeris?: boolean;
}

export interface DashaLordChartFacts {
  facts: DashaLordFacts;
  /** Prime-vertical positions, declinations, magnitudes and the resulting combustion and wars. */
  primeVertical: Omit<PrimeVerticalFacts, "conditions">;
  /** Chara karakas ranked by degree in the rasi sign: seven (AK, AmK, BK, MK also the PuK, PiK, GK, DK) or eight with the lagna. */
  charaKarakas: Partial<Record<CharaKarakaRole, Graha | "lagna">>;
  /** Why war severity is missing, when it is (Shad Bala needs a sunrise and a sunset). */
  warSeverityNotice?: string;
  ephemerisUsage: EphemerisUsage;
}

/** The teacher's order of the seven chara karakas, highest degree first; the MK is also the PuK. */
const CHARA_ORDER_7: readonly CharaKarakaRole[] = ["AK", "AmK", "BK", "MK", "PiK", "GK", "DK"];
/** The Upadesa Sutras order of eight (1.1.14-16): the mother, then the father, then the child. */
const CHARA_ORDER_8: readonly CharaKarakaRole[] = ["AK", "AmK", "BK", "MK", "PiK", "PuK", "GK", "DK"];

interface Positions {
  tropical: Record<ReadoutBody, number>;
  shift: number;
}

function positionsAt(jd: number, ephemeris: JyotishEphemeris, tracker: EphemerisTracker, frame: "tropical" | "lahiri", node?: NodeConvention): Positions {
  const bodies = calculateGeocentricBodies(jd, ephemeris, tracker);
  const nodeLon = ((node ?? DEFAULT_NODE_CONVENTION) === "true" ? bodies.trueNode : bodies.meanNode).longitude;
  return {
    tropical: {
      ...(Object.fromEntries(GRAHAS.map((g) => [g, bodies.planets[g].longitude])) as Record<Graha, number>),
      rahu: nodeLon,
      ketu: normalizeDegrees(nodeLon + 180),
    },
    shift: frame === "lahiri" ? calculateLahiriAyanamsa(jd, ephemeris, tracker) : 0,
  };
}

function validate(input: DashaLordChartInput): { frame: "tropical" | "lahiri"; division: VargaDivision; cusps: DashaLordCusps } {
  const frame = input.frame ?? "tropical";
  if (frame !== "tropical" && frame !== "lahiri") throw new Error('frame must be "tropical" or "lahiri"');
  const division = input.varga ?? 1;
  if (!isSupportedVarga(division)) throw new Error(`Unsupported varga: D${division}`);
  const cusps = input.cusps ?? "campanus";
  if (!["campanus", "sripati", "none"].includes(cusps)) throw new Error('cusps must be "campanus", "sripati" or "none"');
  return { frame, division, cusps };
}

/** The facts the readout needs, from the ephemeris. */
export function getDashaLordFacts(input: DashaLordChartInput): DashaLordChartFacts {
  const { frame, division, cusps } = validate(input);
  const ephemeris = input.ephemeris ?? "swiss";
  const tracker = new EphemerisTracker(ephemeris, input.strictEphemeris);
  const jd = julianDayOf(input.date);
  const { tropical, shift } = positionsAt(jd, ephemeris, tracker, frame, input.node);
  const campanus = calculateHousesAtJulianDay(jd, input.latitude, input.longitude, HouseSystem.CAMPANUS);
  const inFrame = (lon: number) => normalizeDegrees(lon - shift);
  const place = (lon: number) => getVarga(inFrame(lon), division);

  const signs = {} as Record<ReadoutBody | "lagna", number>;
  const degrees = {} as Record<ReadoutBody, number>;
  for (const key of READOUT_BODIES) {
    const p = place(tropical[key]);
    signs[key] = p.signIndex;
    degrees[key] = p.degree;
  }
  signs.lagna = place(campanus.ascendant).signIndex;
  const rasiLongitudes = Object.fromEntries(GRAHAS.map((g) => [g, inFrame(tropical[g])])) as Record<Graha, number>;
  const rasiSigns = Object.fromEntries(GRAHAS.map((g) => [g, Math.floor(rasiLongitudes[g] / 30) % 12])) as Record<Graha, number>;

  let cuspLongitudes: number[] | undefined;
  let cuspSigns: number[] | undefined;
  if (cusps !== "none") {
    const houses = cusps === "campanus" ? campanus : calculateHousesAtJulianDay(jd, input.latitude, input.longitude, HouseSystem.PORPHYRIUS);
    const list = houses.houses.length >= 13 ? houses.houses.slice(1, 13) : houses.houses.slice(0, 12);
    cuspLongitudes = list.map(inFrame);
    cuspSigns = list.map((c) => place(c).signIndex);
  }

  // Chara karakas by degree in the rasi sign, highest first: seven grahas (the MK is also the PuK), or
  // eight factors with the lagna as the eighth.
  const scheme = input.karakaScheme ?? 7;
  if (scheme !== 7 && scheme !== 8) throw new Error("karakaScheme must be 7 or 8");
  const factors: { body: Graha | "lagna"; degree: number }[] = GRAHAS.map((g) => ({ body: g, degree: rasiLongitudes[g] % 30 }));
  if (scheme === 8) factors.push({ body: "lagna", degree: inFrame(campanus.ascendant) % 30 });
  const ranked = [...factors].sort((a, b) => b.degree - a.degree);
  const order = scheme === 8 ? CHARA_ORDER_8 : CHARA_ORDER_7;
  const charaKarakas: Partial<Record<CharaKarakaRole, Graha | "lagna">> = {};
  ranked.forEach((e, i) => {
    charaKarakas[order[i]] = e.body;
  });

  const pv = getPrimeVerticalFacts(jd, input.latitude, input.longitude, ephemeris, tracker, { brightness: input.warBrightness, warWinner: input.warWinner, combustion: input.combustion });
  // War severity: Shad Bala with the prime-vertical wars.
  let warSeverityNotice: string | undefined;
  let wars = pv.conditions.wars;
  if (wars.length > 0) {
    try {
      const sb = getShadBala({ date: input.date, latitude: input.latitude, longitude: input.longitude, frame, node: input.node, ephemeris, yuddha: "prime-vertical", yuddhaBrightness: input.warBrightness, yuddhaWinner: input.warWinner });
      wars = wars.map((w) => {
        const fought = sb.wars.find((x) => x.winner === w.winner && x.loser === w.loser);
        return { ...w, ...(fought ? { amount: fought.amount, loserRatio: sb.planets[w.loser].ratio } : {}) };
      });
    } catch (error) {
      warSeverityNotice = error instanceof Error ? error.message : String(error);
    }
  }

  return {
    facts: {
      signs,
      degrees,
      rasiSigns,
      ...(cuspSigns ? { cuspSigns, cuspLongitudes, rasiLongitudes } : {}),
      charaKarakas,
      moonWaxing: normalizeDegrees(tropical.moon - tropical.sun) < 180,
      retrograde: pv.retrograde,
      primeVertical: { ...pv.conditions, wars },
    },
    primeVertical: { primeVertical: pv.primeVertical, declinations: pv.declinations, retrograde: pv.retrograde, magnitudes: pv.magnitudes },
    charaKarakas,
    ...(warSeverityNotice ? { warSeverityNotice } : {}),
    ephemerisUsage: tracker.usage(),
  };
}

/** The transit of a lord as a period opens, read against the natal lagna and cusps. */
export function getDashaStartReadout(
  input: DashaLordChartInput & { lord: ReadoutBody; start: Date; natal: DashaLordFacts; relationships?: "natural" | "compound"; sunAfflictsMercury?: boolean }
): DashaStartReadout {
  const { frame, division } = validate(input);
  const ephemeris = input.ephemeris ?? "swiss";
  const tracker = new EphemerisTracker(ephemeris, input.strictEphemeris);
  const { tropical, shift } = positionsAt(julianDayOf(input.start), ephemeris, tracker, frame, input.node);
  const transitSigns = {} as Record<ReadoutBody, number>;
  const transitDegrees = {} as Record<ReadoutBody, number>;
  const transitRasiSigns = {} as Record<Graha, number>;
  for (const b of READOUT_BODIES) {
    const lon = normalizeDegrees(tropical[b] - shift);
    const p = getVarga(lon, division);
    transitSigns[b] = p.signIndex;
    transitDegrees[b] = p.degree;
    if (b !== "rahu" && b !== "ketu") transitRasiSigns[b] = Math.floor(lon / 30) % 12;
  }
  return readDashaStart({
    lord: input.lord,
    transitSigns,
    transitDegrees,
    transitRasiSigns,
    natalLagnaSign: input.natal.signs.lagna,
    natalCuspSigns: input.natal.cuspSigns,
    natalSigns: input.natal.signs,
    relationships: input.relationships,
    sunAfflictsMercury: input.sunAfflictsMercury,
  });
}

export interface DashaLordChainOnDate {
  date: Date;
  system: "vimshottari" | "yogini" | "mudda";
  periods: DashaLookupPeriod[];
  /** The planets read, in level order (for Yogini, each yogini's planet). */
  lords: ReadoutBody[];
  readout: DashaChainReadout;
  /** Each level's lord as its period opened. */
  starts: DashaStartReadout[];
  /** With `texts`: the maha and antar texts read on the rasi (Vimshottari and Mudda chains only). */
  texts?: DashaTextsReading;
  /** With `rankAntars` (Vimshottari only): the antars of the running maha, weighed and ranked, with each antar lord's opening transit. */
  antarRanking?: AntarRanking;
}

export interface DashaLordReadoutsInput extends DashaLordChartInput {
  /** A chain of lords to read (maha first), e.g. ["saturn", "mercury"]. */
  chain?: readonly ReadoutBody[];
  /** Read the Vimshottari, Yogini (and Mudda) chains running on each date. */
  on?: readonly Date[];
  /** Vimshottari and Yogini levels for `on`: 1..5. Default 3. */
  depth?: DashaDepth;
  /** Add the Mudda chain for `on`. Default false. */
  mudda?: boolean;
  /** First period of the Mudda chain for `on` (`MUDDA_METHOD.firstPeriod`): "balance" (default) or "full". Also sets the period starts read for it. */
  muddaFirstPeriod?: MuddaFirstPeriod;
  /** Add the Yogini chain for `on` (each yogini read as its planet). Default true. */
  yogini?: boolean;
  /** Nakshatra frame of the dashas for `on`. Default "dhruva". */
  nakshatraFrame?: NakshatraFrame;
  /** Point the Vimshottari and Yogini dashas for `on` are cast from. Default "moon". */
  dashaFrom?: DashaCastPoint;
  /** Named year of the Vimshottari and Yogini dashas for `on`. */
  dashaYear?: DashaYearKind;
  /** Year length in days for `on`; overrides `dashaYear`. */
  yearLengthDays?: number;
  /** Read the maha and antar texts (BPHS chs. 47, 52-60) of `chain` and of the Vimshottari and Mudda chains on `on` against the rasi. Default false. */
  texts?: boolean;
  /** Friend and enemy signs in the texts and at each period's start: "natural" (default) or "compound". */
  relationships?: "natural" | "compound";
  /** Rahu and Ketu in the texts: "sign-lord" (default) or "bphs" (BPHS 47.35-36 node signs). */
  nodeDignity?: DashaTextExtras["nodeDignity"];
  /** "strong" and "weak" in the texts: "dignity" (default) or "shadbala". */
  strength?: DashaTextExtras["strength"];
  /**
   * Chart the texts, the ch. 48 readings and the antar ranking are read on: 1 (the rasi, default) or
   * the varga of the matter asked about (D9 marriage, D10 work, D7 children...). Houses, company,
   * dignity and lordship are then read in that varga.
   */
  textsVarga?: VargaDivision;
  /** Count the Sun as a malefic for Mercury in the texts, the ranking and the period starts. Default false. */
  sunAfflictsMercury?: boolean;
  /** Rank the antars of the maha of `chain` and of the Vimshottari maha running on each `on` date. Default false. */
  rankAntars?: boolean;
}

export interface DashaLordReadouts {
  frame: "tropical" | "lahiri";
  varga: VargaDivision;
  cusps: DashaLordCusps;
  aspects: "rasi" | "graha";
  facts: Omit<DashaLordChartFacts, "ephemerisUsage">;
  /** Every lord read from the lagna. */
  lords: Record<ReadoutBody, DashaLordReadout>;
  chain?: DashaChainReadout;
  /** With `texts` and `chain`: its first two lords' texts read on the rasi. */
  chainTexts?: DashaTextsReading;
  /** With `rankAntars` and `chain`: the antars of its maha (natal facts only, no transits). */
  chainAntarRanking?: AntarRanking;
  /** Why the texts' strength checks are open (Shad Bala could not run). */
  textsNotice?: string;
  chainsOn?: DashaLordChainOnDate[];
  /** With `on` and `mudda`: the Mudda first-period rule the chain was cast with. */
  muddaFirstPeriod?: MuddaFirstPeriod;
  method: typeof DASHA_LORD_METHOD;
  startMethod: typeof DASHA_START_METHOD;
  ephemerisUsage: EphemerisUsage;
}

/** Read every dasha lord of a birth chart, plus an explicit chain or the chains running on dates. */
export function getDashaLordReadouts(input: DashaLordReadoutsInput): DashaLordReadouts {
  const { ephemerisUsage, ...facts } = getDashaLordFacts(input);
  const options = { aspects: input.aspects ?? "rasi" } as const;
  const usages = [ephemerisUsage];
  // The texts' conditions are read on the rasi (or on `textsVarga`), whatever varga the readout reads.
  let rasiFacts: DashaLordFacts | undefined;
  const textsVarga = input.textsVarga ?? 1;
  const rasi = (): DashaLordFacts => {
    if (rasiFacts) return rasiFacts;
    if ((input.varga ?? 1) === textsVarga) return (rasiFacts = facts.facts);
    const { ephemerisUsage: usage, facts: f } = getDashaLordFacts({ ...input, varga: textsVarga });
    usages.push(usage);
    return (rasiFacts = f);
  };
  // With `strength: "shadbala"`: natal Shad Bala over the required minimum (left open when it cannot run).
  let shadBalaRatio: DashaTextExtras["shadBalaRatio"];
  let textsNotice: string | undefined;
  if (input.texts && input.strength === "shadbala") {
    try {
      const sb = getShadBala({ date: input.date, latitude: input.latitude, longitude: input.longitude, frame: input.frame ?? "tropical", node: input.node, ephemeris: input.ephemeris, yuddha: "prime-vertical", yuddhaBrightness: input.warBrightness, yuddhaWinner: input.warWinner });
      shadBalaRatio = Object.fromEntries(GRAHAS.map((g) => [g, sb.planets[g].ratio])) as Record<Graha, number>;
    } catch (error) {
      textsNotice = error instanceof Error ? error.message : String(error);
    }
  }
  // Transits for the texts: gochara from the natal Moon on the date read (favourable and unobstructed).
  const transitsOn = (date: Date): DashaTextExtras["transitFavorable"] => {
    const g = getGochara({ natal: { date: input.date, latitude: input.latitude, longitude: input.longitude }, date, rasiFrame: input.frame ?? "tropical", ephemeris: input.ephemeris, strictEphemeris: input.strictEphemeris });
    return Object.fromEntries(Object.entries(g.planets).map(([p, r]) => [p, r.result === "favorable"]));
  };
  const textsOf = (chain: readonly ReadoutBody[], date?: Date): DashaTextsReading | undefined => {
    if (!input.texts || chain.length === 0) return undefined;
    const extras = { nodeDignity: input.nodeDignity, relationships: input.relationships, strength: input.strength, sunAfflictsMercury: input.sunAfflictsMercury, shadBalaRatio, ...(date ? { transitFavorable: transitsOn(date) } : {}) };
    const reading = readDashaTexts(rasi(), chain[0], chain[1], extras);
    return chain.length > 2 ? { ...reading, deeper: readDeeperDashaTexts(rasi(), chain, extras) } : reading;
  };
  const lords = Object.fromEntries(READOUT_BODIES.map((b) => [b, readDashaLord(facts.facts, b, options)])) as Record<ReadoutBody, DashaLordReadout>;
  const toBody = (lord: string): ReadoutBody => {
    const body = (READOUT_BODIES as readonly string[]).includes(lord) ? (lord as ReadoutBody) : YOGINI_PLANETS[lord];
    if (!body) throw new Error(`Not a dasha lord the readout can read: ${lord}`);
    return body;
  };
  const rankExtras = (): DashaTextExtras => ({ nodeDignity: input.nodeDignity, relationships: input.relationships, strength: input.strength, sunAfflictsMercury: input.sunAfflictsMercury, shadBalaRatio });
  // The antars of a running maha, each with its lord's transit as the antar opens.
  const rankOn = (maha: DashaLookupPeriod, lord: ReadoutBody): AntarRanking => {
    const plain = rankAntardashas(rasi(), lord as DashaTextLord, { extras: rankExtras() });
    const span = maha.end.getTime() - maha.start.getTime();
    const mahaStart = getDashaStartReadout({ ...input, lord, start: maha.start, natal: facts.facts });
    const antarStarts = Object.fromEntries(
      plain.antars.map((a) => [a.antar, getDashaStartReadout({ ...input, lord: a.antar, start: new Date(maha.start.getTime() + a.from * span), natal: facts.facts })])
    );
    return rankAntardashas(rasi(), lord as DashaTextLord, { extras: rankExtras(), mahaStart, antarStarts });
  };
  let chainsOn: DashaLordChainOnDate[] | undefined;
  if (input.on && input.on.length > 0) {
    const lookup = getDashasOnDates({
      birth: input.date,
      latitude: input.latitude,
      longitude: input.longitude,
      dates: input.on,
      nakshatraFrame: input.nakshatraFrame,
      dashaFrom: input.dashaFrom,
      dashaYear: input.dashaYear,
      yearLengthDays: input.yearLengthDays,
      node: input.node,
      depth: input.depth ?? 3,
      mudda: input.mudda ?? false,
      muddaFirstPeriod: input.muddaFirstPeriod ?? "balance",
      strictEphemeris: input.strictEphemeris,
      eclipses: true,
    });
    chainsOn = [];
    const add = (date: Date, system: DashaLordChainOnDate["system"], periods: DashaLookupPeriod[]) => {
      if (periods.length === 0) return;
      const chain = periods.map((p) => toBody(p.lord));
      chainsOn!.push({
        date,
        system,
        periods,
        lords: chain,
        readout: readDashaChain(facts.facts, chain, options),
        starts: periods.map((p, i) => getDashaStartReadout({ ...input, lord: chain[i], start: p.start, natal: facts.facts })),
        ...(system !== "yogini" && input.texts ? { texts: textsOf(chain, date) } : {}),
        ...(system === "vimshottari" && input.rankAntars ? { antarRanking: rankOn(periods[0], chain[0]) } : {}),
      });
    };
    for (const entry of lookup.entries) {
      add(entry.date, "vimshottari", entry.vimshottari);
      if (input.yogini ?? true) add(entry.date, "yogini", entry.yogini);
      if (entry.mudda) add(entry.date, "mudda", entry.mudda.periods);
    }
  }
  return {
    frame: input.frame ?? "tropical",
    varga: input.varga ?? 1,
    cusps: input.cusps ?? "campanus",
    aspects: options.aspects,
    facts,
    lords,
    ...(input.chain && input.chain.length > 0 ? { chain: readDashaChain(facts.facts, input.chain.map(toBody), options) } : {}),
    ...(input.chain && input.chain.length > 0 && input.texts ? { chainTexts: textsOf(input.chain.map(toBody)) } : {}),
    ...(input.chain && input.chain.length > 0 && input.rankAntars ? { chainAntarRanking: rankAntardashas(rasi(), toBody(input.chain[0]) as DashaTextLord, { extras: rankExtras() }) } : {}),
    ...(textsNotice ? { textsNotice } : {}),
    ...(chainsOn ? { chainsOn } : {}),
    ...(chainsOn && input.mudda ? { muddaFirstPeriod: input.muddaFirstPeriod ?? "balance" } : {}),
    method: DASHA_LORD_METHOD,
    startMethod: DASHA_START_METHOD,
    ephemerisUsage: mergeEphemerisUsage(...usages),
  };
}
