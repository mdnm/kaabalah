/**
 * Neecha bhanga: the cancellation of a planet's debilitation, by the five rules of Phaladeepika
 * 7.26-30. Pure: takes the sign index of each graha (and of the lagna when the time is known).
 */

import { hasGrahaDrishti } from "./drishti";
import { getFrameLongitudes, type JyotishChart, type VargaFrame } from "./index";
import { EXALTATION, GRAHAS, SIGN_LORDS, type Graha } from "./relationships";

export type NeechaBhangaRuleId =
  | "debilitation-lord-or-exalted-planet-in-kendra"
  | "lords-mutually-in-kendra"
  | "aspected-by-sign-lord"
  | "debilitation-or-exaltation-lord-in-kendra"
  | "debilitated-planet-in-kendra";

/** The rules, their verses and the conventions used where the text leaves a choice. */
export const NEECHA_BHANGA_METHOD = Object.freeze({
  source: "Phaladeepika 7.26-30",
  rules: Object.freeze({
    "debilitation-lord-or-exalted-planet-in-kendra": "7.26: the lord of the debilitation sign, or the planet exalted in that sign, in a kendra from the lagna or the Moon.",
    "lords-mutually-in-kendra": "7.27: the lord of the debilitation sign and the lord of the planet's exaltation sign in kendras from each other.",
    "aspected-by-sign-lord": "7.28: the debilitated planet aspected by the lord of the sign it occupies; stronger when the planet is not in the 6th, 8th or 12th house.",
    "debilitation-or-exaltation-lord-in-kendra": "7.29: the lord of the debilitation sign, or the lord of the planet's exaltation sign, in a kendra from the lagna or the Moon.",
    "debilitated-planet-in-kendra": "7.30, in the reading that refers it to the debilitated planet itself: the planet in a kendra from the lagna or the Moon.",
  } satisfies Record<NeechaBhangaRuleId, string>),
  kendra: "Whole-sign houses 1, 4, 7 and 10 counted from the sign of the lagna or of the Moon (the lagna only when the birth time is known).",
  aspect: "Whole-sign graha drishti: the 7th for every planet, with Mars also on the 4th and 8th, Jupiter on the 5th and 9th, Saturn on the 3rd and 10th. A conjunction is not an aspect.",
  moon: "When the Moon itself is the debilitated planet, the Moon is not used as a reference for rule 7.30 (it would hold trivially).",
});

export type NeechaBhangaReference = "lagna" | "moon";

export interface NeechaBhangaRule {
  id: NeechaBhangaRuleId;
  verse: string;
  holds: boolean;
  /** False when the rule needs a reference point (lagna or Moon) and none is known: `holds` is then false. */
  evaluated: boolean;
  /** What made it hold: the planet and, for the kendra rules, the reference counted from. */
  by: { planet: Graha; from?: NeechaBhangaReference | Graha }[];
}

export interface NeechaBhangaEntry {
  planet: Graha;
  signIndex: number;
  debilitationLord: Graha;
  exaltationLord: Graha;
  /** The planet exalted in the debilitation sign (none for the Moon's Scorpio). */
  exaltedInSign: Graha | null;
  /** Whole-sign house from the lagna (null without the lagna). */
  houseFromLagna: number | null;
  rules: NeechaBhangaRule[];
  /** At least one rule holds. */
  cancelled: boolean;
  /** Rule 7.28 holds and the planet is not in the 6th, 8th or 12th from the lagna (null without the lagna). */
  aspectInGoodHouse: boolean | null;
}

export interface NeechaBhangaResult {
  /** Only the debilitated planets. */
  entries: NeechaBhangaEntry[];
  references: NeechaBhangaReference[];
  method: typeof NEECHA_BHANGA_METHOD;
}

const house = (from: number, to: number) => ((((to - from) % 12) + 12) % 12) + 1;
const isKendra = (from: number, to: number) => [1, 4, 7, 10].includes(house(from, to));
const SEVERAL = (ids: (Graha | null)[]) => [...new Set(ids.filter((x): x is Graha => x !== null))];

/**
 * Which neecha bhanga rules hold for each debilitated planet.
 *
 * ```ts
 * // Sun debilitated in Libra, Venus (its lord) in Capricorn, lagna Aries: Venus is in the 10th.
 * evaluateNeechaBhanga({ sun: 6, moon: 2, mars: 1, mercury: 5, jupiter: 8, venus: 9, saturn: 11, lagna: 0 });
 * ```
 */
