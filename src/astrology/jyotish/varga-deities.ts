import { ADITYA_BODIES, getAdityaForSign, type AdityaChartInput } from "./adityas";
import { getFrameLongitudes, getJyotishChart } from "./index";
import { getNakshatraProfile } from "./nakshatra-profiles";
import { getNavamsaDeity, NAVAMSA_DEITY_RULES } from "./navamsa-deities";
import { SIGN_LORDS } from "./relationships";
import tables from "./varga-deities.json";
import { getVarga, getVargaPortion, SUPPORTED_VARGAS, type VargaOptions } from "./vargas";

export const VARGA_DEITY_RULES = [...NAVAMSA_DEITY_RULES, "bphs"] as const;
export type VargaDeityRule = (typeof VARGA_DEITY_RULES)[number];
export interface VargaDeityOptions extends VargaOptions {
  rule?: VargaDeityRule;
}

interface DeityTable {
  source: string;
  confidence: string;
  names?: string[];
  even?: string[];
  reverseEven?: boolean;
  modalityOrder?: number[][];
  maleficParts?: number[];
}

export function getVargaDeity(longitude: number, division: number, options: VargaDeityOptions = {}) {
  const { rule, ...given } = options;
  // The trimsamsa deities belong to the five unequal portions, so those are read unless d30 is given.
  const variants = { ...given, d30: given.d30 ?? "parasari" } as const;
  if (rule !== undefined && !VARGA_DEITY_RULES.includes(rule)) throw new Error("Unsupported varga deity rule");
  const placement = getVargaPortion(longitude, division, variants);
  const natalSign = getVarga(longitude, 1).signIndex;
  const even = natalSign % 2 === 1;
  const table: DeityTable = division === 30 && rule === "bphs" ? tables["30-bphs"] : tables[placement.division];
  const names = (even ? table.even : undefined) ?? table.names;
  let index = placement.part - 1;
  if (names) {
    index %= names.length;
    if (even && table.reverseEven) index = names.length - 1 - index;
    if (table.modalityOrder) index = table.modalityOrder[natalSign % 3][index];
  }
  let deity: string | null;
  switch (placement.division) {
    case 1:
      deity = getAdityaForSign(natalSign).aditya.name;
      break;
    case 9:
      deity = getNavamsaDeity(longitude, rule === "bphs" ? "santhanam" : rule).deity;
      break;
    case 27:
      deity = getNakshatraProfile(index).taittiriya.deity.name;
      break;
    case 30:
      deity = variants.d30 === "equal" ? null : names![index];
      break;
    default:
      deity = names![index];
  }
  return {
    division: placement.division,
    part: placement.part,
    deity,
    lordSign: placement.sign,
    lord: SIGN_LORDS[placement.signIndex],
    source: table.source,
    confidence: deity === null || table.confidence === "verify" ? "verify" as const : "confirmed" as const,
    ...(table.maleficParts ? { nature: table.maleficParts.includes(index + 1) ? "malefic" : "benefic" } : {}),
  };
}

/** Deities and their sign lords for the lagna, classical planets and both nodes. */
export function getVargaDeityChart(
  birth: AdityaChartInput,
  options: VargaDeityOptions & { divisions?: readonly number[] } = {}
) {
  const { divisions = SUPPORTED_VARGAS, ...variants } = options;
  const frame = birth.frame ?? "tropical";
  const chart = getJyotishChart(birth);
  const longitudes = getFrameLongitudes(chart, frame);
  return {
    frame,
    vargas: divisions.map((division) => ({
      division,
      placements: Object.fromEntries(ADITYA_BODIES.map((body) => [body, getVargaDeity(longitudes[body], division, variants)])),
    })),
  };
}
