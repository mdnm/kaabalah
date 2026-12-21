import raw from "./chakras.json";
import type { MUSICAL_NOTES } from "./constants";
import { freezeTextData, pickTextLanguage } from "../localization";
import type { SphereName } from "./sphere-profiles";

/** The seven chakras from the root up: the position is the number of the chakra. */
export const CHAKRAS = ["root", "sacral", "solar-plexus", "heart", "throat", "third-eye", "crown"] as const;
export type ChakraId = (typeof CHAKRAS)[number];

/** The seven subtle bodies, from the densest. Each is connected to the chakra in the same position. */
export const SUBTLE_BODIES = [
  "physical",
  "etheric",
  "astral",
  "lower-mental",
  "higher-mental",
  "buddhic",
  "atmic",
] as const;
export type SubtleBodyId = (typeof SUBTLE_BODIES)[number];

export type ChakraNote = keyof typeof MUSICAL_NOTES;

/** What a chakra means, in one language. The texts are symbolic, not medical. */
export interface ChakraProfile {
  id: ChakraId;
  /** 1 (root) to 7 (crown). */
  number: number;
  language: "en" | "pt";
  name: string;
  sanskritName: string;
  /** What the Sanskrit name means. */
  nameMeaning: string;
  essence: string;
  element: string;
  colors: string[];
  location: string;
  functions: string[];
  /** How the chakra shows with much energy. */
  strong: string[];
  /** How the chakra shows with little energy. */
  weak: string[];
  subtleBody: { id: SubtleBodyId; name: string };
  /** The sphere of the Tree with the colour of the chakra. */
  sphere: SphereName;
  mantra: string;
  /** The note of the chakra, on which its mantra is sung: the scale rises from Do at the root to Si at the crown. */
  mantraNote: ChakraNote;
  /** Its frequency in three octaves, in hertz. */
  frequencies: number[];
  /** The note of its frequencies, from another scale. The personal note is `mantraNote`. */
  frequencyNote: ChakraNote;
}

/** The bilingual chakra profiles, by id. Text fields hold `{ en, pt }`. */
export const CHAKRA_PROFILES = freezeTextData(raw);

/**
 * The profile of a chakra, by id (`"heart"`) or number (4, from the root up). `pt` and `pt-BR`
 * select Portuguese; any other language, or none, selects English. An unknown chakra returns
 * undefined.
 */
export function getChakraProfile(chakra: ChakraId | number, language?: string): ChakraProfile | undefined {
  const index = typeof chakra === "number" ? chakra - 1 : CHAKRAS.indexOf(chakra);
  const id = CHAKRAS[index];
  if (!id) return undefined;
  const lang = language?.startsWith("pt") ? "pt" : "en";
  return { id, number: index + 1, language: lang, ...(pickTextLanguage(CHAKRA_PROFILES[id], lang) as object) } as ChakraProfile;
}

/** Every chakra profile, from the root to the crown. */
export function listChakraProfiles(language?: string): ChakraProfile[] {
  return CHAKRAS.map(id => getChakraProfile(id, language)!);
}
