import { formatCivilDate, isValidCivilDate, parseCivilDate } from "../civil-date";
import { CHAKRA_PROFILES, CHAKRAS, SUBTLE_BODIES, type ChakraId, type ChakraNote, type SubtleBodyId } from "../core/chakras";
import { mapDatePartsToBlocksOfTwo, reduceToSingleWithSteps } from "./core";
import { NumerologyScheduleError, type CivilDateInput } from "./schedule-types";

export interface StrongestChakra {
  /** The digit sums of day, month, first and last two digits of the year. They are not reduced further. */
  blocks: [number, number, number, number];
  /** Day plus month, and the two halves of the year. */
  halves: [number, number];
  /** The total and each step of its reduction to one digit. */
  reductionSteps: number[];
  /** The final digit, 1 to 9. */
  reducedValue: number;
  /** 1 (root) to 7 (crown). */
  chakra: number;
  chakraId: ChakraId;
  /** The body best worked: the one connected to the strongest chakra. */
  subtleBodyId: SubtleBodyId;
  /** The personal note: the one of the strongest chakra, from Do at the root to Si at the crown. */
  personalNote: ChakraNote;
  /**
   * There are seven chakras, so 8 and 9 are read on the Tree: the sphere with that number, and
   * the chakra of its colour. Null for 1 to 7.
   */
  viaSphere: "Hod" | "Yesod" | null;
  /** The other reading of 8: its half, chakra 4. Null for every other number. */
  halvedChakra: number | null;
}

/** 8 is Hod, orange like the sacral chakra; 9 is Yesod, the colour of the third eye. */
const BY_SPHERE: Record<number, { sphere: "Hod" | "Yesod"; chakra: number }> = {
  8: { sphere: "Hod", chakra: 2 },
  9: { sphere: "Yesod", chakra: 6 },
};

/**
 * The strongest chakra of a birth date, with the subtle body and the personal note connected to it. It is the one a
 * person is born with: another can grow stronger with work. `getChakraProfile` (`kaabalah/core`)
 * has the meaning of each.
 *
 * Takes a civil date ("YYYY-MM-DD" or `CivilDate`), with no timezone.
 */
export function getStrongestChakra(birth: CivilDateInput): StrongestChakra {
  // Not resolveCivilDate: its limit of 9998 is for schedules, which need the year after.
  const date = typeof birth === "string" ? parseCivilDate(birth) : birth;
  if (!isValidCivilDate(date)) {
    throw new NumerologyScheduleError("INVALID_DATE", "birth date must be a real calendar date (YYYY-MM-DD)");
  }
  const [year, month, day] = formatCivilDate(date).split("-");
  const parts = mapDatePartsToBlocksOfTwo({ day, month, year });
  const blocks = [parts.day, parts.month, parts.year1, parts.year2].map(
    block => Number(block[0]) + Number(block[1])
  ) as StrongestChakra["blocks"];
  const halves: StrongestChakra["halves"] = [blocks[0] + blocks[1], blocks[2] + blocks[3]];
  const { reducedValue, reductionSteps } = reduceToSingleWithSteps(halves[0] + halves[1]);

  const onTree = BY_SPHERE[reducedValue];
  const chakra = onTree?.chakra ?? reducedValue;
  return {
    blocks,
    halves,
    reductionSteps,
    reducedValue,
    chakra,
    chakraId: CHAKRAS[chakra - 1],
    subtleBodyId: SUBTLE_BODIES[chakra - 1],
    personalNote: CHAKRA_PROFILES[CHAKRAS[chakra - 1]].mantraNote as ChakraNote,
    viaSphere: onTree?.sphere ?? null,
    halvedChakra: reducedValue === 8 ? 4 : null,
  };
}
