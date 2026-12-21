import { freezeTextData, pickTextLanguage } from "../../localization";
import type { BrainStateId, SoulBodyId } from "./numbers";
import type { NameThemeId } from "./paths";
import raw from "./texts.json";

export interface MissingNumberText {
  weakPoint: string;
  situations: string;
  advice: string;
}

export interface NameReadingTexts {
  themes: Record<NameThemeId, { name: string; description: string }>;
  missingNumbers: Record<"1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9", MissingNumberText>;
  soulBodies: Record<SoulBodyId, { name: string; description: string }>;
  brainStates: Record<BrainStateId, string>;
}

/** The bilingual texts of a name reading. Text fields hold `{ en, pt }`. */
export const NAME_READING_TEXT_DATA = freezeTextData(raw);

/** Name-reading texts by id. English is the default; pt and pt-BR select Portuguese. */
export function getNameReadingTexts(language?: string): NameReadingTexts {
  return pickTextLanguage(NAME_READING_TEXT_DATA, language?.startsWith("pt") ? "pt" : "en") as NameReadingTexts;
}
