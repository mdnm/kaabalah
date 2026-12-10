import { normalizeDegrees } from "./frames";
import { GRAHAS, SIGN_LORDS, isDebilitationSign, isExaltationSign, type Graha } from "./relationships";
import { getTajikaFriendship, type TajikaRelation } from "./tajika";

export const DVADASHAVARGI_DIVISIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
export type DvadashavargiDivision = (typeof DVADASHAVARGI_DIVISIONS)[number];

const PANCHAMSA_LORDS = ["mars", "saturn", "jupiter", "mercury", "venus"] as const;
const CRUEL_LORDS: readonly Graha[] = ["sun", "mars", "saturn"];

export const DVADASHAVARGI_METHOD = Object.freeze({
  source: "Tajika Nilakanthi, Samjnatantra 1.41–48 and the twelve-dignity exposition in Hayanaratna 2.8.",
  boundaries: "Normalize longitude to [0, 360) and include the beginning of each division in that division.",
  divisions: Object.freeze({
    1: "Rasi is the occupied sign.",
    2: "Hora follows Sun then Moon in odd signs, reversed in even signs, without assigning a sign to either half.",
    3: "Drekkana counts the occupied sign, fifth and ninth in three equal parts.",
    4: "Chaturthamsa counts the occupied sign and the fourth, seventh and tenth in four equal parts.",
    5: "Panchamsa uses six-degree portions with Mars, Saturn, Jupiter, Mercury and Venus in odd signs, reversed in even signs, without assigning signs.",
    6: "Shashtamsa counts five-degree portions continuously from Aries, starting Aries in odd signs and Libra in even signs.",
    7: "Saptamsa counts seventh-parts continuously from Aries, starting from the occupied sign in odd signs and the opposite in even signs.",
    8: "Ashtamsa counts eighth-parts continuously from Aries, starting Aries, Sagittarius and Leo in movable, fixed and dual signs, respectively.",
    9: "Navamsa counts ninth-parts continuously from Aries, starting Aries, Capricorn, Libra and Cancer in fire, earth, air and water signs, respectively.",
    10: "Dasamsa counts tenth-parts continuously from Aries, starting Aries, Aquarius, Sagittarius, Libra, Leo and Gemini in the first six signs and repeating.",
    11: "Ekadasamsa counts eleventh-parts continuously from Aries, with successive signs starting Aries, Pisces, Aquarius and so on in reverse order.",
    12: "Dvadasamsa counts twelve equal portions from the occupied sign.",
  } satisfies Record<DvadashavargiDivision, string>),
  friendship: "Read positional Tajika friendship from the two planets' signs in the annual chart. A planet ruling its own division counts as own.",
  dignity: "Exaltation and fall use the resulting divisional sign, without degree weighting. Hora and Panchamsa carry lordship only.",
  nature: "The division lord supplies the benefic or cruel indication. Sun, Mars and Saturn are cruel. Jupiter and Venus are benefic. The Moon is cruel while waning and Mercury is cruel when conjoined to a cruel planet. Exact longitude defines conjunction here.",
  scoring: "Own, exalted, friendly or benefic is auspicious. Fall, inimical or cruel is inauspicious. Count each division once. Where the indications disagree, retain both in a mixed verdict because no precedence is specified.",
  dignityOnly: "The dignity-only counts exclude lord nature and retain conflicts between positional friendship and divisional dignity as mixed.",
  net: "Net is auspicious minus inauspicious. Mixed and neutral divisions do not add to either count.",
});

export interface DvadashavargiPlacement {
  division: DvadashavargiDivision;
  /** Zero-based sign index from Aries, or null for a division that assigns only a ruler. */
  signIndex: number | null;
  lord: Graha;
}

/** Find the half-open bin, including values constructed at a fractional boundary. */
function partAt(degree: number, division: number): number {
  const part = Math.floor(degree * division / 30);
  if (degree < (part * 30) / division) return part - 1;
  return degree >= ((part + 1) * 30) / division ? part + 1 : part;
}

export function getDvadashavargiPlacement(longitude: number, division: DvadashavargiDivision): DvadashavargiPlacement {
  if (!Number.isFinite(longitude)) throw new RangeError("Dvadashavargi requires a finite longitude");
  const lon = normalizeDegrees(longitude);
  const sign = Math.floor(lon / 30);
  const part = partAt(lon - sign * 30, division);
  const odd = sign % 2 === 0;
  let index: number;
  switch (division) {
    case 1:
      index = sign;
      break;
    case 2:
      return { division, signIndex: null, lord: odd === (part === 0) ? "sun" : "moon" };
    case 3:
      index = sign + 4 * part;
      break;
    case 4:
      index = sign + 3 * part;
      break;
    case 5:
      return { division, signIndex: null, lord: PANCHAMSA_LORDS[odd ? part : 4 - part] };
    case 6:
    case 7:
    case 8:
    case 9:
    case 10:
    case 11:
      index = partAt(lon, division);
      break;
    case 12:
      index = sign + part;
      break;
    default:
      throw new RangeError("Dvadashavargi division must be an integer from 1 to 12");
  }
  const signIndex = index % 12;
  return { division, signIndex, lord: SIGN_LORDS[signIndex] };
}

