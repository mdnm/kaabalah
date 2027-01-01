/**
 * Readings of the avasthas (Lajjitaadi, Deeptadi and the facts beside it, Baladi, Jagradadi, Shayanadi with
 * its sub-states) and of Tara, Chandra Ashtama and Chandra Avastha, with `{ en, pt }` text. The texts
 * live in `avastha-tara-interpretations.json`; these functions pick them by state.
 */

import data from "./avastha-tara-interpretations.json";
import type { AvasthaChart } from "./avastha-chart";
import type { BaladiState, DeeptadiCompanyState, DeeptadiDignityState, DeeptadiState, JagradadiState, LajjitadiAvastha, ShayanadiState, ShayanadiSubState } from "./avasthas";
import type { Graha } from "./relationships";
import type { ChandraAvasthaName, TaraName } from "./tara";

export interface AvasthaText {
  en: string;
  pt: string;
}

export interface StateReading {
  title: AvasthaText;
  summary: AvasthaText;
  text: AvasthaText;
}

type Section = Record<string, StateReading>;
const D = data as unknown as {
  lajjitadi: Section;
  deeptadi: Section;
  deeptadiFlags: Section;
  baladi: Section;
  jagradadi: Section;
  shayanadi: Record<string, StateReading & { planets?: Record<string, AvasthaText> }>;
  shayanadiSubState: Section;
  tara: Section;
  taraSpecial: Section;
  chandraAshtama: { general: StateReading; types: Record<string, AvasthaText> };
  chandraAvastha: Section;
};

/** What can hold beside the dignity state: the states Vikala and Kopa, then the facts that are not Deeptadi states. */
export const DEEPTADI_FLAGS = ["vikala", "kopa", "combust", "nipeedita", "retrograde"] as const satisfies readonly (DeeptadiCompanyState | "combust" | "nipeedita" | "retrograde")[];
export type DeeptadiFlag = (typeof DEEPTADI_FLAGS)[number];
export type TaraSpecial = "anujanma" | "trijanma" | "twentySeventh" | "vainasika" | "pada88";
type Body = Graha | "rahu" | "ketu";

const taraKey = (name: TaraName) => (name === "Parama Maitra" ? "paramaMaitra" : name.toLowerCase());

export const getLajjitadiReading = (state: LajjitadiAvastha): StateReading | undefined => D.lajjitadi[state];
/** Any of the nine states. */
export const getDeeptadiReading = (state: DeeptadiState): StateReading | undefined => D.deeptadi[state] ?? D.deeptadiFlags[state];
export const getDeeptadiFlagReading = (flag: DeeptadiFlag): StateReading | undefined => D.deeptadiFlags[flag];
export const getBaladiReading = (state: BaladiState): StateReading | undefined => D.baladi[state];
export const getJagradadiReading = (state: JagradadiState): StateReading | undefined => D.jagradadi[state];
export const getShayanadiSubStateReading = (sub: ShayanadiSubState): StateReading | undefined => D.shayanadiSubState[sub];
export const getTaraReading = (name: TaraName): StateReading | undefined => D.tara[taraKey(name)];
export const getTaraSpecialReading = (id: TaraSpecial): StateReading | undefined => D.taraSpecial[id];
export const getChandraAvasthaReading = (name: ChandraAvasthaName): StateReading | undefined => D.chandraAvastha[name.toLowerCase()];

/** A Shayanadi state, with the line for the body when one is given and the source covers it. */
export function getShayanadiReading(state: ShayanadiState, body?: Body): (StateReading & { planet?: AvasthaText }) | undefined {
  const entry = D.shayanadi[state];
  if (!entry) return undefined;
  const { planets, ...reading } = entry;
  const planet = body ? planets?.[body] : undefined;
  return planet ? { ...reading, planet } : reading;
}

/** Chandra Ashtama in general, with the line for its type when it has one. */
export function getChandraAshtamaReading(type?: string | null): StateReading & { type?: AvasthaText } {
  const t = type ? D.chandraAshtama.types[type.toLowerCase()] : undefined;
  return t ? { ...D.chandraAshtama.general, type: t } : { ...D.chandraAshtama.general };
}

