import { normalizeDegrees } from "./frames";
import { GRAHAS, SIGN_LORDS, isDebilitationSign, isExaltationSign, isOwnSign, type Graha } from "./relationships";
import { getHaddaLord, getTajikaDrekkanaLord, getTajikaFriendship } from "./tajika";
import { getVarga } from "./vargas";

export const TAJIKA_DEEPTAMSAS: Readonly<Record<Graha, number>> = Object.freeze({
  sun: 15, moon: 12, mars: 8, mercury: 7, jupiter: 9, venus: 7, saturn: 9,
});
export const TAJIKA_SPEED_ORDER = ["moon", "mercury", "venus", "sun", "mars", "jupiter", "saturn"] as const;

export const TAJIKA_YOGA_IDS = [
  "ikkavala", "induvara", "itthasala", "isharapha", "nakta", "yamaya", "manahoo", "kamboola",
  "gairi-kamboola", "khallasara", "radda", "duhphali-kuttha", "dutthottha-davira", "tambira", "kuttha", "durupha",
] as const;
export type TajikaYogaId = (typeof TAJIKA_YOGA_IDS)[number];

export const TAJIKA_YOGA_METHOD = Object.freeze({
  houses: "Whole signs from lagna, with the supplied house lords overriding the traditional sign lords.",
  aspects: "Only conjunction and the 3rd, 4th, 5th, 7th, 9th, 10th and 11th signs qualify, with an inclusive mean of the two deeptamsas for contact unless a rule gives a single planet's orb.",
  motion: "The sign of the degree difference times the signed relative daily motion gives application or separation, with magnitude ranking the swifter planet and the traditional order breaking speed ties.",
  perfection: "Future contacts use constant signed speeds only up to the next sign boundaries of both planets, so they are geometric projections rather than ephemeris event predictions.",
  boundary: "Purna includes exactness and applications up to one degree rather than using a narrower seconds-of-arc threshold or classifying separating contacts as Purna.",
  voidMoon: "A void Moon has no present application or exact contact within its current sign, with the last degree starting at 29 degrees.",
  ingress: "Only direct ingress is projected, allowing a future application after ingress for Gairi-Kamboola and requiring an in-orb conjunction at ingress for Tambira.",
  affliction: "Combustion uses the Sun's 15 degree orb, and the Mars and Saturn attacks use inimical positional aspects.",
  lunarWeakness: "The Libra and Scorpio lunar conditions use sign halves, and the bright fortnight ends at opposition.",
  dignity: "Domicile or exaltation is Uttam, own Hadda, Tajika drekkana or navamsa is Madhyam, and fall or a positional enemy dispositor is Adham, with domicile and exaltation first, then fall, then divisional dignity.",
  kamboolaGrading: "Report individual grades for the Moon and both lords, including undignified and mixed cases.",
  rules: Object.freeze({
    ikkavala: "All seven planets occupy angles or succedents, including a mixture of the two.",
    induvara: "All seven planets occupy cadent houses.",
    itthasala: "An applying eligible aspect or exact contact is Purna up to one degree, Vartamana within the orb beyond one degree, or Bhavishyata outside it when perfection precedes either sign exit.",
    isharapha: "An eligible aspect separating by at least one degree is Isharapha, with its present or distant status determined by the orb.",
    nakta: "A planet swifter than both unconnected lords separates from one and applies to the other within both orbs and lies between their degrees within their signs.",
    yamaya: "A planet slower than both mutually unaspected lords receives both sign aspects within its own orb and lies between their degrees within their signs.",
    manahoo: "Mars or Saturn interferes with a present application by inimical aspect to the swifter lord or by aspect from the relevant house, within the malefic's own orb.",
    kamboola: "The two lords form present Itthasala and the Moon, distinct from both, forms present Itthasala with one or both.",
    "gairi-kamboola": "The two lords form present Itthasala while the void Moon in the last degree enters the next sign and makes an application there, with the recipient's domicile or exaltation assessed at ingress.",
    khallasara: "The two lords form present Itthasala while the Moon has no present application with either lord or any other planet.",
    radda: "A present Itthasala with a retrograde, combust, fallen or inimically disposed lord is cancelled, with the cadent and angular variants retaining their direction.",
    "duhphali-kuttha": "In a present Itthasala the slower lord has dignity and the swifter lacks it, with the swifter lord's afflictions reported.",
    "dutthottha-davira": "Two weak lords form present Itthasala and at least one also forms present Itthasala with a third planet in dignity.",
    tambira: "The lords lack Itthasala and their swifter member in the last degree applies to another planet occupying the next sign after ingress.",
    kuttha: "The positional form occurs when an ascendant planet receives an in-orb aspect from a planet in its domicile or exaltation in an angle or succedent.",
    durupha: "Report computable conditions of weakness individually, preserving the distinction between weakness and absence of strength.",
  } satisfies Record<TajikaYogaId, string>),
});

