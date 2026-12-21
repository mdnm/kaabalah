import { getPathProfile } from "../../core";
import { parseId } from "../../core/types";
import { cliValue } from "../runtime/content";
import { cliText, currentCliLanguage } from "../runtime/language";
import { calculateGematria, getNameReading, getNameReadingTexts, reverseGematria, type NameLetter } from "../../gematria";
import { getFlagBool, getFlagNumber, getFlagString, isJsonMode } from "../runtime/args";
import { exitWithError, exitWithLibraryError } from "../runtime/errors";
import { MAX_RESULTS_CAP, MAX_TEXT_LENGTH, capNumber, sanitizeInput } from "../runtime/input";
import { outputJson } from "../runtime/output";
import type { Flags, InputPayload } from "../runtime/types";

function printTotals(result: Pick<ReturnType<typeof calculateGematria>, "vowels" | "consonants" | "synthesis">): void {
  console.log(cliText("  Vowels:     {0} -> [{1}] = {2}", [result.vowels.originalSum, result.vowels.reductionSteps.join(", "), result.vowels.finalValue]));
  console.log(cliText("  Consonants: {0} -> [{1}] = {2}", [result.consonants.originalSum, result.consonants.reductionSteps.join(", "), result.consonants.finalValue]));
  console.log(cliText("  Synthesis:  {0} -> [{1}] = {2}", [result.synthesis.originalSum, result.synthesis.reductionSteps.join(", "), result.synthesis.finalValue]));
}

export async function cmdGematria(text: string, flags: Flags): Promise<void> {
  if (text.length > MAX_TEXT_LENGTH) {
    exitWithError("INVALID_ARGUMENT", cliText("Text exceeds maximum length of {0} characters.", [MAX_TEXT_LENGTH]), flags);
  }

  const sanitized = sanitizeInput(text);
  let result = calculateGematria(sanitized, {
    missing: getFlagBool(flags, "missing"),
    percentages: getFlagBool(flags, "percentages"),
  });

  if (getFlagBool(flags, "resolve-paths")) {
    const { getKaabalisticCorrespondenceTargets } = await import("../../semantic");
    result = {
      ...result,
      includedLetters: result.includedLetters.map((letter) => ({
        ...letter,
        treeTargets:
          getKaabalisticCorrespondenceTargets({
            kind: "hebrewLetter",
            hebrewLetterId: letter.hebrewLetterId,
          })?.targets ?? [],
      })),
    };
  }

  if (isJsonMode(flags)) {
    outputJson(result, flags);
    return;
  }

  console.log(cliText("\nGematria: \"{0}\"\n", [sanitized]));
  printTotals(result);

  if (result.includedLetters.length > 0) {
    console.log(cliText("\n  Letters:"));
    for (const letter of result.includedLetters) {
      const vowelTag = letter.isVowel ? cliText(" (vowel)") : "";
      console.log(cliText("    {0}  value={1}{2}", [letter.hebrewCharacter, letter.value, vowelTag]));
      if ("treeTargets" in letter && Array.isArray(letter.treeTargets)) {
        for (const target of letter.treeTargets) {
          console.log(`      -> ${target.targetId} (${target.targetName})`);
        }
      }
    }
  }

  if (result.missingGematriaValues && result.missingGematriaValues.length > 0) {
    console.log(cliText("\n  Missing values: {0}", [result.missingGematriaValues.map((value) => value.value).join(", ")]));
  }

  if (result.letterPercentages) {
    console.log(cliText("\n  Vowel %:     {0}%", [result.letterPercentages.percentageOfVowels.toFixed(1)]));
    console.log(cliText("  Consonant %: {0}%", [result.letterPercentages.percentageOfConsonants.toFixed(1)]));
  }
  console.log();
}

