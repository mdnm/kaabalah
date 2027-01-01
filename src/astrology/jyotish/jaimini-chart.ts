import { calculateHousesAtJulianDay, HouseSystem } from "../swisseph";
import { normalizeDegrees } from "./frames";
import { getYogadaChart, type YogadaChartOptions } from "./time-lagnas-chart";
import { DEFAULT_VARGA_VARIANTS, getVarga, type VargaDivision, type VargaOptions } from "./vargas";
import { GRAHAS, isGraha, type Graha, type MercuryRule } from "./relationships";
import { calculateCharaKarakas } from "./karakas";
import { getKarakamsha, housesFromKarakamsha } from "./jaimini";
import { getJaiminiShares } from "./jaimini-shares";
import { type JaiminiCounting } from "./jaimini-counting";
import { getFocalBhavas, getJaiminiKemadruma, type FocalBhavaGeometry } from "./jaimini-yogas";
import type { TwelveCuspSigns } from "./padas";
import { getVargaPadas } from "./padas-varga";
import { type UpapadaBase } from "./padas";
import { getArgalaFromLongitudes } from "./argala";
import { getCaranavamsaDasha, getCharaDasha, getDrigDasha, type CharaDashaOptions, type DrigDashaOptions, type RasiAntarOrder, type RasiDashaDepth } from "./jaimini-dasha";
import { compareFirstStrength, type FirstStrengthOptions } from "./jaimini-strength";

export interface JaiminiChartInput extends YogadaChartOptions, VargaOptions {
  houseSystem?: HouseSystem;
  divisions?: readonly VargaDivision[];
  counting?: JaiminiCounting;
  mercury?: MercuryRule;
  upapadaBase?: UpapadaBase;
  /** Use the MC explicitly even when the selected house system places cusp ten elsewhere. */
  tenthSource?: "cusp" | "mc";
  trine?: "ninth" | "bphs";
  /** Optional D1 sign to check for Kemadruma. */
  dashaSignIndex?: number;
  /** D1 signs to compare, defaulting to the ascendant and its opposite. */
  compare?: readonly [number, number];
  strength?: FirstStrengthOptions;
  strengthTie?: "obstruct" | "survive";
  depth?: RasiDashaDepth;
  antarOrder?: RasiAntarOrder;
  yearDays?: number;
  chara?: Pick<CharaDashaOptions, "direction" | "years">;
  drig?: Pick<DrigDashaOptions, "start" | "peaks" | "listing" | "years">;
}

/** Bhavas by the sign of each cusp, projected into the division; the first is always the lagna's sign. */
const focalGeometry = (lagnaSignIndex: number, cuspSignIndices: readonly number[]): FocalBhavaGeometry => ({
  kind: "cusps", cuspSignIndices: [lagnaSignIndex, ...cuspSignIndices.slice(1)] as unknown as TwelveCuspSigns,
});

