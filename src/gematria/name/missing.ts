import { LATIN_LETTERS } from "../../core/constants";
import type { TreeOfLife } from "../../core/tree-of-life";
import { id, LetterTypes, parseId } from "../../core/types";
import { getLetterMapping } from "../calculate";
import { parseName, toNameLetter, type NameInput, type NameLetter } from "./letters";

export interface MissingNameNumber {
  /** The absent number, 1 to 9. */
  number: number;
  /** The Hebrew letter with this value. */
  hebrewLetterId: NameLetter["hebrewLetterId"];
  /** Letters of the name whose value reduces to this number, such as Mem (40) for 4. They do not fill the gap. */
  reducedFrom: NameLetter["hebrewLetterId"][];
}

export interface MissingNameLetter extends NameLetter {
  value: number;
  /** True when another letter of the name brings the same Ark Annu, such as I for an absent J. */
  arkAnnuPresent: boolean;
}

const digitalRoot = (value: number) => ((value - 1) % 9) + 1;

/** The numbers 1 to 9 that no letter of the name has as its value: its karmic lessons. */
export function getNameMissingNumbers(name: NameInput, tree?: TreeOfLife): MissingNameNumber[] {
  const { arkAnnus, gematria } = parseName(name, tree);
  const letters = gematria.includedLetters;
  // The first nine letters are worth 1 to 9, the number of their Ark Annu.
  return arkAnnus
    .slice(0, 9)
    .filter(({ arkAnnu }) => letters.every(letter => letter.value !== arkAnnu))
    .map(({ arkAnnu, hebrewLetterId }) => ({
      number: arkAnnu,
      hebrewLetterId,
      reducedFrom: [...new Set(
        letters.filter(letter => digitalRoot(letter.value) === arkAnnu).map(letter => letter.hebrewLetterId)
      )],
    }));
}

/** The letters A to Z that are not written in the name. */
export function getNameMissingLetters(name: NameInput, tree?: TreeOfLife): MissingNameLetter[] {
  const parsed = parseName(name, tree);
  const letters = parsed.words.flatMap(word => word.letters);
  // Letters as written: "Th" writes T and H, "Ã" writes A.
  const written = new Set(
    letters.flatMap(letter => parseId(letter.latinLetterId).normalize("NFD").toUpperCase().split(""))
  );
  const present = new Set(letters.map(letter => letter.arkAnnu));

  return Object.values(LATIN_LETTERS)
    .filter(letter => /^[A-Z]$/.test(letter) && !written.has(letter))
    .map(letter => {
      const latinLetterId = id(LetterTypes.LATIN_LETTER, letter);
      const hebrewLetter = getLetterMapping({ tree: parsed.tree, letterId: latinLetterId, isStarting: false })!;
      const nameLetter = toNameLetter({ latinLetterId, hebrewLetterId: hebrewLetter.id }, parsed.arkAnnus);
      return {
        ...nameLetter,
        value: hebrewLetter.data!.gematriaValue,
        arkAnnuPresent: present.has(nameLetter.arkAnnu),
      };
    });
}
