/**
 * Jaimini chara karakas (7- and 8-karaka schemes).
 *
 * Ranking value = degree within sign, descending: the highest degree is the
 * Atmakaraka. The frame of the degree (tropical or sidereal) is an explicit
 * input and echoed in the result. The reference dataset ranked TROPICAL
 * degrees with Rahu excluded (7 scheme); the traditional practice is sidereal.
 *
 * 7-karaka scheme (Sun to Saturn): the mother and the child share one karaka
 * (Upadesa Sutras 1.1.19; BPHS 32.13-17 reports the same view), so the 4th is the
 * Matrukaraka and also the Putrakaraka (`alsoKaraka`), and the 5th is the
 * Pitrukaraka, the father's.
 *
 * 8-karaka scheme: mother, father, child in that order (Upadesa Sutras 1.1.14-16).
 * The eighth factor is the lagna, ranked by its degree like the planets: the variant
 * reading "the different eighth" of 1.1.10 points to a factor that is not a graha, as
 * in Ashtakavarga. `eighth: "rahu"` is the reading of BPHS 32.1-2: Rahu ranks by
 * `30 - degreeInSign` (it moves retrograde); the node is the caller's choice and is echoed.
 *
 * Ties: bodies whose ranking values differ by no more than
 * `tieToleranceDegrees` are tied; they are ordered by the fixed canonical order
 * Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, lagna, Rahu and flagged
 * `tied: true`, with each group listed in `tieGroups`, so callers can apply their
 * own tradition (e.g. compare minutes/seconds, then nakshatra).
 */
import { DEFAULT_NODE_CONVENTION } from "./frames";

export type KarakaBody = "sun" | "moon" | "mars" | "mercury" | "jupiter" | "venus" | "saturn" | "lagna" | "rahu";
export type KarakaScheme = 7 | 8;
/** The eighth factor of the 8 scheme. */
export type KarakaEighth = "lagna" | "rahu";

export const KARAKA_NAMES_7 = [
  "Atmakaraka", "Amatyakaraka", "Bhratrukaraka", "Matrukaraka", "Pitrukaraka", "Gnatikaraka", "Darakaraka",
] as const;
export const KARAKA_NAMES_8 = [
  "Atmakaraka", "Amatyakaraka", "Bhratrukaraka", "Matrukaraka", "Pitrukaraka", "Putrakaraka", "Gnatikaraka", "Darakaraka",
] as const;
export const KARAKA_ABBREVIATIONS_7 = ["AK", "AmK", "BK", "MK", "PiK", "GK", "DK"] as const;
export const KARAKA_ABBREVIATIONS_8 = ["AK", "AmK", "BK", "MK", "PiK", "PuK", "GK", "DK"] as const;
export type CharaKarakaRole = (typeof KARAKA_ABBREVIATIONS_8)[number];

const CANONICAL_ORDER: readonly KarakaBody[] = ["sun", "moon", "mars", "mercury", "jupiter", "venus", "saturn", "lagna", "rahu"];

/** Frame of the ranked degrees; "dhruva" is the position on the Dhruva nakshatra circle. */
export type KarakaDegreeFrame = "tropical" | "sidereal" | "dhruva";

export interface KarakaInput {
  body: KarakaBody;
  /** Degrees within the sign in the chosen frame, [0, 30). */
  degreeInSign: number;
}

export interface KarakaEntry {
  /** 1-based rank. */
  rank: number;
  karaka: string;
  abbreviation: CharaKarakaRole;
  /** 7 scheme only: the role the Matrukaraka also holds. */
  alsoKaraka?: { karaka: "Putrakaraka"; abbreviation: "PuK" };
  body: KarakaBody;
  degreeInSign: number;
  /** Value actually ranked: `degreeInSign`, or `30 - degreeInSign` for Rahu. */
  rankingValue: number;
  tied: boolean;
}