export type DvadashavargiVerdict = "auspicious" | "inauspicious" | "neutral" | "mixed";
export type DvadashavargiReason = "own" | "exaltation" | "friendly" | "benefic-lord" | "fall" | "inimical" | "cruel-lord";

export interface DvadashavargiReading extends DvadashavargiPlacement {
  relationship: TajikaRelation | "own";
  lordNature: "benefic" | "cruel";
  dignityVerdict: DvadashavargiVerdict;
  verdict: DvadashavargiVerdict;
  auspiciousReasons: DvadashavargiReason[];
  inauspiciousReasons: DvadashavargiReason[];
}

export interface DvadashavargiCounts {
  auspicious: number;
  inauspicious: number;
  neutral: number;
  mixed: number;
  net: number;
}

export interface DvadashavargiBala extends DvadashavargiCounts {
  planet: Graha;
  divisions: DvadashavargiReading[];
  dignityOnly: DvadashavargiCounts;
}

function verdict(good: boolean, bad: boolean): DvadashavargiVerdict {
  if (good && bad) return "mixed";
  if (good) return "auspicious";
  return bad ? "inauspicious" : "neutral";
}

function count(rows: readonly DvadashavargiReading[], key: "verdict" | "dignityVerdict"): DvadashavargiCounts {
  const counts = { auspicious: 0, inauspicious: 0, mixed: 0, neutral: 0, net: 0 };
  for (const row of rows) counts[row[key]]++;
  counts.net = counts.auspicious - counts.inauspicious;
  return counts;
}

/** Twelve Tajika dignity readings for each graha, on longitudes in a single frame. */
export function getDvadashavargiBala(longitudes: Readonly<Record<Graha, number>>): Record<Graha, DvadashavargiBala> {
  const normalized = {} as Record<Graha, number>;
  const signs = {} as Record<Graha, number>;
  for (const planet of GRAHAS) {
    if (!Number.isFinite(longitudes[planet])) throw new RangeError(`Dvadashavargi requires a finite longitude for ${planet}`);
    normalized[planet] = normalizeDegrees(longitudes[planet]);
    signs[planet] = Math.floor(normalized[planet] / 30);
  }
  const moonWaning = normalizeDegrees(normalized.moon - normalized.sun) > 180;
  const cruel = new Set(CRUEL_LORDS);
  if (moonWaning) cruel.add("moon");
  if ([...cruel].some(planet => normalized[planet] === normalized.mercury)) cruel.add("mercury");

  const result = {} as Record<Graha, DvadashavargiBala>;
  for (const planet of GRAHAS) {
    const divisions = DVADASHAVARGI_DIVISIONS.map((division): DvadashavargiReading => {
      const placement = getDvadashavargiPlacement(normalized[planet], division);
      const { lord, signIndex } = placement;
      const relationship = planet === lord ? "own" : getTajikaFriendship(signs[planet], signs[lord]).relation;
      const auspiciousReasons: DvadashavargiReason[] = [];
      const inauspiciousReasons: DvadashavargiReason[] = [];
      if (relationship === "own") auspiciousReasons.push("own");
      if (relationship === "friend") auspiciousReasons.push("friendly");
      if (relationship === "enemy") inauspiciousReasons.push("inimical");
      if (signIndex !== null && isExaltationSign(planet, signIndex)) auspiciousReasons.push("exaltation");
      if (signIndex !== null && isDebilitationSign(planet, signIndex)) inauspiciousReasons.push("fall");
      const dignityVerdict = verdict(auspiciousReasons.length > 0, inauspiciousReasons.length > 0);
      const lordNature = cruel.has(lord) ? "cruel" : "benefic";
      if (lordNature === "cruel") inauspiciousReasons.push("cruel-lord");
      else auspiciousReasons.push("benefic-lord");
      return {
        ...placement, relationship, lordNature, dignityVerdict,
        verdict: verdict(auspiciousReasons.length > 0, inauspiciousReasons.length > 0),
        auspiciousReasons, inauspiciousReasons,
      };
    });
    result[planet] = { planet, divisions, ...count(divisions, "verdict"), dignityOnly: count(divisions, "dignityVerdict") };
  }
  return result;
}
