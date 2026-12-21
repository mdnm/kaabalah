import type { TreeOfLife } from "../../core/tree-of-life";
import { id, LetterTypes } from "../../core/types";
import { parseName, type NameInput, type NameLetter } from "./letters";

/** The letters that carry dual matters in a name. */
export const DUAL_LETTERS = ["O", "U", "V", "W", "S"] as const;

export interface NameDualMatter extends NameLetter {
  /** Index of the word in the name, from 0. */
  word: number;
  /** Index of the letter in its word, from 0, counting a digraph as one letter. */
  position: number;
  /** The letter before it in the same word, or null when it opens the word. */
  before: NameLetter | null;
  /** The letter after it in the same word, or null when it closes the word. */
  after: NameLetter | null;
}

/** Each O, U, V, W and S of the name with the letters around it. */
export function getNameDualMatters(name: NameInput, tree?: TreeOfLife): NameDualMatter[] {
  const dualIds = new Set(DUAL_LETTERS.map(letter => id(LetterTypes.LATIN_LETTER, letter)));
  return parseName(name, tree).words.flatMap(({ letters }, word) =>
    letters.flatMap((letter, position) =>
      dualIds.has(letter.latinLetterId)
        ? [{ ...letter, word, position, before: letters[position - 1] ?? null, after: letters[position + 1] ?? null }]
        : []
    )
  );
}
