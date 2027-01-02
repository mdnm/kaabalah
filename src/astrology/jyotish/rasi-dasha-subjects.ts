/**
 * Which of the twelve Jaimini rasi dashas to read for which area of life: each goes with the bhava
 * of its place in the list (Upadesa Sutras 2.4) and with the vargas and karakas of that bhava.
 * `calculation` names the library function where the dasha can be computed.
 */

import raw from "./rasi-dasha-subjects.json";
import { freezeTextData, pickTextLanguage } from "../../localization";
import type { CharaKarakaRole } from "./karakas";
import type { Graha } from "./relationships";
import type { VargaDivision } from "./vargas";

export const RASI_DASHA_IDS = [
  "caranavamsa", "aya", "svakendra", "chatushtaya", "manduka", "niryana", "kalachakra", "yogardha", "drig", "trikona", "tara-arkamsa", "sva",
] as const;
export type RasiDashaId = (typeof RASI_DASHA_IDS)[number];
export type RasiDashaKaraka = Graha | "rahu" | "ketu" | CharaKarakaRole;

interface Row {
  secondaryBhava: number | null;
  vargas: readonly VargaDivision[];
  secondaryVargas: readonly VargaDivision[];
  karakas: readonly RasiDashaKaraka[];
  calculation: "getCaranavamsaDasha" | "getAyaDasha" | "getSvakendraDasha" | "getChatushtayaDasha" | "getMandukaDasha" | "getNiryanaDasha" | "getKalachakraDasha" | "getYogardhaDasha" | "getDrigDasha" | "getTrikonaDasha" | "getTaraArkamsaDasha" | "getSvaDasha";
}

const ROWS: Readonly<Record<RasiDashaId, Row>> = {
  caranavamsa: { secondaryBhava: null, vargas: [1], secondaryVargas: [], karakas: ["sun", "AK"], calculation: "getCaranavamsaDasha" },
  aya: { secondaryBhava: 3, vargas: [2], secondaryVargas: [], karakas: ["moon", "AmK"], calculation: "getAyaDasha" },
  svakendra: { secondaryBhava: 5, vargas: [3, 27], secondaryVargas: [], karakas: ["mars", "BK"], calculation: "getSvakendraDasha" },
  chatushtaya: { secondaryBhava: 7, vargas: [4, 16, 40], secondaryVargas: [], karakas: ["mercury", "mars", "venus", "moon", "MK"], calculation: "getChatushtayaDasha" },
  manduka: { secondaryBhava: 9, vargas: [], secondaryVargas: [], karakas: ["jupiter", "PuK"], calculation: "getMandukaDasha" },
  niryana: { secondaryBhava: 8, vargas: [30], secondaryVargas: [1], karakas: ["saturn", "mars", "GK"], calculation: "getNiryanaDasha" },
  kalachakra: { secondaryBhava: 1, vargas: [1, 7], secondaryVargas: [], karakas: ["venus", "moon", "DK"], calculation: "getKalachakraDasha" },
  yogardha: { secondaryBhava: 3, vargas: [1, 30], secondaryVargas: [], karakas: ["saturn", "GK"], calculation: "getYogardhaDasha" },
  drig: { secondaryBhava: 3, vargas: [9, 45], secondaryVargas: [3, 27], karakas: ["mars"], calculation: "getDrigDasha" },
  trikona: { secondaryBhava: 7, vargas: [10], secondaryVargas: [1], karakas: ["saturn", "sun"], calculation: "getTrikonaDasha" },
  "tara-arkamsa": { secondaryBhava: 9, vargas: [2], secondaryVargas: [], karakas: ["jupiter"], calculation: "getTaraArkamsaDasha" },
  sva: { secondaryBhava: 11, vargas: [12, 24, 60], secondaryVargas: [], karakas: ["rahu", "ketu", "mercury"], calculation: "getSvaDasha" },
};

/** The bilingual names and subjects, by dasha id. */
export const RASI_DASHA_SUBJECT_TEXTS = freezeTextData(raw);

export const RASI_DASHA_SUBJECTS_METHOD = Object.freeze({
  order: "The dashas in the order of Upadesa Sutras 2.4. The place of each is its primary bhava: the first goes with the 1st bhava, the second with the 2nd, and so on.",
  reading: "Each can be read in every varga; `vargas` are the ones where it matters most (none for Manduka, which is read in all alike). The bhavas, karakas and their lords and dispositors are the signs whose periods matter most.",
  sva: "In the Sva dasha the karakas go with the varga: Rahu and Ketu in the D12, Mercury in the D24, every graha in the D60.",
  calculation: "`calculation` is the function that computes each dasha; `getRasiDashaChart` computes them all for a birth.",
});

export interface RasiDashaSubject extends Row {
  /** 1 to 12: the place in the list and the primary bhava. */
  bhava: number;
  id: RasiDashaId;
  language: "en" | "pt";
  name: string;
  /** The area of life it is read for. */
  subject: string;
}

/** The dasha of a bhava (1 to 12) or an id. `pt` and `pt-BR` select Portuguese; any other language, or none, selects English. */
export function getRasiDashaSubject(dasha: RasiDashaId | number, language?: string): RasiDashaSubject {
  const index = typeof dasha === "number" ? dasha - 1 : RASI_DASHA_IDS.indexOf(dasha);
  const id = RASI_DASHA_IDS[index];
  if (!id) throw new Error(`Unknown rasi dasha: ${String(dasha)}. Valid: 1-12 or ${RASI_DASHA_IDS.join(", ")}`);
  const lang = language?.startsWith("pt") ? "pt" : "en";
  const row = ROWS[id];
  return {
    bhava: index + 1, id, language: lang, ...(pickTextLanguage(RASI_DASHA_SUBJECT_TEXTS[id], lang) as { name: string; subject: string }),
    ...row, vargas: [...row.vargas], secondaryVargas: [...row.secondaryVargas], karakas: [...row.karakas],
  };
}

/** All twelve, in order. */
export function listRasiDashaSubjects(language?: string): RasiDashaSubject[] {
  return RASI_DASHA_IDS.map((id) => getRasiDashaSubject(id, language));
}

/** The dashas that matter most in a varga, those naming it first among their main vargas before the secondary ones. */
export function getRasiDashasForVarga(division: number, language?: string): RasiDashaSubject[] {
  const all = listRasiDashaSubjects(language);
  const has = (list: readonly number[]) => list.includes(division);
  return [...all.filter((d) => has(d.vargas)), ...all.filter((d) => has(d.secondaryVargas))];
}
