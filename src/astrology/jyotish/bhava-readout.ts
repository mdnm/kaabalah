/**
 * Bhava readout (pure): which grahas reach each bhava cusp, and what they are able to do there in
 * any varga. The connection is astronomical, so it is read once in the rasi: the bodies in the
 * cusp's sign with their distance from it, and the exact aspects in virupas. Each varga then gives
 * the sign, house and dignity of every body and the lord of every cusp. Houses can be counted from
 * any bhava cusp, to read the chart for the person or matter that bhava stands for.
 * Facts and ids only, no verdict.
 */

import { READOUT_BODIES, type ReadoutBody } from "./dasha-lord";
import { getSputaDrishti } from "./drishti";
import { normalizeDegrees } from "./frames";
import { TROPICAL_SIGNS, type NakshatraPlacement, type SignName, type VimshottariLord } from "./nakshatra";
import { getVargaBhavas } from "./node-readout";
import {
  GRAHAS,
  SIGN_LORDS,
  getDignity,
  getDignityValue,
  isNaturalBenefic,
  type Dignity,
  type DignityEffect,
  type Graha,
  type MercuryRule,
} from "./relationships";
import { getVarga, isSupportedVarga, type VargaDivision, type VargaOptions } from "./vargas";

export const BHAVA_READOUT_METHOD = Object.freeze({
  connections:
    "Read once in the rasi and valid in every varga, since a varga divides the same positions and does not move them. `joined`: the bodies in the cusp's rasi sign, nearest first, with `separation` in degrees (the closer, the stronger; no threshold). `aspects`: the exact graha drishti onto the cusp degree, 0 to 60 virupas, strongest first; Rahu and Ketu cast none.",
  vargas:
    "Each varga gives the sign and dignity of every body, the sign of every cusp and the lord of that sign. Dignity is by degree for the Moon and Mercury, otherwise the compound relationship to the sign lord, its temporary part always from the rasi. `effect` and `value` follow `DIGNITY_VALUE_METHOD`. Rahu and Ketu have no dignity: they take their sign lord's in that varga (`dignityVia`).",
  nature: "Gentle or cruel from the rasi for every varga: the Moon by its phase, Mercury by its company there. It says how the matter is experienced, not whether it goes well.",
  houses:
    "Whole-sign houses counted from the sign that the cusp of `from` has in the varga: 1 (the lagna) for the native, another bhava for the person or matter it stands for.",
  keyBhavas: "The bhavas that matter most in the varga (`getVargaBhavas`), the primary one before the varga's own lagna. They are bhavas counted from the lagna.",
});

export interface BhavaReadoutFacts {
  /** Rasi longitudes of the seven grahas, Rahu and Ketu, in one sign frame. */
  longitudes: Readonly<Record<ReadoutBody, number>>;
  /** The twelve bhava cusps in the same frame, the lagna first. */
  cuspLongitudes: readonly number[];
  /** Nakshatra of each cusp, in the chart's nakshatra frame. Omit to leave `nakshatra` out. */
  cuspNakshatras?: readonly NakshatraPlacement[];
}

export interface BhavaReadoutOptions extends VargaOptions {
  /** Vargas to read. Default the rasi only. */
  divisions?: readonly number[];
  /** The bhava whose cusp is taken as the 1st house. Default 1. */
  from?: number;
  /** How Mercury's nature is read. Default "majority". */
  mercury?: MercuryRule;
}

export interface BhavaConnection {
  bhava: number;
  longitude: number;
  signIndex: number;
  sign: SignName;
  joined: { body: ReadoutBody; separation: number }[];
  aspects: { body: Graha; virupas: number }[];
  /** The cusp's nakshatra and its lord. */
  nakshatra?: { index: number; id: string; name: string; pada: number; lord: VimshottariLord };
}

export interface BhavaReadoutBody {
  signIndex: number;
  sign: SignName;
  degree: number;
  /** Whole-sign house from the `from` cusp. */
  house: number;
  /** Houses it rules from the `from` cusp; none for the nodes. */
  rules: number[];
  dignity: Dignity;
  /** For Rahu and Ketu: the sign lord whose dignity they take. */
  dignityVia: Graha | null;
  effect: DignityEffect;
  value: number;
}

export interface BhavaReadoutCusp {
  bhava: number;
  signIndex: number;
  sign: SignName;
  degree: number;
  house: number;
  /** Lord of the cusp's sign in this varga; its condition is in `bodies`. */
  lord: Graha;
}

