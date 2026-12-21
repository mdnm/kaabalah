import type { TreeOfLife } from "../../core/tree-of-life";
import { getNameDualMatters, type NameDualMatter } from "./dual-matters";
import { parseName, type ParsedName } from "./letters";
import { getNameMissingLetters, getNameMissingNumbers, type MissingNameLetter, type MissingNameNumber } from "./missing";
import {
  getNameNearestMasterNumber,
  getNameSoulLevel,
  getNameStrength,
  type NameSoulLevel,
  type NameStrength,
  type NearestMasterNumber,
} from "./numbers";
import {
  getNameOppositions,
  getNamePaths,
  getNameRegents,
  getNameThemes,
  type NameOpposition,
  type NamePathShare,
  type NameTheme,
} from "./paths";

export interface NameReadingOptions {
  /** The first name read for the soul level, such as a compound one. Default: the first word with letters. */
  firstName?: string;
}

export interface NameReading {
  /** The name read, in capitals with single spaces. */
  name: string;
  /** Letters read. A digraph such as "Th" is one letter. */
  letterCount: number;
  /** The result of `calculateGematria`: vowels, consonants, synthesis and letters. */
  gematria: ParsedName["gematria"];
  paths: NamePathShare[];
  regents: number[];
  themes: NameTheme[];
  oppositions: NameOpposition[];
  dualMatters: NameDualMatter[];
  missingNumbers: MissingNameNumber[];
  missingLetters: MissingNameLetter[];
  soulLevel: NameSoulLevel;
  strength: NameStrength;
  nearestMasterNumber: NearestMasterNumber;
}

/**
 * The whole reading of a name: its gematria and the result of every name function, each of
 * which can also be called alone. It holds numbers and ids only: `getNameReadingTexts` has the
 * texts, and `getPathProfile` (`kaabalah/core`) the meaning of each Ark Annu.
 *
 * @throws {NameReadingError} when the name, or `firstName`, has no letters
 */
export function getNameReading(name: string, options: NameReadingOptions = {}, tree?: TreeOfLife): NameReading {
  const parsed = parseName(name, tree);
  return {
    name: parsed.name,
    letterCount: parsed.gematria.includedLetters.length,
    gematria: parsed.gematria,
    paths: getNamePaths(parsed),
    regents: getNameRegents(parsed),
    themes: getNameThemes(parsed),
    oppositions: getNameOppositions(parsed),
    dualMatters: getNameDualMatters(parsed),
    missingNumbers: getNameMissingNumbers(parsed),
    missingLetters: getNameMissingLetters(parsed),
    soulLevel: getNameSoulLevel(options.firstName ?? parsed.words[0].text, parsed.tree),
    strength: getNameStrength(parsed),
    nearestMasterNumber: getNameNearestMasterNumber(parsed),
  };
}