export interface TajikaYogaChart {
  longitudes: Readonly<Record<Graha, number>>;
  speeds: Readonly<Record<Graha, number>>;
  lagna: number;
}
export interface TajikaYogaOptions {
  lagnaLord?: Graha;
  /** Overrides by house number, with house 1 used only if lagnaLord is absent. */
  houseLords?: Readonly<Partial<Record<number, Graha>>>;
}

const ASPECTS = [
  "conjunction", null, "sextile", "square", "trine", null, "opposition",
  null, "trine", "square", "sextile", null,
] as const;
const EPS = 1e-9;
const sign = (lon: number) => Math.floor(normalizeDegrees(lon) / 30);
const degree = (lon: number) => normalizeDegrees(lon) % 30;
const from = (a: number, b: number) => (a - b + 12) % 12;
const distance = (a: number, b: number) => Math.abs(normalizeDegrees(a - b + 180) - 180);

function fasterThan(a: Graha, b: Graha, chart: TajikaYogaChart): boolean {
  const delta = Math.abs(chart.speeds[a]) - Math.abs(chart.speeds[b]);
  return delta !== 0 ? delta > 0 : TAJIKA_SPEED_ORDER.indexOf(a) < TAJIKA_SPEED_ORDER.indexOf(b);
}

export function getTajikaAspectRelation(a: Graha, b: Graha, chart: TajikaYogaChart) {
  if (a === b) throw new RangeError("A Tajika aspect requires two different planets");
  const aLon = chart.longitudes[a];
  const bLon = chart.longitudes[b];
  const aSign = sign(aLon);
  const bSign = sign(bLon);
  const signDistance = from(bSign, aSign);
  const aspect = ASPECTS[signDistance];
  const residual = degree(bLon) - degree(aLon);
  const relativeSpeed = chart.speeds[b] - chart.speeds[a];
  const orb = Math.abs(residual);
  const meanDeeptamsa = (TAJIKA_DEEPTAMSAS[a] + TAJIKA_DEEPTAMSAS[b]) / 2;
  const phase = !aspect ? "none" : orb <= EPS ? "exact" : relativeSpeed === 0 ? "stationary"
    : residual * relativeSpeed < 0 ? "applying" : "separating";
  const faster = fasterThan(a, b, chart) ? a : b;
  return {
    a, b, aspect, phase, orb, meanDeeptamsa, withinOrb: aspect !== null && orb <= meanDeeptamsa + EPS,
    friendship: getTajikaFriendship(aSign, bSign), faster, slower: faster === a ? b : a,
  } as const;
}

type AspectRelation = ReturnType<typeof getTajikaAspectRelation>;
type ItthasalaKind = "purna" | "vartamana" | "bhavishyata";
type Dignity = "uttam" | "madhyam" | "adham" | "undignified";
export interface TajikaYoga {
  id: TajikaYogaId;
  ruleId: string;
  kind: string;
  planets: Graha[];
  houses?: number[];
  grades?: Partial<Record<Graha, Dignity>>;
}
export interface TajikaYogaResult {
  yogas: TajikaYoga[];
  notEvaluated: { id: TajikaYogaId; ruleId: string; reason: string }[];
  method: typeof TAJIKA_YOGA_METHOD;
}

function timeToExit(lon: number, speed: number): number {
  return speed > 0 ? (30 - degree(lon)) / speed : speed < 0 ? degree(lon) / -speed : Infinity;
}

