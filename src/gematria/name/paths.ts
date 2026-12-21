import type { TreeOfLife } from "../../core/tree-of-life";
import { ARK_ANNU_COUNT, parseName, type NameArkAnnu, type NameInput } from "./letters";

export interface NamePathShare extends NameArkAnnu {
  /** Letters of the name on this path. A digraph such as "Th" is one letter. */
  count: number;
  /** `count` over all letters of the name, 0 to 100, not rounded. */
  percentage: number;
}

/** The theme each Ark Annu measures in a name. */
export const NAME_THEMES = {
  "creative-voice": 1,
  "rewriting-the-story": 2,
  "adaptive-capacity": 3,
  authority: 4,
  magnetism: 5,
  "dual-matters": 6,
  "auric-energy": 7,
  justice: 8,
  "self-relation": 9,
  "repetition-wheel": 10,
  strength: 11,
  sacredness: 12,
  "what-to-cut": 13,
  balance: 14,
  oppositions: 15,
  "comfort-area": 16,
  "fertile-area": 17,
  illusions: 18,
  "alchemical-band": 19,
  judgements: 20,
  "unfinished-paths": 21,
  "capacity-to-win": 22,
} as const;
export type NameThemeId = keyof typeof NAME_THEMES;

export interface NameTheme {
  id: NameThemeId;
  arkAnnu: number;
  count: number;
  /** How much of its Ark Annu the name carries, 0 to 100, not rounded. */
  percentage: number;
}

export interface NameOpposition {
  arkAnnu: number;
  hebrewLetterId: NameArkAnnu["hebrewLetterId"];
  oppositeArkAnnu: number;
  oppositeHebrewLetterId: NameArkAnnu["hebrewLetterId"];
  /** Letters of the name on the opposite path; 0 when the name does not hold its opposite. */
  oppositeCount: number;
}

/** The 22 Ark Annus in order, with how much of the name is on each. Those absent have 0. */
export function getNamePaths(name: NameInput, tree?: TreeOfLife): NamePathShare[] {
  const { arkAnnus, words } = parseName(name, tree);
  const letters = words.flatMap(word => word.letters);
  return arkAnnus.map(row => {
    const count = letters.filter(letter => letter.arkAnnu === row.arkAnnu).length;
    return { ...row, count, percentage: (count / letters.length) * 100 };
  });
}

/** The Ark Annu with most letters in the name, or every one that ties. */
export function getNameRegents(name: NameInput, tree?: TreeOfLife): number[] {
  const paths = getNamePaths(name, tree);
  const highest = Math.max(...paths.map(path => path.count));
  return paths.filter(path => path.count === highest).map(path => path.arkAnnu);
}

/** Every theme of the name: how much it carries of the Ark Annu that measures it. */
export function getNameThemes(name: NameInput, tree?: TreeOfLife): NameTheme[] {
  const paths = getNamePaths(name, tree);
  return (Object.keys(NAME_THEMES) as NameThemeId[]).map(id => {
    const { arkAnnu, count, percentage } = paths[NAME_THEMES[id] - 1];
    return { id, arkAnnu, count, percentage };
  });
}

/** One theme of the name, such as `"magnetism"` (Ark Annu 5). */
export function getNameTheme(name: NameInput, id: NameThemeId, tree?: TreeOfLife): NameTheme {
  const theme = getNameThemes(name, tree).find(row => row.id === id);
  if (!theme) throw new RangeError(`Unknown name theme "${id}".`);
  return theme;
}

/** The Ark Annu farthest from this one: 1 and 22, 2 and 21, up to 11 and 12. */
export function getOppositeArkAnnu(arkAnnu: number): number {
  if (!Number.isInteger(arkAnnu) || arkAnnu < 1 || arkAnnu > ARK_ANNU_COUNT) {
    throw new RangeError(`An Ark Annu number goes from 1 to ${ARK_ANNU_COUNT}.`);
  }
  return ARK_ANNU_COUNT + 1 - arkAnnu;
}

/** Each Ark Annu of the name with the one farthest from it. */
export function getNameOppositions(name: NameInput, tree?: TreeOfLife): NameOpposition[] {
  const paths = getNamePaths(name, tree);
  return paths.filter(path => path.count > 0).map(({ arkAnnu, hebrewLetterId }) => {
    const opposite = paths[getOppositeArkAnnu(arkAnnu) - 1];
    return {
      arkAnnu,
      hebrewLetterId,
      oppositeArkAnnu: opposite.arkAnnu,
      oppositeHebrewLetterId: opposite.hebrewLetterId,
      oppositeCount: opposite.count,
    };
  });
}