export interface BhavaReadoutVarga {
  division: VargaDivision;
  keyBhavas: ReturnType<typeof getVargaBhavas>;
  bodies: Record<ReadoutBody, BhavaReadoutBody>;
  bhavas: BhavaReadoutCusp[];
}

export interface BhavaReadout {
  from: number;
  natures: Record<ReadoutBody, "gentle" | "cruel">;
  connections: BhavaConnection[];
  vargas: BhavaReadoutVarga[];
  method: typeof BHAVA_READOUT_METHOD;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;

export function readBhavas(facts: BhavaReadoutFacts, options: BhavaReadoutOptions = {}): BhavaReadout {
  const { divisions = [1], from = 1, mercury, ...variants } = options;
  if (!Number.isInteger(from) || from < 1 || from > 12) throw new Error(`from must be a bhava 1..12, got ${from}`);
  if (facts.cuspLongitudes.length !== 12) throw new Error("Twelve bhava cusps are needed");
  for (const body of READOUT_BODIES) if (!Number.isFinite(facts.longitudes[body])) throw new Error(`Missing longitude for ${body}`);
  const lon = Object.fromEntries(READOUT_BODIES.map((b) => [b, normalizeDegrees(facts.longitudes[b])])) as Record<ReadoutBody, number>;
  const cusps = facts.cuspLongitudes.map((c) => {
    if (!Number.isFinite(c)) throw new Error("Cusp longitudes must be finite");
    return normalizeDegrees(c);
  });
  const rasi = Object.fromEntries(READOUT_BODIES.map((b) => [b, getVarga(lon[b], 1).signIndex])) as Record<ReadoutBody, number>;

  const connections = cusps.map((cusp, i): BhavaConnection => {
    const { signIndex, sign } = getVarga(cusp, 1);
    const nak = facts.cuspNakshatras?.[i];
    return {
      bhava: i + 1,
      longitude: cusp,
      signIndex,
      sign,
      joined: READOUT_BODIES.filter((b) => rasi[b] === signIndex)
        .map((body) => ({ body, separation: Math.abs(lon[body] - cusp) }))
        .sort((a, b) => a.separation - b.separation),
      aspects: GRAHAS.map((body) => ({ body, virupas: getSputaDrishti(lon[body], cusp, body).value }))
        .filter((a) => a.virupas > 0)
        .sort((a, b) => b.virupas - a.virupas),
      ...(nak ? { nakshatra: { index: nak.nakshatraIndex, id: nak.nakshatraId, name: nak.nakshatra, pada: nak.pada, lord: nak.lord } } : {}),
    };
  });

  const vargas = divisions.map((division): BhavaReadoutVarga => {
    if (!isSupportedVarga(division)) throw new Error(`Unsupported varga D${division}`);
    const placed = Object.fromEntries(READOUT_BODIES.map((b) => [b, getVarga(lon[b], division, variants)])) as Record<ReadoutBody, ReturnType<typeof getVarga>>;
    const cuspPlaces = cusps.map((c) => getVarga(c, division, variants));
    const first = cuspPlaces[from - 1].signIndex;
    const houseOf = (signIndex: number) => mod12(signIndex - first) + 1;
    const bodies = Object.fromEntries(
      READOUT_BODIES.map((body): [ReadoutBody, BhavaReadoutBody] => {
        const { signIndex, sign, degree } = placed[body];
        const via = body === "rahu" || body === "ketu" ? SIGN_LORDS[signIndex] : null;
        const source = via ?? (body as Graha);
        const dignity = getDignity(source, placed[source].signIndex * 30 + placed[source].degree, rasi);
        const rules = via ? [] : SIGN_LORDS.flatMap((l, s) => (l === body ? [houseOf(s)] : [])).sort((a, b) => a - b);
        return [body, { signIndex, sign, degree, house: houseOf(signIndex), rules, dignity, dignityVia: via, ...getDignityValue(dignity, division) }];
      })
    ) as Record<ReadoutBody, BhavaReadoutBody>;
    return {
      division,
      keyBhavas: getVargaBhavas(division),
      bodies,
      bhavas: cuspPlaces.map(({ signIndex, sign, degree }, i) => ({ bhava: i + 1, signIndex, sign, degree, house: houseOf(signIndex), lord: SIGN_LORDS[signIndex] })),
    };
  });

  const natures = Object.fromEntries(
    READOUT_BODIES.map((b) => [b, isNaturalBenefic(b, { longitudes: lon, mercury }) ? "gentle" : "cruel"])
  ) as Record<ReadoutBody, "gentle" | "cruel">;
  return { from, natures, connections, vargas, method: BHAVA_READOUT_METHOD };
}