function itthasala(chart: TajikaYogaChart, rel: AspectRelation): ItthasalaKind | undefined {
  if (rel.phase === "exact") return "purna";
  if (rel.phase !== "applying") return;
  const { a, b } = rel;
  const time = rel.orb / Math.abs(chart.speeds[a] - chart.speeds[b]);
  if (time >= Math.min(timeToExit(chart.longitudes[a], chart.speeds[a]), timeToExit(chart.longitudes[b], chart.speeds[b]))) return;
  if (rel.orb <= 1 + EPS) return "purna";
  return rel.withinOrb ? "vartamana" : "bhavishyata";
}

function present(chart: TajikaYogaChart, rel: AspectRelation): boolean {
  const kind = itthasala(chart, rel);
  return kind === "purna" || kind === "vartamana";
}

function hasSignDignity(g: Graha, s: number): boolean {
  return isOwnSign(g, s) || isExaltationSign(g, s);
}

function dignity(g: Graha, chart: TajikaYogaChart): Dignity {
  const lon = chart.longitudes[g];
  const s = sign(lon);
  if (hasSignDignity(g, s)) return "uttam";
  if (isDebilitationSign(g, s)) return "adham";
  if (getHaddaLord(lon) === g || getTajikaDrekkanaLord(lon) === g || SIGN_LORDS[getVarga(lon, 9).signIndex] === g) return "madhyam";
  const lord = SIGN_LORDS[s];
  return getTajikaFriendship(s, sign(chart.longitudes[lord])).relation === "enemy" ? "adham" : "undignified";
}

function inDignity(grade: Dignity): boolean {
  return grade === "uttam" || grade === "madhyam";
}

function projectsAtIngress(g: Graha, other: Graha, chart: TajikaYogaChart, conjunctionOnly: boolean): boolean {
  const lon = chart.longitudes[g];
  const speed = chart.speeds[g];
  if (degree(lon) < 29 || speed <= 0) return false;
  const time = timeToExit(lon, speed);
  const otherLon = chart.longitudes[other];
  if (time >= timeToExit(otherLon, chart.speeds[other])) return false;
  const projected = {
    ...chart, longitudes: { ...chart.longitudes, [g]: ((sign(lon) + 1) % 12) * 30, [other]: otherLon + time * chart.speeds[other] },
  };
  const contact = getTajikaAspectRelation(g, other, projected);
  return (!conjunctionOnly || contact.aspect === "conjunction") &&
    (conjunctionOnly ? present(projected, contact) : itthasala(projected, contact) !== undefined);
}