export function cmdNameReading(text: string, flags: Flags, inputPayload: InputPayload): void {
  const payloadFirstName = inputPayload?.firstName;
  if (payloadFirstName != null && typeof payloadFirstName !== "string") {
    exitWithError("INVALID_ARGUMENT", cliText("\"{0}\" must be a string in --input-json.", ["firstName"]), flags);
  }
  const firstName = payloadFirstName ?? getFlagString(flags, "first-name");
  if (text.length > MAX_TEXT_LENGTH || (firstName?.length ?? 0) > MAX_TEXT_LENGTH) {
    exitWithError("INVALID_ARGUMENT", cliText("Text exceeds maximum length of {0} characters.", [MAX_TEXT_LENGTH]), flags);
  }

  let reading: ReturnType<typeof getNameReading>;
  try {
    reading = getNameReading(sanitizeInput(text), firstName === undefined ? {} : { firstName: sanitizeInput(firstName) });
  } catch (err) {
    exitWithLibraryError(err, flags);
  }

  const texts = getNameReadingTexts(currentCliLanguage());
  const withTexts = getFlagBool(flags, "texts");
  const { missingNumbers, missingLetters, soulLevel } = reading;
  const lessonText = (number: number) => texts.missingNumbers[String(number) as keyof typeof texts.missingNumbers];
  const body = texts.soulBodies[soulLevel.bodyId];
  const brainState = texts.brainStates[soulLevel.brainStateId];

  if (isJsonMode(flags)) {
    outputJson(withTexts ? {
      ...reading,
      themes: reading.themes.map((theme) => ({ ...theme, text: texts.themes[theme.id] })),
      missingNumbers: missingNumbers.map((lesson) => ({ ...lesson, text: lessonText(lesson.number) })),
      soulLevel: { ...soulLevel, text: { ...body, brainState } },
    } : reading, flags);
    return;
  }

  const card = (arkAnnu: number) => cliValue(getPathProfile(arkAnnu)?.tarotCard);
  const none = cliText("none");
  const list = (items: readonly unknown[]) => (items.length > 0 ? items.join(", ") : none);
  const neighbour = (letter: NameLetter | null) =>
    letter ? `${parseId(letter.latinLetterId)} = ${letter.arkAnnu} ${card(letter.arkAnnu)}` : none;

  console.log(cliText("\nName reading: \"{0}\" ({1} letters)\n", [reading.name, reading.letterCount]));
  printTotals(reading.gematria);
  console.log(cliText("\n  Ark Annus in the name:"));
  for (const { arkAnnu, oppositeArkAnnu } of reading.oppositions) {
    const { count, percentage } = reading.paths[arkAnnu - 1];
    console.log(cliText("    {0} {1}  {2} ({3}%)  opposite: {4} {5}", [arkAnnu, card(arkAnnu), count, percentage.toFixed(1), oppositeArkAnnu, card(oppositeArkAnnu)]));
  }
  console.log(cliText("  Regent: {0}", [reading.regents.map((arkAnnu) => `${arkAnnu} ${card(arkAnnu)}`).join(", ")]));

  console.log(cliText("\n  Themes (share of their Ark Annu):"));
  for (const { id, arkAnnu, percentage } of reading.themes) {
    const { name, description } = texts.themes[id];
    console.log(`    ${arkAnnu} ${name}: ${percentage.toFixed(1)}%${withTexts ? ` - ${description}` : ""}`);
  }

  if (reading.dualMatters.length > 0) {
    console.log(cliText("\n  Dual matters:"));
    for (const { latinLetterId, before, after } of reading.dualMatters) {
      console.log(cliText("    {0}: before {1}, after {2}", [parseId(latinLetterId), neighbour(before), neighbour(after)]));
    }
  }

  console.log(cliText("\n  Absent letters: {0}", [list(missingLetters.map((letter) => parseId(letter.latinLetterId)))]));
  console.log(cliText("  Absent numbers: {0}", [list(missingNumbers.map((lesson) => lesson.number))]));
  if (withTexts) {
    for (const { number } of missingNumbers) {
      const { weakPoint, situations, advice } = lessonText(number);
      console.log(`    ${number}: ${weakPoint} ${situations} ${advice}`);
    }
  }

  console.log(cliText("\n  Soul level of \"{0}\": [{1}] = {2}, {3} ({4})", [soulLevel.name, soulLevel.reductionSteps.join(", "), soulLevel.number, body.name, brainState]));
  if (withTexts) {
    console.log(`    ${body.description}`);
  }
  console.log(cliText("  Strength (vowels and consonants share a number): {0}", [list(reading.strength.numbers)]));
  console.log(cliText("  Next master number: {0} (from {1})\n", [reading.nearestMasterNumber.next, reading.nearestMasterNumber.from]));
}

export function cmdReverseGematria(target: string, flags: Flags, inputPayload: InputPayload): void {
  const targetNum = inputPayload?.targetSynthesis != null
    ? Number(inputPayload.targetSynthesis)
    : Number.parseInt(target, 10);

  if (Number.isNaN(targetNum)) {
    exitWithError("INVALID_ARGUMENT", cliText("Invalid target number: \"{0}\"", [target]), flags);
  }

  let maxResults = inputPayload?.maxResults != null
    ? Number(inputPayload.maxResults)
    : (getFlagNumber(flags, "max-results") ?? 20);
  maxResults = capNumber(maxResults, MAX_RESULTS_CAP);

  const minLength = inputPayload?.minLength != null
    ? Number(inputPayload.minLength)
    : (getFlagNumber(flags, "min-length") ?? 2);

  const maxLength = inputPayload?.maxLength != null
    ? Number(inputPayload.maxLength)
    : (getFlagNumber(flags, "max-length") ?? 6);

  const includeDigraphs = inputPayload?.includeDigraphs != null
    ? Boolean(inputPayload.includeDigraphs)
    : getFlagBool(flags, "include-digraphs");

  const result = reverseGematria({
    targetSynthesis: targetNum,
    maxResults,
    minLength,
    maxLength,
    includeDigraphs,
  });

  if (isJsonMode(flags)) {
    outputJson(result, flags);
    return;
  }

  console.log(cliText("\nReverse Gematria: target synthesis = {0}\n", [targetNum]));
  console.log(cliText("  Found: {0} combinations{1}\n", [result.totalFound, result.hasMore ? ` (showing first ${maxResults})` : ""]));

  for (const item of result.results) {
    console.log(cliText("  {0} vowels={1} consonants={2} synthesis={3}", [item.letters.padEnd(12), item.vowelsSum, item.consonantsSum, item.synthesisSum]));
  }
  console.log();
}
