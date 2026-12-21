import type { TreeOfLife } from "../../core/tree-of-life";
import { EXTENDED_MASTER_NUMBERS } from "../data";
import { parseName, type NameInput } from "./letters";

/** The nine bodies of the soul, for the totals 1 to 9 in order. */
export const SOUL_BODIES = ["khat", "ka", "ba", "akh", "sahu", "sekhem", "ab", "ren", "shwt"] as const;
export type SoulBodyId = (typeof SOUL_BODIES)[number];

/** The brain state of each body of the soul, in the same order. */
export const BRAIN_STATES = [
  "reptilian-reptilian",
  "reptilian-stable",
  "reptilian-limbic",
  "limbic-limbic",
  "limbic-stable",
  "limbic-neocortex",
  "neocortex-neocortex",
  "neocortex-stable",
  "neocortex-metacortex",
] as const;
export type BrainStateId = (typeof BRAIN_STATES)[number];

export interface NameSoulLevel {
  /** The name read, in capitals. */
  name: string;
  /** The reduced total, 1 to 9. */
  number: number;
  /** The master number the total passes through before the reduction to 1-9, or null. */
  masterNumber: number | null;
  /** Reduction of the synthesis of the name. */
  reductionSteps: number[];
  bodyId: SoulBodyId;
  brainStateId: BrainStateId;
}

export interface NameStrength {
  /** True when vowels and consonants reach a common number. */
  present: boolean;
  /** Numbers found in both reductions, from the largest to the reduced one. */
  numbers: number[];
  /** True when the two sums are already equal before any reduction. */
  sameSum: boolean;
}

export interface NearestMasterNumber {
  /** Where the count starts: the master number of the synthesis, or its reduced value. */
  from: number;
  /** The master number the synthesis already passes through, or null. */
  reached: number | null;
  /** The next master number to reach. */
  next: number;
  distance: number;
}

const findMasterNumber = (steps: readonly number[]): number | null =>
  EXTENDED_MASTER_NUMBERS.find(master => steps.includes(master)) ?? null;

/** The soul level of a first name. It reads all the text given, so pass the first name only. */
export function getNameSoulLevel(firstName: NameInput, tree?: TreeOfLife): NameSoulLevel {
  const { name, gematria: { synthesis } } = parseName(firstName, tree);
  return {
    name,
    number: synthesis.finalValue,
    masterNumber: findMasterNumber(synthesis.reductionSteps),
    reductionSteps: synthesis.reductionSteps,
    bodyId: SOUL_BODIES[synthesis.finalValue - 1],
    brainStateId: BRAIN_STATES[synthesis.finalValue - 1],
  };
}

/** Whether the vowels and the consonants of the name express the same number. */
export function getNameStrength(name: NameInput, tree?: TreeOfLife): NameStrength {
  const { vowels, consonants } = parseName(name, tree).gematria;
  const numbers = vowels.reductionSteps.filter(step => consonants.reductionSteps.includes(step));
  return { present: numbers.length > 0, numbers, sameSum: vowels.originalSum === consonants.originalSum };
}

/** The next master number after the synthesis of the name. */
export function getNameNearestMasterNumber(name: NameInput, tree?: TreeOfLife): NearestMasterNumber {
  const { finalValue, reductionSteps } = parseName(name, tree).gematria.synthesis;
  const reached = findMasterNumber(reductionSteps);
  const from = reached ?? finalValue;
  // The synthesis adds two numbers up to 22, so a larger master number always exists.
  const next = EXTENDED_MASTER_NUMBERS.find(master => master > from)!;
  return { from, reached, next, distance: next - from };
}