export interface PlanetAvasthaReadings {
  lajjitadi: (StateReading & { state: LajjitadiAvastha })[];
  /** The dignity state. */
  deeptadi?: StateReading & { state: DeeptadiDignityState };
  /** Vikala and Kopa, then combustion, planetary war and retrogradation, where they hold. */
  deeptadiFlags: (StateReading & { flag: DeeptadiFlag })[];
  baladi?: StateReading & { state: BaladiState };
  jagradadi?: StateReading & { state: JagradadiState };
  shayanadi?: StateReading & { state: ShayanadiState; planet?: AvasthaText; subState?: StateReading & { state: ShayanadiSubState } };
}

/** The readings for every body of an `getAvasthas` result (the nodes have Shayanadi only). */
export function getAvasthaReadings(chart: Pick<AvasthaChart, "lajjitadi" | "other" | "shayanadi">): Record<Body, PlanetAvasthaReadings> {
  const out = {} as Record<Body, PlanetAvasthaReadings>;
  for (const [body, sh] of Object.entries(chart.shayanadi.planets) as [Body, AvasthaChart["shayanadi"]["planets"][Body]][]) {
    const r: PlanetAvasthaReadings = { lajjitadi: [], deeptadiFlags: [] };
    const lj = (chart.lajjitadi.planets as Partial<Record<Body, { avasthas: { avastha: LajjitadiAvastha }[] }>>)[body];
    for (const state of new Set((lj?.avasthas ?? []).map((a) => a.avastha))) {
      const t = getLajjitadiReading(state);
      if (t) r.lajjitadi.push({ state, ...t });
    }
    const other = (chart.other as Partial<Record<Body, AvasthaChart["other"][Graha]>>)[body];
    if (other) {
      const dp = getDeeptadiReading(other.deeptadi.state);
      if (dp) r.deeptadi = { state: other.deeptadi.state, ...dp };
      for (const flag of DEEPTADI_FLAGS) {
        if (other.deeptadi[flag] !== true) continue;
        const t = getDeeptadiFlagReading(flag);
        if (t) r.deeptadiFlags.push({ flag, ...t });
      }
      const b = getBaladiReading(other.baladi.state);
      if (b) r.baladi = { state: other.baladi.state, ...b };
      const j = getJagradadiReading(other.jagradadi);
      if (j) r.jagradadi = { state: other.jagradadi, ...j };
    }
    const s = getShayanadiReading(sh.state, body);
    if (s) {
      const sub = sh.subState ? getShayanadiSubStateReading(sh.subState) : undefined;
      r.shayanadi = { state: sh.state, ...s, ...(sub && sh.subState ? { subState: { state: sh.subState, ...sub } } : {}) };
    }
    out[body] = r;
  }
  return out;
}

/** Readings for a `getPersonalMoonCondition` result: Tara, its special counts, Chandra Ashtama and Chandra Avastha. */
export function getMoonConditionReadings(result: {
  tara: { tara: { name: TaraName }; janma: "janma" | "anujanma" | "trijanma" | null; twentySeventh: boolean; vainasika: { present: boolean; exempt: boolean }; eightyEighthPada: boolean };
  chandraAshtama: { present: boolean; type: string | null };
  chandraAvastha: { name: ChandraAvasthaName };
}) {
  const special: (StateReading & { id: TaraSpecial })[] = [];
  const push = (id: TaraSpecial) => {
    const t = getTaraSpecialReading(id);
    if (t) special.push({ id, ...t });
  };
  if (result.tara.janma === "anujanma") push("anujanma");
  if (result.tara.janma === "trijanma") push("trijanma");
  if (result.tara.twentySeventh) push("twentySeventh");
  if (result.tara.vainasika.present && !result.tara.vainasika.exempt) push("vainasika");
  if (result.tara.eightyEighthPada) push("pada88");
  return {
    tara: getTaraReading(result.tara.tara.name),
    special,
    chandraAshtama: result.chandraAshtama.present ? getChandraAshtamaReading(result.chandraAshtama.type) : null,
    chandraAvastha: getChandraAvasthaReading(result.chandraAvastha.name),
  };
}
