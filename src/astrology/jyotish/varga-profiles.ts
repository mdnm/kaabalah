/**
 * What the sixteen vargas are for: the matter each one shows (BPHS ch. 7), the group of twelve it
 * belongs to with its element, and the bhavas and karakas to read first in it. Texts are `{ en, pt }`
 * in `varga-profiles.json`; the group, the bhavas and the karakas are computed or read from the
 * shared tables, never stored with the texts. Pure, no ephemeris.
 */

import raw from "./varga-profiles.json";
import { freezeTextData, pickTextLanguage } from "../../localization";
import { VARGA_KARAKAS, getVargaBhavas, type VargaKaraka } from "./node-readout";
import { SUPPORTED_VARGAS, VARGA_NAMES, isSupportedVarga, type VargaDivision } from "./vargas";

const textLanguage = (language?: string): "en" | "pt" => (language?.startsWith("pt") ? "pt" : "en");

/** The bilingual texts: the five groups, the sixteen vargas and the matters. */
export const VARGA_PROFILES = freezeTextData(raw);

export type VargaElement = "ether" | "air" | "fire" | "water" | "earth";
export type VargaMatter = keyof typeof raw.matters;
/** The matters `getVargasForMatter` knows. */
export const VARGA_MATTERS: readonly VargaMatter[] = Object.freeze(Object.keys(raw.matters) as VargaMatter[]);

export const VARGA_PROFILE_METHOD = Object.freeze({
  matters: "The matter of each varga follows BPHS ch. 7. The D45 and D60 cover every area and set how far the others can go; the D60 has the greatest weight.",
  groups:
    "The sixty divisions fall into five groups of twelve, one for each element: 1-12 ether (what exists), 13-24 air (how one relates to it), 25-36 fire (strength and obstacles), 37-48 water (cohesion and merit), 49-60 earth (physical realization). `position` is the place inside the group, the number less multiples of twelve.",
  bhavas:
    "`primary` is the bhava of the varga's position in its group and matters more than the varga's own lagna. The secondary ones: `reduction` (its digits added to one digit, for two digits or more) weighs strongly on the outcome; `addition` (1 to n added, reduced) is another side of the matter; `squareRoot` (perfect squares only) is its foundation; `square` (reduced) is what it leads to.",
});

export interface VargaGroup {
  /** 1 to 5. */
  number: number;
  element: VargaElement;
  /** First and last division of the group. */
  from: number;
  to: number;
  name: string;
  description: string;
  /** What the group answers about any matter. */
  question: string;
}

export interface VargaProfile {
  division: VargaDivision;
  language: "en" | "pt";
  name: string;
  title: string;
  description: string;
  matters: string[];
  group: VargaGroup;
  /** Place inside the group, 1 to 12. */
  position: number;
  /** The bhavas to read first (see `VARGA_PROFILE_METHOD.bhavas`). */
  bhavas: ReturnType<typeof getVargaBhavas>;
  karakas: VargaKaraka[];
}

/** The group of twelve a division from 1 to 60 belongs to, with its element. */
export function getVargaGroup(division: number, language?: string): VargaGroup {
  if (!Number.isInteger(division) || division < 1 || division > 60) throw new Error(`Varga division must be an integer 1..60, got ${division}`);
  const lang = textLanguage(language);
  const number = Math.ceil(division / 12);
  const texts = pickTextLanguage(VARGA_PROFILES.groups[String(number) as keyof typeof raw.groups], lang) as Pick<VargaGroup, "element" | "name" | "description" | "question">;
  return { number, from: number * 12 - 11, to: number * 12, ...texts };
}

/** What a varga is for. `pt` and `pt-BR` select Portuguese; any other language, or none, selects English. */
export function getVargaProfile(division: number, language?: string): VargaProfile {
  if (!isSupportedVarga(division)) throw new Error(`Unsupported varga D${division}`);
  const lang = textLanguage(language);
  const texts = pickTextLanguage(VARGA_PROFILES.vargas[String(division) as keyof typeof raw.vargas], lang) as Pick<VargaProfile, "title" | "description" | "matters">;
  return {
    division,
    language: lang,
    name: VARGA_NAMES[division],
    ...texts,
    group: getVargaGroup(division, language),
    position: ((division - 1) % 12) + 1,
    bhavas: getVargaBhavas(division),
    karakas: [...VARGA_KARAKAS[division]],
  };
}

/** The sixteen profiles, D1 to D60. */
export function listVargaProfiles(language?: string): VargaProfile[] {
  return SUPPORTED_VARGAS.map((d) => getVargaProfile(d, language));
}

/** The vargas to read for a matter, the main one first. */
export function getVargasForMatter(matter: VargaMatter): VargaDivision[] {
  if (!VARGA_MATTERS.includes(matter)) throw new Error(`Unknown matter: ${String(matter)}. Valid: ${VARGA_MATTERS.join(", ")}`);
  return [...VARGA_PROFILES.matters[matter].vargas] as VargaDivision[];
}