export function evaluateNeechaBhanga(
  signs: Record<Exclude<Graha, "moon">, number> & { moon?: number | null; lagna?: number | null }
): NeechaBhangaResult {
  const lagna = signs.lagna ?? null;
  const moon = signs.moon ?? null;
  const references: NeechaBhangaReference[] = [...(lagna === null ? [] : ["lagna" as const]), ...(moon === null ? [] : ["moon" as const])];
  const refSign = (r: NeechaBhangaReference) => (r === "lagna" ? (lagna as number) : (moon as number));
  const signOf = (g: Graha) => (g === "moon" ? moon : signs[g]);
  const entries: NeechaBhangaEntry[] = [];
  for (const planet of GRAHAS) {
    const signIndex = signOf(planet);
    if (signIndex === null || signIndex !== (EXALTATION[planet].signIndex + 6) % 12) continue;
    const debilitationLord = SIGN_LORDS[signIndex];
    const exaltationLord = SIGN_LORDS[EXALTATION[planet].signIndex];
    const exaltedInSign = GRAHAS.find((g) => EXALTATION[g].signIndex === signIndex) ?? null;
    const inKendra = (candidates: Graha[], refs: NeechaBhangaReference[]) =>
      candidates.flatMap((g) => {
        const at = signOf(g);
        return at === null ? [] : refs.filter((r) => isKendra(refSign(r), at)).map((r) => ({ planet: g, from: r }));
      });
    const rule = (id: NeechaBhangaRuleId, by: NeechaBhangaRule["by"], evaluated = true): NeechaBhangaRule => ({
      id,
      verse: NEECHA_BHANGA_METHOD.rules[id].split(":")[0],
      holds: evaluated && by.length > 0,
      evaluated,
      by,
    });
    const debLordSign = signOf(debilitationLord);
    const exaltLordSign = signOf(exaltationLord);
    const r30Refs = planet === "moon" ? references.filter((r) => r !== "moon") : references;
    const rules = [
      rule("debilitation-lord-or-exalted-planet-in-kendra", inKendra(SEVERAL([debilitationLord, exaltedInSign]), references), references.length > 0),
      rule(
        "lords-mutually-in-kendra",
        debLordSign !== null && exaltLordSign !== null && isKendra(debLordSign, exaltLordSign) ? [{ planet: debilitationLord, from: exaltationLord }] : [],
        debLordSign !== null && exaltLordSign !== null
      ),
      rule("aspected-by-sign-lord", debLordSign !== null && hasGrahaDrishti(debilitationLord, debLordSign, signIndex) ? [{ planet: debilitationLord }] : [], debLordSign !== null),
      rule("debilitation-or-exaltation-lord-in-kendra", inKendra(SEVERAL([debilitationLord, exaltationLord]), references), references.length > 0),
      rule("debilitated-planet-in-kendra", inKendra([planet], r30Refs), r30Refs.length > 0),
    ];
    const r28 = rules[2].holds;
    const houseFromLagna = lagna === null ? null : house(lagna, signIndex);
    entries.push({
      planet,
      signIndex,
      debilitationLord,
      exaltationLord,
      exaltedInSign,
      houseFromLagna,
      rules,
      cancelled: rules.some((r) => r.holds),
      aspectInGoodHouse: houseFromLagna === null ? null : r28 && ![6, 8, 12].includes(houseFromLagna),
    });
  }
  return { entries, references, method: NEECHA_BHANGA_METHOD };
}

/**
 * Neecha bhanga for a computed chart, on the signs of one frame (tropical by default, matching the
 * tropical rasis of the Dhruva convention; "lahiri" for sidereal signs). An untimed chart has no
 * Moon or lagna, so only rules 7.27 and 7.28 are evaluated (the others report `evaluated: false`).
 */
export function getNeechaBhanga(chart: JyotishChart, { frame = "tropical" }: { frame?: VargaFrame } = {}): NeechaBhangaResult & { frame: VargaFrame } {
  const lons = getFrameLongitudes(chart, frame) as Partial<Record<Graha | "lagna", number>>;
  const sign = (lon: number | undefined) => (lon === undefined ? null : Math.floor((((lon % 360) + 360) % 360) / 30));
  const signs = Object.fromEntries(GRAHAS.map((g) => [g, sign(lons[g])])) as Record<Exclude<Graha, "moon">, number>;
  return { ...evaluateNeechaBhanga({ ...signs, moon: sign(lons.moon), lagna: sign(lons.lagna) }), frame };
}
