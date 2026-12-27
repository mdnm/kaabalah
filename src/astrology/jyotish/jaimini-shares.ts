import { GRAHAS, SIGN_LORDS, getCompoundRelationship, getDegreeDignity, type Graha, type CompoundRelationship, type SignDignity } from "./relationships";
import { DEFAULT_VARGA_VARIANTS, getVarga, isSupportedVarga, type VargaDivision, type VargaOptions } from "./vargas";

export type JaiminiDignity = SignDignity | CompoundRelationship;
export const JAIMINI_GOOD_POINTS: Readonly<Record<JaiminiDignity, number>> = Object.freeze({
  exalted: 60, mulatrikona: 45, own: 30, "great-friend": 22, friend: 15,
  neutral: 8, enemy: 4, "great-enemy": 2, debilitated: 0,
});

/** Potential of each kind. Apply only the side(s) relevant to the specific role. */
export function getDignityShares(dignity: JaiminiDignity, division: VargaDivision = 1) {
  if (!isSupportedVarga(division)) throw new RangeError("Unsupported division");
  const good = JAIMINI_GOOD_POINTS[dignity];
  if (typeof good !== "number") throw new RangeError("Unknown dignity");
  const scale = division === 1 ? 60 : 30;
  return { dignity, division, scale, good: good * scale / 60, bad: (60 - good) * scale / 60,
    goodShare: good / 60, badShare: (60 - good) / 60 };
}

/** Sign dignity in the selected division, temporary relationships always in D1. */
export function getJaiminiShares(
  longitudes: Readonly<Record<Graha | "rahu" | "ketu", number>>,
  division: VargaDivision = 1,
  options: VargaOptions = {},
) {
  const signs = Object.fromEntries(GRAHAS.map(g => [g, getVarga(longitudes[g], 1).signIndex]));
  const rows = ([...GRAHAS, "rahu", "ketu"] as const).map(body => {
    const placement = getVarga(longitudes[body], division, options);
    const via = body === "rahu" || body === "ketu" ? SIGN_LORDS[placement.signIndex] : body;
    const source = getVarga(longitudes[via], division, options);
    const lord = SIGN_LORDS[source.signIndex];
    const special = getDegreeDignity(via, source.signIndex * 30 + source.degree);
    const dignity = special ?? getCompoundRelationship(via, lord, signs);
    return { body, placement, via, source, lord, d1Sign: signs[via], d1LordSign: signs[lord], ...getDignityShares(dignity, division) };
  });
  return { division, rows, method: {
    relationship: "compound-d1", dignity: "degree", nodes: "division-sign-lord",
    d2: options.d2 ?? DEFAULT_VARGA_VARIANTS.d2, d10: options.d10 ?? DEFAULT_VARGA_VARIANTS.d10, d24: options.d24 ?? DEFAULT_VARGA_VARIANTS.d24, d30: options.d30 ?? DEFAULT_VARGA_VARIANTS.d30,
  } as const };
}
