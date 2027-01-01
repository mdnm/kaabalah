/**
 * Ephemeris wrapper for the Rahu and Ketu readout: gathers the dasha-lord facts and the Lajjitaadi
 * states of the grahas, then reads both nodes. Requires Swiss Ephemeris.
 */

import { mergeEphemerisUsage, type EphemerisUsage } from "./bodies";
import { getAvasthas } from "./avastha-chart";
import type { PlanetLajjitadi } from "./avasthas";
import { getDashaLordFacts, type DashaLordChartFacts, type DashaLordChartInput, type DashaLordCusps } from "./dasha-lord-chart";
import { readNodes, type NodeReadout } from "./node-readout";
import { GRAHAS, type Graha } from "./relationships";
import type { VargaDivision } from "./vargas";

export interface NodeReadoutChartInput extends DashaLordChartInput {
  /** Compute the grahas' Lajjitaadi states (weighted, the library defaults). Default true. */
  lajjitadi?: boolean;
}

export interface NodeReadoutChart extends NodeReadout {
  frame: "tropical" | "lahiri";
  varga: VargaDivision;
  cusps: DashaLordCusps;
  aspects: "rasi" | "graha";
  facts: Omit<DashaLordChartFacts, "ephemerisUsage">;
  /** Why the Lajjitaadi states are missing, when they are (Shad Bala needs a sunrise and a sunset). */
  lajjitadiNotice?: string;
  ephemerisUsage: EphemerisUsage;
}

/** Rasi longitudes of the grahas and of Rahu, for the halves and the approach. */
function rasiLongitudesOf(input: NodeReadoutChartInput, facts: DashaLordChartFacts["facts"]): Record<Graha | "rahu", number> {
  const rasi = (input.varga ?? 1) === 1 ? facts : getDashaLordFacts({ ...input, varga: 1, cusps: "none" }).facts;
  return Object.fromEntries([...GRAHAS, "rahu" as const].map((b) => [b, rasi.signs[b] * 30 + rasi.degrees[b]])) as Record<Graha | "rahu", number>;
}

/** Rahu and Ketu of a birth chart: their lords, the grahas with them, the sub-periods and vargas to examine. */
export function getNodeReadout(input: NodeReadoutChartInput): NodeReadoutChart {
  const { ephemerisUsage, ...facts } = getDashaLordFacts(input);
  const aspects = input.aspects ?? "rasi";
  let lajjitadi: Record<Graha, PlanetLajjitadi> | undefined;
  let lajjitadiNotice: string | undefined;
  const usages = [ephemerisUsage];
  if (input.lajjitadi ?? true) {
    try {
      const avasthas = getAvasthas({
        date: input.date,
        latitude: input.latitude,
        longitude: input.longitude,
        frame: input.frame,
        node: input.node,
        ephemeris: input.ephemeris,
        strictEphemeris: input.strictEphemeris,
        yuddhaBrightness: input.warBrightness,
        combustion: input.combustion,
        varga: input.varga,
      });
      lajjitadi = avasthas.lajjitadi.planets;
      usages.push(avasthas.ephemerisUsage);
    } catch (error) {
      lajjitadiNotice = error instanceof Error ? error.message : String(error);
    }
  }
  return {
    frame: input.frame ?? "tropical",
    varga: input.varga ?? 1,
    cusps: input.cusps ?? "campanus",
    aspects,
    facts,
    ...readNodes(facts.facts, { aspects, lajjitadi, longitudes: rasiLongitudesOf(input, facts.facts) }),
    ...(lajjitadiNotice ? { lajjitadiNotice } : {}),
    ephemerisUsage: mergeEphemerisUsage(...usages),
  };
}