/** Timed chart. Use the same zodiac for bodies, cusps and sunrise positions. */
export function getJaiminiChart(input: JaiminiChartInput) {
  const { houseSystem = HouseSystem.CAMPANUS, divisions = [1], counting = "odd-even",
    upapadaBase = "tenth", tenthSource = "cusp", trine = "ninth", d2 = DEFAULT_VARGA_VARIANTS.d2, d10 = DEFAULT_VARGA_VARIANTS.d10, d24 = DEFAULT_VARGA_VARIANTS.d24, d30 = DEFAULT_VARGA_VARIANTS.d30 } = input;
  if (!Object.values(HouseSystem).includes(houseSystem)) throw new RangeError("Invalid house system");
  if (tenthSource !== "cusp" && tenthSource !== "mc") throw new RangeError("Invalid tenth source");
  if (!divisions.length) throw new RangeError("At least one division is required");
  const variants = { d2, d10, d24, d30 };
  const { natal, timeLagnas, ephemerisUsage, ...yogada } = getYogadaChart(input);
  const { longitudes, ascendant, frame } = natal;
  const houses = calculateHousesAtJulianDay(natal.julianDayUt, input.latitude, input.longitude, houseSystem);
  const shift = frame === "tropical" ? 0 : houses.ascendant - ascendant;
  const midheavenLongitude = normalizeDegrees(houses.mc - shift);
  const lagnaSignIndex = getVarga(ascendant, 1).signIndex;
  // Swiss numbers cusps from 1. Whole signs start on a sign boundary in the selected zodiac.
  const cusps = houses.houses.slice(1, 13).map((lon, i) =>
    houseSystem === HouseSystem.WHOLE_SIGN && frame === "lahiri"
      ? ((lagnaSignIndex + i) % 12) * 30 : normalizeDegrees(lon - shift));
  const karakas = calculateCharaKarakas(GRAHAS.map(body => ({ body, degreeInSign: longitudes[body] % 30 })),
    { scheme: 7, degreeFrame: frame === "lahiri" ? "sidereal" : "tropical" });
  const karakamsha = getKarakamsha(karakas, longitudes);
  const { atmakaraka } = karakamsha;
  if (!isGraha(atmakaraka)) throw new Error("Invalid seven-planet ranking");
  const [a, b] = input.compare ?? [lagnaSignIndex, (lagnaSignIndex + 6) % 12];
  const timing = { birthJd: natal.julianDayUt, lagnaSign: lagnaSignIndex, longitudes };
  const periods = {
    depth: input.depth ?? 1, antarOrder: input.antarOrder, yearDays: input.yearDays,
    strongerOfTwo: (first: number, second: number) => compareFirstStrength(first, second, longitudes, input.strength).winner,
  };
  const padaOptions = { ...variants, upapadaBase, lagnaLongitude: ascendant, midheavenLongitude: tenthSource === "mc" ? midheavenLongitude : undefined };
  const vargas = [...new Set(divisions)].map(division => {
    const padas = getVargaPadas(longitudes, cusps, division, padaOptions);
    const shares = getJaiminiShares(longitudes, division, variants);
    const projected = {} as Record<Graha, number>;
    for (const { body, placement } of shares.rows) {
      if (isGraha(body)) projected[body] = placement.signIndex * 30 + placement.degree;
    }
    return {
      division, padas, shares,
      focalBhavas: getFocalBhavas(projected, { atmakaraka, geometry: focalGeometry(padas.lagnaSignIndex, padas.cuspSignIndices) }),
    };
  });
  const focalBhavas = getFocalBhavas(longitudes, {
    atmakaraka, geometry: focalGeometry(lagnaSignIndex, cusps.map(cusp => getVarga(cusp, 1).signIndex)),
  });
  return {
    natal: { ...natal, houseSystem, cusps, midheavenLongitude, lagnaSignIndex, date: input.date },
    method: { counting, upapadaBase, tenthSource, trine, ...variants },
    ephemerisUsage, karakas, karakamsha: { ...karakamsha, houses: housesFromKarakamsha(karakamsha, longitudes, counting) },
    vargas, timeLagnas, yogada,
    argala: Array.from({ length: 12 }, (_, sign) => getArgalaFromLongitudes(sign, longitudes, { trine, mercury: input.mercury, strengthTie: input.strengthTie, firstStrength: input.strength })),
    firstStrength: compareFirstStrength(a, b, longitudes, input.strength),
    // Primary rasi dasha; the lagna-started Chara stays alongside it.
    caranavamsa: getCaranavamsaDasha({
      navamsaLagnaSign: getVarga(ascendant, 9).signIndex, longitudes, birthJd: natal.julianDayUt, options: periods,
    }),
    chara: getCharaDasha({ ...timing, options: { ...input.chara, ...periods } }),
    drig: getDrigDasha({ ...timing, options: { ...input.drig, ...periods } }),
    kemadruma: getJaiminiKemadruma(longitudes, { lagnaSignIndex, atmakaraka, counting, mercury: input.mercury, dashaSignIndex: input.dashaSignIndex }),
    focalBhavas,
  };
}