export function getTajikaYogas(chart: TajikaYogaChart, options: TajikaYogaOptions = {}): TajikaYogaResult {
  if (!Number.isFinite(chart.lagna) || GRAHAS.some(g => !Number.isFinite(chart.longitudes[g]) || !Number.isFinite(chart.speeds[g]))) {
    throw new RangeError("Tajika yogas require finite longitudes, speeds and lagna");
  }
  const yogas: TajikaYoga[] = [];
  const add = (id: TajikaYogaId, kind: string, planets: Graha[], extra: Pick<TajikaYoga, "houses" | "grades"> = {}) =>
    yogas.push({ id, ruleId: `${id}.${kind}`, kind, planets, ...extra });
  const signs = Object.fromEntries(GRAHAS.map(g => [g, sign(chart.longitudes[g])])) as Record<Graha, number>;
  const lagnaSign = sign(chart.lagna);
  const houses = Object.fromEntries(GRAHAS.map(g => [g, from(signs[g], lagnaSign) + 1])) as Record<Graha, number>;
  const relation = (a: Graha, b: Graha) => getTajikaAspectRelation(a, b, chart);
  const joins = (a: Graha, b: Graha) => a !== b && present(chart, relation(a, b));
  const grades = Object.fromEntries(GRAHAS.map(g => [g, dignity(g, chart)])) as Record<Graha, Dignity>;
  const combust = (g: Graha) => g !== "sun" && distance(chart.longitudes[g], chart.longitudes.sun) <= TAJIKA_DEEPTAMSAS.sun;
  const weak = (g: Graha) => grades[g] === "adham" || chart.speeds[g] < 0 || combust(g);
  const malefics = ["mars", "saturn"] as const;
  const isAngle = (g: Graha) => houses[g] % 3 === 1;
  const isCadent = (g: Graha) => houses[g] % 3 === 0;

  if (GRAHAS.every(g => !isCadent(g))) add("ikkavala", "positional", [...GRAHAS]);
  if (GRAHAS.every(isCadent)) add("induvara", "positional", [...GRAHAS]);

  for (const [i, a] of GRAHAS.entries()) {
    for (const b of GRAHAS.slice(i + 1)) {
      const rel = relation(a, b);
      const kind = itthasala(chart, rel);
      if (kind) add("itthasala", kind, [rel.faster, rel.slower]);
      if (rel.phase === "separating" && rel.orb + EPS >= 1) {
        add("isharapha", rel.withinOrb ? "present" : "distant", [rel.faster, rel.slower]);
      }
    }
  }

  const lagnaLord = options.lagnaLord ?? options.houseLords?.[1] ?? SIGN_LORDS[lagnaSign];
  const houseGroups = new Map<Graha, number[]>();
  for (let h = 2; h <= 12; h++) {
    const lord = options.houseLords?.[h] ?? SIGN_LORDS[(lagnaSign + h - 1) % 12];
    if (lord !== lagnaLord) houseGroups.set(lord, [...(houseGroups.get(lord) ?? []), h]);
  }
  const moonVoid = GRAHAS.every(g => !joins("moon", g));
  for (const [lord, ruledHouses] of houseGroups) {
    const rel = relation(lagnaLord, lord);
    const { faster, slower } = rel;
    const pair = [lagnaLord, lord];
    const meta = { houses: ruledHouses };
    const third = GRAHAS.filter(g => !pair.includes(g));
    for (const g of third) {
      const left = relation(g, faster);
      const right = relation(g, slower);
      if ((degree(chart.longitudes[g]) - degree(chart.longitudes[faster])) *
          (degree(chart.longitudes[g]) - degree(chart.longitudes[slower])) >= 0) continue;
      if (!rel.withinOrb && fasterThan(g, faster, chart) && left.withinOrb && right.withinOrb &&
          ((left.phase === "separating" && right.phase === "applying") ||
           (right.phase === "separating" && left.phase === "applying"))) {
        add("nakta", "translation", [...pair, g], meta);
      }
      if (!rel.aspect && fasterThan(slower, g, chart) && left.aspect && right.aspect &&
          Math.max(left.orb, right.orb) <= TAJIKA_DEEPTAMSAS[g] + EPS) {
        add("yamaya", "collection", [...pair, g], meta);
      }
    }
    if (!present(chart, rel)) {
      if (!itthasala(chart, rel)) {
        for (const g of third) {
          if (projectsAtIngress(faster, g, chart, true)) add("tambira", "next-sign", [faster, slower, g], meta);
        }
      }
      continue;
    }
    for (const g of malefics) {
      if (!third.includes(g)) continue;
      const attack = relation(g, faster);
      if (attack.friendship.relation === "enemy" && attack.orb <= TAJIKA_DEEPTAMSAS[g] + EPS) {
        add("manahoo", "interference", [...pair, g], meta);
      } else if (ruledHouses.includes(houses[g]) && pair.some(l => {
        const contact = relation(g, l);
        return contact.aspect !== null && contact.orb <= TAJIKA_DEEPTAMSAS[g] + EPS;
      })) {
        add("manahoo", "interference-from-topic-house", [...pair, g], { houses: [houses[g]] });
      }
    }
    if (third.includes("moon")) {
      const lunarContacts = pair.filter(g => joins("moon", g));
      if (lunarContacts.length) {
        add("kamboola", lunarContacts.length === 2 ? "both-lords" : "one-lord", [...pair, "moon"], {
          ...meta, grades: { [lagnaLord]: grades[lagnaLord], [lord]: grades[lord], moon: grades.moon },
        });
      } else if (moonVoid) {
        const nextContacts = GRAHAS.filter(g => g !== "moon" && projectsAtIngress("moon", g, chart, false));
        for (const g of nextContacts) {
          const nextSign = (signs.moon + 1) % 12;
          add("gairi-kamboola", hasSignDignity(g, nextSign) ? "dignified-ingress" : "undignified-ingress",
            [...new Set([...pair, "moon" as const, g])], meta);
        }
        if (!nextContacts.length) add("khallasara", "void-moon", [...pair, "moon"], meta);
      }
    }
    if (weak(faster) || weak(slower)) {
      const kind = isCadent(faster) && isAngle(slower) ? "cadent-to-angle"
        : isAngle(faster) && isCadent(slower) ? "angle-to-cadent" : "weak-lord";
      add("radda", kind, [faster, slower], meta);
    }
    if (inDignity(grades[slower]) && !inDignity(grades[faster])) {
      add("duhphali-kuttha", weak(faster) ? "afflicted-swifter" : "dignified-slower", [faster, slower], meta);
    }
    if (pair.every(weak)) {
      for (const g of third) {
        if (inDignity(grades[g]) && pair.some(l => joins(l, g))) {
          add("dutthottha-davira", "dignified-helper", [...pair, g], meta);
        }
      }
    }
  }

  for (const g of GRAHAS) {
    if (houses[g] === 1) {
      for (const other of GRAHAS) {
        if (g !== other && !isCadent(other) && grades[other] === "uttam" && relation(g, other).withinOrb) {
          add("kuttha", "positional", [g, other]);
        }
      }
    }
    if ([6, 8, 12].includes(houses[g])) add("durupha", "difficult-house", [g]);
    if (chart.speeds[g] < 0) add("durupha", "retrograde", [g]);
    if (grades[g] === "adham") add("durupha", "fall-or-enemy-sign", [g]);
    if (ASPECTS[from(lagnaSign, signs[g])] === null) add("durupha", "lack-of-strength-no-lagna-aspect", [g]);
    if (!inDignity(grades[g])) add("durupha", "lack-of-strength-no-dignity", [g]);
    if (g !== "sun" && getVarga(chart.longitudes[g], 9).signIndex === getVarga(chart.longitudes.sun, 9).signIndex) {
      add("durupha", "lack-of-strength-solar-navamsa", [g, "sun"]);
    }
    for (const m of malefics) {
      if (g === m) continue;
      const attack = relation(m, g);
      if (attack.friendship.relation !== "enemy" || !attack.withinOrb) continue;
      add("durupha", "malefic-contact", [g, m]);
      if (attack.phase === "separating" && attack.orb + EPS >= 1) add("durupha", "lack-of-strength-malefic-isharapha", [g, m]);
    }
    for (const other of GRAHAS) {
      if (g !== other && isDebilitationSign(other, signs[other]) && joins(g, other)) {
        add("durupha", "application-with-fallen-planet", [g, other]);
      }
    }
  }
  if (from(signs.moon, signs.sun) === 11) add("durupha", "moon-twelfth-from-sun", ["moon", "sun"]);
  if ((signs.moon === 7 && degree(chart.longitudes.moon) < 15) ||
      (signs.moon === 6 && degree(chart.longitudes.moon) >= 15)) {
    add("durupha", "moon-libra-scorpio-sector", ["moon"]);
  }
  const moonLord = SIGN_LORDS[signs.moon];
  if (moonLord !== "moon" && !relation(moonLord, "moon").withinOrb) {
    add("durupha", "moon-unaspected-by-dispositor", ["moon", moonLord]);
  }
  if (!inDignity(grades.moon)) add("durupha", "moon-without-dignity", ["moon"]);
  if (moonVoid) add("durupha", "void-moon", ["moon"]);
  if (degree(chart.longitudes.moon) >= 29) add("durupha", "moon-at-end-of-sign", ["moon"]);
  const elongation = normalizeDegrees(chart.longitudes.moon - chart.longitudes.sun);
  if (elongation > 180) add("durupha", "waning-moon", ["moon", "sun"]);
  const lunarMalefic = elongation < 180 ? "mars" : "saturn";
  const lunarAttack = relation(lunarMalefic, "moon");
  if (lunarAttack.friendship.relation === "enemy" && lunarAttack.withinOrb) {
    add("durupha", "moon-fortnight-malefic", ["moon", lunarMalefic]);
  }
  yogas.sort((a, b) => TAJIKA_YOGA_IDS.indexOf(a.id) - TAJIKA_YOGA_IDS.indexOf(b.id));
  return {
    yogas,
    notEvaluated: [
      { id: "radda", ruleId: "radda.heliacal-setting", reason: "Heliacal visibility requires observer and ephemeris data." },
      { id: "kuttha", ruleId: "kuttha.full-strength", reason: "The full strength assessment requires heliacal visibility and time strength." },
      { id: "durupha", ruleId: "durupha.heliacal-and-nodes", reason: "Heliacal visibility, node contacts and sect-dependent severity require observer data and node longitudes." },
    ],
    method: TAJIKA_YOGA_METHOD,
  };
}
