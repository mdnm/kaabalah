import type { TreeOfLife } from "../../core/tree-of-life";
import { id, KaabalahTypes, LetterTypes, type NodeId } from "../../core/types";
import { calculateGematria, resolveGematriaTree } from "../calculate";
import type { LetterResult } from "../data";

export const ARK_ANNU_COUNT = 22;

/** Raised for a name without any letter the gematria table knows. */
export class NameReadingError extends Error {
  readonly code = "INVALID_ARGUMENT";

  constructor(message: string) {
    super(message);
    this.name = "NameReadingError";
  }
}

export interface NameLetter {
  latinLetterId: NodeId<LetterTypes.LATIN_LETTER>;
  hebrewLetterId: NodeId<LetterTypes.HEBREW_LETTER>;
  arkAnnu: number;
}

export interface NameArkAnnu {
  /** Number of the Ark Annu and of its path, 1 to 22. */
  arkAnnu: number;
  pathId: NodeId<KaabalahTypes.PATH>;
  hebrewLetterId: NodeId<LetterTypes.HEBREW_LETTER>;
}

/** A name ready to read. Every name function takes it in place of the text, to parse only once. */
export interface ParsedName {
  /** The name in capitals, with single spaces. */
  name: string;
  gematria: ReturnType<typeof calculateGematria>;
  /** The letters of each word. A digraph such as "Th" is one letter. */
  words: { text: string; letters: NameLetter[] }[];
  /** The 22 Ark Annus in order, with their letters. */
  arkAnnus: NameArkAnnu[];
  tree: TreeOfLife;
}

/** A name as text, or already parsed with `parseName`. */
export type NameInput = string | ParsedName;

export function toNameLetter(
  { latinLetterId, hebrewLetterId }: Pick<LetterResult, "latinLetterId" | "hebrewLetterId">,
  arkAnnus: readonly NameArkAnnu[]
): NameLetter {
  const { arkAnnu } = arkAnnus.find(row => row.hebrewLetterId === hebrewLetterId)!;
  return { latinLetterId, hebrewLetterId, arkAnnu };
}

/**
 * Reads the letters of a name once, for the name functions to share.
 * The letters and values are those of `calculateGematria`.
 *
 * @throws {NameReadingError} when the name has no letters
 */
export function parseName(input: NameInput, tree?: TreeOfLife): ParsedName {
  if (typeof input !== "string") return input;

  const resolvedTree = resolveGematriaTree(tree);
  const name = input.normalize("NFC").trim().split(/\s+/).join(" ").toUpperCase();
  const gematria = calculateGematria(name, {}, resolvedTree);
  if (gematria.includedLetters.length === 0) {
    throw new NameReadingError("The name has no letters to read.");
  }

  const arkAnnus = Array.from({ length: ARK_ANNU_COUNT }, (_, index): NameArkAnnu => {
    const pathId = id(KaabalahTypes.PATH, index + 1);
    return {
      arkAnnu: index + 1,
      pathId,
      hebrewLetterId: resolvedTree.walk(pathId, 1, LetterTypes.HEBREW_LETTER)[0].id,
    };
  });
  const words = name
    .split(" ")
    .map(text => ({
      text,
      letters: calculateGematria(text, {}, resolvedTree).includedLetters.map(letter => toNameLetter(letter, arkAnnus)),
    }))
    .filter(({ letters }) => letters.length > 0);

  return { name, gematria, words, arkAnnus, tree: resolvedTree };
}