export interface KarakaOptions {
  scheme: KarakaScheme;
  /** Frame of the supplied degrees; echoed, not interpreted. */
  degreeFrame: KarakaDegreeFrame;
  /** Eighth factor of the 8 scheme: "lagna" (default) or "rahu". Ignored with 7. */
  eighth?: KarakaEighth;
  /** Node used for Rahu when it is the eighth factor; echoed, not interpreted. */
  node?: "mean" | "true";
  /** Default 1e-9 degrees. */
  tieToleranceDegrees?: number;
}

export interface KarakaResult {
  scheme: KarakaScheme;
  degreeFrame: KarakaDegreeFrame;
  /** 8 scheme only. */
  eighth?: KarakaEighth;
  /** Only with Rahu as the eighth factor. */
  rahuConvention?: { node: "mean" | "true"; rankingValue: "30 - degreeInSign" };
  tieToleranceDegrees: number;
  entries: KarakaEntry[];
  tieGroups: KarakaBody[][];
}

export function calculateCharaKarakas(inputs: readonly KarakaInput[], options: KarakaOptions): KarakaResult {
  const { scheme } = options;
  if (scheme !== 7 && scheme !== 8) throw new Error("karaka scheme must be 7 or 8");
  const tol = options.tieToleranceDegrees ?? 1e-9;
  const eighth = options.eighth ?? "lagna";
  if (eighth !== "lagna" && eighth !== "rahu") throw new Error('eighth must be "lagna" or "rahu"');
  const wanted = CANONICAL_ORDER.filter((b) => (b === "lagna" || b === "rahu" ? scheme === 8 && b === eighth : true));
  const rows = wanted.map((body) => {
    const found = inputs.find((i) => i.body === body);
    if (!found || !Number.isFinite(found.degreeInSign)) throw new Error(`Missing degreeInSign for ${body}`);
    if (found.degreeInSign < 0 || found.degreeInSign >= 30) throw new Error(`degreeInSign out of range for ${body}`);
    const rankingValue = body === "rahu" ? 30 - found.degreeInSign : found.degreeInSign;
    return { body, degreeInSign: found.degreeInSign, rankingValue };
  });
  // Descending by value; canonical order breaks ties (Array.sort is stable).
  rows.sort((a, b) => (Math.abs(a.rankingValue - b.rankingValue) <= tol ? 0 : b.rankingValue - a.rankingValue));

  const names = scheme === 8 ? KARAKA_NAMES_8 : KARAKA_NAMES_7;
  const abbr = scheme === 8 ? KARAKA_ABBREVIATIONS_8 : KARAKA_ABBREVIATIONS_7;
  const tiedFlags = rows.map(
    (r, i) =>
      (i > 0 && Math.abs(rows[i - 1].rankingValue - r.rankingValue) <= tol) ||
      (i < rows.length - 1 && Math.abs(rows[i + 1].rankingValue - r.rankingValue) <= tol)
  );
  const tieGroups: KarakaBody[][] = [];
  rows.forEach((r, i) => {
    if (!tiedFlags[i]) return;
    if (i > 0 && tiedFlags[i - 1] && Math.abs(rows[i - 1].rankingValue - r.rankingValue) <= tol) {
      tieGroups[tieGroups.length - 1].push(r.body);
    } else {
      tieGroups.push([r.body]);
    }
  });
  return {
    scheme,
    degreeFrame: options.degreeFrame,
    ...(scheme === 8 ? { eighth } : {}),
    ...(scheme === 8 && eighth === "rahu"
      ? { rahuConvention: { node: options.node ?? DEFAULT_NODE_CONVENTION, rankingValue: "30 - degreeInSign" as const } }
      : {}),
    tieToleranceDegrees: tol,
    entries: rows.map((r, i) => ({
      rank: i + 1,
      karaka: names[i],
      abbreviation: abbr[i],
      ...(scheme === 7 && abbr[i] === "MK" ? { alsoKaraka: { karaka: "Putrakaraka" as const, abbreviation: "PuK" as const } } : {}),
      body: r.body,
      degreeInSign: r.degreeInSign,
      rankingValue: r.rankingValue,
      tied: tiedFlags[i],
    })),
    tieGroups,
  };
}
