/**
 * Birth-time rectification with the Sahams: for each candidate offset of the birth time, check
 * whether the Mudda dasa running at each known event is led by the Saham's activators. The lagna
 * moves about a degree every four minutes of the annual chart, so the Saham's Shashtiamsa (D60)
 * sign and its lords change every minute or two of birth time; a past event ties the minute down.
 * Requires Swiss Ephemeris.
 */

import { dateToJulianDay } from "./dasha";
import { getMuddaDasha, type MuddaDashaInput, type MuddaPeriodReading } from "./mudda-chart";
import { getVarshaphala, type VarshaphalaInput } from "./varshaphala";
import type { Graha } from "./relationships";
import type { MuddaLord } from "./mudda";
import type { SahamId, SahamVargaActivators } from "./tajika-sahams";

export interface SahamEvent {
  /** UT instant (or day) of the event. */
  date: Date;
  /** The Saham the event belongs to, e.g. "vivaha" for a marriage. */
  saham: SahamId;
}

export interface SahamRectificationInput
  extends Omit<VarshaphalaInput, "completedYears" | "sensitivityMinutes">,
    Pick<MuddaDashaInput, "firstPeriod" | "nakshatraFrame"> {
  events: SahamEvent[];
  /** Offsets tried: -N..N minutes, one minute apart (1-30). */
  offsetMinutes: number;
}

export interface SahamEventCheck {
  date: Date;
  saham: SahamId;
  completedYears: number;
  maha: MuddaLord;
  antar: MuddaLord;
  /** The maha lord (or the planets a node acts for) is a D60 activator of the Saham. */
  mahaActivates: boolean;
  /** The antar lord (or the planets a node acts for) is a D45 or D40 activator. */
  antarActivates: boolean;
}

export interface SahamRectificationRow {
  offsetMinutes: number;
  /** One point for each maha hit and each antar hit. */
  score: number;
  events: SahamEventCheck[];
}

export const SAHAM_RECTIFICATION_METHOD = Object.freeze({
  rule: "A Saham gives its fruit in the Mudda dasa of its D60 activators (the lord of its Shashtiamsa sign, that lord's dispositor, the lord of the pertinent house from the Saham and that lord's dispositor) and in the antardasa of its D45 or D40 activators.",
  nodes: "Rahu and Ketu count as the planets they act for in the same varga: their dispositor, and Saturn for Rahu, Mars for Ketu.",
  score: "One point for an event whose maha is led by an activator and one for its antar; offsets are ranked by the total.",
  year: "Each event is read in the solar-return year that contains it.",
});

const activatorSet = (a: SahamVargaActivators): Set<Graha> =>
  new Set([a.lord, a.lordDispositor, ...(a.bhavaLord ? [a.bhavaLord] : []), ...(a.bhavaLordDispositor ? [a.bhavaLordDispositor] : [])]);

function actingFor(lord: MuddaLord, mudda: ReturnType<typeof getMuddaDasha>, division: 60 | 45 | 40): Graha[] {
  if (lord !== "rahu" && lord !== "ketu") return [lord];
  return (mudda.lords[lord].vargas[division].actsFor ?? []).map((a) => a.planet);
}

function activePeriods(periods: MuddaPeriodReading[], jd: number): { maha: MuddaPeriodReading; antar: MuddaPeriodReading } | undefined {
  const maha = periods.find((p) => jd >= p.startJd && jd < p.endJd);
  const antar = maha?.periods?.find((p) => jd >= p.startJd && jd < p.endJd);
  return maha && antar ? { maha, antar } : undefined;
}

/** Score each birth-time offset by how well the Mudda periods at the events match the Sahams' activators. */
export function rectifyBySahams(input: SahamRectificationInput): { rows: SahamRectificationRow[]; best: number[]; method: typeof SAHAM_RECTIFICATION_METHOD } {
  const { events, offsetMinutes, firstPeriod, nakshatraFrame, ...varsha } = input;
  if (!Number.isInteger(offsetMinutes) || offsetMinutes < 1 || offsetMinutes > 30) throw new Error("offsetMinutes must be an integer 1..30");
  if (events.length === 0) throw new Error("At least one event is needed");
  const rows: SahamRectificationRow[] = [];
  for (let offset = -offsetMinutes; offset <= offsetMinutes; offset++) {
    const birth = new Date(input.birth.getTime() + offset * 60000);
    const checks: SahamEventCheck[] = [];
    for (const event of events) {
      const jd = dateToJulianDay(event.date);
      let completedYears = Math.max(0, Math.floor((jd - dateToJulianDay(birth)) / 365.2422));
      let mudda = getMuddaDasha({ ...varsha, birth, completedYears, firstPeriod, nakshatraFrame, depth: 2 });
      if (jd < mudda.returnJd && completedYears > 0) {
        completedYears -= 1;
        mudda = getMuddaDasha({ ...varsha, birth, completedYears, firstPeriod, nakshatraFrame, depth: 2 });
      } else if (jd >= mudda.nextReturnJd) {
        completedYears += 1;
        mudda = getMuddaDasha({ ...varsha, birth, completedYears, firstPeriod, nakshatraFrame, depth: 2 });
      }
      const active = activePeriods(mudda.periods, jd);
      if (!active) throw new Error(`No Mudda period found for the event on ${event.date.toISOString()}`);
      const saham = getVarshaphala({ ...varsha, birth, completedYears }).sahams[event.saham];
      const maha60 = activatorSet(saham.activators.maha);
      const antarSets = saham.activators.antar.map(activatorSet);
      const mahaActivates = actingFor(active.maha.lord, mudda, 60).some((g) => maha60.has(g));
      const antarActivates = ([45, 40] as const).some((division, i) => actingFor(active.antar.lord, mudda, division).some((g) => antarSets[i].has(g)));
      checks.push({ date: event.date, saham: event.saham, completedYears, maha: active.maha.lord, antar: active.antar.lord, mahaActivates, antarActivates });
    }
    rows.push({ offsetMinutes: offset, score: checks.reduce((s, c) => s + Number(c.mahaActivates) + Number(c.antarActivates), 0), events: checks });
  }
  const top = Math.max(...rows.map((r) => r.score));
  return { rows, best: rows.filter((r) => r.score === top).map((r) => r.offsetMinutes), method: SAHAM_RECTIFICATION_METHOD };
}
