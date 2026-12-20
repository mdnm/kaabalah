import { getJaiminiShares } from "./jaimini-shares";
import { getRasiDrishti } from "./jaimini";
import { GRAHAS, type Graha } from "./relationships";
import { TIME_LAGNA_IDS, type TimeLagnaId, type TimeLagnaLongitudes } from "./time-lagnas";
import { getVarga } from "./vargas";

export const YOGADA_BODIES = Object.freeze([...GRAHAS, "rahu", "ketu"] as const);
export type YogadaBody = (typeof YOGADA_BODIES)[number];
const DIVISIONS = Object.freeze([1, 9, 3] as const);
type YogadaDivision = (typeof DIVISIONS)[number];

export const YOGADA_METHOD = Object.freeze({
  source: "Jaimini 1.3.24–27",
  divisions: DIVISIONS,
  match: "Same-sign occupation or rasi drishti",
  timeLagnas: "Count Bhava, Hora and Ghatika independently within each division",
  horizon: "Hold each division's natal 1st/7th sign pair fixed across all three divisions. Count each side independently and use the larger count.",
  dignity: "Compare dignity separately for tied tallies. No automatic weighting across divisions.",
  minimumHits: 2,
  threeHitYogaWeight: 2,
} as const);

export interface YogadaInput {
  /** Natal Ascendant in the same ecliptic frame as the planets and time lagnas. */
  ascendant: number;
  longitudes: Readonly<Record<Graha | "rahu" | "ketu", number>>;
  timeLagnas: TimeLagnaLongitudes;
}

type Contact = "occupation" | "rasi-drishti" | null;
export interface YogadaTimeLagnaRow {
  kind: "time-lagna";
  division: YogadaDivision;
  lagna: TimeLagnaId;
  targetSignIndex: number;
  cells: Record<YogadaBody, Contact>;
}
export interface YogadaHorizonRow {
  kind: "horizon";
  division: YogadaDivision;
  axisDivision: YogadaDivision;
  firstSignIndex: number;
  seventhSignIndex: number;
  cells: Record<YogadaBody, { first: Contact; seventh: Contact }>;
}
type YogaHits = 0 | 2 | 3;

function byBody<T>(value: (body: YogadaBody) => T): Record<YogadaBody, T> {
  return Object.fromEntries(YOGADA_BODIES.map((body) => [body, value(body)])) as Record<YogadaBody, T>;
}

function yogaHits(hits: number): YogaHits {
  return hits === 2 || hits === 3 ? hits : 0;
}

/** The eighteen worksheet rows, with contact evidence and six group tallies per body. */
export function calculateYogada({ ascendant, longitudes, timeLagnas }: YogadaInput) {
  const placements = DIVISIONS.map((division) => {
    const ascendantSignIndex = getVarga(ascendant, division).signIndex;
    const signs = byBody((body) => getVarga(longitudes[body], division).signIndex);
    const aspects = byBody((body) => getRasiDrishti(signs[body]).map(({ signIndex }) => signIndex));
    return { division, ascendantSignIndex, signs, aspects };
  });

  function contact(placement: (typeof placements)[number], body: YogadaBody, target: number): Contact {
    if (placement.signs[body] === target) return "occupation";
    return placement.aspects[body].includes(target) ? "rasi-drishti" : null;
  }

  const timeGroups = placements.map((placement) => TIME_LAGNA_IDS.map((lagna): YogadaTimeLagnaRow => {
    const targetSignIndex = getVarga(timeLagnas[lagna], placement.division).signIndex;
    return {
      kind: "time-lagna", division: placement.division, lagna, targetSignIndex,
      cells: byBody((body) => contact(placement, body, targetSignIndex)),
    };
  }));

  const horizonGroups = placements.map((axis) => {
    const firstSignIndex = axis.ascendantSignIndex;
    const seventhSignIndex = (firstSignIndex + 6) % 12;
    const orderedPlacements = [axis, ...placements.filter(({ division }) => division !== axis.division)];
    return orderedPlacements.map((placement): YogadaHorizonRow => ({
      kind: "horizon", division: placement.division, axisDivision: axis.division,
      firstSignIndex, seventhSignIndex,
      cells: byBody((body) => ({
        first: contact(placement, body, firstSignIndex),
        seventh: contact(placement, body, seventhSignIndex),
      })),
    }));
  });

  const tallies = byBody((body) => {
    const time = timeGroups.map((rows) => {
      const hits = rows.filter((row) => row.cells[body] !== null).length;
      return { division: rows[0].division, hits, yogaHits: yogaHits(hits) };
    });
    const horizon = horizonGroups.map((rows) => {
      const firstHits = rows.filter((row) => row.cells[body].first !== null).length;
      const seventhHits = rows.filter((row) => row.cells[body].seventh !== null).length;
      return { axisDivision: rows[0].axisDivision, firstHits, seventhHits, yogaHits: yogaHits(Math.max(firstHits, seventhHits)) };
    });
    const groups = [...time, ...horizon];
    const twoHitYogas = groups.filter((group) => group.yogaHits === 2).length;
    const threeHitYogas = groups.filter((group) => group.yogaHits === 3).length;
    return {
      time, horizon, twoHitYogas, threeHitYogas,
      twoHitEquivalents: twoHitYogas + YOGADA_METHOD.threeHitYogaWeight * threeHitYogas,
    };
  });

  return {
    bodies: YOGADA_BODIES,
    placements: placements.map(({ division, ascendantSignIndex, signs }) => ({ division, ascendantSignIndex, signs })),
    rows: [...timeGroups.flat(), ...horizonGroups.flat()],
    tallies,
    dignity: DIVISIONS.map(division => getJaiminiShares(longitudes, division)),
    method: YOGADA_METHOD,
  };
}
