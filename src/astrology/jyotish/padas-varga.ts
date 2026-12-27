import { getArudhaPadas, getRasiPadas, getUpapada, PADAS_METHOD, type UpapadaBase } from "./padas";
import { GRAHAS, type Graha } from "./relationships";
import { DEFAULT_VARGA_VARIANTS, getVarga, type VargaDivision, type VargaOptions } from "./vargas";

type PadaBody = Graha | "rahu" | "ketu";
const PADA_BODIES = [...GRAHAS, "rahu", "ketu"] as const;

export const VARGA_PADAS_METHOD = Object.freeze({
  ...PADAS_METHOD,
  placement: "By convention, project each supplied natal cusp and body longitude independently into the selected division in the caller's zodiac frame. Use the resulting cusp signs and the placements of their rulers in that division.",
  lagna: "Project the supplied natal ascendant independently when given. Otherwise use the projected first cusp as the lagna.",
});

export interface VargaPadasOptions extends VargaOptions {
  /** Default "tenth". The alternate bases count from the projected lagna. */
  upapadaBase?: UpapadaBase;
  /** Natal ascendant in degrees, in the same frame as the cusps. Defaults to cusp one. */
  lagnaLongitude?: number;
  /** Optional MC for the tenth-base Upapada only. Leaves the cusp padas unchanged. */
  midheavenLongitude?: number;
}

/**
 * Calculate sign padas, cusp padas and Upapada in one division. Supply the actual
 * natal cusp longitudes in house order in the same frame as the planetary
 * longitudes. Supply lagnaLongitude when the ascendant differs from cusp one.
 */
export function getVargaPadas(
  longitudes: Readonly<Record<Graha | "rahu" | "ketu", number>>,
  cuspLongitudes: readonly number[],
  division: VargaDivision = 1,
  options: VargaPadasOptions = {},
) {
  if (!Array.isArray(cuspLongitudes) || cuspLongitudes.length !== 12) {
    throw new Error("cuspLongitudes must contain exactly 12 longitudes");
  }
  const { upapadaBase = "tenth", lagnaLongitude, midheavenLongitude, ...variants } = options;
  const place = (longitude: number, label: string) => {
    if (!Number.isFinite(longitude)) throw new Error(`${label} must be finite`);
    return getVarga(longitude, division, variants).signIndex;
  };
  const cuspSignIndices = Array.from(cuspLongitudes, (longitude, index) =>
    place(longitude, `cuspLongitudes[${index}]`),
  );
  const bodySignIndices = {} as Record<PadaBody, number>;
  for (const body of PADA_BODIES) {
    bodySignIndices[body] = place(longitudes[body], `longitudes.${body}`);
  }
  const lagnaSignIndex = lagnaLongitude === undefined
    ? cuspSignIndices[0]!
    : place(lagnaLongitude, "lagnaLongitude");
  const tenthCuspSignIndex = cuspSignIndices[9]!;
  const mc = midheavenLongitude === undefined ? undefined : place(midheavenLongitude, "midheavenLongitude");
  return {
    tenthSource: mc === undefined ? "cusp" as const : "mc" as const,
    midheavenSignIndex: mc,
    division,
    vargaOptions: {
      d2: variants.d2 ?? DEFAULT_VARGA_VARIANTS.d2,
      d10: variants.d10 ?? DEFAULT_VARGA_VARIANTS.d10,
      d24: variants.d24 ?? DEFAULT_VARGA_VARIANTS.d24,
      d30: variants.d30 ?? DEFAULT_VARGA_VARIANTS.d30,
    },
    lagnaSource: lagnaLongitude === undefined ? "first-cusp" as const : "ascendant-longitude" as const,
    lagnaSignIndex,
    tenthCuspSignIndex,
    cuspSignIndices,
    bodySignIndices,
    rasiPadas: getRasiPadas(bodySignIndices),
    cuspPadas: getArudhaPadas(cuspSignIndices, bodySignIndices),
    upapada: getUpapada(
      bodySignIndices,
      upapadaBase === "tenth"
        ? { base: upapadaBase, tenthCuspSignIndex: mc ?? tenthCuspSignIndex }
        : { base: upapadaBase, lagnaSignIndex },
    ),
    method: VARGA_PADAS_METHOD,
  };
}
