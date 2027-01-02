/** Ephemeris wrapper for the twelve rasi dashas: placements, lagna, Atmakaraka and nakshatras of a birth moment. Requires Swiss Ephemeris. */

import { EphemerisTracker, julianDayOf, mergeEphemerisUsage, type EphemerisUsage, type JyotishEphemeris, type NodeConvention } from "./bodies";
import { calculateDhruvaChart } from "./dhruva";
import { DVARA_BAHYA_DASHAS, getDvaraBahya, readDvaraSign, type DvaraBahya, type DvaraSignReading } from "./dvara-bahya";
import { DEFAULT_NODE_CONVENTION, normalizeDegrees } from "./frames";
import type { NakshatraFrame } from "./index";
import { findActiveRasiDasha, getCaranavamsaDasha, getDrigDasha, type NineLongitudes, type RasiDashaDepth, type RasiDashaPeriod } from "./jaimini-dasha";
import { calculateCharaKarakas } from "./karakas";
import { findActiveKalachakraDasha, getKalachakraDasha, type KalachakraContinuation, type KalachakraGatiRule, type KalachakraPeriod } from "./kalachakra";
import { calculateLahiriChart } from "./lahiri";
import { RASI_DASHA_IDS, type RasiDashaId } from "./rasi-dasha-subjects";
import {
  getAyaDasha, getChatushtayaDasha, getMandukaDasha, getNiryanaDasha, getSvaDasha, getSvakendraDasha, getTaraArkamsaDasha, getTrikonaDasha, getYogardhaDasha,
  type RasiDashaRule,
} from "./rasi-dashas";
import { GRAHAS, type Graha } from "./relationships";
import { getPrimeVerticalFacts } from "./prime-vertical";
import { getSecondStrength, type SecondStrength } from "./second-strength";
import { getVarga, type VargaDivision } from "./vargas";

export const KALACHAKRA_BALANCES = ["longitude", "time"] as const;
/** The part of the Moon's pada already run: of its arc (default), or of the time the Moon spends in it. */
export type KalachakraBalance = (typeof KALACHAKRA_BALANCES)[number];

export interface RasiDashaChartInput {
  /** UT instant of birth. */
  date: Date;
  latitude: number;
  longitude: number;
  /** Default all twelve. */
  dashas?: readonly RasiDashaId[];
  /** Sign frame: "tropical" (default) or "lahiri". */
  frame?: "tropical" | "lahiri";
  /** Nakshatras of the Moon (Kalachakra) and the Sun (Tara Arkamsa): "dhruva" (default) or "lahiri". */
  nakshatraFrame?: NakshatraFrame;
  node?: NodeConvention;
  /** Levels: 1 maha (default), 2, 3. Kalachakra has two at most. */
  depth?: RasiDashaDepth;
  /** Days in a dasha year. Default the saura year. */
  yearDays?: number;
  /** Manduka and Niryana by the Upadesa Sutras (default) or by BPHS. */
  rule?: RasiDashaRule;
  kalachakra?: { balance?: KalachakraBalance; continuation?: KalachakraContinuation; gatis?: KalachakraGatiRule };
  /** Vargas whose signs are read (`vargas`, `transitions`). Default the rasi. */
  divisions?: readonly VargaDivision[];
  /** Give the periods running at these instants, to the third level (the second in Kalachakra). */
  on?: readonly Date[];
  ephemeris?: JyotishEphemeris;
  strictEphemeris?: boolean;
}

interface DashaResults {
  caranavamsa: ReturnType<typeof getCaranavamsaDasha>;
  aya: ReturnType<typeof getAyaDasha>;
  svakendra: ReturnType<typeof getSvakendraDasha>;
  chatushtaya: ReturnType<typeof getChatushtayaDasha>;
  manduka: ReturnType<typeof getMandukaDasha>;
  niryana: ReturnType<typeof getNiryanaDasha>;
  kalachakra: ReturnType<typeof getKalachakraDasha> & { balanceRule: KalachakraBalance; /** How far its dates move for a minute of birth time. */ daysPerBirthMinute: number };
  yogardha: ReturnType<typeof getYogardhaDasha>;
  drig: ReturnType<typeof getDrigDasha>;
  trikona: ReturnType<typeof getTrikonaDasha>;
  "tara-arkamsa": ReturnType<typeof getTaraArkamsaDasha>;
  sva: ReturnType<typeof getSvaDasha>;
}

/** The sub-period of an outside sign: when the period it belongs to goes through its transition. */
export interface RasiDashaPassage extends DvaraSignReading {
  startJd: number;
  endJd: number;
}

/** Door and outside of a running period, read in one varga (`DVARA_BAHYA_METHOD`). */
export interface RasiDashaTransition {
  level: "maha" | "antar";
  count: DvaraBahya["count"];
  dvara: DvaraSignReading;
  bahya: RasiDashaPassage;
  bahyaByZodiac: RasiDashaPassage;
}

export interface RasiDashaChart {
  frame: "tropical" | "lahiri";
  nakshatraFrame: NakshatraFrame;
  lagnaSignIndex: number;
  atmakaraka: Graha;
  dashas: Partial<DashaResults>;
  /** The signs of each varga in `divisions`: its lagna and the Second Source of Strength of the twelve signs, Aries first. */
  vargas: { division: VargaDivision; lagnaSignIndex: number; secondStrength: SecondStrength[] }[];
  /** With `on`: each dasha's running periods, maha first, and the transitions of the running maha and antar. */
  active?: {
    date: Date;
    dashas: Partial<Record<RasiDashaId, { level: string; signIndex: number; sign: string; startJd: number; endJd: number }[]>>;
    /** The nine dashas with years of variable length, in each varga of `divisions`. */
    transitions: Partial<Record<RasiDashaId, { division: VargaDivision; periods: RasiDashaTransition[] }[]>>;
  }[];
  ephemerisUsage: EphemerisUsage;
}

/** The rasi dashas of a birth chart. Needs a birth time. */
export function getRasiDashaChart(input: RasiDashaChartInput): RasiDashaChart {
  const { date, latitude, longitude, dashas = RASI_DASHA_IDS, frame = "tropical", nakshatraFrame = "dhruva", node = DEFAULT_NODE_CONVENTION, divisions = [1], depth = 1, yearDays, rule, ephemeris = "swiss", strictEphemeris } = input;
  if (frame !== "tropical" && frame !== "lahiri") throw new Error('frame must be "tropical" or "lahiri"');
  if (nakshatraFrame !== "dhruva" && nakshatraFrame !== "lahiri") throw new Error('nakshatraFrame must be "dhruva" or "lahiri"');
  for (const id of dashas) if (!RASI_DASHA_IDS.includes(id)) throw new Error(`Unknown rasi dasha: ${String(id)}. Valid: ${RASI_DASHA_IDS.join(", ")}`);
  const balanceRule = input.kalachakra?.balance ?? "longitude";
  if (!KALACHAKRA_BALANCES.includes(balanceRule)) throw new Error(`balance must be one of ${KALACHAKRA_BALANCES.join(", ")}`);

  const base = { latitude, longitude, node, ephemeris, strictEphemeris };
  const dhruva = calculateDhruvaChart({ ...base, date });
  const lahiri = calculateLahiriChart({ ...base, date });
  const birthJd = julianDayOf(date);
  const shift = frame === "lahiri" ? lahiri.ayanamsa : 0;
  const longitudes = Object.fromEntries(
    ([...GRAHAS, "rahu", "ketu"] as const).map((b) => [b, normalizeDegrees(dhruva.points[b]!.longitude - shift)])
  ) as Record<Graha | "rahu" | "ketu", number> satisfies NineLongitudes;
  const ascendant = normalizeDegrees(dhruva.points.lagna!.longitude - shift);
  const lagnaSign = getVarga(ascendant, 1).signIndex;
  const karakas = calculateCharaKarakas(GRAHAS.map((body) => ({ body, degreeInSign: longitudes[body] % 30 })), { scheme: 7, degreeFrame: frame === "lahiri" ? "sidereal" : "tropical" });
  const atmakaraka = karakas.entries.find((e) => e.rank === 1)!.body as Graha;
  const nakshatras = nakshatraFrame === "dhruva" ? dhruva.points : lahiri.points;

  /** Padas run by the Moon since the start of Ashwini, at an instant. */
  const moonPadas = (jd: number): number => {
    const at = { ...base, date, julianDayUt: jd };
    const moon = (nakshatraFrame === "dhruva" ? calculateDhruvaChart(at) : calculateLahiriChart(at)).points.moon!;
    return (moon.nakshatraIndex + moon.elapsedFraction) * 4;
  };
  const kalachakra = (levels: RasiDashaDepth) => {
    const now = moonPadas(birthJd);
    const from = (jd: number) => ((moonPadas(jd) - now + 162) % 108) - 54;
    const perDay = from(birthJd + 0.01) / 0.01;
    const inPada = now - Math.floor(now);
    let elapsedFraction = inPada;
    if (balanceRule === "time") {
      const crossing = (target: number) => {
        let jd = birthJd + target / perDay;
        for (let i = 0; i < 6; i++) jd -= (from(jd) - target) / perDay;
        return jd;
      };
      const [entry, exit] = [crossing(-inPada), crossing(1 - inPada)];
      elapsedFraction = (birthJd - entry) / (exit - entry);
    }
    const { balance: _balance, ...rest } = input.kalachakra ?? {};
    const result = getKalachakraDasha({
      nakshatraIndex: Math.floor(now / 4) % 27, pada: (Math.floor(now) % 4) + 1, elapsedFraction: Math.min(Math.max(elapsedFraction, 0), 1 - 1e-12),
      birthJd, options: { ...rest, depth: levels === 1 ? 1 : 2, yearDays },
    });
    return { ...result, balanceRule, daysPerBirthMinute: (perDay / 1440) * result.birthPada.totalYears * result.options.yearDays };
  };

  const compute = (levels: RasiDashaDepth): { [K in RasiDashaId]: () => DashaResults[K] } => {
    const common = { longitudes, birthJd, options: { depth: levels, yearDays } };
    const withLagna = { ...common, lagnaSign };
    return {
      caranavamsa: () => getCaranavamsaDasha({ ...common, navamsaLagnaSign: getVarga(ascendant, 9).signIndex }),
      aya: () => getAyaDasha(withLagna),
      svakendra: () => getSvakendraDasha({ ...common, atmakarakaNavamsaSign: getVarga(longitudes[atmakaraka], 9).signIndex }),
      chatushtaya: () => getChatushtayaDasha(withLagna),
      manduka: () => getMandukaDasha({ ...withLagna, rule }),
      niryana: () => getNiryanaDasha({ ...withLagna, rule }),
      kalachakra: () => kalachakra(levels),
      yogardha: () => getYogardhaDasha(withLagna),
      drig: () => getDrigDasha(withLagna),
      trikona: () => getTrikonaDasha(withLagna),
      "tara-arkamsa": () => getTaraArkamsaDasha({ ...common, sunNakshatraFraction: nakshatras.sun!.elapsedFraction }),
      sva: () => getSvaDasha({ ...common, atmakarakaSign: getVarga(longitudes[atmakaraka], 1).signIndex }),
    };
  };
  const pick = (levels: RasiDashaDepth) => { const all = compute(levels); return Object.fromEntries(dashas.map((id) => [id, all[id]()])) as Partial<DashaResults>; };

  const days = (input.on ?? []).map((on) => { const jd = julianDayOf(on); if (!Number.isFinite(jd)) throw new Error("Every date in `on` must be valid"); return { on, jd }; });
  const deep = days.length ? pick(3) : {};
  const tracker = new EphemerisTracker(ephemeris, strictEphemeris);
  const combustion = getPrimeVerticalFacts(birthJd, latitude, longitude, ephemeris, tracker).conditions.nashta;
  const vargas = divisions.map((division) => ({
    division, lagnaSignIndex: getVarga(ascendant, division).signIndex,
    secondStrength: Array.from({ length: 12 }, (_, sign) => getSecondStrength(sign, longitudes, { division, combustion })),
  }));
  const transitionsOf = (chain: readonly RasiDashaPeriod[]) => vargas.map(({ division, lagnaSignIndex }) => ({
    division,
    periods: chain.slice(0, 2).map((period, i): RasiDashaTransition => {
      const gate = getDvaraBahya(period.signIndex, i === 0 ? lagnaSignIndex : chain[0].signIndex);
      const passage = (sign: number): RasiDashaPassage => {
        const sub = period.subPeriods!.find((p) => p.signIndex === sign)!;
        return { ...readDvaraSign(sign, longitudes, { division, combustion }), startJd: sub.startJd!, endJd: sub.endJd! };
      };
      return {
        level: i === 0 ? "maha" : "antar", count: gate.count, dvara: readDvaraSign(gate.dvara, longitudes, { division, combustion }),
        bahya: passage(gate.bahya), bahyaByZodiac: passage(gate.bahyaByZodiac),
      };
    }),
  }));
  const active = days.map(({ on, jd }) => ({
    date: on,
    transitions: Object.fromEntries(
      DVARA_BAHYA_DASHAS.filter((id) => dashas.includes(id)).map((id) => {
        const result = deep[id]!;
        return [id, transitionsOf(findActiveRasiDasha(result.periods, (jd - birthJd) / (result.options.yearDays as number)))];
      })
    ),
    dashas: Object.fromEntries(
      dashas.map((id) => {
        const result = deep[id]!;
        const chain: readonly (RasiDashaPeriod | KalachakraPeriod)[] = result.system === "kalachakra"
          ? findActiveKalachakraDasha(result.periods, jd)
          : findActiveRasiDasha(result.periods, (jd - birthJd) / (result.options.yearDays as number));
        return [id, chain.map((p) => ({ level: p.level, signIndex: p.signIndex, sign: p.sign, startJd: p.startJd!, endJd: p.endJd! }))];
      })
    ),
  }));
  return {
    frame, nakshatraFrame, lagnaSignIndex: lagnaSign, atmakaraka, dashas: pick(depth), vargas, ...(days.length ? { active } : {}),
    ephemerisUsage: mergeEphemerisUsage(dhruva.ephemerisUsage, lahiri.ephemerisUsage, tracker.usage()),
  };
}
